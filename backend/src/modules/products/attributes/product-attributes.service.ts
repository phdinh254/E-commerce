import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';
import {
  ProductAttributesRepository,
  ProductAttributeTranslationUpsertInput,
} from './product-attributes.repository';
import { CreateProductAttributeDto } from './dto/create-product-attribute.dto';
import { UpdateProductAttributeDto } from './dto/update-product-attribute.dto';
import { ProductAttributeTranslationInputDto } from './dto/product-attribute-translation-input.dto';
import { ProductAttributeResponseDto } from './dto/product-attribute-response.dto';
import { ProductAttributeEntity } from './entities/product-attribute.entity';
import { ProductAttributeTranslationEntity } from './entities/product-attribute-translation.entity';
import { normalizeLabel } from '../../../common/utils/normalize-label.util';
import { ProductsService } from '../products.service';
import { I18nConfig } from '../../../config/configuration';
import {
  translatableBadRequestException,
  translatableConflictException,
  translatableNotFoundException,
} from '../../../common/exceptions/translatable-http-exceptions';

const POSTGRES_UNIQUE_VIOLATION = '23505';
const TRANSLATION_LOCALE_UNIQUE_CONSTRAINT =
  'UQ_product_attribute_translations_attribute_id_locale';

const DEFAULT_I18N_CONFIG: I18nConfig = {
  fallbackLanguage: 'vi',
  supportedLanguages: ['vi', 'en'],
};

@Injectable()
export class ProductAttributesService {
  /** Ch20-B206 — content-translation config, mirrors CategoriesService. */
  private readonly i18nConfig: I18nConfig;

  constructor(
    private readonly attributesRepository: ProductAttributesRepository,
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

  async create(
    productId: string,
    dto: CreateProductAttributeDto,
  ): Promise<ProductAttributeResponseDto> {
    await this.productsService.getManageableOrThrow(productId);

    const name = dto.name.trim();
    const entity = this.attributesRepository.create({
      productId,
      name,
      normalizedName: normalizeLabel(name),
      value: dto.value.trim(),
      unit: dto.unit ?? null,
      displayOrder: dto.displayOrder ?? 0,
      isVisible: dto.isVisible ?? true,
    });

    this.validateTranslationsPayload(dto.translations);
    // A brand-new attribute has zero existing translation rows, so every
    // item in `translations` (if any) is necessarily a fresh insert -> all
    // require both name and value.
    this.assertTranslationFieldsPresent(dto.translations, new Set());

    const saved = await this.saveWithTranslationsOrThrow(
      entity,
      dto.translations,
    );
    return this.toResponseSingle(saved);
  }

  async list(
    productId: string,
    visibleOnly: boolean,
  ): Promise<ProductAttributeResponseDto[]> {
    const attributes = await this.attributesRepository.findByProductId(
      productId,
      visibleOnly,
    );
    return this.toResponseList(attributes);
  }

  async listPublic(productId: string): Promise<ProductAttributeResponseDto[]> {
    await this.productsService.getPublicOrThrow(productId);
    return this.list(productId, true);
  }

  async listForAdmin(
    productId: string,
  ): Promise<ProductAttributeResponseDto[]> {
    await this.productsService.getManageableOrThrow(productId);
    return this.list(productId, false);
  }

  async update(
    productId: string,
    attributeId: string,
    dto: UpdateProductAttributeDto,
  ): Promise<ProductAttributeResponseDto> {
    await this.productsService.getManageableOrThrow(productId);
    const attribute = await this.getOwnedOrThrow(productId, attributeId);

    if (
      dto.name === undefined &&
      dto.value === undefined &&
      dto.unit === undefined &&
      dto.displayOrder === undefined &&
      dto.isVisible === undefined &&
      (dto.translations === undefined || dto.translations.length === 0)
    ) {
      throw new BadRequestException({
        code: 'EMPTY_ATTRIBUTE_UPDATE',
        message: 'Phải cung cấp ít nhất một trường để cập nhật',
      });
    }

    if (dto.name !== undefined) {
      attribute.name = dto.name.trim();
      attribute.normalizedName = normalizeLabel(dto.name);
    }
    if (dto.value !== undefined) {
      attribute.value = dto.value.trim();
    }
    if (dto.unit !== undefined) {
      attribute.unit = dto.unit;
    }
    if (dto.displayOrder !== undefined) {
      attribute.displayOrder = dto.displayOrder;
    }
    if (dto.isVisible !== undefined) {
      attribute.isVisible = dto.isVisible;
    }

    this.validateTranslationsPayload(dto.translations);
    if (dto.translations && dto.translations.length > 0) {
      // Merge/upsert semantics: a locale not mentioned in the payload is
      // left untouched. Need to know which of the payload's locales
      // already have a row, to require name+value only for the ones that
      // would be a fresh insert.
      const existing =
        await this.attributesRepository.findTranslationsByAttributeId(
          attributeId,
        );
      const existingLocales = new Set(existing.map((t) => t.locale));
      this.assertTranslationFieldsPresent(dto.translations, existingLocales);
    }

    const saved = await this.saveWithTranslationsOrThrow(
      attribute,
      dto.translations,
    );
    return this.toResponseSingle(saved);
  }

  async remove(productId: string, attributeId: string): Promise<void> {
    await this.productsService.getManageableOrThrow(productId);
    await this.getOwnedOrThrow(productId, attributeId);
    await this.attributesRepository.softDelete(attributeId);
  }

  private async getOwnedOrThrow(
    productId: string,
    attributeId: string,
  ): Promise<ProductAttributeEntity> {
    const attribute = await this.attributesRepository.findById(attributeId);
    if (!attribute || attribute.productId !== productId) {
      throw translatableNotFoundException(
        'PRODUCT_ATTRIBUTE_NOT_FOUND',
        'products.errors.attribute_not_found',
        'Không tìm thấy thuộc tính của sản phẩm này',
      );
    }
    return attribute;
  }

  /** Mirrors CategoriesService.validateTranslationsPayload exactly. */
  private validateTranslationsPayload(
    translations: ProductAttributeTranslationInputDto[] | undefined,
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

  /**
   * Both `name` and `value` are NOT NULL on product_attribute_translations,
   * so both are required whenever an item would create a brand-new
   * (attributeId, locale) row.
   */
  private assertTranslationFieldsPresent(
    translations: ProductAttributeTranslationInputDto[] | undefined,
    existingLocales: Set<string>,
  ): void {
    if (!translations) return;
    for (const item of translations) {
      const locale = item.locale.toLowerCase();
      const isNewRow = !existingLocales.has(locale);
      const hasName = item.name !== undefined && item.name.trim() !== '';
      const hasValue = item.value !== undefined && item.value.trim() !== '';
      if (isNewRow && (!hasName || !hasValue)) {
        throw translatableBadRequestException(
          'TRANSLATION_NAME_VALUE_REQUIRED',
          'products.errors.attribute_translation_fields_required',
          this.translate(
            'products.errors.attribute_translation_fields_required',
          ),
          { locale },
        );
      }
    }
  }

  private async saveWithTranslationsOrThrow(
    entity: ProductAttributeEntity,
    translations: ProductAttributeTranslationInputDto[] | undefined,
  ): Promise<ProductAttributeEntity> {
    const upserts: ProductAttributeTranslationUpsertInput[] = (
      translations ?? []
    ).map((t) => ({
      locale: t.locale.toLowerCase(),
      name: t.name,
      value: t.value,
    }));

    try {
      return await this.attributesRepository.saveWithTranslations(
        entity,
        upserts,
      );
    } catch (error) {
      if (
        this.isUniqueViolationOn(error, TRANSLATION_LOCALE_UNIQUE_CONSTRAINT)
      ) {
        throw translatableConflictException(
          'TRANSLATION_LOCALE_DUPLICATE',
          'validation.duplicate_locale',
          this.translate('validation.duplicate_locale'),
        );
      }
      if (this.isUniqueViolation(error)) {
        throw translatableConflictException(
          'PRODUCT_ATTRIBUTE_NAME_ALREADY_EXISTS',
          'products.errors.attribute_already_exists',
          'Tên thuộc tính đã tồn tại trong sản phẩm này',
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

  /** Mirrors CategoriesService.resolveLocalizedFields for the pair
   * (name, value), both required (no nullable fields here — unlike
   * Category's optional description). */
  private resolveLocalizedFields(
    attribute: ProductAttributeEntity,
    translationsByLocale: Map<string, ProductAttributeTranslationEntity>,
    requestedLocale: string,
    fallbackLocale: string,
  ): { name: string; value: string; resolvedLocale: string } {
    const requested = translationsByLocale.get(requestedLocale);
    if (requested && requested.name.trim() !== '') {
      return {
        name: requested.name,
        value: requested.value,
        resolvedLocale: requestedLocale,
      };
    }

    const fallback = translationsByLocale.get(fallbackLocale);
    if (fallback && fallback.name.trim() !== '') {
      return {
        name: fallback.name,
        value: fallback.value,
        resolvedLocale: fallbackLocale,
      };
    }

    return {
      name: attribute.name,
      value: attribute.value,
      resolvedLocale: fallbackLocale,
    };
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
   * Batch-localizes a list of attributes in O(1) queries regardless of N:
   * one findTranslationsByAttributeIds call instead of a per-row lookup.
   * Mirrors CategoriesService.toResponseList exactly.
   */
  private async toResponseList(
    attributes: ProductAttributeEntity[],
  ): Promise<ProductAttributeResponseDto[]> {
    if (attributes.length === 0) return [];

    const requestedLocale = this.normalizeLocale(I18nContext.current()?.lang);
    const fallbackLocale = this.i18nConfig.fallbackLanguage;
    const locales = Array.from(new Set([requestedLocale, fallbackLocale]));
    const ids = attributes.map((a) => a.id);

    const translations =
      await this.attributesRepository.findTranslationsByAttributeIds(
        ids,
        locales,
      );

    const byAttributeId = new Map<
      string,
      Map<string, ProductAttributeTranslationEntity>
    >();
    for (const t of translations) {
      if (!byAttributeId.has(t.attributeId)) {
        byAttributeId.set(t.attributeId, new Map());
      }
      byAttributeId.get(t.attributeId)!.set(t.locale, t);
    }

    return attributes.map((attribute) => {
      const localized = this.resolveLocalizedFields(
        attribute,
        byAttributeId.get(attribute.id) ??
          new Map<string, ProductAttributeTranslationEntity>(),
        requestedLocale,
        fallbackLocale,
      );
      return {
        id: attribute.id,
        name: localized.name,
        value: localized.value,
        unit: attribute.unit,
        displayOrder: attribute.displayOrder,
        isVisible: attribute.isVisible,
        createdAt: attribute.createdAt,
        updatedAt: attribute.updatedAt,
        resolvedLocale: localized.resolvedLocale,
      };
    });
  }

  private async toResponseSingle(
    attribute: ProductAttributeEntity,
  ): Promise<ProductAttributeResponseDto> {
    const [response] = await this.toResponseList([attribute]);
    return response;
  }
}
