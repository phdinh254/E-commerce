import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProductAttributeEntity } from './entities/product-attribute.entity';
import { ProductAttributeTranslationEntity } from './entities/product-attribute-translation.entity';

/** One `translations` payload item after DTO validation, before the
 * repository decides whether it's a create-or-update per locale. Mirrors
 * CategoryTranslationUpsertInput. */
export interface ProductAttributeTranslationUpsertInput {
  locale: string;
  name?: string;
  value?: string;
}

@Injectable()
export class ProductAttributesRepository {
  constructor(
    @InjectRepository(ProductAttributeEntity)
    private readonly repository: Repository<ProductAttributeEntity>,
    @InjectRepository(ProductAttributeTranslationEntity)
    private readonly translationRepository: Repository<ProductAttributeTranslationEntity>,
  ) {}

  create(data: Partial<ProductAttributeEntity>): ProductAttributeEntity {
    return this.repository.create(data);
  }

  save(entity: ProductAttributeEntity): Promise<ProductAttributeEntity> {
    return this.repository.save(entity);
  }

  findById(id: string): Promise<ProductAttributeEntity | null> {
    return this.repository.findOne({ where: { id } });
  }

  findByProductId(
    productId: string,
    visibleOnly: boolean,
  ): Promise<ProductAttributeEntity[]> {
    return this.repository.find({
      where: visibleOnly ? { productId, isVisible: true } : { productId },
      order: { displayOrder: 'ASC', name: 'ASC', id: 'ASC' },
    });
  }

  async softDelete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  /**
   * Ch20-B206 — batch-loads translation rows for a set of attributes,
   * restricted to `locales`. One query regardless of N — mirrors
   * CategoriesRepository.findTranslationsByCategoryIds exactly.
   */
  findTranslationsByAttributeIds(
    attributeIds: string[],
    locales: string[],
  ): Promise<ProductAttributeTranslationEntity[]> {
    if (attributeIds.length === 0 || locales.length === 0) {
      return Promise.resolve([]);
    }
    return this.translationRepository.find({
      where: { attributeId: In(attributeIds), locale: In(locales) },
    });
  }

  /** All translation rows for a single attribute — used by the write path
   * to decide, per requested locale, whether it's a create or a merge. */
  findTranslationsByAttributeId(
    attributeId: string,
  ): Promise<ProductAttributeTranslationEntity[]> {
    return this.translationRepository.find({ where: { attributeId } });
  }

  /**
   * Ch20-B206 — saves the ProductAttribute base row and upserts (merge
   * semantics — a locale not present in `translations` is left untouched)
   * its translation rows in ONE transaction. Mirrors
   * CategoriesRepository.saveWithTranslations exactly.
   *
   * `translations[].name` AND `.value` MUST both be present when the
   * (attributeId, locale) pair does not exist yet (both NOT NULL) — the
   * caller (ProductAttributesService) validates this ahead of time; this
   * method still guards against it defensively.
   */
  async saveWithTranslations(
    attribute: ProductAttributeEntity,
    translations: ProductAttributeTranslationUpsertInput[],
  ): Promise<ProductAttributeEntity> {
    return this.repository.manager.transaction(async (manager) => {
      const attributeRepo = manager.getRepository(ProductAttributeEntity);
      const translationRepo = manager.getRepository(
        ProductAttributeTranslationEntity,
      );

      const saved = await attributeRepo.save(attribute);

      for (const item of translations) {
        const locale = item.locale.toLowerCase();
        const existing = await translationRepo.findOne({
          where: { attributeId: saved.id, locale },
        });

        if (existing) {
          if (item.name !== undefined) existing.name = item.name;
          if (item.value !== undefined) existing.value = item.value;
          await translationRepo.save(existing);
        } else {
          if (
            !item.name ||
            !item.name.trim() ||
            !item.value ||
            !item.value.trim()
          ) {
            throw new Error(
              `Cannot create product_attribute_translations row for locale "${locale}" without both name and value`,
            );
          }
          await translationRepo.save(
            translationRepo.create({
              attributeId: saved.id,
              locale,
              name: item.name,
              value: item.value,
            }),
          );
        }
      }

      return saved;
    });
  }
}
