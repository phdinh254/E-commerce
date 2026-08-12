import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { ProductOptionsRepository } from './product-options.repository';
import {
  translatableBadRequestException,
  translatableConflictException,
  translatableNotFoundException,
} from '../../../common/exceptions/translatable-http-exceptions';
import { CreateProductOptionDto } from './dto/create-product-option.dto';
import { CreateOptionValueDto } from './dto/create-option-value.dto';
import { ProductOptionTranslationInputDto } from './dto/product-option-translation-input.dto';
import { ProductOptionValueTranslationInputDto } from './dto/product-option-value-translation-input.dto';
import {
  ProductOptionResponseDto,
  ProductOptionValueResponseDto,
} from './dto/product-option-response.dto';
import { ProductOptionEntity } from './entities/product-option.entity';
import { ProductOptionValueEntity } from './entities/product-option-value.entity';
import { ProductOptionTranslationEntity } from './entities/product-option-translation.entity';
import { ProductOptionValueTranslationEntity } from './entities/product-option-value-translation.entity';
import { normalizeLabel } from '../../../common/utils/normalize-label.util';
import { ProductsService } from '../products.service';
import { I18nConfig } from '../../../config/configuration';

const POSTGRES_UNIQUE_VIOLATION = '23505';
const TRANSLATION_LOCALE_UNIQUE_CONSTRAINT_OPTION =
  'UQ_product_option_translations_option_id_locale';
const TRANSLATION_LOCALE_UNIQUE_CONSTRAINT_VALUE =
  'UQ_product_option_value_translations_value_id_locale';

const DEFAULT_I18N_CONFIG: I18nConfig = {
  fallbackLanguage: 'vi',
  supportedLanguages: ['vi', 'en'],
};

@Injectable()
export class ProductOptionsService {
  /** Ch20-B206 — content-translation config, mirrors CategoriesService. */
  private readonly i18nConfig: I18nConfig;

  constructor(
    private readonly optionsRepository: ProductOptionsRepository,
    private readonly productsService: ProductsService,
    private readonly i18n: I18nService,
    private readonly configService: ConfigService,
  ) {
    this.i18nConfig =
      this.configService.get<I18nConfig>('i18n') ?? DEFAULT_I18N_CONFIG;
  }

  private translate(key: string, args?: Record<string, unknown>): string {
    return this.i18n.translate(key, {
      lang: I18nContext.current()?.lang,
      args,
    });
  }

  async createOption(
    productId: string,
    dto: CreateProductOptionDto,
  ): Promise<ProductOptionResponseDto> {
    await this.productsService.getManageableOrThrow(productId);
    await this.assertNoExistingVariants(productId);

    const name = dto.name.trim();
    const normalizedName = normalizeLabel(name);
    const values = dto.values.map((v) => ({
      value: v.value.trim(),
      normalizedValue: normalizeLabel(v.value),
      displayOrder: v.displayOrder ?? 0,
      translations: v.translations,
    }));
    this.assertNoDuplicateNormalizedValues(
      values.map((v) => v.normalizedValue),
    );

    // ProductOption/ProductOptionValue have no update endpoint (Ch20-B206
    // scope note): every write here is a brand-new row, so every
    // translations item — for the option and for each value — is
    // necessarily a fresh insert and therefore requires its content field.
    this.validateOptionTranslationsPayload(dto.translations);
    this.assertOptionTranslationNamesPresent(dto.translations);
    for (const v of dto.values) {
      this.validateValueTranslationsPayload(v.translations);
      this.assertValueTranslationsPresent(v.translations);
    }

    const option = await this.createOrThrowOnDuplicate(() =>
      this.optionsRepository.createOptionWithValues({
        productId,
        name,
        normalizedName,
        displayOrder: dto.displayOrder ?? 0,
        translations: (dto.translations ?? []).map((t) => ({
          locale: t.locale.toLowerCase(),
          name: t.name,
        })),
        values: values.map((v) => ({
          value: v.value,
          normalizedValue: v.normalizedValue,
          displayOrder: v.displayOrder,
          translations: (v.translations ?? []).map((t) => ({
            locale: t.locale.toLowerCase(),
            value: t.value,
          })),
        })),
      }),
    );

    return this.toLocalizedResponseSingle(option, option.values);
  }

  async addValue(
    productId: string,
    optionId: string,
    dto: CreateOptionValueDto,
  ): Promise<ProductOptionValueResponseDto> {
    await this.productsService.getManageableOrThrow(productId);
    const option = await this.getOptionOwnedByProductOrThrow(
      productId,
      optionId,
    );

    const value = dto.value.trim();
    const normalizedValue = normalizeLabel(value);

    this.validateValueTranslationsPayload(dto.translations);
    this.assertValueTranslationsPresent(dto.translations);

    const created = await this.createOrThrowOnDuplicate(() =>
      this.optionsRepository.addValue({
        optionId: option.id,
        value,
        normalizedValue,
        displayOrder: dto.displayOrder ?? 0,
        translations: (dto.translations ?? []).map((t) => ({
          locale: t.locale.toLowerCase(),
          value: t.value,
        })),
      }),
    );

    const [response] = await this.localizeValues([created]);
    return response;
  }

  async listOptions(productId: string): Promise<ProductOptionResponseDto[]> {
    await this.productsService.getPublicOrThrow(productId);
    return this.listOptionsForProduct(productId);
  }

  /** Admin-facing list: same data as listOptionsForProduct, but with an
   * explicit product-existence/ownership guard first (404 for a missing or
   * soft-deleted product), mirroring createOption/addValue's
   * getManageableOrThrow call. Reachable for an inactive product, unlike
   * the public listOptions() above. */
  async listOptionsForAdmin(
    productId: string,
  ): Promise<ProductOptionResponseDto[]> {
    await this.productsService.getManageableOrThrow(productId);
    return this.listOptionsForProduct(productId);
  }

  /** Used internally by ProductVariantsService — bypasses the public
   * isActive check since variant creation is an admin-only operation on
   * products that may still be inactive. */
  async listOptionsForProduct(
    productId: string,
  ): Promise<ProductOptionResponseDto[]> {
    const options = await this.optionsRepository.findByProductId(productId);
    if (options.length === 0) return [];

    const values = await this.optionsRepository.findValuesByOptionIds(
      options.map((o) => o.id),
    );
    const valuesByOption = new Map<string, ProductOptionValueEntity[]>();
    for (const value of values) {
      const bucket = valuesByOption.get(value.optionId) ?? [];
      bucket.push(value);
      valuesByOption.set(value.optionId, bucket);
    }

    return this.toLocalizedResponseList(
      options.map((option) => ({
        option,
        values: valuesByOption.get(option.id) ?? [],
      })),
    );
  }

  private async getOptionOwnedByProductOrThrow(
    productId: string,
    optionId: string,
  ): Promise<ProductOptionEntity> {
    const option = await this.optionsRepository.findOptionById(optionId);
    if (!option || option.productId !== productId) {
      throw translatableNotFoundException(
        'PRODUCT_OPTION_NOT_FOUND',
        'products.errors.option_not_found',
        'Không tìm thấy option của sản phẩm này',
      );
    }
    return option;
  }

  private async assertNoExistingVariants(productId: string): Promise<void> {
    const variantCount =
      await this.optionsRepository.countVariantsByProductId(productId);
    if (variantCount > 0) {
      throw new ConflictException({
        code: 'PRODUCT_OPTION_LOCKED_BY_EXISTING_VARIANTS',
        message:
          'Không thể thêm option mới vì sản phẩm đã có biến thể. Hãy thêm value vào option hiện có thay vì tạo option mới.',
      });
    }
  }

  private assertNoDuplicateNormalizedValues(normalized: string[]): void {
    const seen = new Set<string>();
    for (const value of normalized) {
      if (seen.has(value)) {
        throw new ConflictException({
          code: 'PRODUCT_OPTION_VALUE_DUPLICATE_IN_REQUEST',
          message: 'Danh sách value chứa giá trị trùng lặp sau khi chuẩn hóa',
        });
      }
      seen.add(value);
    }
  }

  private async createOrThrowOnDuplicate<T>(op: () => Promise<T>): Promise<T> {
    try {
      return await op();
    } catch (error) {
      if (
        this.isUniqueViolationOn(
          error,
          TRANSLATION_LOCALE_UNIQUE_CONSTRAINT_OPTION,
        ) ||
        this.isUniqueViolationOn(
          error,
          TRANSLATION_LOCALE_UNIQUE_CONSTRAINT_VALUE,
        )
      ) {
        throw translatableConflictException(
          'TRANSLATION_LOCALE_DUPLICATE',
          'validation.duplicate_locale',
          this.translate('validation.duplicate_locale'),
        );
      }
      if (this.isUniqueViolation(error)) {
        throw translatableConflictException(
          'PRODUCT_OPTION_OR_VALUE_ALREADY_EXISTS',
          'products.errors.option_already_exists',
          'Tên option hoặc value đã tồn tại trong sản phẩm này',
        );
      }
      throw error;
    }
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof QueryFailedError &&
      (error as unknown as { code?: string }).code === POSTGRES_UNIQUE_VIOLATION
    );
  }

  private isUniqueViolationOn(error: unknown, constraint: string): boolean {
    return (
      this.isUniqueViolation(error) &&
      (error as { constraint?: string }).constraint === constraint
    );
  }

  /**
   * Ch20-B206 — validates the client-supplied option `translations` array
   * (locale allowlist + no repeated locale within the same payload).
   * Mirrors CategoriesService.validateTranslationsPayload, reusing the same
   * generic i18n keys.
   */
  private validateOptionTranslationsPayload(
    translations: ProductOptionTranslationInputDto[] | undefined,
  ): void {
    if (!translations || translations.length === 0) return;
    const seenLocales = new Set<string>();
    for (const item of translations) {
      const locale = item.locale.toLowerCase();
      if (!this.i18nConfig.supportedLanguages.includes(locale)) {
        throw translatableBadRequestException(
          'TRANSLATION_LOCALE_UNSUPPORTED',
          'validation.unsupported_locale',
          this.translate('validation.unsupported_locale'),
          { locale },
        );
      }
      if (seenLocales.has(locale)) {
        throw translatableConflictException(
          'TRANSLATION_LOCALE_DUPLICATE',
          'validation.duplicate_locale',
          this.translate('validation.duplicate_locale'),
          { locale },
        );
      }
      seenLocales.add(locale);
    }
  }

  /** Same shape as validateOptionTranslationsPayload, for a value's array. */
  private validateValueTranslationsPayload(
    translations: ProductOptionValueTranslationInputDto[] | undefined,
  ): void {
    if (!translations || translations.length === 0) return;
    const seenLocales = new Set<string>();
    for (const item of translations) {
      const locale = item.locale.toLowerCase();
      if (!this.i18nConfig.supportedLanguages.includes(locale)) {
        throw translatableBadRequestException(
          'TRANSLATION_LOCALE_UNSUPPORTED',
          'validation.unsupported_locale',
          this.translate('validation.unsupported_locale'),
          { locale },
        );
      }
      if (seenLocales.has(locale)) {
        throw translatableConflictException(
          'TRANSLATION_LOCALE_DUPLICATE',
          'validation.duplicate_locale',
          this.translate('validation.duplicate_locale'),
          { locale },
        );
      }
      seenLocales.add(locale);
    }
  }

  /** ProductOption has no update endpoint: every translations item is a
   * fresh row, so `name` is always required (unlike Category/Product's
   * update path, which only requires it for genuinely new locales). */
  private assertOptionTranslationNamesPresent(
    translations: ProductOptionTranslationInputDto[] | undefined,
  ): void {
    if (!translations) return;
    for (const item of translations) {
      const hasName = item.name !== undefined && item.name.trim() !== '';
      if (!hasName) {
        throw translatableBadRequestException(
          'TRANSLATION_NAME_REQUIRED',
          'products.errors.option_translation_name_required',
          this.translate('products.errors.option_translation_name_required'),
          { locale: item.locale.toLowerCase() },
        );
      }
    }
  }

  private assertValueTranslationsPresent(
    translations: ProductOptionValueTranslationInputDto[] | undefined,
  ): void {
    if (!translations) return;
    for (const item of translations) {
      const hasValue = item.value !== undefined && item.value.trim() !== '';
      if (!hasValue) {
        throw translatableBadRequestException(
          'TRANSLATION_VALUE_REQUIRED',
          'products.errors.option_value_translation_value_required',
          this.translate(
            'products.errors.option_value_translation_value_required',
          ),
          { locale: item.locale.toLowerCase() },
        );
      }
    }
  }

  /**
   * Ch20-B206 read-path fallback algorithm for a single option's `name` —
   * identical shape to CategoriesService.resolveLocalizedFields.
   */
  private resolveOptionName(
    option: ProductOptionEntity,
    translationsByLocale: Map<string, ProductOptionTranslationEntity>,
    requestedLocale: string,
    fallbackLocale: string,
  ): { name: string; resolvedLocale: string } {
    const requested = translationsByLocale.get(requestedLocale);
    if (requested && requested.name.trim() !== '') {
      return { name: requested.name, resolvedLocale: requestedLocale };
    }
    const fallback = translationsByLocale.get(fallbackLocale);
    if (fallback && fallback.name.trim() !== '') {
      return { name: fallback.name, resolvedLocale: fallbackLocale };
    }
    return { name: option.name, resolvedLocale: fallbackLocale };
  }

  private resolveValueContent(
    value: ProductOptionValueEntity,
    translationsByLocale: Map<string, ProductOptionValueTranslationEntity>,
    requestedLocale: string,
    fallbackLocale: string,
  ): { value: string; resolvedLocale: string } {
    const requested = translationsByLocale.get(requestedLocale);
    if (requested && requested.value.trim() !== '') {
      return { value: requested.value, resolvedLocale: requestedLocale };
    }
    const fallback = translationsByLocale.get(fallbackLocale);
    if (fallback && fallback.value.trim() !== '') {
      return { value: fallback.value, resolvedLocale: fallbackLocale };
    }
    return { value: value.value, resolvedLocale: fallbackLocale };
  }

  /** Mirrors CategoriesService.normalizeLocale exactly. */
  private normalizeLocale(rawLocale: string | undefined): string {
    const supported = this.i18nConfig.supportedLanguages;
    if (rawLocale) {
      const lower = rawLocale.toLowerCase();
      if (supported.includes(lower)) return lower;
      const base = lower.split('-')[0];
      if (supported.includes(base)) return base;
    }
    return this.i18nConfig.fallbackLanguage;
  }

  /**
   * Batch-localizes N options (each with their own values) in O(1) queries
   * regardless of N: one query for ALL option-name translations across every
   * option in the list, one query for ALL value translations across every
   * value in the list — never a per-row lookup. Used by both
   * listOptionsForProduct (N = options for one product) and the single-item
   * response after createOption (N = 1), so every read path shares the same
   * batching shape as CategoriesService.toResponseList.
   */
  private async toLocalizedResponseList(
    items: {
      option: ProductOptionEntity;
      values: ProductOptionValueEntity[];
    }[],
  ): Promise<ProductOptionResponseDto[]> {
    if (items.length === 0) return [];

    const requestedLocale = this.normalizeLocale(I18nContext.current()?.lang);
    const fallbackLocale = this.i18nConfig.fallbackLanguage;
    const locales = Array.from(new Set([requestedLocale, fallbackLocale]));

    const optionIds = items.map((i) => i.option.id);
    const valueIds = items.flatMap((i) => i.values.map((v) => v.id));

    const [optionTranslations, valueTranslations] = await Promise.all([
      this.optionsRepository.findTranslationsByOptionIds(optionIds, locales),
      this.optionsRepository.findTranslationsByValueIds(valueIds, locales),
    ]);

    const optionTByOption = new Map<
      string,
      Map<string, ProductOptionTranslationEntity>
    >();
    for (const t of optionTranslations) {
      if (!optionTByOption.has(t.optionId)) {
        optionTByOption.set(t.optionId, new Map());
      }
      optionTByOption.get(t.optionId)!.set(t.locale, t);
    }

    const valueTByValue = new Map<
      string,
      Map<string, ProductOptionValueTranslationEntity>
    >();
    for (const t of valueTranslations) {
      if (!valueTByValue.has(t.valueId)) {
        valueTByValue.set(t.valueId, new Map());
      }
      valueTByValue.get(t.valueId)!.set(t.locale, t);
    }

    return items.map(({ option, values }) => {
      const localizedOption = this.resolveOptionName(
        option,
        optionTByOption.get(option.id) ??
          new Map<string, ProductOptionTranslationEntity>(),
        requestedLocale,
        fallbackLocale,
      );

      return {
        id: option.id,
        name: localizedOption.name,
        displayOrder: option.displayOrder,
        resolvedLocale: localizedOption.resolvedLocale,
        values: values
          .slice()
          .sort(
            (a, b) =>
              a.displayOrder - b.displayOrder ||
              a.value.localeCompare(b.value) ||
              a.id.localeCompare(b.id),
          )
          .map((v) => {
            const localizedValue = this.resolveValueContent(
              v,
              valueTByValue.get(v.id) ??
                new Map<string, ProductOptionValueTranslationEntity>(),
              requestedLocale,
              fallbackLocale,
            );
            return {
              id: v.id,
              value: localizedValue.value,
              displayOrder: v.displayOrder,
              resolvedLocale: localizedValue.resolvedLocale,
            };
          }),
      };
    });
  }

  private async toLocalizedResponseSingle(
    option: ProductOptionEntity,
    values: ProductOptionValueEntity[],
  ): Promise<ProductOptionResponseDto> {
    const [response] = await this.toLocalizedResponseList([{ option, values }]);
    return response;
  }

  /** Localizes a batch of standalone values (no parent option context
   * needed for the value's own `value` field) — used by addValue's single-
   * item response. Still O(1) via toLocalizedResponseList's batching shape,
   * reused here with the values' owning option (already validated) as the
   * (unused-for-name) key; simpler to localize the value directly. */
  private async localizeValues(
    values: ProductOptionValueEntity[],
  ): Promise<ProductOptionValueResponseDto[]> {
    if (values.length === 0) return [];

    const requestedLocale = this.normalizeLocale(I18nContext.current()?.lang);
    const fallbackLocale = this.i18nConfig.fallbackLanguage;
    const locales = Array.from(new Set([requestedLocale, fallbackLocale]));

    const translations =
      await this.optionsRepository.findTranslationsByValueIds(
        values.map((v) => v.id),
        locales,
      );
    const byValue = new Map<
      string,
      Map<string, ProductOptionValueTranslationEntity>
    >();
    for (const t of translations) {
      if (!byValue.has(t.valueId)) byValue.set(t.valueId, new Map());
      byValue.get(t.valueId)!.set(t.locale, t);
    }

    return values.map((v) => {
      const localized = this.resolveValueContent(
        v,
        byValue.get(v.id) ??
          new Map<string, ProductOptionValueTranslationEntity>(),
        requestedLocale,
        fallbackLocale,
      );
      return {
        id: v.id,
        value: localized.value,
        displayOrder: v.displayOrder,
        resolvedLocale: localized.resolvedLocale,
      };
    });
  }
}
