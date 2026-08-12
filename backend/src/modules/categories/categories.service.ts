import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';
import {
  CategoriesRepository,
  CategoryTranslationUpsertInput,
} from './categories.repository';
import { CategoryEntity } from './entities/category.entity';
import { CategoryTranslationEntity } from './entities/category-translation.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { QueryCategoryDto } from './dto/query-category.dto';
import { CategoryTranslationInputDto } from './dto/category-translation-input.dto';
import {
  CategoryResponseDto,
  PaginatedCategoryResponseDto,
} from './dto/category-response.dto';
import { slugify } from '../../common/utils/slug.util';
import { I18nConfig } from '../../config/configuration';
import {
  translatableBadRequestException,
  translatableConflictException,
  translatableNotFoundException,
} from '../../common/exceptions/translatable-http-exceptions';

const POSTGRES_UNIQUE_VIOLATION = '23505';
const TRANSLATION_LOCALE_UNIQUE_CONSTRAINT =
  'UQ_category_translations_category_id_locale';

const DEFAULT_I18N_CONFIG: I18nConfig = {
  fallbackLanguage: 'vi',
  supportedLanguages: ['vi', 'en'],
};

@Injectable()
export class CategoriesService {
  /** Ch20-B204 — content-translation config (allowlist + fallback locale),
   * read once at construction time; a process restart is required to pick
   * up an I18N_SUPPORTED_LANGUAGES change, matching how the rest of this
   * config is consumed (see app.module.ts's I18nModule.forRootAsync). */
  private readonly i18nConfig: I18nConfig;

  constructor(
    private readonly categoriesRepository: CategoriesRepository,
    private readonly i18n: I18nService,
    private readonly configService: ConfigService,
  ) {
    this.i18nConfig =
      this.configService.get<I18nConfig>('i18n') ?? DEFAULT_I18N_CONFIG;
  }

  /**
   * Ch20-B200 — resolves the i18n key against the *current request's*
   * locale (via I18nContext, populated by nestjs-i18n's middleware) so the
   * exception's `message` is already correct even before it reaches
   * GlobalExceptionFilter (which independently re-resolves the same key —
   * see that file's docblock for why: it must also cover exceptions thrown
   * by services that don't inject I18nService directly).
   */
  private translate(key: string, args?: Record<string, unknown>): string {
    return this.i18n.translate(key, {
      lang: I18nContext.current()?.lang,
      args,
    });
  }

  async create(dto: CreateCategoryDto): Promise<CategoryResponseDto> {
    const name = dto.name.trim();
    const slug = dto.slug ?? slugify(name);
    this.assertNonEmptySlug(slug);

    if (dto.parentId) {
      await this.assertParentExists(dto.parentId);
    }

    this.validateTranslationsPayload(dto.translations);
    // A brand-new category has zero existing translation rows, so every
    // item in `translations` (if any) is necessarily a fresh insert -> all
    // of them require `name`.
    this.assertTranslationNamesPresent(dto.translations, new Set());

    const entity = this.categoriesRepository.create({
      name,
      slug,
      description: dto.description ?? null,
      imageUrl: dto.imageUrl ?? null,
      parentId: dto.parentId ?? null,
      displayOrder: dto.displayOrder ?? 0,
      isActive: dto.isActive ?? true,
    });

    const saved = await this.saveWithTranslationsOrThrow(
      entity,
      dto.translations,
    );
    return this.toResponseSingle(saved);
  }

  async findAllActive(
    query: QueryCategoryDto,
  ): Promise<PaginatedCategoryResponseDto> {
    const [items, total] = await this.categoriesRepository.findMany({
      page: query.page,
      limit: query.limit,
      search: query.search,
      parentId: query.parentId,
      activeOnly: true,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    return {
      items: await this.toResponseList(items),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async findActiveById(id: string): Promise<CategoryResponseDto> {
    const category = await this.categoriesRepository.findById(id);
    if (!category || !category.isActive) {
      throw this.notFound();
    }
    return this.toResponseSingle(category);
  }

  async findActiveBySlug(slug: string): Promise<CategoryResponseDto> {
    const category = await this.categoriesRepository.findBySlug(slug);
    if (!category || !category.isActive) {
      throw this.notFound();
    }
    return this.toResponseSingle(category);
  }

  /**
   * Minimal, read-only projection for other modules (e.g. Products) to
   * validate a categoryId and embed a category summary — without exposing
   * CategoriesRepository or full CategoryEntity internals across module
   * boundaries. Deliberately does not filter by isActive: a category being
   * inactive does not make it "not found" for this purpose (a product may
   * legitimately reference an inactive category); a soft-deleted category
   * does return null here, matching every other lookup in this service.
   */
  async findRef(
    id: string,
  ): Promise<{ id: string; name: string; slug: string } | null> {
    const category = await this.categoriesRepository.findById(id);
    if (!category) return null;
    return { id: category.id, name: category.name, slug: category.slug };
  }

  /**
   * Ch20-B205 — batch, locale-aware version of findRef() for Products'
   * response embed (a Product response includes `category: {id, name,
   * slug}`, and that `name` must be localized the same way a Category's own
   * `name` is). One query for the categories + one for their translations
   * regardless of how many distinct category ids are passed in — same O(1)
   * shape as toResponseList. Deliberately lives here (not duplicated via a
   * raw CategoryTranslationEntity repository injected into ProductsModule)
   * because ProductsModule already imports CategoriesModule with no reverse
   * dependency, so no circular-module risk; CategoriesRepository itself
   * stays module-private (only CategoriesService is exported).
   * `requestedLocale` must already be normalized (validated against the
   * allowlist) by the caller — this method does not re-validate it.
   */
  async findRefsForLocale(
    ids: string[],
    requestedLocale: string,
  ): Promise<Map<string, { id: string; name: string; slug: string }>> {
    const result = new Map<
      string,
      { id: string; name: string; slug: string }
    >();
    if (ids.length === 0) return result;

    const categories = await this.categoriesRepository.findByIds(ids);
    const fallbackLocale = this.i18nConfig.fallbackLanguage;
    const locales = Array.from(new Set([requestedLocale, fallbackLocale]));
    const translations =
      await this.categoriesRepository.findTranslationsByCategoryIds(
        categories.map((c) => c.id),
        locales,
      );

    const byCategoryId = new Map<
      string,
      Map<string, CategoryTranslationEntity>
    >();
    for (const t of translations) {
      if (!byCategoryId.has(t.categoryId)) {
        byCategoryId.set(t.categoryId, new Map());
      }
      byCategoryId.get(t.categoryId)!.set(t.locale, t);
    }

    for (const category of categories) {
      const localized = this.resolveLocalizedFields(
        category,
        byCategoryId.get(category.id) ??
          new Map<string, CategoryTranslationEntity>(),
        requestedLocale,
        fallbackLocale,
      );
      result.set(category.id, {
        id: category.id,
        name: localized.name,
        slug: category.slug,
      });
    }

    return result;
  }

  async update(
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<CategoryResponseDto> {
    const category = await this.getExistingOrThrow(id);

    if (dto.name !== undefined) {
      category.name = dto.name.trim();
    }
    if (dto.slug !== undefined) {
      this.assertNonEmptySlug(dto.slug);
      category.slug = dto.slug;
    }
    if (dto.description !== undefined) {
      category.description = dto.description;
    }
    if (dto.imageUrl !== undefined) {
      category.imageUrl = dto.imageUrl;
    }
    if (dto.displayOrder !== undefined) {
      category.displayOrder = dto.displayOrder;
    }
    if (dto.isActive !== undefined) {
      category.isActive = dto.isActive;
    }
    if (dto.parentId !== undefined) {
      await this.assertValidNewParent(id, dto.parentId);
      category.parentId = dto.parentId;
    }

    this.validateTranslationsPayload(dto.translations);
    if (dto.translations && dto.translations.length > 0) {
      // PATCH/merge semantics (Ch20-B204): a locale not mentioned in the
      // payload is left untouched. Need to know which of the payload's
      // locales already have a row, to require `name` only for the ones
      // that would be a fresh insert.
      const existing =
        await this.categoriesRepository.findTranslationsByCategoryId(id);
      const existingLocales = new Set(existing.map((t) => t.locale));
      this.assertTranslationNamesPresent(dto.translations, existingLocales);
    }

    const saved = await this.saveWithTranslationsOrThrow(
      category,
      dto.translations,
    );
    return this.toResponseSingle(saved);
  }

  async remove(id: string): Promise<void> {
    await this.getExistingOrThrow(id);

    const childrenCount = await this.categoriesRepository.countChildren(id);
    if (childrenCount > 0) {
      throw translatableConflictException(
        'CATEGORY_HAS_CHILDREN',
        'categories.errors.has_children',
        this.translate('categories.errors.has_children'),
      );
    }

    await this.categoriesRepository.softDelete(id);
  }

  private async getExistingOrThrow(id: string): Promise<CategoryEntity> {
    const category = await this.categoriesRepository.findById(id);
    if (!category) {
      throw this.notFound();
    }
    return category;
  }

  private notFound() {
    return translatableNotFoundException(
      'CATEGORY_NOT_FOUND',
      'categories.errors.not_found',
      this.translate('categories.errors.not_found'),
    );
  }

  private assertNonEmptySlug(slug: string): void {
    if (!slug) {
      throw translatableBadRequestException(
        'INVALID_SLUG',
        'categories.errors.invalid_slug',
        this.translate('categories.errors.invalid_slug'),
      );
    }
  }

  private async assertParentExists(parentId: string): Promise<void> {
    const parent = await this.categoriesRepository.findById(parentId);
    if (!parent) {
      throw translatableBadRequestException(
        'PARENT_CATEGORY_NOT_FOUND',
        'categories.errors.parent_not_found',
        this.translate('categories.errors.parent_not_found'),
      );
    }
  }

  private async assertValidNewParent(
    categoryId: string,
    newParentId: string | null,
  ): Promise<void> {
    if (newParentId === null) {
      return;
    }
    if (newParentId === categoryId) {
      throw translatableBadRequestException(
        'CATEGORY_SELF_PARENT',
        'categories.errors.self_parent',
        this.translate('categories.errors.self_parent'),
      );
    }
    await this.assertParentExists(newParentId);

    const ancestorChain =
      await this.categoriesRepository.findParentChain(newParentId);
    if (ancestorChain.includes(categoryId)) {
      throw translatableBadRequestException(
        'CATEGORY_PARENT_CYCLE',
        'categories.errors.parent_cycle',
        this.translate('categories.errors.parent_cycle'),
      );
    }
  }

  /**
   * Ch20-B204 — validates the client-supplied `translations` array
   * (locale allowlist + no repeated locale within the same payload).
   * Both checks map to a 409 CONFLICT / 400 BAD_REQUEST respectively (see
   * inline comments) using the pre-placed generic
   * `validation.unsupported_locale` / `validation.duplicate_locale` i18n
   * keys. Kept as a manual service-level check rather than a class-validator
   * decorator because `locale` support depends on runtime config
   * (I18N_SUPPORTED_LANGUAGES) and duplicate detection is cross-item — see
   * CategoryTranslationInputDto's docblock.
   */
  private validateTranslationsPayload(
    translations: CategoryTranslationInputDto[] | undefined,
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
        // Chosen as 409 (not 400) so it maps to the SAME status/code as the
        // DB-level race-condition duplicate caught in
        // saveWithTranslationsOrThrow — one stable contract for "this
        // locale is duplicated" regardless of whether it was caught in the
        // payload or under a concurrent-write race.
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
   * `name` is NOT NULL on category_translations, so it's required whenever
   * an item in `translations` would create a brand-new (categoryId, locale)
   * row. `existingLocales` is the set of locales that already have a row
   * for this category (empty for `create`, since every row is new there).
   */
  private assertTranslationNamesPresent(
    translations: CategoryTranslationInputDto[] | undefined,
    existingLocales: Set<string>,
  ): void {
    if (!translations) return;
    for (const item of translations) {
      const locale = item.locale.toLowerCase();
      const isNewRow = !existingLocales.has(locale);
      const hasName = item.name !== undefined && item.name.trim() !== '';
      if (isNewRow && !hasName) {
        throw translatableBadRequestException(
          'TRANSLATION_NAME_REQUIRED',
          'categories.errors.translation_name_required',
          this.translate('categories.errors.translation_name_required'),
          { locale },
        );
      }
    }
  }

  private async saveWithTranslationsOrThrow(
    entity: CategoryEntity,
    translations: CategoryTranslationInputDto[] | undefined,
  ): Promise<CategoryEntity> {
    const upserts: CategoryTranslationUpsertInput[] = (translations ?? []).map(
      (t) => ({
        locale: t.locale.toLowerCase(),
        name: t.name,
        description: t.description,
      }),
    );

    try {
      return await this.categoriesRepository.saveWithTranslations(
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
          'CATEGORY_SLUG_ALREADY_EXISTS',
          'categories.errors.slug_already_exists',
          this.translate('categories.errors.slug_already_exists'),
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
   * Ch20-B204 — read-path fallback algorithm (applied identically by list,
   * detail-by-id, detail-by-slug, and single-item after create/update):
   *   1. translation row for the REQUESTED locale, if it exists and its
   *      `name` is non-blank -> use it.
   *   2. else translation row for the FALLBACK locale (I18nConfig.
   *      fallbackLanguage), if it exists and non-blank -> use it.
   *   3. else the base CategoryEntity name/description columns (legacy
   *      rows that predate translations, or the ultimate safety net).
   * One atomic choice per row: name+description always come from the same
   * source, never mixed across locales/rows.
   *
   * `resolvedLocale` reflects which source won: the requested locale, the
   * fallback locale, or (for the base-column case) the fallback locale too
   * — by this module's write-path policy the base column IS the
   * fallback(`vi`)-locale content (see saveWithTranslationsOrThrow /
   * the class-level docblock in create()/update() for the write side of
   * this same policy), so treating "no translation row" as "fallback
   * locale, sourced from the base column" is consistent, not a third case.
   */
  private resolveLocalizedFields(
    category: CategoryEntity,
    translationsByLocale: Map<string, CategoryTranslationEntity>,
    requestedLocale: string,
    fallbackLocale: string,
  ): { name: string; description: string | null; resolvedLocale: string } {
    const requested = translationsByLocale.get(requestedLocale);
    if (requested && requested.name.trim() !== '') {
      return {
        name: requested.name,
        description: requested.description,
        resolvedLocale: requestedLocale,
      };
    }

    const fallback = translationsByLocale.get(fallbackLocale);
    if (fallback && fallback.name.trim() !== '') {
      return {
        name: fallback.name,
        description: fallback.description,
        resolvedLocale: fallbackLocale,
      };
    }

    return {
      name: category.name,
      description: category.description,
      resolvedLocale: fallbackLocale,
    };
  }

  /**
   * Normalizes the current request's raw locale string (from I18nContext,
   * itself resolved by nestjs-i18n's `?lang=` / Accept-Language resolvers)
   * against the configured content-locale allowlist. Never trusts the raw
   * string beyond using it as a lookup key: an unsupported/garbage locale
   * (or none at all) always falls back to `I18nConfig.fallbackLanguage`.
   * Also tries the bare language part of a region-qualified tag (e.g.
   * `en-US` -> `en`) before giving up, mirroring nestjs-i18n's own
   * resolution behavior for the UI-string layer.
   */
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
   * Batch-localizes a list of categories in O(1) queries regardless of N:
   * one `findTranslationsByCategoryIds` call (categoryId IN (...) AND
   * locale IN (requested, fallback)) instead of a per-row lookup. Used by
   * both `findAllActive` (N=page size) and single-item reads (N=1, via
   * `toResponseSingle`) so every read path shares the same fallback logic.
   */
  private async toResponseList(
    categories: CategoryEntity[],
  ): Promise<CategoryResponseDto[]> {
    if (categories.length === 0) return [];

    const requestedLocale = this.normalizeLocale(I18nContext.current()?.lang);
    const fallbackLocale = this.i18nConfig.fallbackLanguage;
    const locales = Array.from(new Set([requestedLocale, fallbackLocale]));
    const ids = categories.map((c) => c.id);

    const translations =
      await this.categoriesRepository.findTranslationsByCategoryIds(
        ids,
        locales,
      );

    const byCategoryId = new Map<
      string,
      Map<string, CategoryTranslationEntity>
    >();
    for (const t of translations) {
      if (!byCategoryId.has(t.categoryId)) {
        byCategoryId.set(t.categoryId, new Map());
      }
      byCategoryId.get(t.categoryId)!.set(t.locale, t);
    }

    return categories.map((category) => {
      const localized = this.resolveLocalizedFields(
        category,
        byCategoryId.get(category.id) ??
          new Map<string, CategoryTranslationEntity>(),
        requestedLocale,
        fallbackLocale,
      );
      return {
        id: category.id,
        parentId: category.parentId,
        name: localized.name,
        slug: category.slug,
        description: localized.description,
        imageUrl: category.imageUrl,
        displayOrder: category.displayOrder,
        isActive: category.isActive,
        createdAt: category.createdAt,
        updatedAt: category.updatedAt,
        resolvedLocale: localized.resolvedLocale,
      };
    });
  }

  private async toResponseSingle(
    category: CategoryEntity,
  ): Promise<CategoryResponseDto> {
    const [response] = await this.toResponseList([category]);
    return response;
  }
}
