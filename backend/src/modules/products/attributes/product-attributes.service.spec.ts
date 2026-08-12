import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { I18nService } from 'nestjs-i18n';
import { QueryFailedError } from 'typeorm';
import { ProductAttributesService } from './product-attributes.service';
import { ProductAttributesRepository } from './product-attributes.repository';
import { ProductsService } from '../products.service';
import { ProductAttributeEntity } from './entities/product-attribute.entity';

function buildAttribute(
  overrides: Partial<ProductAttributeEntity> = {},
): ProductAttributeEntity {
  return {
    id: 'attr-1',
    productId: 'prod-1',
    name: 'Xuất xứ',
    normalizedName: 'xuất xứ',
    value: 'Việt Nam',
    unit: null,
    displayOrder: 0,
    isVisible: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  } as ProductAttributeEntity;
}

function buildUniqueViolation(constraint?: string): QueryFailedError {
  const error = new QueryFailedError('INSERT', [], new Error('duplicate'));
  (error as unknown as { code: string }).code = '23505';
  if (constraint) {
    (error as unknown as { constraint: string }).constraint = constraint;
  }
  return error;
}

describe('ProductAttributesService', () => {
  let repository: jest.Mocked<
    Pick<
      ProductAttributesRepository,
      | 'create'
      | 'save'
      | 'findById'
      | 'findByProductId'
      | 'softDelete'
      | 'saveWithTranslations'
      | 'findTranslationsByAttributeId'
      | 'findTranslationsByAttributeIds'
    >
  >;
  let productsService: jest.Mocked<
    Pick<ProductsService, 'getManageableOrThrow' | 'getPublicOrThrow'>
  >;
  let service: ProductAttributesService;

  beforeEach(() => {
    repository = {
      create: jest.fn((data) => data as ProductAttributeEntity),
      save: jest.fn(),
      findById: jest.fn(),
      findByProductId: jest.fn(),
      softDelete: jest.fn(),
      saveWithTranslations: jest.fn((entity) => Promise.resolve(entity)),
      findTranslationsByAttributeId: jest.fn().mockResolvedValue([]),
      findTranslationsByAttributeIds: jest.fn().mockResolvedValue([]),
    };
    productsService = {
      getManageableOrThrow: jest.fn().mockResolvedValue({ id: 'prod-1' }),
      getPublicOrThrow: jest.fn().mockResolvedValue({ id: 'prod-1' }),
    };
    const configService = {
      get: jest.fn(() => ({
        fallbackLanguage: 'vi',
        supportedLanguages: ['vi', 'en'],
      })),
    } as unknown as ConfigService;
    service = new ProductAttributesService(
      repository as unknown as ProductAttributesRepository,
      productsService as unknown as ProductsService,
      { translate: jest.fn((key: string) => key) } as unknown as I18nService,
      configService,
    );
  });

  describe('create', () => {
    it('trims name/value and normalizes the name', async () => {
      repository.saveWithTranslations.mockImplementation((entity) =>
        Promise.resolve(buildAttribute(entity)),
      );

      const result = await service.create('prod-1', {
        name: '  Xuất xứ  ',
        value: '  Việt Nam  ',
      });

      expect(result.name).toBe('Xuất xứ');
      expect(result.value).toBe('Việt Nam');
    });

    it('converts a unique-name database violation into 409 Conflict', async () => {
      repository.saveWithTranslations.mockRejectedValue(buildUniqueViolation());
      await expect(
        service.create('prod-1', {
          name: 'Trùng',
          value: 'X',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('rejects an empty payload (400)', async () => {
      repository.findById.mockResolvedValue(buildAttribute());
      await expect(service.update('prod-1', 'attr-1', {})).rejects.toThrow(
        BadRequestException,
      );
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('throws 404 when the attribute belongs to a different product', async () => {
      repository.findById.mockResolvedValue(
        buildAttribute({ productId: 'other-product' }),
      );
      await expect(
        service.update('prod-1', 'attr-1', { value: 'X' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('re-normalizes the name when it changes', async () => {
      repository.findById.mockResolvedValue(buildAttribute());
      repository.saveWithTranslations.mockImplementation((entity) =>
        Promise.resolve(entity),
      );

      const result = await service.update('prod-1', 'attr-1', {
        name: 'Chất liệu',
      });

      expect(result.name).toBe('Chất liệu');
    });

    it('converts a unique-name database violation into 409 Conflict', async () => {
      repository.findById.mockResolvedValue(buildAttribute());
      repository.saveWithTranslations.mockRejectedValue(buildUniqueViolation());
      await expect(
        service.update('prod-1', 'attr-1', { name: 'Trùng' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('soft-deletes an owned attribute', async () => {
      repository.findById.mockResolvedValue(buildAttribute());
      await service.remove('prod-1', 'attr-1');
      expect(repository.softDelete).toHaveBeenCalledWith('attr-1');
    });

    it('throws 404 for an attribute belonging to a different product', async () => {
      repository.findById.mockResolvedValue(
        buildAttribute({ productId: 'other-product' }),
      );
      await expect(service.remove('prod-1', 'attr-1')).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.softDelete).not.toHaveBeenCalled();
    });
  });

  describe('listPublic', () => {
    it('only requests visible attributes', async () => {
      repository.findByProductId.mockResolvedValue([]);
      await service.listPublic('prod-1');
      expect(repository.findByProductId).toHaveBeenCalledWith('prod-1', true);
    });
  });

  describe('content translations (Ch20-B206)', () => {
    it('rejects an unsupported locale on create', async () => {
      await expect(
        service.create('prod-1', {
          name: 'Xuất xứ',
          value: 'Việt Nam',
          translations: [{ locale: 'fr', name: 'Origine', value: 'Vietnam' }],
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('rejects a duplicate locale within the same payload on create', async () => {
      await expect(
        service.create('prod-1', {
          name: 'Xuất xứ',
          value: 'Việt Nam',
          translations: [
            { locale: 'en', name: 'A', value: 'A' },
            { locale: 'en', name: 'B', value: 'B' },
          ],
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('requires BOTH name and value for a brand-new translation locale on create', async () => {
      await expect(
        service.create('prod-1', {
          name: 'Xuất xứ',
          value: 'Việt Nam',
          translations: [{ locale: 'en', name: 'Origin' }],
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(repository.saveWithTranslations).not.toHaveBeenCalled();
    });

    it('update allows patching only value for a locale that already has a row', async () => {
      repository.findById.mockResolvedValue(buildAttribute());
      repository.findTranslationsByAttributeId.mockResolvedValue([
        {
          attributeId: 'attr-1',
          locale: 'en',
          name: 'Origin',
          value: 'Old',
        } as any,
      ]);
      repository.saveWithTranslations.mockImplementation((entity) =>
        Promise.resolve(entity),
      );

      await service.update('prod-1', 'attr-1', {
        translations: [{ locale: 'en', value: 'New' }],
      });

      expect(repository.saveWithTranslations).toHaveBeenCalledWith(
        expect.anything(),
        [{ locale: 'en', name: undefined, value: 'New' }],
      );
    });

    it('a DB-race duplicate-locale violation maps to 409 TRANSLATION_LOCALE_DUPLICATE', async () => {
      repository.saveWithTranslations.mockRejectedValue(
        buildUniqueViolation(
          'UQ_product_attribute_translations_attribute_id_locale',
        ),
      );
      await expect(
        service.create('prod-1', {
          name: 'Xuất xứ',
          value: 'Việt Nam',
          translations: [{ locale: 'en', name: 'Origin', value: 'Vietnam' }],
        }),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('batch-loads translations in O(1) queries for list()', async () => {
      repository.findByProductId.mockResolvedValue([
        buildAttribute({ id: 'a1' }),
        buildAttribute({ id: 'a2' }),
      ]);
      await service.listForAdmin('prod-1');
      expect(repository.findTranslationsByAttributeIds).toHaveBeenCalledTimes(
        1,
      );
    });

    it('falls back requested -> vi -> base column', async () => {
      repository.findByProductId.mockResolvedValue([buildAttribute()]);
      repository.findTranslationsByAttributeIds.mockResolvedValue([
        {
          attributeId: 'attr-1',
          locale: 'vi',
          name: 'Xuất xứ VI',
          value: 'Việt Nam VI',
        } as any,
      ]);

      const result = await service.listForAdmin('prod-1');

      expect(result[0].name).toBe('Xuất xứ VI');
      expect(result[0].value).toBe('Việt Nam VI');
      expect(result[0].resolvedLocale).toBe('vi');
    });
  });
});
