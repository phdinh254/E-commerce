import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CategoryEntity } from './entities/category.entity';
import { CategoryTranslationEntity } from './entities/category-translation.entity';
import { CategorySortField } from './dto/query-category.dto';

/** One `translations` payload item after DTO validation, before the
 * repository decides whether it's a create-or-update per locale. */
export interface CategoryTranslationUpsertInput {
  locale: string;
  name?: string;
  description?: string | null;
}

export interface CategoryListFilters {
  page: number;
  limit: number;
  search?: string;
  parentId?: string;
  activeOnly: boolean;
  sortBy: CategorySortField;
  sortOrder: 'ASC' | 'DESC';
}

/**
 * Ch20-B204 decision: `sortBy=name` sorts by the BASE `category.name`
 * column, unchanged from pre-i18n behavior — it does NOT sort by the
 * effective localized name. Rationale: sorting by resolved-per-locale name
 * would require a join/CASE against category_translations inside the
 * paginated query (extra cost on every list call) for a field whose value
 * only rarely diverges from the base column (base column == vi content by
 * this module's write policy); `search` already ILIKE-matches only the
 * base column too, for the same reason. Covered by
 * `test/categories.e2e-spec.ts`'s "sorts by name descending when
 * requested" test, which still asserts base-column ordering.
 */
const SORT_COLUMN_MAP: Record<CategorySortField, string> = {
  name: 'category.name',
  displayOrder: 'category.display_order',
  createdAt: 'category.created_at',
};

@Injectable()
export class CategoriesRepository {
  constructor(
    @InjectRepository(CategoryEntity)
    private readonly repository: Repository<CategoryEntity>,
    @InjectRepository(CategoryTranslationEntity)
    private readonly translationRepository: Repository<CategoryTranslationEntity>,
  ) {}

  create(data: Partial<CategoryEntity>): CategoryEntity {
    return this.repository.create(data);
  }

  save(category: CategoryEntity): Promise<CategoryEntity> {
    return this.repository.save(category);
  }

  /** Excludes soft-deleted rows (TypeORM default scope); does not filter by isActive. */
  findById(id: string): Promise<CategoryEntity | null> {
    return this.repository.findOne({ where: { id } });
  }

  /** Slugs are always stored already-normalized (lowercase), so exact match is sufficient. */
  findBySlug(slug: string): Promise<CategoryEntity | null> {
    return this.repository.findOne({ where: { slug } });
  }

  /**
   * Ch20-B205 — batch lookup by id, used by CategoriesService.findRefsForLocale
   * (Products' O(1) category-ref localization, one query regardless of the
   * number of distinct categories referenced by a page of products).
   * Excludes soft-deleted rows (default scope), matches findById's behavior.
   */
  findByIds(ids: string[]): Promise<CategoryEntity[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.repository.find({ where: { id: In(ids) } });
  }

  countChildren(parentId: string): Promise<number> {
    return this.repository.count({ where: { parentId } });
  }

  async findParentChain(startId: string): Promise<string[]> {
    const chain: string[] = [];
    let currentId: string | null = startId;
    const MAX_DEPTH = 100;

    for (let depth = 0; currentId && depth < MAX_DEPTH; depth += 1) {
      const current: Pick<CategoryEntity, 'id' | 'parentId'> | null =
        await this.repository.findOne({
          where: { id: currentId },
          select: ['id', 'parentId'],
        });
      if (!current) break;
      chain.push(current.id);
      currentId = current.parentId;
    }

    return chain;
  }

  async findMany(
    filters: CategoryListFilters,
  ): Promise<[CategoryEntity[], number]> {
    const qb = this.repository.createQueryBuilder('category');

    if (filters.activeOnly) {
      qb.andWhere('category.is_active = :isActive', { isActive: true });
    }

    if (filters.search) {
      qb.andWhere('category.name ILIKE :search', {
        search: `%${filters.search}%`,
      });
    }

    if (filters.parentId) {
      qb.andWhere('category.parent_id = :parentId', {
        parentId: filters.parentId,
      });
    }

    qb.orderBy(SORT_COLUMN_MAP[filters.sortBy], filters.sortOrder);
    qb.skip((filters.page - 1) * filters.limit).take(filters.limit);

    return qb.getManyAndCount();
  }

  async softDelete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  /**
   * Ch20-B204 — batch-loads translation rows for a set of categories,
   * restricted to `locales` (typically [requestedLocale, fallbackLocale]).
   * One query regardless of how many category ids are passed in — the
   * caller (CategoriesService) is responsible for not calling this per-row
   * in a loop (that would reintroduce N+1).
   */
  findTranslationsByCategoryIds(
    categoryIds: string[],
    locales: string[],
  ): Promise<CategoryTranslationEntity[]> {
    if (categoryIds.length === 0 || locales.length === 0) {
      return Promise.resolve([]);
    }
    return this.translationRepository.find({
      where: { categoryId: In(categoryIds), locale: In(locales) },
    });
  }

  /** All translation rows for a single category — used by the write path to
   * decide, per requested locale, whether it's a create or a merge/update. */
  findTranslationsByCategoryId(
    categoryId: string,
  ): Promise<CategoryTranslationEntity[]> {
    return this.translationRepository.find({ where: { categoryId } });
  }

  /**
   * Ch20-B204 — saves the Category base row and upserts (merge/patch
   * semantics — a locale not present in `translations` is left untouched)
   * its translation rows in ONE transaction: if any translation write
   * fails (e.g. the 23505 unique-violation race on (category_id, locale)),
   * the whole thing — including the base-column change — rolls back.
   * Mirrors the established `this.repository.manager.transaction(...)`
   * pattern used by ProductOptionsRepository.createOptionWithValues /
   * ProductVariantsRepository (see those files) rather than inventing a
   * new transaction style.
   *
   * `translations[].name` MUST be present when the (categoryId, locale)
   * pair does not exist yet (name is NOT NULL on the table) — the caller
   * (CategoriesService.assertTranslationNamesPresent) validates this
   * ahead of time; this method still guards against it defensively.
   */
  async saveWithTranslations(
    category: CategoryEntity,
    translations: CategoryTranslationUpsertInput[],
  ): Promise<CategoryEntity> {
    return this.repository.manager.transaction(async (manager) => {
      const categoryRepo = manager.getRepository(CategoryEntity);
      const translationRepo = manager.getRepository(CategoryTranslationEntity);

      const saved = await categoryRepo.save(category);

      for (const item of translations) {
        const locale = item.locale.toLowerCase();
        const existing = await translationRepo.findOne({
          where: { categoryId: saved.id, locale },
        });

        if (existing) {
          if (item.name !== undefined) existing.name = item.name;
          if (item.description !== undefined) {
            existing.description = item.description;
          }
          await translationRepo.save(existing);
        } else {
          if (!item.name || !item.name.trim()) {
            throw new Error(
              `Cannot create category_translations row for locale "${locale}" without a name`,
            );
          }
          await translationRepo.save(
            translationRepo.create({
              categoryId: saved.id,
              locale,
              name: item.name,
              description: item.description ?? null,
            }),
          );
        }
      }

      return saved;
    });
  }
}
