import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError } from 'typeorm';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { CategoriesService } from './categories.service';
import {
  CategoriesRepository,
  CategoryTranslationUpsertInput,
} from './categories.repository';
import { CategoryEntity } from './entities/category.entity';
import { CategoryTranslationEntity } from './entities/category-translation.entity';

function buildCategory(
  overrides: Partial<CategoryEntity> = {},
): CategoryEntity {
  return {
    id: 'cat-1',
    parentId: null,
    parent: null,
    children: [],
    name: 'Điện thoại',
    slug: 'dien-thoai',
    description: null,
    imageUrl: null,
    displayOrder: 0,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    translations: [],
    ...overrides,
  };
}

function buildTranslation(
  overrides: Partial<CategoryTranslationEntity> = {},
): CategoryTranslationEntity {
  return {
    id: 'tr-1',
    categoryId: 'cat-1',
    category: undefined as unknown as CategoryEntity,
    locale: 'en',
    name: 'Phones',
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

describe('CategoriesService', () => {
  let repository: jest.Mocked<
    Pick<
      CategoriesRepository,
      | 'create'
      | 'save'
      | 'findById'
      | 'findBySlug'
      | 'countChildren'
      | 'findParentChain'
      | 'findMany'
      | 'softDelete'
      | 'findTranslationsByCategoryIds'
      | 'findTranslationsByCategoryId'
      | 'saveWithTranslations'
      | 'findByIds'
    >
  >;
  let service: CategoriesService;

  function buildService(
    supportedLanguages: string[] = ['vi', 'en'],
    fallbackLanguage = 'vi',
  ): CategoriesService {
    const configService = {
      get: jest.fn(() => ({ fallbackLanguage, supportedLanguages })),
    } as unknown as ConfigService;
    return new CategoriesService(
      repository as unknown as CategoriesRepository,
      { translate: jest.fn((key: string) => key) } as unknown as I18nService,
      configService,
    );
  }

  beforeEach(() => {
    repository = {
      create: jest.fn((data) => data as CategoryEntity),
      save: jest.fn(),
      findById: jest.fn(),
      findBySlug: jest.fn(),
      countChildren: jest.fn(),
      findParentChain: jest.fn(),
      findMany: jest.fn(),
      softDelete: jest.fn(),
      findTranslationsByCategoryIds: jest.fn().mockResolvedValue([]),
      findTranslationsByCategoryId: jest.fn().mockResolvedValue([]),
      saveWithTranslations: jest.fn(
        (entity: CategoryEntity, _translations: CategoryTranslationUpsertInput[]) =>
          Promise.resolve(buildCategory(entity)),
      ),
      findByIds: jest.fn().mockResolvedValue([]),
    };
    service = buildService();
    jest.spyOn(I18nContext, 'current').mockReturnValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('create', () => {
    it('trims name and generates slug from it when slug is omitted', async () => {
      const result = await service.create({
        name: '  Điện thoại  ',
      } as never);

      expect(result.name).toBe('Điện thoại');
      expect(result.slug).toBe('dien-thoai');
    });

    it('normalizes a client-suggested slug (already handled by DTO transform, service just stores it)', async () => {
      const result = await service.create({
        name: 'Điện thoại',
        slug: 'custom-slug',
      } as never);

      expect(result.slug).toBe('custom-slug');
    });

    it('rejects when name produces an empty slug and none was supplied', async () => {
      await expect(service.create({ name: '!!!' } as never)).rejects.toThrow(
        BadRequestException,
      );
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('validates the parent exists before creating', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(
        service.create({ name: 'Con', parentId: 'missing-parent' } as never),
      ).rejects.toThrow(BadRequestException);
    });

    it('converts a unique-slug database violation into 409 Conflict', async () => {
      repository.saveWithTranslations.mockRejectedValue(
        buildUniqueViolation('UQ_categories_slug_lower'),
      );

      await expect(
        service.create({ name: 'Trùng' } as never),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects a translations item with a duplicate locale (409)', async () => {
      await expect(
        service.create({
          name: 'Điện thoại',
          translations: [
            { locale: 'en', name: 'Phones' },
            { locale: 'en', name: 'Phones 2' },
          ],
        } as never),
      ).rejects.toThrow(ConflictException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('rejects a translations item with an unsupported locale (400)', async () => {
      await expect(
        service.create({
          name: 'Điện thoại',
          translations: [{ locale: 'fr', name: 'Téléphones' }],
        } as never),
      ).rejects.toThrow(BadRequestException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('rejects a new-locale translation item with no name (400)', async () => {
      await expect(
        service.create({
          name: 'Điện thoại',
          translations: [{ locale: 'en', description: 'only desc' }],
        } as never),
      ).rejects.toThrow(BadRequestException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('a database-level duplicate-locale race maps to the same 409 TRANSLATION_LOCALE_DUPLICATE contract', async () => {
      repository.saveWithTranslations.mockRejectedValue(
        buildUniqueViolation('UQ_category_translations_category_id_locale'),
      );

      await expect(
        service.create({
          name: 'Điện thoại',
          translations: [{ locale: 'en', name: 'Phones' }],
        } as never),
      ).rejects.toMatchObject({
        status: 409,
        response: expect.objectContaining({
          code: 'TRANSLATION_LOCALE_DUPLICATE',
        }),
      });
    });
  });

  describe('findActiveById', () => {
    it('returns the category when active', async () => {
      repository.findById.mockResolvedValue(buildCategory());
      const result = await service.findActiveById('cat-1');
      expect(result.id).toBe('cat-1');
    });

    it('throws 404 when the category does not exist', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.findActiveById('missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws 404 when the category is inactive (not visible publicly)', async () => {
      repository.findById.mockResolvedValue(buildCategory({ isActive: false }));
      await expect(service.findActiveById('cat-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('does not change the slug when only name is updated', async () => {
      repository.findById.mockResolvedValue(buildCategory());

      const result = await service.update('cat-1', {
        name: 'Điện thoại di động',
      } as never);

      expect(result.name).toBe('Điện thoại di động');
      expect(result.slug).toBe('dien-thoai');
    });

    it('throws 404 when updating a non-existent category', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(
        service.update('missing', { name: 'X' } as never),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects setting a category as its own parent', async () => {
      repository.findById.mockResolvedValue(buildCategory());
      await expect(
        service.update('cat-1', { parentId: 'cat-1' } as never),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects a parent change that would create a cycle', async () => {
      repository.findById
        .mockResolvedValueOnce(buildCategory({ id: 'cat-1' }))
        .mockResolvedValueOnce(buildCategory({ id: 'cat-2' }));
      repository.findParentChain.mockResolvedValue(['cat-2', 'cat-1']);

      await expect(
        service.update('cat-1', { parentId: 'cat-2' } as never),
      ).rejects.toThrow(BadRequestException);
    });

    it('converts a unique-slug database violation into 409 Conflict', async () => {
      repository.findById.mockResolvedValue(buildCategory());
      repository.saveWithTranslations.mockRejectedValue(
        buildUniqueViolation('UQ_categories_slug_lower'),
      );

      await expect(
        service.update('cat-1', { slug: 'trung-slug' } as never),
      ).rejects.toThrow(ConflictException);
    });

    it('allows patching only description for an already-existing translation locale (no name required)', async () => {
      repository.findById.mockResolvedValue(buildCategory());
      repository.findTranslationsByCategoryId.mockResolvedValue([
        buildTranslation({ locale: 'en', name: 'Phones' }),
      ]);

      await service.update('cat-1', {
        translations: [{ locale: 'en', description: 'Updated desc only' }],
      } as never);

      expect(repository.saveWithTranslations).toHaveBeenCalledWith(
        expect.anything(),
        [{ locale: 'en', name: undefined, description: 'Updated desc only' }],
      );
    });

    it('rejects a brand-new-locale translation item with no name even on update (400)', async () => {
      repository.findById.mockResolvedValue(buildCategory());
      repository.findTranslationsByCategoryId.mockResolvedValue([]);

      await expect(
        service.update('cat-1', {
          translations: [{ locale: 'en', description: 'only desc' }],
        } as never),
      ).rejects.toThrow(BadRequestException);
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('does NOT persist the base-column change when the translation write fails (rollback contract)', async () => {
      repository.findById.mockResolvedValue(buildCategory());
      // saveWithTranslations is the repository's transactional boundary:
      // it either returns the fully-committed entity or throws — nothing
      // in between is ever observed by the service. Simulating a rejected
      // transaction here is the service-level proof that a mid-transaction
      // translation failure never leaves the caller believing the
      // base-column rename succeeded.
      repository.saveWithTranslations.mockRejectedValue(new Error('boom'));

      await expect(
        service.update('cat-1', {
          name: 'Sẽ không được lưu',
          translations: [{ locale: 'en', name: 'Will not persist either' }],
        } as never),
      ).rejects.toThrow('boom');
    });
  });

  describe('remove', () => {
    it('soft-deletes when the category has no children', async () => {
      repository.findById.mockResolvedValue(buildCategory());
      repository.countChildren.mockResolvedValue(0);

      await service.remove('cat-1');

      expect(repository.softDelete).toHaveBeenCalledWith('cat-1');
    });

    it('rejects deletion when the category still has children (409)', async () => {
      repository.findById.mockResolvedValue(buildCategory());
      repository.countChildren.mockResolvedValue(2);

      await expect(service.remove('cat-1')).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
    });

    it('throws 404 when the category does not exist or is already deleted', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.remove('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAllActive', () => {
    it('always scopes the list query to active categories only', async () => {
      repository.findMany.mockResolvedValue([[], 0]);

      await service.findAllActive({
        page: 1,
        limit: 20,
        sortBy: 'displayOrder',
        sortOrder: 'ASC',
      } as never);

      expect(repository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ activeOnly: true }),
      );
    });

    it('computes pagination metadata from total and limit', async () => {
      repository.findMany.mockResolvedValue([
        [buildCategory(), buildCategory({ id: 'cat-2' })],
        45,
      ]);

      const result = await service.findAllActive({
        page: 2,
        limit: 20,
        sortBy: 'displayOrder',
        sortOrder: 'ASC',
      } as never);

      expect(result.meta).toEqual({
        page: 2,
        limit: 20,
        total: 45,
        totalPages: 3,
      });
      expect(result.items).toHaveLength(2);
    });

    it('batch-loads translations in exactly one query regardless of item count (no N+1)', async () => {
      const categories = Array.from({ length: 12 }, (_, i) =>
        buildCategory({ id: `cat-${i}` }),
      );
      repository.findMany.mockResolvedValue([categories, categories.length]);

      await service.findAllActive({
        page: 1,
        limit: 20,
        sortBy: 'displayOrder',
        sortOrder: 'ASC',
      } as never);

      expect(repository.findTranslationsByCategoryIds).toHaveBeenCalledTimes(
        1,
      );
      const [ids] = repository.findTranslationsByCategoryIds.mock.calls[0];
      expect(ids).toHaveLength(12);
    });
  });

  describe('locale resolution / fallback algorithm', () => {
    it('uses the requested-locale translation when present and non-blank', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'en' } as never);
      repository.findById.mockResolvedValue(buildCategory());
      repository.findTranslationsByCategoryIds.mockResolvedValue([
        buildTranslation({
          locale: 'en',
          name: 'Phones',
          description: 'Phones desc',
        }),
      ]);

      const result = await service.findActiveById('cat-1');

      expect(result.name).toBe('Phones');
      expect(result.description).toBe('Phones desc');
      expect(result.resolvedLocale).toBe('en');
    });

    it('falls back to the vi (fallback-locale) translation row when the requested locale is missing', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'en' } as never);
      repository.findById.mockResolvedValue(buildCategory());
      repository.findTranslationsByCategoryIds.mockResolvedValue([
        buildTranslation({
          locale: 'vi',
          name: 'Điện thoại (bản dịch)',
          description: null,
        }),
      ]);

      const result = await service.findActiveById('cat-1');

      expect(result.name).toBe('Điện thoại (bản dịch)');
      expect(result.resolvedLocale).toBe('vi');
    });

    it('falls back to the base entity column when there are zero translation rows', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'en' } as never);
      repository.findById.mockResolvedValue(
        buildCategory({ name: 'Điện thoại', description: 'Mô tả gốc' }),
      );
      repository.findTranslationsByCategoryIds.mockResolvedValue([]);

      const result = await service.findActiveById('cat-1');

      expect(result.name).toBe('Điện thoại');
      expect(result.description).toBe('Mô tả gốc');
      expect(result.resolvedLocale).toBe('vi');
    });

    it('treats an unsupported/unknown requested locale as the configured fallback locale', async () => {
      jest
        .spyOn(I18nContext, 'current')
        .mockReturnValue({ lang: 'fr' } as never);
      repository.findById.mockResolvedValue(
        buildCategory({ name: 'Điện thoại' }),
      );
      repository.findTranslationsByCategoryIds.mockResolvedValue([
        buildTranslation({ locale: 'vi', name: 'Điện thoại VI' }),
      ]);

      const result = await service.findActiveById('cat-1');

      // 'fr' is not supported -> normalizes to fallbackLanguage 'vi', so
      // this must behave exactly like an explicit `?lang=vi` request.
      expect(repository.findTranslationsByCategoryIds).toHaveBeenCalledWith(
        ['cat-1'],
        ['vi'],
      );
      expect(result.resolvedLocale).toBe('vi');
      expect(result.name).toBe('Điện thoại VI');
    });
  });

  describe('findRefsForLocale (Ch20-B205 — Products embedding localized category refs)', () => {
    it('returns an empty map without querying when given zero ids', async () => {
      const result = await service.findRefsForLocale([], 'en');
      expect(result.size).toBe(0);
      expect(repository.findByIds).not.toHaveBeenCalled();
    });

    it('localizes each category name per the same fallback algorithm as a direct read', async () => {
      repository.findByIds.mockResolvedValue([
        buildCategory({ id: 'cat-1', name: 'Điện thoại' }),
        buildCategory({ id: 'cat-2', name: 'Máy tính' }),
      ]);
      repository.findTranslationsByCategoryIds.mockResolvedValue([
        buildTranslation({ categoryId: 'cat-1', locale: 'en', name: 'Phones' }),
      ]);

      const result = await service.findRefsForLocale(['cat-1', 'cat-2'], 'en');

      expect(result.get('cat-1')).toEqual({
        id: 'cat-1',
        name: 'Phones',
        slug: 'dien-thoai',
      });
      // cat-2 has no `en` translation row -> falls back to the base column.
      expect(result.get('cat-2')).toEqual({
        id: 'cat-2',
        name: 'Máy tính',
        slug: 'dien-thoai',
      });
    });

    it('batch-loads in exactly one findByIds + one findTranslationsByCategoryIds call regardless of id count', async () => {
      const ids = Array.from({ length: 10 }, (_, i) => `cat-${i}`);
      repository.findByIds.mockResolvedValue(
        ids.map((id) => buildCategory({ id })),
      );

      await service.findRefsForLocale(ids, 'en');

      expect(repository.findByIds).toHaveBeenCalledTimes(1);
      expect(repository.findTranslationsByCategoryIds).toHaveBeenCalledTimes(
        1,
      );
    });
  });
});
