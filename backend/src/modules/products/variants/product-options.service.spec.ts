import { ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { I18nService } from 'nestjs-i18n';
import { QueryFailedError } from 'typeorm';
import { ProductOptionsService } from './product-options.service';
import { ProductOptionsRepository } from './product-options.repository';
import { ProductsService } from '../products.service';
import { ProductOptionEntity } from './entities/product-option.entity';
import { ProductOptionValueEntity } from './entities/product-option-value.entity';
import { ProductEntity } from '../entities/product.entity';

function buildProduct(): ProductEntity {
  return { id: 'prod-1', sku: 'PARENT-SKU' } as ProductEntity;
}

function buildOption(
  overrides: Partial<ProductOptionEntity> = {},
): ProductOptionEntity {
  return {
    id: 'opt-1',
    productId: 'prod-1',
    name: 'Màu sắc',
    normalizedName: 'màu sắc',
    displayOrder: 0,
    values: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as ProductOptionEntity;
}

function buildUniqueViolation(): QueryFailedError {
  const error = new QueryFailedError('INSERT', [], new Error('duplicate'));
  (error as unknown as { code: string }).code = '23505';
  return error;
}

describe('ProductOptionsService', () => {
  let repository: jest.Mocked<
    Pick<
      ProductOptionsRepository,
      | 'countVariantsByProductId'
      | 'findByProductId'
      | 'findValuesByOptionIds'
      | 'findOptionById'
      | 'createOptionWithValues'
      | 'addValue'
      | 'findTranslationsByOptionIds'
      | 'findTranslationsByValueIds'
    >
  >;
  let productsService: jest.Mocked<
    Pick<ProductsService, 'getManageableOrThrow' | 'getPublicOrThrow'>
  >;
  let service: ProductOptionsService;

  beforeEach(() => {
    repository = {
      countVariantsByProductId: jest.fn().mockResolvedValue(0),
      findByProductId: jest.fn(),
      findValuesByOptionIds: jest.fn(),
      findOptionById: jest.fn(),
      createOptionWithValues: jest.fn(),
      addValue: jest.fn(),
      findTranslationsByOptionIds: jest.fn().mockResolvedValue([]),
      findTranslationsByValueIds: jest.fn().mockResolvedValue([]),
    };
    productsService = {
      getManageableOrThrow: jest.fn().mockResolvedValue(buildProduct()),
      getPublicOrThrow: jest.fn().mockResolvedValue(buildProduct()),
    };
    const configService = {
      get: jest.fn(() => ({
        fallbackLanguage: 'vi',
        supportedLanguages: ['vi', 'en'],
      })),
    } as unknown as ConfigService;
    service = new ProductOptionsService(
      repository as unknown as ProductOptionsRepository,
      productsService as unknown as ProductsService,
      { translate: jest.fn((key: string) => key) } as unknown as I18nService,
      configService,
    );
  });

  describe('createOption', () => {
    it('trims and normalizes the option name and each value', async () => {
      repository.createOptionWithValues.mockImplementation((data) =>
        Promise.resolve(
          buildOption({
            name: data.name,
            normalizedName: data.normalizedName,
            values: data.values.map((v, i) => ({
              id: `val-${i}`,
              ...v,
            })) as ProductOptionValueEntity[],
          }),
        ),
      );

      const result = await service.createOption('prod-1', {
        name: '  Màu sắc  ',
        values: [{ value: '  Đỏ  ' }, { value: 'Xanh' }],
      });

      expect(result.name).toBe('Màu sắc');
      expect(result.values.map((v) => v.value)).toEqual(['Đỏ', 'Xanh']);
    });

    it('rejects when the product already has at least one variant (409)', async () => {
      repository.countVariantsByProductId.mockResolvedValue(1);

      await expect(
        service.createOption('prod-1', {
          name: 'Kích thước',
          values: [{ value: 'M' }],
        }),
      ).rejects.toThrow(ConflictException);
      expect(repository.createOptionWithValues).not.toHaveBeenCalled();
    });

    it('rejects duplicate values within the same request after normalization (409)', async () => {
      await expect(
        service.createOption('prod-1', {
          name: 'Màu sắc',
          values: [{ value: 'Đỏ' }, { value: '  đỏ  ' }],
        }),
      ).rejects.toThrow(ConflictException);
      expect(repository.createOptionWithValues).not.toHaveBeenCalled();
    });

    it('converts a unique-name/value database violation into 409 Conflict', async () => {
      repository.createOptionWithValues.mockRejectedValue(
        buildUniqueViolation(),
      );

      await expect(
        service.createOption('prod-1', {
          name: 'Trùng',
          values: [{ value: 'X' }],
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('addValue', () => {
    it('rejects when the option does not belong to the product in the URL', async () => {
      repository.findOptionById.mockResolvedValue(
        buildOption({ productId: 'other-product' }),
      );

      await expect(
        service.addValue('prod-1', 'opt-1', { value: 'Vàng' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects when the option does not exist', async () => {
      repository.findOptionById.mockResolvedValue(null);
      await expect(
        service.addValue('prod-1', 'missing', { value: 'Vàng' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('trims and normalizes the value before creating it', async () => {
      repository.findOptionById.mockResolvedValue(buildOption());
      repository.addValue.mockImplementation((data) =>
        Promise.resolve({ id: 'val-new', ...data } as ProductOptionValueEntity),
      );

      const result = await service.addValue('prod-1', 'opt-1', {
        value: '  Vàng  ',
      });

      expect(result.value).toBe('Vàng');
      expect(repository.addValue).toHaveBeenCalledWith(
        expect.objectContaining({ normalizedValue: 'vàng' }),
      );
    });

    it('converts a duplicate-value database violation into 409 Conflict', async () => {
      repository.findOptionById.mockResolvedValue(buildOption());
      repository.addValue.mockRejectedValue(buildUniqueViolation());

      await expect(
        service.addValue('prod-1', 'opt-1', { value: 'Đỏ' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('listOptions', () => {
    it('returns options sorted with their values, grouped correctly', async () => {
      const optionA = buildOption({ id: 'opt-a', displayOrder: 1 });
      const optionB = buildOption({ id: 'opt-b', displayOrder: 0 });
      repository.findByProductId.mockResolvedValue([optionA, optionB]);
      repository.findValuesByOptionIds.mockResolvedValue([
        {
          id: 'val-1',
          optionId: 'opt-a',
          value: 'X',
          displayOrder: 0,
        } as ProductOptionValueEntity,
        {
          id: 'val-2',
          optionId: 'opt-b',
          value: 'Y',
          displayOrder: 0,
        } as ProductOptionValueEntity,
      ]);

      const result = await service.listOptions('prod-1');

      expect(result).toHaveLength(2);
      expect(result.find((o) => o.id === 'opt-a')?.values).toEqual([
        { id: 'val-1', value: 'X', displayOrder: 0, resolvedLocale: 'vi' },
      ]);
    });

    it('batch-loads translations in O(1) queries regardless of option/value count', async () => {
      const optionA = buildOption({ id: 'opt-a', displayOrder: 0 });
      const optionB = buildOption({ id: 'opt-b', displayOrder: 1 });
      repository.findByProductId.mockResolvedValue([optionA, optionB]);
      repository.findValuesByOptionIds.mockResolvedValue([
        {
          id: 'val-1',
          optionId: 'opt-a',
          value: 'X',
          displayOrder: 0,
        } as ProductOptionValueEntity,
        {
          id: 'val-2',
          optionId: 'opt-b',
          value: 'Y',
          displayOrder: 0,
        } as ProductOptionValueEntity,
      ]);

      await service.listOptions('prod-1');

      expect(repository.findTranslationsByOptionIds).toHaveBeenCalledTimes(1);
      expect(repository.findTranslationsByValueIds).toHaveBeenCalledTimes(1);
    });

    it('returns an empty array for a product with no options', async () => {
      repository.findByProductId.mockResolvedValue([]);
      const result = await service.listOptions('prod-1');
      expect(result).toEqual([]);
    });
  });

  describe('listOptionsForAdmin', () => {
    it('works for an INACTIVE product, unlike the public listOptions (which 404s for the same product)', async () => {
      repository.findByProductId.mockResolvedValue([buildOption()]);
      repository.findValuesByOptionIds.mockResolvedValue([]);
      productsService.getPublicOrThrow.mockRejectedValue(
        new NotFoundException(),
      );

      const result = await service.listOptionsForAdmin('prod-1');
      expect(result).toHaveLength(1);
      expect(productsService.getManageableOrThrow).toHaveBeenCalledWith(
        'prod-1',
      );

      await expect(service.listOptions('prod-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('404s for a nonexistent/soft-deleted product', async () => {
      productsService.getManageableOrThrow.mockRejectedValue(
        new NotFoundException(),
      );

      await expect(service.listOptionsForAdmin('missing')).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.findByProductId).not.toHaveBeenCalled();
    });
  });

  describe('content translations (Ch20-B206)', () => {
    it('rejects an unsupported locale in an option translations item', async () => {
      await expect(
        service.createOption('prod-1', {
          name: 'Màu sắc',
          values: [{ value: 'Đỏ' }],
          translations: [{ locale: 'fr', name: 'Couleur' }],
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(repository.createOptionWithValues).not.toHaveBeenCalled();
    });

    it('rejects a duplicate locale within an option translations payload', async () => {
      await expect(
        service.createOption('prod-1', {
          name: 'Màu sắc',
          values: [{ value: 'Đỏ' }],
          translations: [
            { locale: 'en', name: 'A' },
            { locale: 'en', name: 'B' },
          ],
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(repository.createOptionWithValues).not.toHaveBeenCalled();
    });

    it('rejects an option translations item with no name (create-only, always a fresh row)', async () => {
      await expect(
        service.createOption('prod-1', {
          name: 'Màu sắc',
          values: [{ value: 'Đỏ' }],
          translations: [{ locale: 'en' }],
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(repository.createOptionWithValues).not.toHaveBeenCalled();
    });

    it('rejects a value translations item with no value', async () => {
      await expect(
        service.createOption('prod-1', {
          name: 'Màu sắc',
          values: [{ value: 'Đỏ', translations: [{ locale: 'en' }] }],
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(repository.createOptionWithValues).not.toHaveBeenCalled();
    });

    it('falls back requested -> vi -> base column for option name and value', async () => {
      const optionA = buildOption({ id: 'opt-a', name: 'Màu sắc' });
      repository.findByProductId.mockResolvedValue([optionA]);
      repository.findValuesByOptionIds.mockResolvedValue([
        {
          id: 'val-1',
          optionId: 'opt-a',
          value: 'Đỏ',
          displayOrder: 0,
        } as ProductOptionValueEntity,
      ]);
      repository.findTranslationsByOptionIds.mockResolvedValue([
        { optionId: 'opt-a', locale: 'vi', name: 'Màu sắc VI' } as any,
      ]);
      repository.findTranslationsByValueIds.mockResolvedValue([]);

      const result = await service.listOptions('prod-1');

      expect(result[0].name).toBe('Màu sắc VI');
      expect(result[0].resolvedLocale).toBe('vi');
      expect(result[0].values[0].value).toBe('Đỏ');
      expect(result[0].values[0].resolvedLocale).toBe('vi');
    });
  });
});
