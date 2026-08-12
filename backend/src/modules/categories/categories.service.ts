import { Injectable } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { CategoriesRepository } from './categories.repository';
import { CategoryEntity } from './entities/category.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { QueryCategoryDto } from './dto/query-category.dto';
import {
  CategoryResponseDto,
  PaginatedCategoryResponseDto,
} from './dto/category-response.dto';
import { slugify } from '../../common/utils/slug.util';
import {
  translatableBadRequestException,
  translatableConflictException,
  translatableNotFoundException,
} from '../../common/exceptions/translatable-http-exceptions';

const POSTGRES_UNIQUE_VIOLATION = '23505';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly categoriesRepository: CategoriesRepository,
    private readonly i18n: I18nService,
  ) {}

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

    const entity = this.categoriesRepository.create({
      name,
      slug,
      description: dto.description ?? null,
      imageUrl: dto.imageUrl ?? null,
      parentId: dto.parentId ?? null,
      displayOrder: dto.displayOrder ?? 0,
      isActive: dto.isActive ?? true,
    });

    const saved = await this.saveOrThrowOnDuplicateSlug(entity);
    return this.toResponse(saved);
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
      items: items.map((item) => this.toResponse(item)),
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
    return this.toResponse(category);
  }

  async findActiveBySlug(slug: string): Promise<CategoryResponseDto> {
    const category = await this.categoriesRepository.findBySlug(slug);
    if (!category || !category.isActive) {
      throw this.notFound();
    }
    return this.toResponse(category);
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

    const saved = await this.saveOrThrowOnDuplicateSlug(category);
    return this.toResponse(saved);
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

  private async saveOrThrowOnDuplicateSlug(
    entity: CategoryEntity,
  ): Promise<CategoryEntity> {
    try {
      return await this.categoriesRepository.save(entity);
    } catch (error) {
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

  private toResponse(category: CategoryEntity): CategoryResponseDto {
    return {
      id: category.id,
      parentId: category.parentId,
      name: category.name,
      slug: category.slug,
      description: category.description,
      imageUrl: category.imageUrl,
      displayOrder: category.displayOrder,
      isActive: category.isActive,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }
}
