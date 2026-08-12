import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';
import {
  ProductsRepository,
  ProductTranslationUpsertInput,
} from './products.repository';
import { ProductEntity } from './entities/product.entity';
import { ProductTranslationEntity } from './entities/product-translation.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { SuggestionQueryDto } from './dto/suggestion-query.dto';
import { FeaturedQueryDto } from './dto/featured-query.dto';
import { ProductTranslationInputDto } from './dto/product-translation-input.dto';
import {
  AdminDashboardMetricsDto,
  FeaturedProductResponseDto,
  PaginatedProductResponseDto,
  ProductResponseDto,
} from './dto/product-response.dto';
import { slugify } from '../../common/utils/slug.util';
import { CategoriesService } from '../categories/categories.service';
import { ProductsCacheService } from './cache/products-cache.service';
import { I18nConfig } from '../../config/configuration';
import {
  translatableBadRequestException,
  translatableConflictException,
  translatableNotFoundException,
} from '../../common/exceptions/translatable-http-exceptions';

const POSTGRES_UNIQUE_VIOLATION = '23505';
const TRANSLATION_LOCALE_UNIQUE_CONSTRAINT =
  'UQ_product_translations_product_id_locale';

const DEFAULT_I18N_CONFIG: I18nConfig = {
  fallbackLanguage: 'vi',
  supportedLanguages: ['vi', 'en'],
};

/** Fields that, if changed, could change what a cached featured-list entry
 * displays — used to decide whether an update needs to bump the featured
 * cache generation for an already-featured product. */
const FEATURED_DISPLAY_FIELDS = [
  'name',
  'slug',
  'price',
  'thumbnailUrl',
  'shortDescription',
] as const;

@Injectable()
export class ProductsService {
  /** Ch20-B205 — content-translation config (allowlist + fallback locale),
   * read once at construction time, mirroring CategoriesService exactly. */
  private readonly i18nConfig: I18nConfig;

  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly categoriesService: CategoriesService,
    private readonly productsCacheService: ProductsCacheService,
    private readonly i18n: I18nService,
    private readonly configService: ConfigService,
  ) {
    this.i18nConfig =
      this.configService.get<I18nConfig>('i18n') ?? DEFAULT_I18N_CONFIG;
  }

  /** See CategoriesService.translate() for why this resolves eagerly here
   * instead of relying solely on GlobalExceptionFilter. */
  private translate(key: string, args?: Record<string, unknown>): string {
    return this.i18n.translate(key, {
      lang: I18nContext.current()?.lang,
      args,
    });
  }

  async create(dto: CreateProductDto): Promise<ProductResponseDto> {
    const name = dto.name.trim();
    const slug = dto.slug ?? slugify(name);
    this.assertNonEmptySlug(slug);

    const category = await this.categoriesService.findRef(dto.categoryId);
    if (!category) {
      throw translatableBadRequestException(
        'CATEGORY_NOT_FOUND',
        'products.errors.category_not_found',
        this.translate('products.errors.category_not_found'),
      );
    }

    this.validateTranslationsPayload(dto.translations);
    // A brand-new product has zero existing translation rows, so every
    // item in `translations` (if any) is necessarily a fresh insert -> all
    // of them require `name`.
    this.assertTranslationNamesPresent(dto.translations, new Set());

    const entity = this.productsRepository.create({
      categoryId: dto.categoryId,
      name,
      slug,
      sku: dto.sku,
      shortDescription: dto.shortDescription ?? null,
      description: dto.description ?? null,
      price: dto.price,
      thumbnailUrl: dto.thumbnailUrl ?? null,
      isActive: dto.isActive ?? true,
      isFeatured: dto.isFeatured ?? false,
      featuredOrder: dto.featuredOrder ?? 0,
    });

    const saved = await this.saveWithTranslationsOrThrow(
      entity,
      dto.translations,
    );

    // Invalidation runs only after the write has committed — never before,
    // so a rolled-back/failed write can never invalidate a cache that still
    // correctly reflects the (unchanged) database.
    await this.productsCacheService.invalidateSearch();
    if (saved.isFeatured) {
      await this.productsCacheService.invalidateFeatured();
    }

    return this.toResponseSingle(saved);
  }

  async findAllActive(
    query: QueryProductDto,
  ): Promise<PaginatedProductResponseDto> {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw translatableBadRequestException(
        'INVALID_PRICE_RANGE',
        'products.errors.invalid_price_range',
        this.translate('products.errors.invalid_price_range'),
      );
    }

    const requestedLocale = this.normalizeLocale(I18nContext.current()?.lang);
    const cacheKey = await this.productsCacheService.buildSearchKey({
      search: query.search,
      page: query.page,
      limit: query.limit,
      categoryId: query.categoryId,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      locale: requestedLocale,
    });
    const cached = await this.productsCacheService.getSearch(cacheKey);
    if (cached) {
      return cached;
    }

    const [items, total] = await this.productsRepository.findMany({
      page: query.page,
      limit: query.limit,
      search: query.search,
      categoryId: query.categoryId,
      activeOnly: true,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
    });

    const responses = await this.toResponseList(items);
    const result: PaginatedProductResponseDto = {
      items: responses,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };

    await this.productsCacheService.setSearch(cacheKey, result);
    return result;
  }

  /**
   * Ch22 — Admin list: same query shape/pagination/sort/search as
   * `findAllActive`, but does NOT filter `isActive` (an Admin needs to see
   * both active and inactive products, e.g. to reactivate one). Reuses
   * `ProductsRepository.findMany` with `activeOnly: false` rather than a
   * second query method. Deliberately bypasses the public search cache
   * (`ProductsCacheService`) — that cache is keyed/sized for the public,
   * active-only result set and an Admin's inactive-inclusive view is a
   * different, low-traffic query shape not worth adding cache complexity for.
   */
  async findAllAdmin(
    query: QueryProductDto,
  ): Promise<PaginatedProductResponseDto> {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw translatableBadRequestException(
        'INVALID_PRICE_RANGE',
        'products.errors.invalid_price_range',
        this.translate('products.errors.invalid_price_range'),
      );
    }

    const [items, total] = await this.productsRepository.findMany({
      page: query.page,
      limit: query.limit,
      search: query.search,
      categoryId: query.categoryId,
      activeOnly: false,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
    });

    const responses = await this.toResponseList(items);
    return {
      items: responses,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  /**
   * Ch22 — Admin detail: same as `findActiveById` but does not filter
   * `isActive` (Admin can view/edit an inactive product to reactivate it).
   * Still 404s on a soft-deleted or genuinely-missing ID, via
   * `ProductsRepository.findById`, which already excludes soft-deleted rows.
   */
  async findAdminById(id: string): Promise<ProductResponseDto> {
    const product = await this.productsRepository.findById(id);
    if (!product) {
      throw this.notFound();
    }
    return this.toResponseSingle(product);
  }

  /**
   * Ch22 — Admin dashboard metrics (Product-scoped only, per spec). One
   * efficient COUNT-aggregation query via the repository — never loads full
   * product rows into memory to count client-side.
   */
  async getAdminMetrics(): Promise<AdminDashboardMetricsDto> {
    return this.productsRepository.getAdminMetrics();
  }

  async findActiveById(id: string): Promise<ProductResponseDto> {
    const product = await this.productsRepository.findById(id);
    if (!product || !product.isActive) {
      throw this.notFound();
    }
    return this.toResponseSingle(product);
  }

  async findActiveBySlug(slug: string): Promise<ProductResponseDto> {
    const product = await this.productsRepository.findBySlug(slug);
    if (!product || !product.isActive) {
      throw this.notFound();
    }
    return this.toResponseSingle(product);
  }

  async suggest(query: SuggestionQueryDto): Promise<string[]> {
    const names = await this.productsRepository.findSuggestionNames(
      query.q,
      query.limit,
    );
    return [...new Set(names)];
  }

  async findFeatured(
    query: FeaturedQueryDto,
  ): Promise<FeaturedProductResponseDto[]> {
    const requestedLocale = this.normalizeLocale(I18nContext.current()?.lang);
    const cacheKey = await this.productsCacheService.buildFeaturedKey(
      query.limit,
      requestedLocale,
    );
    const cached = await this.productsCacheService.getFeatured(cacheKey);
    if (cached) {
      return cached;
    }

    const items = await this.productsRepository.findFeatured(query.limit);
    const responses = await this.toResponseList(items);
    const result = responses.map((item) => ({
      id: item.id,
      name: item.name,
      slug: item.slug,
      price: item.price,
      thumbnailUrl: item.thumbnailUrl,
      shortDescription: item.shortDescription,
      category: item.category,
      resolvedLocale: item.resolvedLocale,
    }));

    await this.productsCacheService.setFeatured(cacheKey, result);
    return result;
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductResponseDto> {
    const product = await this.getExistingOrThrow(id);
    const wasFeatured = product.isFeatured;

    if (dto.name !== undefined) {
      product.name = dto.name.trim();
    }
    if (dto.slug !== undefined) {
      this.assertNonEmptySlug(dto.slug);
      product.slug = dto.slug;
    }
    if (dto.sku !== undefined) {
      product.sku = dto.sku;
    }
    if (dto.shortDescription !== undefined) {
      product.shortDescription = dto.shortDescription;
    }
    if (dto.description !== undefined) {
      product.description = dto.description;
    }
    if (dto.price !== undefined) {
      product.price = dto.price;
    }
    if (dto.thumbnailUrl !== undefined) {
      product.thumbnailUrl = dto.thumbnailUrl;
    }
    if (dto.isActive !== undefined) {
      product.isActive = dto.isActive;
    }
    if (dto.isFeatured !== undefined) {
      product.isFeatured = dto.isFeatured;
    }
    if (dto.featuredOrder !== undefined) {
      product.featuredOrder = dto.featuredOrder;
    }
    if (dto.categoryId !== undefined) {
      const category = await this.categoriesService.findRef(dto.categoryId);
      if (!category) {
        throw translatableBadRequestException(
          'CATEGORY_NOT_FOUND',
          'products.errors.category_not_found',
          this.translate('products.errors.category_not_found'),
        );
      }
      product.categoryId = dto.categoryId;
    }

    this.validateTranslationsPayload(dto.translations);
    if (dto.translations && dto.translations.length > 0) {
      // PATCH/merge semantics: a locale not mentioned in the payload is
      // left untouched. Need to know which of the payload's locales
      // already have a row, to require `name` only for the ones that
      // would be a fresh insert.
      const existing =
        await this.productsRepository.findTranslationsByProductId(id);
      const existingLocales = new Set(existing.map((t) => t.locale));
      this.assertTranslationNamesPresent(dto.translations, existingLocales);
    }

    const saved = await this.saveWithTranslationsOrThrow(
      product,
      dto.translations,
    );

    // Runs only after the write has committed (see create()).
    await this.productsCacheService.invalidateSearch();
    const featuredDisplayChanged =
      FEATURED_DISPLAY_FIELDS.some((field) => dto[field] !== undefined) ||
      (dto.translations !== undefined && dto.translations.length > 0);
    if (
      wasFeatured !== saved.isFeatured ||
      (saved.isFeatured && featuredDisplayChanged)
    ) {
      await this.productsCacheService.invalidateFeatured();
    }

    return this.toResponseSingle(saved);
  }

  async remove(id: string): Promise<void> {
    const product = await this.getExistingOrThrow(id);
    await this.productsRepository.softDelete(id);

    // Runs only after the write has committed (see create()).
    await this.productsCacheService.invalidateSearch();
    if (product.isFeatured) {
      await this.productsCacheService.invalidateFeatured();
    }
  }

  /**
   * For same-module sub-resources (options/variants/attributes — Chapter
   * 10): the product must exist and not be soft-deleted, but may be
   * inactive (an admin configures variants before flipping a product
   * live). Returns the raw entity — acceptable for same-module reuse,
   * unlike CategoriesService.findRef()'s projection, which crosses a
   * module boundary.
   */
  async getManageableOrThrow(id: string): Promise<ProductEntity> {
    return this.getExistingOrThrow(id);
  }

  /** For public sub-resource reads: the product must be active and not deleted. */
  async getPublicOrThrow(id: string): Promise<ProductEntity> {
    const product = await this.productsRepository.findById(id);
    if (!product || !product.isActive) {
      throw this.notFound();
    }
    return product;
  }

  private async getExistingOrThrow(id: string): Promise<ProductEntity> {
    const product = await this.productsRepository.findById(id);
    if (!product) {
      throw this.notFound();
    }
    return product;
  }

  private notFound(): NotFoundException {
    return translatableNotFoundException(
      'PRODUCT_NOT_FOUND',
      'products.errors.not_found',
      this.translate('products.errors.not_found'),
    );
  }

  private assertNonEmptySlug(slug: string): void {
    if (!slug) {
      throw translatableBadRequestException(
        'INVALID_SLUG',
        'products.errors.invalid_slug',
        this.translate('products.errors.invalid_slug'),
      );
    }
  }

  /**
   * Ch20-B205 — validates the client-supplied `translations` array (locale
   * allowlist + no repeated locale within the same payload). Mirrors
   * CategoriesService.validateTranslationsPayload exactly, reusing the same
   * generic `validation.unsupported_locale` / `validation.duplicate_locale`
   * i18n keys (no Product-specific copy needed — the message is generic).
   */
  private validateTranslationsPayload(
    translations: ProductTranslationInputDto[] | undefined,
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
        // 409 (not 400) so it maps to the SAME status/code as the DB-level
        // race-condition duplicate caught in saveWithTranslationsOrThrow.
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
   * `name` is NOT NULL on product_translations, so it's required whenever
   * an item in `translations` would create a brand-new (productId, locale)
   * row. `existingLocales` is the set of locales that already have a row
   * for this product (empty for `create`, since every row is new there).
   */
  private assertTranslationNamesPresent(
    translations: ProductTranslationInputDto[] | undefined,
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
          'products.errors.translation_name_required',
          this.translate('products.errors.translation_name_required'),
          { locale },
        );
      }
    }
  }

  private async saveWithTranslationsOrThrow(
    entity: ProductEntity,
    translations: ProductTranslationInputDto[] | undefined,
  ): Promise<ProductEntity> {
    const upserts: ProductTranslationUpsertInput[] = (translations ?? []).map(
      (t) => ({
        locale: t.locale.toLowerCase(),
        name: t.name,
        shortDescription: t.shortDescription,
        description: t.description,
      }),
    );

    try {
      return await this.productsRepository.saveWithTranslations(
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
          'PRODUCT_SLUG_OR_SKU_ALREADY_EXISTS',
          'products.errors.slug_or_sku_already_exists',
          this.translate('products.errors.slug_or_sku_already_exists'),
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
   * Ch20-B205 read-path fallback algorithm — identical shape to
   * CategoriesService.resolveLocalizedFields, extended to Product's three
   * localized fields (name/shortDescription/description), always resolved
   * atomically from the same source row:
   *   1. translation row for the REQUESTED locale, if it exists and its
   *      `name` is non-blank -> use it.
   *   2. else translation row for the FALLBACK locale, if it exists and
   *      non-blank -> use it.
   *   3. else the base ProductEntity columns (legacy rows that predate
   *      translations, or the ultimate safety net) — treated as fallback-
   *      locale content, per this module's write policy (see
   *      saveWithTranslationsOrThrow / create()/update() docblocks).
   */
  private resolveLocalizedFields(
    product: ProductEntity,
    translationsByLocale: Map<string, ProductTranslationEntity>,
    requestedLocale: string,
    fallbackLocale: string,
  ): {
    name: string;
    shortDescription: string | null;
    description: string | null;
    resolvedLocale: string;
  } {
    const requested = translationsByLocale.get(requestedLocale);
    if (requested && requested.name.trim() !== '') {
      return {
        name: requested.name,
        shortDescription: requested.shortDescription,
        description: requested.description,
        resolvedLocale: requestedLocale,
      };
    }

    const fallback = translationsByLocale.get(fallbackLocale);
    if (fallback && fallback.name.trim() !== '') {
      return {
        name: fallback.name,
        shortDescription: fallback.shortDescription,
        description: fallback.description,
        resolvedLocale: fallbackLocale,
      };
    }

    return {
      name: product.name,
      shortDescription: product.shortDescription,
      description: product.description,
      resolvedLocale: fallbackLocale,
    };
  }

  /** Mirrors CategoriesService.normalizeLocale exactly — see that
   * method's docblock for the full rationale. */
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
   * Batch-localizes a list of products in O(1) queries regardless of N:
   * one `findTranslationsByProductIds` call for product content, plus one
   * `CategoriesService.findRefsForLocale` call for the embedded category
   * ref's name (itself O(1) internally) — never a per-row lookup loop.
   * Used by every read path (list/search, detail-by-id, detail-by-slug,
   * featured) so they all share the same fallback logic and the same
   * batching shape as CategoriesService.toResponseList.
   */
  private async toResponseList(
    products: ProductEntity[],
  ): Promise<ProductResponseDto[]> {
    if (products.length === 0) return [];

    const requestedLocale = this.normalizeLocale(I18nContext.current()?.lang);
    const fallbackLocale = this.i18nConfig.fallbackLanguage;
    const locales = Array.from(new Set([requestedLocale, fallbackLocale]));
    const ids = products.map((p) => p.id);
    const uniqueCategoryIds = [...new Set(products.map((p) => p.categoryId))];

    const [translations, categoryMap] = await Promise.all([
      this.productsRepository.findTranslationsByProductIds(ids, locales),
      this.categoriesService.findRefsForLocale(
        uniqueCategoryIds,
        requestedLocale,
      ),
    ]);

    const byProductId = new Map<
      string,
      Map<string, ProductTranslationEntity>
    >();
    for (const t of translations) {
      if (!byProductId.has(t.productId)) {
        byProductId.set(t.productId, new Map());
      }
      byProductId.get(t.productId)!.set(t.locale, t);
    }

    return products.map((product) => {
      const localized = this.resolveLocalizedFields(
        product,
        byProductId.get(product.id) ??
          new Map<string, ProductTranslationEntity>(),
        requestedLocale,
        fallbackLocale,
      );
      return {
        id: product.id,
        name: localized.name,
        slug: product.slug,
        sku: product.sku,
        shortDescription: localized.shortDescription,
        description: localized.description,
        price: product.price,
        thumbnailUrl: product.thumbnailUrl,
        isActive: product.isActive,
        isFeatured: product.isFeatured,
        featuredOrder: product.featuredOrder,
        category: categoryMap.get(product.categoryId) ?? null,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
        resolvedLocale: localized.resolvedLocale,
      };
    });
  }

  private async toResponseSingle(
    product: ProductEntity,
  ): Promise<ProductResponseDto> {
    const [response] = await this.toResponseList([product]);
    return response;
  }
}
