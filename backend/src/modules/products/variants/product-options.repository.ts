import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProductOptionEntity } from './entities/product-option.entity';
import { ProductOptionValueEntity } from './entities/product-option-value.entity';
import { ProductOptionTranslationEntity } from './entities/product-option-translation.entity';
import { ProductOptionValueTranslationEntity } from './entities/product-option-value-translation.entity';
import { ProductVariantEntity } from './entities/product-variant.entity';

/** One `translations` payload item for an option, after DTO validation.
 * Mirrors CategoryTranslationUpsertInput. Create-only today (ProductOption
 * has no update endpoint), so every upsert here is in practice a fresh
 * insert — the "existing" merge branch exists only for forward-compat /
 * defensive symmetry with Category/Product's shared repository shape. */
export interface ProductOptionTranslationUpsertInput {
  locale: string;
  name?: string;
}

/** Same shape as ProductOptionTranslationUpsertInput, for a value's `value`. */
export interface ProductOptionValueTranslationUpsertInput {
  locale: string;
  value?: string;
}

@Injectable()
export class ProductOptionsRepository {
  constructor(
    @InjectRepository(ProductOptionEntity)
    private readonly optionsRepository: Repository<ProductOptionEntity>,
    @InjectRepository(ProductOptionValueEntity)
    private readonly valuesRepository: Repository<ProductOptionValueEntity>,
    @InjectRepository(ProductOptionTranslationEntity)
    private readonly optionTranslationRepository: Repository<ProductOptionTranslationEntity>,
    @InjectRepository(ProductOptionValueTranslationEntity)
    private readonly valueTranslationRepository: Repository<ProductOptionValueTranslationEntity>,
    @InjectRepository(ProductVariantEntity)
    private readonly variantsRepository: Repository<ProductVariantEntity>,
  ) {}

  countByProductId(productId: string): Promise<number> {
    return this.optionsRepository.count({ where: { productId } });
  }

  countVariantsByProductId(productId: string): Promise<number> {
    return this.variantsRepository.count({ where: { productId } });
  }

  findByProductId(productId: string): Promise<ProductOptionEntity[]> {
    return this.optionsRepository.find({
      where: { productId },
      order: { displayOrder: 'ASC', name: 'ASC', id: 'ASC' },
    });
  }

  findValuesByOptionIds(
    optionIds: string[],
  ): Promise<ProductOptionValueEntity[]> {
    if (optionIds.length === 0) return Promise.resolve([]);
    return this.valuesRepository.find({
      where: { optionId: In(optionIds) },
      order: { displayOrder: 'ASC', value: 'ASC', id: 'ASC' },
    });
  }

  findOptionById(id: string): Promise<ProductOptionEntity | null> {
    return this.optionsRepository.findOne({ where: { id } });
  }

  findValuesByIds(ids: string[]): Promise<ProductOptionValueEntity[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.valuesRepository.find({ where: { id: In(ids) } });
  }

  /**
   * Ch20-B206 — batch-loads option-name translation rows for a set of
   * options, restricted to `locales` (typically [requestedLocale,
   * fallbackLocale]). One query regardless of N — mirrors
   * CategoriesRepository.findTranslationsByCategoryIds exactly. Caller must
   * not call this per-row in a loop.
   */
  findTranslationsByOptionIds(
    optionIds: string[],
    locales: string[],
  ): Promise<ProductOptionTranslationEntity[]> {
    if (optionIds.length === 0 || locales.length === 0) {
      return Promise.resolve([]);
    }
    return this.optionTranslationRepository.find({
      where: { optionId: In(optionIds), locale: In(locales) },
    });
  }

  /** Same batching shape as findTranslationsByOptionIds, for value rows. */
  findTranslationsByValueIds(
    valueIds: string[],
    locales: string[],
  ): Promise<ProductOptionValueTranslationEntity[]> {
    if (valueIds.length === 0 || locales.length === 0) {
      return Promise.resolve([]);
    }
    return this.valueTranslationRepository.find({
      where: { valueId: In(valueIds), locale: In(locales) },
    });
  }

  /**
   * Creates the option, every value, and their optional translations in ONE
   * transaction: any failure (including a 23505 unique-violation on either
   * translation table) rolls back the whole thing — an option is never left
   * committed with zero values, and a value is never left committed with a
   * half-written translation set.
   */
  async createOptionWithValues(data: {
    productId: string;
    name: string;
    normalizedName: string;
    displayOrder: number;
    translations: ProductOptionTranslationUpsertInput[];
    values: {
      value: string;
      normalizedValue: string;
      displayOrder: number;
      translations: ProductOptionValueTranslationUpsertInput[];
    }[];
  }): Promise<ProductOptionEntity> {
    return this.optionsRepository.manager.transaction(async (manager) => {
      const optionRepo = manager.getRepository(ProductOptionEntity);
      const valueRepo = manager.getRepository(ProductOptionValueEntity);
      const optionTranslationRepo = manager.getRepository(
        ProductOptionTranslationEntity,
      );
      const valueTranslationRepo = manager.getRepository(
        ProductOptionValueTranslationEntity,
      );

      const option = await optionRepo.save(
        optionRepo.create({
          productId: data.productId,
          name: data.name,
          normalizedName: data.normalizedName,
          displayOrder: data.displayOrder,
        }),
      );

      for (const item of data.translations) {
        await this.upsertOptionTranslation(
          optionTranslationRepo,
          option.id,
          item,
        );
      }

      const values = await valueRepo.save(
        data.values.map((v) =>
          valueRepo.create({
            optionId: option.id,
            value: v.value,
            normalizedValue: v.normalizedValue,
            displayOrder: v.displayOrder,
          }),
        ),
      );

      for (let i = 0; i < values.length; i += 1) {
        for (const item of data.values[i].translations) {
          await this.upsertValueTranslation(
            valueTranslationRepo,
            values[i].id,
            item,
          );
        }
      }

      option.values = values;
      return option;
    });
  }

  /**
   * Adds a single value (and its optional translations) to an existing
   * option, in one transaction — mirrors createOptionWithValues' policy.
   */
  async addValue(data: {
    optionId: string;
    value: string;
    normalizedValue: string;
    displayOrder: number;
    translations: ProductOptionValueTranslationUpsertInput[];
  }): Promise<ProductOptionValueEntity> {
    return this.valuesRepository.manager.transaction(async (manager) => {
      const valueRepo = manager.getRepository(ProductOptionValueEntity);
      const valueTranslationRepo = manager.getRepository(
        ProductOptionValueTranslationEntity,
      );

      const entity = await valueRepo.save(
        valueRepo.create({
          optionId: data.optionId,
          value: data.value,
          normalizedValue: data.normalizedValue,
          displayOrder: data.displayOrder,
        }),
      );

      for (const item of data.translations) {
        await this.upsertValueTranslation(
          valueTranslationRepo,
          entity.id,
          item,
        );
      }

      return entity;
    });
  }

  private async upsertOptionTranslation(
    repo: Repository<ProductOptionTranslationEntity>,
    optionId: string,
    item: ProductOptionTranslationUpsertInput,
  ): Promise<void> {
    const locale = item.locale.toLowerCase();
    const existing = await repo.findOne({ where: { optionId, locale } });

    if (existing) {
      if (item.name !== undefined) existing.name = item.name;
      await repo.save(existing);
      return;
    }

    if (!item.name || !item.name.trim()) {
      throw new Error(
        `Cannot create product_option_translations row for locale "${locale}" without a name`,
      );
    }
    await repo.save(repo.create({ optionId, locale, name: item.name }));
  }

  private async upsertValueTranslation(
    repo: Repository<ProductOptionValueTranslationEntity>,
    valueId: string,
    item: ProductOptionValueTranslationUpsertInput,
  ): Promise<void> {
    const locale = item.locale.toLowerCase();
    const existing = await repo.findOne({ where: { valueId, locale } });

    if (existing) {
      if (item.value !== undefined) existing.value = item.value;
      await repo.save(existing);
      return;
    }

    if (!item.value || !item.value.trim()) {
      throw new Error(
        `Cannot create product_option_value_translations row for locale "${locale}" without a value`,
      );
    }
    await repo.save(repo.create({ valueId, locale, value: item.value }));
  }
}
