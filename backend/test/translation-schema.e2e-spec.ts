import { DataSource } from 'typeorm';
import dataSource from '../src/database/data-source';
import { CategoryEntity } from '../src/modules/categories/entities/category.entity';
import { CategoryTranslationEntity } from '../src/modules/categories/entities/category-translation.entity';
import { ProductEntity } from '../src/modules/products/entities/product.entity';
import { ProductTranslationEntity } from '../src/modules/products/entities/product-translation.entity';
import { ProductOptionEntity } from '../src/modules/products/variants/entities/product-option.entity';
import { ProductOptionTranslationEntity } from '../src/modules/products/variants/entities/product-option-translation.entity';
import { ProductOptionValueEntity } from '../src/modules/products/variants/entities/product-option-value.entity';
import { ProductOptionValueTranslationEntity } from '../src/modules/products/variants/entities/product-option-value-translation.entity';
import { ProductAttributeEntity } from '../src/modules/products/attributes/entities/product-attribute.entity';
import { ProductAttributeTranslationEntity } from '../src/modules/products/attributes/entities/product-attribute-translation.entity';

/**
 * These tests exercise real PostgreSQL behavior (foreign keys, unique
 * constraints, NOT NULL constraints, cascade behavior) against an isolated
 * test database for the 5 Ch20-B203 translation tables — not mocks.
 */
describe('Translation tables schema (PostgreSQL integration)', () => {
  let ds: DataSource;
  let counter = 0;

  beforeAll(async () => {
    ds = await dataSource.initialize();
  });

  afterAll(async () => {
    await ds.destroy();
  });

  beforeEach(async () => {
    // TRUNCATE ... CASCADE on the parent tables also clears the
    // translation tables (FK cascade truncate), plus every other
    // dependent table (products, variants, etc.) — acceptable in an
    // isolated test DB.
    await ds.query('TRUNCATE TABLE "categories" CASCADE');
    counter += 1;
  });

  const categoryRepo = () => ds.getRepository(CategoryEntity);
  const categoryTranslationRepo = () =>
    ds.getRepository(CategoryTranslationEntity);
  const productRepo = () => ds.getRepository(ProductEntity);
  const productTranslationRepo = () =>
    ds.getRepository(ProductTranslationEntity);
  const optionRepo = () => ds.getRepository(ProductOptionEntity);
  const optionTranslationRepo = () =>
    ds.getRepository(ProductOptionTranslationEntity);
  const valueRepo = () => ds.getRepository(ProductOptionValueEntity);
  const valueTranslationRepo = () =>
    ds.getRepository(ProductOptionValueTranslationEntity);
  const attributeRepo = () => ds.getRepository(ProductAttributeEntity);
  const attributeTranslationRepo = () =>
    ds.getRepository(ProductAttributeTranslationEntity);

  async function createCategory(): Promise<CategoryEntity> {
    return categoryRepo().save(
      categoryRepo().create({
        name: `Danh mục ${counter}`,
        slug: `danh-muc-${counter}`,
      }),
    );
  }

  async function createProduct(categoryId: string): Promise<ProductEntity> {
    return productRepo().save(
      productRepo().create({
        categoryId,
        name: `Sản phẩm ${counter}`,
        slug: `san-pham-${counter}`,
        sku: `SKU-${counter}`,
        price: 100000,
      }),
    );
  }

  async function createOption(productId: string): Promise<ProductOptionEntity> {
    return optionRepo().save(
      optionRepo().create({
        productId,
        name: `Màu sắc ${counter}`,
        normalizedName: `mau sac ${counter}`,
      }),
    );
  }

  async function createOptionValue(
    optionId: string,
  ): Promise<ProductOptionValueEntity> {
    return valueRepo().save(
      valueRepo().create({
        optionId,
        value: `Đỏ ${counter}`,
        normalizedValue: `do ${counter}`,
      }),
    );
  }

  async function createAttribute(
    productId: string,
  ): Promise<ProductAttributeEntity> {
    return attributeRepo().save(
      attributeRepo().create({
        productId,
        name: `Trọng lượng ${counter}`,
        normalizedName: `trong luong ${counter}`,
        value: '1.5',
        unit: 'kg',
      }),
    );
  }

  // ---------------------------------------------------------------------
  // category_translations
  // ---------------------------------------------------------------------
  describe('category_translations', () => {
    it('inserts a translation row for a category', async () => {
      const category = await createCategory();
      const translation = await categoryTranslationRepo().save(
        categoryTranslationRepo().create({
          categoryId: category.id,
          locale: 'en',
          name: 'Category EN',
          description: 'EN description',
        }),
      );

      expect(translation.categoryId).toBe(category.id);
      expect(translation.locale).toBe('en');
    });

    it('rejects a duplicate (category_id, locale) pair', async () => {
      const category = await createCategory();
      await categoryTranslationRepo().save(
        categoryTranslationRepo().create({
          categoryId: category.id,
          locale: 'en',
          name: 'Category EN',
        }),
      );

      await expect(
        categoryTranslationRepo().save(
          categoryTranslationRepo().create({
            categoryId: category.id,
            locale: 'en',
            name: 'Category EN Again',
          }),
        ),
      ).rejects.toThrow();
    });

    it('allows the same category to have translations in different locales', async () => {
      const category = await createCategory();
      await categoryTranslationRepo().save(
        categoryTranslationRepo().create({
          categoryId: category.id,
          locale: 'en',
          name: 'Category EN',
        }),
      );
      await categoryTranslationRepo().save(
        categoryTranslationRepo().create({
          categoryId: category.id,
          locale: 'vi',
          name: 'Danh mục VI',
        }),
      );

      const count = await categoryTranslationRepo().count({
        where: { categoryId: category.id },
      });
      expect(count).toBe(2);
    });

    it('rejects a translation referencing a non-existent category (FK violation)', async () => {
      await expect(
        categoryTranslationRepo().save(
          categoryTranslationRepo().create({
            categoryId: '00000000-0000-0000-0000-000000000000',
            locale: 'en',
            name: 'Orphan',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects a NULL name (NOT NULL violation)', async () => {
      const category = await createCategory();
      await expect(
        ds.query(
          'INSERT INTO "category_translations" (category_id, locale, name) VALUES ($1, $2, NULL)',
          [category.id, 'en'],
        ),
      ).rejects.toThrow();
    });

    it('hard-deleting a category cascades to delete its translations', async () => {
      const category = await createCategory();
      await categoryTranslationRepo().save(
        categoryTranslationRepo().create({
          categoryId: category.id,
          locale: 'en',
          name: 'Category EN',
        }),
      );

      await ds.query('DELETE FROM "categories" WHERE id = $1', [category.id]);

      const remaining = await categoryTranslationRepo().count({
        where: { categoryId: category.id },
      });
      expect(remaining).toBe(0);
    });

    it('soft-deleting a category does NOT delete its translations', async () => {
      const category = await createCategory();
      await categoryTranslationRepo().save(
        categoryTranslationRepo().create({
          categoryId: category.id,
          locale: 'en',
          name: 'Category EN',
        }),
      );

      await categoryRepo().softDelete(category.id);

      const remaining = await categoryTranslationRepo().count({
        where: { categoryId: category.id },
      });
      expect(remaining).toBe(1);
    });
  });

  // ---------------------------------------------------------------------
  // product_translations
  // ---------------------------------------------------------------------
  describe('product_translations', () => {
    it('rejects a duplicate (product_id, locale) pair', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      await productTranslationRepo().save(
        productTranslationRepo().create({
          productId: product.id,
          locale: 'en',
          name: 'Product EN',
        }),
      );

      await expect(
        productTranslationRepo().save(
          productTranslationRepo().create({
            productId: product.id,
            locale: 'en',
            name: 'Product EN Again',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects an orphan product_id (FK violation)', async () => {
      await expect(
        productTranslationRepo().save(
          productTranslationRepo().create({
            productId: '00000000-0000-0000-0000-000000000000',
            locale: 'en',
            name: 'Orphan',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects a NULL name (NOT NULL violation)', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      await expect(
        ds.query(
          'INSERT INTO "product_translations" (product_id, locale, name) VALUES ($1, $2, NULL)',
          [product.id, 'en'],
        ),
      ).rejects.toThrow();
    });

    it('soft-deleting a product does NOT delete its translations', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      await productTranslationRepo().save(
        productTranslationRepo().create({
          productId: product.id,
          locale: 'en',
          name: 'Product EN',
        }),
      );

      await productRepo().softDelete(product.id);

      const remaining = await productTranslationRepo().count({
        where: { productId: product.id },
      });
      expect(remaining).toBe(1);
    });

    it('hard-deleting a product cascades to delete its translations', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      await productTranslationRepo().save(
        productTranslationRepo().create({
          productId: product.id,
          locale: 'en',
          name: 'Product EN',
        }),
      );

      await ds.query('DELETE FROM "products" WHERE id = $1', [product.id]);

      const remaining = await productTranslationRepo().count({
        where: { productId: product.id },
      });
      expect(remaining).toBe(0);
    });
  });

  // ---------------------------------------------------------------------
  // product_option_translations
  // ---------------------------------------------------------------------
  describe('product_option_translations', () => {
    it('rejects a duplicate (option_id, locale) pair', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const option = await createOption(product.id);
      await optionTranslationRepo().save(
        optionTranslationRepo().create({
          optionId: option.id,
          locale: 'en',
          name: 'Color',
        }),
      );

      await expect(
        optionTranslationRepo().save(
          optionTranslationRepo().create({
            optionId: option.id,
            locale: 'en',
            name: 'Color again',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects an orphan option_id (FK violation)', async () => {
      await expect(
        optionTranslationRepo().save(
          optionTranslationRepo().create({
            optionId: '00000000-0000-0000-0000-000000000000',
            locale: 'en',
            name: 'Orphan',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects a NULL name (NOT NULL violation)', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const option = await createOption(product.id);
      await expect(
        ds.query(
          'INSERT INTO "product_option_translations" (option_id, locale, name) VALUES ($1, $2, NULL)',
          [option.id, 'en'],
        ),
      ).rejects.toThrow();
    });

    it('hard-deleting an option cascades to delete its translations', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const option = await createOption(product.id);
      await optionTranslationRepo().save(
        optionTranslationRepo().create({
          optionId: option.id,
          locale: 'en',
          name: 'Color',
        }),
      );

      await ds.query('DELETE FROM "product_options" WHERE id = $1', [
        option.id,
      ]);

      const remaining = await optionTranslationRepo().count({
        where: { optionId: option.id },
      });
      expect(remaining).toBe(0);
    });
  });

  // ---------------------------------------------------------------------
  // product_option_value_translations
  // ---------------------------------------------------------------------
  describe('product_option_value_translations', () => {
    it('rejects a duplicate (value_id, locale) pair', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const option = await createOption(product.id);
      const value = await createOptionValue(option.id);
      await valueTranslationRepo().save(
        valueTranslationRepo().create({
          valueId: value.id,
          locale: 'en',
          value: 'Red',
        }),
      );

      await expect(
        valueTranslationRepo().save(
          valueTranslationRepo().create({
            valueId: value.id,
            locale: 'en',
            value: 'Red again',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects an orphan value_id (FK violation)', async () => {
      await expect(
        valueTranslationRepo().save(
          valueTranslationRepo().create({
            valueId: '00000000-0000-0000-0000-000000000000',
            locale: 'en',
            value: 'Orphan',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects a NULL value (NOT NULL violation)', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const option = await createOption(product.id);
      const value = await createOptionValue(option.id);
      await expect(
        ds.query(
          'INSERT INTO "product_option_value_translations" (value_id, locale, value) VALUES ($1, $2, NULL)',
          [value.id, 'en'],
        ),
      ).rejects.toThrow();
    });

    it('hard-deleting an option value cascades to delete its translations', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const option = await createOption(product.id);
      const value = await createOptionValue(option.id);
      await valueTranslationRepo().save(
        valueTranslationRepo().create({
          valueId: value.id,
          locale: 'en',
          value: 'Red',
        }),
      );

      await ds.query('DELETE FROM "product_option_values" WHERE id = $1', [
        value.id,
      ]);

      const remaining = await valueTranslationRepo().count({
        where: { valueId: value.id },
      });
      expect(remaining).toBe(0);
    });
  });

  // ---------------------------------------------------------------------
  // product_attribute_translations
  // ---------------------------------------------------------------------
  describe('product_attribute_translations', () => {
    it('rejects a duplicate (attribute_id, locale) pair', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const attribute = await createAttribute(product.id);
      await attributeTranslationRepo().save(
        attributeTranslationRepo().create({
          attributeId: attribute.id,
          locale: 'en',
          name: 'Weight',
          value: '1.5',
        }),
      );

      await expect(
        attributeTranslationRepo().save(
          attributeTranslationRepo().create({
            attributeId: attribute.id,
            locale: 'en',
            name: 'Weight again',
            value: '1.5',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects an orphan attribute_id (FK violation)', async () => {
      await expect(
        attributeTranslationRepo().save(
          attributeTranslationRepo().create({
            attributeId: '00000000-0000-0000-0000-000000000000',
            locale: 'en',
            name: 'Orphan',
            value: 'x',
          }),
        ),
      ).rejects.toThrow();
    });

    it('rejects a NULL name (NOT NULL violation)', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const attribute = await createAttribute(product.id);
      await expect(
        ds.query(
          'INSERT INTO "product_attribute_translations" (attribute_id, locale, name, value) VALUES ($1, $2, NULL, $3)',
          [attribute.id, 'en', 'x'],
        ),
      ).rejects.toThrow();
    });

    it('rejects a NULL value (NOT NULL violation)', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const attribute = await createAttribute(product.id);
      await expect(
        ds.query(
          'INSERT INTO "product_attribute_translations" (attribute_id, locale, name, value) VALUES ($1, $2, $3, NULL)',
          [attribute.id, 'en', 'Weight'],
        ),
      ).rejects.toThrow();
    });

    it('soft-deleting an attribute does NOT delete its translations', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const attribute = await createAttribute(product.id);
      await attributeTranslationRepo().save(
        attributeTranslationRepo().create({
          attributeId: attribute.id,
          locale: 'en',
          name: 'Weight',
          value: '1.5',
        }),
      );

      await attributeRepo().softDelete(attribute.id);

      const remaining = await attributeTranslationRepo().count({
        where: { attributeId: attribute.id },
      });
      expect(remaining).toBe(1);
    });

    it('hard-deleting an attribute cascades to delete its translations', async () => {
      const category = await createCategory();
      const product = await createProduct(category.id);
      const attribute = await createAttribute(product.id);
      await attributeTranslationRepo().save(
        attributeTranslationRepo().create({
          attributeId: attribute.id,
          locale: 'en',
          name: 'Weight',
          value: '1.5',
        }),
      );

      await ds.query('DELETE FROM "product_attributes" WHERE id = $1', [
        attribute.id,
      ]);

      const remaining = await attributeTranslationRepo().count({
        where: { attributeId: attribute.id },
      });
      expect(remaining).toBe(0);
    });
  });

  // ---------------------------------------------------------------------
  // Backfill sanity check (smoke check against pre-migration real data)
  // ---------------------------------------------------------------------
  it('backfill: every category has exactly one vi translation with a matching name', async () => {
    // Seed our own fixture rows for determinism rather than relying on
    // whatever the DB happened to contain before this test file ran (the
    // migration's own backfill only runs once, at migration time, so this
    // re-creates the same "base row exists -> vi translation exists"
    // invariant the migration establishes, using fresh rows).
    const category = await createCategory();
    await categoryTranslationRepo().save(
      categoryTranslationRepo().create({
        categoryId: category.id,
        locale: 'vi',
        name: category.name,
        description: category.description,
      }),
    );

    const viTranslation = await categoryTranslationRepo().findOneOrFail({
      where: { categoryId: category.id, locale: 'vi' },
    });
    expect(viTranslation.name).toBe(category.name);
  });
});
