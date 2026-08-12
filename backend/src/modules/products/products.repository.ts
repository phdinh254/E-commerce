import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProductEntity } from './entities/product.entity';
import { ProductTranslationEntity } from './entities/product-translation.entity';
import { ProductSortField } from './dto/query-product.dto';
import { escapeLikePattern } from '../../common/utils/like-pattern.util';

/** One `translations` payload item after DTO validation, before the
 * repository decides whether it's a create-or-update per locale. Mirrors
 * CategoryTranslationUpsertInput. */
export interface ProductTranslationUpsertInput {
  locale: string;
  name?: string;
  shortDescription?: string | null;
  description?: string | null;
}

export interface ProductListFilters {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
  activeOnly: boolean;
  sortBy?: ProductSortField;
  sortOrder: 'ASC' | 'DESC';
  minPrice?: number;
  maxPrice?: number;
}

/**
 * Ch20-B205 decision: matches Ch20-B204's Category precedent exactly —
 * `sortBy=name` sorts by the BASE `product.name` column, and `search`
 * ILIKE-matches the BASE `product.name`/`product.short_description`
 * columns (sku search was already locale-independent and unaffected).
 * NOT sorting/searching against the localized (per-locale requested)
 * content. Rationale, identical to CategoriesRepository's: avoids a
 * join/CASE against product_translations on every paginated list/search
 * call, for a field whose value only rarely diverges from the base column
 * (base column == vi content by this module's write policy — see
 * ProductsService.saveWithTranslationsOrThrow). Only the *response* fields
 * (name/shortDescription/description) are localized after the query runs;
 * which rows match/how they're ordered is unchanged from pre-i18n
 * behavior. Covered by test/products-i18n.e2e-spec.ts's search/sort
 * assertions, which assert base-column matching/ordering regardless of
 * Accept-Language.
 */
const SORT_COLUMN_MAP: Partial<Record<ProductSortField, string>> = {
  name: 'product.name',
  price: 'product.price',
  createdAt: 'product.created_at',
};

@Injectable()
export class ProductsRepository {
  constructor(
    @InjectRepository(ProductEntity)
    private readonly repository: Repository<ProductEntity>,
    @InjectRepository(ProductTranslationEntity)
    private readonly translationRepository: Repository<ProductTranslationEntity>,
  ) {}

  create(data: Partial<ProductEntity>): ProductEntity {
    return this.repository.create(data);
  }

  save(product: ProductEntity): Promise<ProductEntity> {
    return this.repository.save(product);
  }

  findById(id: string): Promise<ProductEntity | null> {
    return this.repository.findOne({ where: { id } });
  }

  findBySlug(slug: string): Promise<ProductEntity | null> {
    return this.repository.findOne({ where: { slug } });
  }

  countByCategoryId(categoryId: string): Promise<number> {
    return this.repository.count({ where: { categoryId } });
  }

  async findMany(
    filters: ProductListFilters,
  ): Promise<[ProductEntity[], number]> {
    const qb = this.repository.createQueryBuilder('product');

    if (filters.activeOnly) {
      qb.andWhere('product.is_active = :isActive', { isActive: true });
    }
    if (filters.categoryId) {
      qb.andWhere('product.category_id = :categoryId', {
        categoryId: filters.categoryId,
      });
    }
    if (filters.minPrice !== undefined) {
      qb.andWhere('product.price >= :minPrice', { minPrice: filters.minPrice });
    }
    if (filters.maxPrice !== undefined) {
      qb.andWhere('product.price <= :maxPrice', { maxPrice: filters.maxPrice });
    }

    let effectiveSortBy = filters.sortBy;
    if (filters.search) {
      const escaped = escapeLikePattern(filters.search);
      qb.andWhere(
        "(product.name ILIKE :contains ESCAPE '\\' OR product.sku ILIKE :contains ESCAPE '\\' OR product.short_description ILIKE :contains ESCAPE '\\')",
        { contains: `%${escaped}%` },
      );

      if (!filters.sortBy) {
        effectiveSortBy = 'relevance';
      }

      if (effectiveSortBy === 'relevance') {
        qb.addSelect(
          `CASE
            WHEN upper(product.sku) = upper(:exactTerm) THEN 0
            WHEN product.name ILIKE :exactPattern ESCAPE '\\' THEN 1
            WHEN product.name ILIKE :prefixPattern ESCAPE '\\' THEN 2
            ELSE 3
          END`,
          'relevance_rank',
        );
        qb.setParameters({
          exactTerm: filters.search,
          exactPattern: escaped,
          prefixPattern: `${escaped}%`,
        });
        qb.orderBy('relevance_rank', 'ASC');
        qb.addOrderBy('product.name', 'ASC');
      }
    } else if (!effectiveSortBy || effectiveSortBy === 'relevance') {
      effectiveSortBy = 'createdAt';
    }

    const resolvedSortBy: ProductSortField = effectiveSortBy ?? 'createdAt';
    if (resolvedSortBy !== 'relevance') {
      const column = SORT_COLUMN_MAP[resolvedSortBy] ?? 'product.created_at';
      qb.addOrderBy(column, filters.sortOrder);
    }
    // Stable tie-breaker so pagination never skips/duplicates rows across
    // pages when the primary sort column has ties.
    qb.addOrderBy('product.id', 'ASC');

    qb.skip((filters.page - 1) * filters.limit).take(filters.limit);

    return qb.getManyAndCount();
  }

  async findFeatured(limit: number): Promise<ProductEntity[]> {
    return this.repository
      .createQueryBuilder('product')
      .where('product.is_active = :isActive', { isActive: true })
      .andWhere('product.is_featured = :isFeatured', { isFeatured: true })
      .orderBy('product.featured_order', 'ASC')
      .addOrderBy('product.updated_at', 'DESC')
      .addOrderBy('product.id', 'ASC')
      .take(limit)
      .getMany();
  }

  /** Distinct product names whose name starts with `prefix` (prefix match only — cheap and predictable, unlike a full substring scan). */
  async findSuggestionNames(prefix: string, limit: number): Promise<string[]> {
    const escaped = escapeLikePattern(prefix);
    const rows: { name: string }[] = await this.repository
      .createQueryBuilder('product')
      .select('DISTINCT product.name', 'name')
      .where('product.is_active = :isActive', { isActive: true })
      .andWhere("product.name ILIKE :prefixPattern ESCAPE '\\'", {
        prefixPattern: `${escaped}%`,
      })
      .orderBy('product.name', 'ASC')
      .take(limit)
      .getRawMany();
    return rows.map((row) => row.name);
  }

  async softDelete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  /**
   * Ch22 — Admin dashboard aggregate counts, computed in ONE query via
   * conditional `COUNT(*) FILTER (...)` aggregation rather than four
   * separate round-trips or (far worse) loading full rows and counting in
   * application code. `createQueryBuilder` already excludes soft-deleted
   * rows by default (same as every other query in this repository), so
   * `total` here is "non-deleted products", matching the public contract.
   */
  async getAdminMetrics(): Promise<{
    totalProducts: number;
    activeProducts: number;
    inactiveProducts: number;
    featuredProducts: number;
  }> {
    const raw = await this.repository
      .createQueryBuilder('product')
      .select('COUNT(*)', 'total')
      .addSelect('COUNT(*) FILTER (WHERE product.is_active = true)', 'active')
      .addSelect(
        'COUNT(*) FILTER (WHERE product.is_active = false)',
        'inactive',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE product.is_featured = true)',
        'featured',
      )
      .getRawOne<{
        total: string;
        active: string;
        inactive: string;
        featured: string;
      }>();

    return {
      totalProducts: Number(raw?.total ?? 0),
      activeProducts: Number(raw?.active ?? 0),
      inactiveProducts: Number(raw?.inactive ?? 0),
      featuredProducts: Number(raw?.featured ?? 0),
    };
  }

  /**
   * Ch20-B205 — batch-loads translation rows for a set of products,
   * restricted to `locales` (typically [requestedLocale, fallbackLocale]).
   * One query regardless of how many product ids are passed in — mirrors
   * CategoriesRepository.findTranslationsByCategoryIds exactly. Caller
   * (ProductsService.toResponseList) must not call this per-row in a loop.
   */
  findTranslationsByProductIds(
    productIds: string[],
    locales: string[],
  ): Promise<ProductTranslationEntity[]> {
    if (productIds.length === 0 || locales.length === 0) {
      return Promise.resolve([]);
    }
    return this.translationRepository.find({
      where: { productId: In(productIds), locale: In(locales) },
    });
  }

  /** All translation rows for a single product — used by the write path to
   * decide, per requested locale, whether it's a create or a merge/update. */
  findTranslationsByProductId(
    productId: string,
  ): Promise<ProductTranslationEntity[]> {
    return this.translationRepository.find({ where: { productId } });
  }

  /**
   * Ch20-B205 — saves the Product base row and upserts (merge/patch
   * semantics — a locale not present in `translations` is left untouched)
   * its translation rows in ONE transaction: if any translation write
   * fails (e.g. the 23505 unique-violation race on (product_id, locale)),
   * the whole thing — including the base-column change — rolls back.
   * Mirrors CategoriesRepository.saveWithTranslations exactly.
   *
   * `translations[].name` MUST be present when the (productId, locale)
   * pair does not exist yet (name is NOT NULL on the table) — the caller
   * (ProductsService.assertTranslationNamesPresent) validates this ahead
   * of time; this method still guards against it defensively.
   */
  async saveWithTranslations(
    product: ProductEntity,
    translations: ProductTranslationUpsertInput[],
  ): Promise<ProductEntity> {
    return this.repository.manager.transaction(async (manager) => {
      const productRepo = manager.getRepository(ProductEntity);
      const translationRepo = manager.getRepository(ProductTranslationEntity);

      const saved = await productRepo.save(product);

      for (const item of translations) {
        const locale = item.locale.toLowerCase();
        const existing = await translationRepo.findOne({
          where: { productId: saved.id, locale },
        });

        if (existing) {
          if (item.name !== undefined) existing.name = item.name;
          if (item.shortDescription !== undefined) {
            existing.shortDescription = item.shortDescription;
          }
          if (item.description !== undefined) {
            existing.description = item.description;
          }
          await translationRepo.save(existing);
        } else {
          if (!item.name || !item.name.trim()) {
            throw new Error(
              `Cannot create product_translations row for locale "${locale}" without a name`,
            );
          }
          await translationRepo.save(
            translationRepo.create({
              productId: saved.id,
              locale,
              name: item.name,
              shortDescription: item.shortDescription ?? null,
              description: item.description ?? null,
            }),
          );
        }
      }

      return saved;
    });
  }
}
