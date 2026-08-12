import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { ProductsService } from './products.service';
import { ProductsRepository } from './products.repository';
import { ProductEntity } from './entities/product.entity';
import { ProductTranslationEntity } from './entities/product-translation.entity';
import { CategoriesService } from '../categories/categories.service';
import { ProductsCacheService } from './cache/products-cache.service';

function buildProduct(overrides: Partial<ProductEntity> = {}): ProductEntity {
  return {
    id: 'prod-1',
    categoryId: 'cat-1',
    category: null as unknown as ProductEntity['category'],
    name: 'Áo thun nam',
    slug: 'ao-thun-nam',
    sku: 'ATN-001',
    shortDescription: null,
    description: null,
    price: 199000,
    thumbnailUrl: null,
    isActive: true,
    isFeatured: false,
    featuredOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    translations: [],
    ...overrides,
  };
}

function buildTranslation(
  overrides: Partial<ProductTranslationEntity> = {},
): ProductTranslationEntity {
  return {
    id: 'tr-1',
    productId: 'prod-1',
    product: undefined as unknown as ProductEntity,
    locale: 'en',
    name: 'Men basic t-shirt',
    shortDescription: null,
    description: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function buildUniqueViolation(constraint?: string): QueryFailedError {
  const error = new QueryFailedError('INSERT', [], new Error('duplicate'));
  (error as unknown as { code: string }).code = '23505';
  if (constraint) {
    (error as unknown as { constraint: string }).constraint = constraint;
  }
  return error;
}

const CATEGORY_REF = { id: 'cat-1', name: 'Thời trang', slug: 'thoi-trang' };

describe('ProductsService', () => {
  let repository: jest.Mocked<
    Pick<
      ProductsRepository,
      | 'create'
      | 'save'
      | 'findById'
      | 'findBySlug'
      | 'findMany'
      | 'findFeatured'
      | 'findSuggestionNames'
      | 'softDelete'
      | 'findTranslationsByProductIds'
      | 'findTranslationsByProductId'
      | 'saveWithTranslations'
      | 'getAdminMetrics'
    >
  >;
  let categoriesService: jest.Mocked<
    Pick<CategoriesService, 'findRef' | 'findRefsForLocale'>
  >;
  let cacheService: jest.Mocked<
    Pick<
      ProductsCacheService,
      | 'buildSearchKey'
      | 'getSearch'
      | 'setSearch'
      | 'buildFeaturedKey'
      | 'getFeatured'
      | 'setFeatured'
      | 'invalidateSearch'
      | 'invalidateFeatured'
    >
  >;
  let service: ProductsService;

  function buildService(
    supportedLanguages: string[] = ['vi', 'en'],
    fallbackLanguage = 'vi',
  ): ProductsService {
    const configService = {
      get: jest.fn(() => ({ fallbackLanguage, supportedLanguages })),
    } as unknown as ConfigService;
    return new ProductsService(
      repository as unknown as ProductsRepository,
      categoriesService as unknown as CategoriesService,
      cacheService as unknown as ProductsCacheService,
      { translate: jest.fn((key: string) => key) } as unknown as I18nService,
      configService,
    );
  }

  beforeEach(() => {
    repository = {
      create: jest.fn((data) => data as ProductEntity),
      save: jest.fn(),
      findById: jest.fn(),
      findBySlug: jest.fn(),
      findMany: jest.fn(),
      findFeatured: jest.fn(),
      findSuggestionNames: jest.fn(),
      softDelete: jest.fn(),
      findTranslationsByProductIds: jest.fn().mockResolvedValue([]),
      findTranslationsByProductId: jest.fn().mockResolvedValue([]),
      saveWithTranslations: jest.fn((entity: ProductEntity) =>
        Promise.resolve(buildProduct(entity)),
      ),
      getAdminMetrics: jest.fn(),
    };
    categoriesService = {
      findRef: jest.fn(),
      findRefsForLocale: jest
        .fn()
        .mockResolvedValue(new Map([['cat-1', CATEGORY_REF]])),
    };
    cacheService = {
      buildSearchKey: jest.fn().mockResolvedValue('search-key'),
      getSearch: jest.fn().mockResolvedValue(null),
      setSearch: jest.fn().mockResolvedValue(undefined),
      buildFeaturedKey: jest.fn().mockResolvedValue('featured-key'),
      getFeatured: jest.fn().mockResolvedValue(null),
      setFeatured: jest.fn().mockResolvedValue(undefined),
      invalidateSearch: jest.fn().mockResolvedValue(undefined),
      invalidateFeatured: jest.fn().mockResolvedValue(undefined),
    };
    service = buildService();
    jest.spyOn(I18nContext, 'current').mockReturnValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('create', () => {
    it('trims name and generates slug from it when slug is omitted', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);

      const result = await service.create({
        name: '  Áo thun nam  ',
        sku: 'ATN-001',
        price: 100000,
        categoryId: 'cat-1',
      });

      expect(result.name).toBe('Áo thun nam');
      expect(result.slug).toBe('ao-thun-nam');
      expect(result.category).toEqual(CATEGORY_REF);
    });

    it('rejects when the category does not exist or is soft-deleted', async () => {
      categoriesService.findRef.mockResolvedValue(null);

      await expect(
        service.create({
          name: 'X',
          sku: 'SKU-1',
          price: 1000,
          categoryId: 'missing-cat',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('rejects when name produces an empty slug and none was supplied', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);
      await expect(
        service.create({
          name: '!!!',
          sku: 'SKU-1',
          price: 1000,
          categoryId: 'cat-1',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('converts a unique-slug/sku database violation into 409 Conflict', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);
      repository.saveWithTranslations.mockRejectedValue(
        buildUniqueViolation('UQ_products_slug_lower'),
      );

      await expect(
        service.create({
          name: 'Trùng',
          sku: 'SKU-DUP',
          price: 1000,
          categoryId: 'cat-1',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects a translations item with a duplicate locale (409)', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);
      await expect(
        service.create({
          name: 'Áo',
          sku: 'SKU-1',
          price: 1000,
          categoryId: 'cat-1',
          translations: [
            { locale: 'en', name: 'A' },
            { locale: 'en', name: 'B' },
          ],
        }),
      ).rejects.toThrow(ConflictException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('rejects a translations item with an unsupported locale (400)', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);
      await expect(
        service.create({
          name: 'Áo',
          sku: 'SKU-1',
          price: 1000,
          categoryId: 'cat-1',
          translations: [{ locale: 'fr', name: 'T-shirt' }],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('rejects a new-locale translation item with no name (400)', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);
      await expect(
        service.create({
          name: 'Áo',
          sku: 'SKU-1',
          price: 1000,
          categoryId: 'cat-1',
          translations: [{ locale: 'en', description: 'only desc' }],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('a database-level duplicate-locale race maps to the same 409 TRANSLATION_LOCALE_DUPLICATE contract', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);
      repository.saveWithTranslations.mockRejectedValue(
        buildUniqueViolation('UQ_product_translations_product_id_locale'),
      );

      await expect(
        service.create({
          name: 'Áo',
          sku: 'SKU-1',
          price: 1000,
          categoryId: 'cat-1',
          translations: [{ locale: 'en', name: 'T-shirt' }],
        }),
      ).rejects.toMatchObject({
        status: 409,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- expect.objectContaining(...) types as `any`
        response: expect.objectContaining({
          code: 'TRANSLATION_LOCALE_DUPLICATE',
        }),
      });
    });

    it('never lets the translations array set sku/price/categoryId/isFeatured (mass-assignment protection at the service level)', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);
      repository.saveWithTranslations.mockImplementation(
        (entity: ProductEntity) => Promise.resolve(buildProduct(entity)),
      );

      await service.create({
        name: 'Áo',
        sku: 'SKU-1',
        price: 1000,
        categoryId: 'cat-1',
        translations: [{ locale: 'en', name: 'T-shirt' }],
      });

      const [savedEntity] = repository.saveWithTranslations.mock.calls[0];
      expect(savedEntity.sku).toBe('SKU-1');
      expect(savedEntity.price).toBe(1000);
      expect(savedEntity.categoryId).toBe('cat-1');
    });
  });

  describe('findActiveById', () => {
    it('returns the product with its category when active', async () => {
      repository.findById.mockResolvedValue(buildProduct());

      const result = await service.findActiveById('prod-1');
      expect(result.id).toBe('prod-1');
      expect(result.category).toEqual(CATEGORY_REF);
    });

    it('throws 404 when the product does not exist', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.findActiveById('missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws 404 when the product is inactive (not visible publicly)', async () => {
      repository.findById.mockResolvedValue(buildProduct({ isActive: false }));
      await expect(service.findActiveById('prod-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAdminById (Ch22)', () => {
    it('returns an inactive product (public findActiveById would 404 on it)', async () => {
      repository.findById.mockResolvedValue(buildProduct({ isActive: false }));

      const result = await service.findAdminById('prod-1');
      expect(result.id).toBe('prod-1');
      expect(result.isActive).toBe(false);
    });

    it('returns an active product too', async () => {
      repository.findById.mockResolvedValue(buildProduct({ isActive: true }));
      const result = await service.findAdminById('prod-1');
      expect(result.isActive).toBe(true);
    });

    it('throws 404 for a genuinely nonexistent or soft-deleted product ID', async () => {
      // ProductsRepository.findById already excludes soft-deleted rows, so
      // "soft-deleted" and "nonexistent" both surface as null here.
      repository.findById.mockResolvedValue(null);
      await expect(service.findAdminById('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAllAdmin (Ch22)', () => {
    it('queries with activeOnly: false so inactive products are included', async () => {
      repository.findMany.mockResolvedValue([[], 0]);

      await service.findAllAdmin({
        page: 1,
        limit: 20,
        sortOrder: 'DESC',
      } as never);

      expect(repository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ activeOnly: false }),
      );
    });

    it('returns both active and inactive products in the same result set', async () => {
      const active = buildProduct({ id: 'prod-1', isActive: true });
      const inactive = buildProduct({ id: 'prod-2', isActive: false });
      repository.findMany.mockResolvedValue([[active, inactive], 2]);

      const result = await service.findAllAdmin({
        page: 1,
        limit: 20,
        sortOrder: 'DESC',
      } as never);

      expect(result.items.map((i) => i.id)).toEqual(['prod-1', 'prod-2']);
      expect(result.items.map((i) => i.isActive)).toEqual([true, false]);
      expect(result.meta.total).toBe(2);
    });

    it('rejects an invalid price range (min > max), same as the public list', async () => {
      await expect(
        service.findAllAdmin({
          page: 1,
          limit: 20,
          sortOrder: 'DESC',
          minPrice: 100,
          maxPrice: 50,
        } as never),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getAdminMetrics (Ch22)', () => {
    it('returns the counts from the repository as-is (thin pass-through)', async () => {
      repository.getAdminMetrics.mockResolvedValue({
        totalProducts: 10,
        activeProducts: 7,
        inactiveProducts: 3,
        featuredProducts: 2,
      });

      const result = await service.getAdminMetrics();

      expect(result).toEqual({
        totalProducts: 10,
        activeProducts: 7,
        inactiveProducts: 3,
        featuredProducts: 2,
      });
      expect(repository.getAdminMetrics).toHaveBeenCalledTimes(1);
    });
  });

  describe('update', () => {
    it('does not change the slug when only name is updated', async () => {
      repository.findById.mockResolvedValue(buildProduct());

      const result = await service.update('prod-1', {
        name: 'Áo thun nam mới',
      });

      expect(result.name).toBe('Áo thun nam mới');
      expect(result.slug).toBe('ao-thun-nam');
    });

    it('throws 404 when updating a non-existent product', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.update('missing', { name: 'X' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('validates the new category when categoryId changes', async () => {
      repository.findById.mockResolvedValue(buildProduct());
      categoriesService.findRef.mockResolvedValue(null);

      await expect(
        service.update('prod-1', { categoryId: 'missing-cat' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('converts a unique-slug/sku database violation into 409 Conflict', async () => {
      repository.findById.mockResolvedValue(buildProduct());
      repository.saveWithTranslations.mockRejectedValue(
        buildUniqueViolation('UQ_products_slug_lower'),
      );

      await expect(
        service.update('prod-1', { slug: 'trung-slug' }),
      ).rejects.toThrow(ConflictException);
    });

    it('allows patching only shortDescription for an already-existing translation locale (no name required)', async () => {
      repository.findById.mockResolvedValue(buildProduct());
      repository.findTranslationsByProductId.mockResolvedValue([
        buildTranslation({ locale: 'en', name: 'T-shirt' }),
      ]);

      await service.update('prod-1', {
        translations: [
          { locale: 'en', shortDescription: 'Updated short desc' },
        ],
      });

      expect(repository.saveWithTranslations).toHaveBeenCalledWith(
        expect.anything(),
        [
          {
            locale: 'en',
            name: undefined,
            shortDescription: 'Updated short desc',
            description: undefined,
          },
        ],
      );
    });

    it('rejects a brand-new-locale translation item with no name even on update (400)', async () => {
      repository.findById.mockResolvedValue(buildProduct());
      repository.findTranslationsByProductId.mockResolvedValue([]);

      await expect(
        service.update('prod-1', {
          translations: [{ locale: 'en', description: 'only desc' }],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('does NOT persist the base-column change when the translation write fails (rollback contract)', async () => {
      repository.findById.mockResolvedValue(buildProduct());
      // saveWithTranslations is the repository's transactional boundary:
      // it either returns the fully-committed entity or throws — nothing
      // in between is ever observed by the service.
      repository.saveWithTranslations.mockRejectedValue(new Error('boom'));

      await expect(
        service.update('prod-1', {
          name: 'Sẽ không được lưu',
          translations: [{ locale: 'en', name: 'Will not persist either' }],
        }),
      ).rejects.toThrow('boom');
    });
  });

  describe('remove', () => {
    it('soft-deletes an existing product', async () => {
      repository.findById.mockResolvedValue(buildProduct());
      await service.remove('prod-1');
      expect(repository.softDelete).toHaveBeenCalledWith('prod-1');
    });

    it('throws 404 when the product does not exist or is already deleted', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.remove('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAllActive', () => {
    it('always scopes the list query to active products only', async () => {
      repository.findMany.mockResolvedValue([[], 0]);

      await service.findAllActive({
        page: 1,
        limit: 20,
        sortOrder: 'DESC',
      } as never);

      expect(repository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ activeOnly: true }),
      );
    });

    it('computes pagination metadata from total and limit', async () => {
      repository.findMany.mockResolvedValue([
        [buildProduct(), buildProduct({ id: 'prod-2' })],
        45,
      ]);

      const result = await service.findAllActive({
        page: 2,
        limit: 20,
        sortOrder: 'DESC',
      } as never);

      expect(result.meta).toEqual({
        page: 2,
        limit: 20,
        total: 45,
        totalPages: 3,
      });
      expect(result.items).toHaveLength(2);
    });

    it('passes minPrice/maxPrice through to the repository', async () => {
      repository.findMany.mockResolvedValue([[], 0]);

      await service.findAllActive({
        page: 1,
        limit: 20,
        sortOrder: 'DESC',
        minPrice: 100000,
        maxPrice: 500000,
      } as never);

      expect(repository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ minPrice: 100000, maxPrice: 500000 }),
      );
    });

    it('rejects minPrice greater than maxPrice (400) without querying the repository', async () => {
      await expect(
        service.findAllActive({
          page: 1,
          limit: 20,
          sortOrder: 'DESC',
          minPrice: 500000,
          maxPrice: 100000,
        } as never),
      ).rejects.toThrow(BadRequestException);
      expect(repository.findMany).not.toHaveBeenCalled();
    });

    it('allows minPrice equal to maxPrice', async () => {
      repository.findMany.mockResolvedValue([[], 0]);
      await expect(
        service.findAllActive({
          page: 1,
          limit: 20,
          sortOrder: 'DESC',
          minPrice: 200000,
          maxPrice: 200000,
        } as never),
      ).resolves.toBeDefined();
    });

    it('batch-loads product translations and category refs in exactly one query each regardless of item count (no N+1)', async () => {
      const products = Array.from({ length: 12 }, (_, i) =>
        buildProduct({ id: `prod-${i}` }),
      );
      repository.findMany.mockResolvedValue([products, products.length]);

      await service.findAllActive({
        page: 1,
        limit: 20,
        sortOrder: 'DESC',
      } as never);

      expect(repository.findTranslationsByProductIds).toHaveBeenCalledTimes(1);
      const [ids] = repository.findTranslationsByProductIds.mock.calls[0];
      expect(ids).toHaveLength(12);
      expect(categoriesService.findRefsForLocale).toHaveBeenCalledTimes(1);
    });
  });

  describe('suggest', () => {
    it('deduplicates suggestion names', async () => {
      repository.findSuggestionNames.mockResolvedValue(['Áo thun', 'Áo thun']);
      const result = await service.suggest({ q: 'áo', limit: 5 });
      expect(result).toEqual(['Áo thun']);
    });
  });

  describe('findFeatured', () => {
    it('returns a slim projection with category and resolvedLocale', async () => {
      repository.findFeatured.mockResolvedValue([
        buildProduct({ isFeatured: true }),
      ]);

      const result = await service.findFeatured({ limit: 8 });
      expect(result).toEqual([
        {
          id: 'prod-1',
          name: 'Áo thun nam',
          slug: 'ao-thun-nam',
          price: 199000,
          thumbnailUrl: null,
          shortDescription: null,
          category: CATEGORY_REF,
          resolvedLocale: 'vi',
        },
      ]);
    });
  });

  describe('search cache', () => {
    it('returns the cached result without querying the repository on a cache hit', async () => {
      const cached = {
        items: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
      };
      cacheService.getSearch.mockResolvedValue(cached);

      const result = await service.findAllActive({
        page: 1,
        limit: 20,
        sortOrder: 'DESC',
      } as never);

      expect(result).toBe(cached);
      expect(repository.findMany).not.toHaveBeenCalled();
    });

    it('queries the repository and populates the cache on a miss', async () => {
      cacheService.getSearch.mockResolvedValue(null);
      repository.findMany.mockResolvedValue([[], 0]);

      await service.findAllActive({
        page: 1,
        limit: 20,
        sortOrder: 'DESC',
      } as never);

      expect(repository.findMany).toHaveBeenCalled();
      expect(cacheService.setSearch).toHaveBeenCalledWith(
        'search-key',
        expect.objectContaining({
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        }),
      );
    });

    it('builds the search cache key with the normalized request locale', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'en' } as never);
      repository.findMany.mockResolvedValue([[], 0]);

      await service.findAllActive({
        page: 1,
        limit: 20,
        sortOrder: 'DESC',
      } as never);

      expect(cacheService.buildSearchKey).toHaveBeenCalledWith(
        expect.objectContaining({ locale: 'en' }),
      );
    });
  });

  describe('featured cache', () => {
    it('returns the cached result without querying the repository on a cache hit', async () => {
      const cached = [{ id: 'prod-1' }] as never;
      cacheService.getFeatured.mockResolvedValue(cached);

      const result = await service.findFeatured({ limit: 8 });

      expect(result).toBe(cached);
      expect(repository.findFeatured).not.toHaveBeenCalled();
    });

    it('queries the repository and populates the cache on a miss', async () => {
      cacheService.getFeatured.mockResolvedValue(null);
      repository.findFeatured.mockResolvedValue([]);

      await service.findFeatured({ limit: 8 });

      expect(repository.findFeatured).toHaveBeenCalled();
      expect(cacheService.setFeatured).toHaveBeenCalledWith('featured-key', []);
    });

    it('builds the featured cache key with the normalized request locale', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'en' } as never);
      repository.findFeatured.mockResolvedValue([]);

      await service.findFeatured({ limit: 8 });

      expect(cacheService.buildFeaturedKey).toHaveBeenCalledWith(8, 'en');
    });
  });

  describe('cache invalidation', () => {
    it('create() always invalidates search, and invalidates featured only when created featured', async () => {
      categoriesService.findRef.mockResolvedValue(CATEGORY_REF);

      await service.create({
        name: 'Không nổi bật',
        sku: 'SKU-A',
        price: 1000,
        categoryId: 'cat-1',
      });
      expect(cacheService.invalidateSearch).toHaveBeenCalledTimes(1);
      expect(cacheService.invalidateFeatured).not.toHaveBeenCalled();

      await service.create({
        name: 'Nổi bật',
        sku: 'SKU-B',
        price: 1000,
        categoryId: 'cat-1',
        isFeatured: true,
      });
      expect(cacheService.invalidateSearch).toHaveBeenCalledTimes(2);
      expect(cacheService.invalidateFeatured).toHaveBeenCalledTimes(1);
    });

    it('update() invalidates featured when isFeatured is toggled on', async () => {
      repository.findById.mockResolvedValue(
        buildProduct({ isFeatured: false }),
      );

      await service.update('prod-1', { isFeatured: true });
      expect(cacheService.invalidateSearch).toHaveBeenCalledTimes(1);
      expect(cacheService.invalidateFeatured).toHaveBeenCalledTimes(1);
    });

    it('update() invalidates featured when a displayed field of an already-featured product changes', async () => {
      repository.findById.mockResolvedValue(buildProduct({ isFeatured: true }));

      await service.update('prod-1', { price: 50000 });
      expect(cacheService.invalidateFeatured).toHaveBeenCalledTimes(1);
    });

    it('update() does not invalidate featured when a non-featured product has a non-display field changed', async () => {
      repository.findById.mockResolvedValue(
        buildProduct({ isFeatured: false }),
      );

      await service.update('prod-1', { description: 'mô tả mới' });
      expect(cacheService.invalidateSearch).toHaveBeenCalledTimes(1);
      expect(cacheService.invalidateFeatured).not.toHaveBeenCalled();
    });

    it('update() invalidates featured when only a translation changes on an already-featured product', async () => {
      repository.findById.mockResolvedValue(buildProduct({ isFeatured: true }));
      repository.findTranslationsByProductId.mockResolvedValue([]);

      await service.update('prod-1', {
        translations: [{ locale: 'en', name: 'New EN name' }],
      });
      expect(cacheService.invalidateFeatured).toHaveBeenCalledTimes(1);
    });

    it('remove() invalidates featured only when the deleted product was featured', async () => {
      repository.findById.mockResolvedValue(buildProduct({ isFeatured: true }));
      await service.remove('prod-1');
      expect(cacheService.invalidateSearch).toHaveBeenCalledTimes(1);
      expect(cacheService.invalidateFeatured).toHaveBeenCalledTimes(1);
    });

    it('remove() does not invalidate featured for a non-featured product', async () => {
      repository.findById.mockResolvedValue(
        buildProduct({ isFeatured: false }),
      );
      await service.remove('prod-1');
      expect(cacheService.invalidateSearch).toHaveBeenCalledTimes(1);
      expect(cacheService.invalidateFeatured).not.toHaveBeenCalled();
    });
  });

  describe('locale resolution / fallback algorithm', () => {
    it('uses the requested-locale translation when present and non-blank', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'en' } as never);
      repository.findById.mockResolvedValue(buildProduct());
      repository.findTranslationsByProductIds.mockResolvedValue([
        buildTranslation({
          locale: 'en',
          name: 'Men basic t-shirt',
          shortDescription: 'EN short',
          description: 'EN desc',
        }),
      ]);

      const result = await service.findActiveById('prod-1');

      expect(result.name).toBe('Men basic t-shirt');
      expect(result.shortDescription).toBe('EN short');
      expect(result.description).toBe('EN desc');
      expect(result.resolvedLocale).toBe('en');
    });

    it('falls back to the vi (fallback-locale) translation row when the requested locale is missing', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'en' } as never);
      repository.findById.mockResolvedValue(buildProduct());
      repository.findTranslationsByProductIds.mockResolvedValue([
        buildTranslation({
          locale: 'vi',
          name: 'Áo thun (bản dịch)',
          description: null,
        }),
      ]);

      const result = await service.findActiveById('prod-1');

      expect(result.name).toBe('Áo thun (bản dịch)');
      expect(result.resolvedLocale).toBe('vi');
    });

    it('falls back to the base entity column when there are zero translation rows (legacy row)', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'en' } as never);
      repository.findById.mockResolvedValue(
        buildProduct({ name: 'Áo thun nam', description: 'Mô tả gốc' }),
      );
      repository.findTranslationsByProductIds.mockResolvedValue([]);

      const result = await service.findActiveById('prod-1');

      expect(result.name).toBe('Áo thun nam');
      expect(result.description).toBe('Mô tả gốc');
      expect(result.resolvedLocale).toBe('vi');
    });

    it('treats an unsupported/unknown requested locale as the configured fallback locale', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'fr' } as never);
      repository.findById.mockResolvedValue(
        buildProduct({ name: 'Áo thun nam' }),
      );
      repository.findTranslationsByProductIds.mockResolvedValue([
        buildTranslation({ locale: 'vi', name: 'Áo thun VI' }),
      ]);

      const result = await service.findActiveById('prod-1');

      expect(repository.findTranslationsByProductIds).toHaveBeenCalledWith(
        ['prod-1'],
        ['vi'],
      );
      expect(result.resolvedLocale).toBe('vi');
      expect(result.name).toBe('Áo thun VI');
    });
  });
});
