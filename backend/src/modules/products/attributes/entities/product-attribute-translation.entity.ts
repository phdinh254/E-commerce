import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ProductAttributeEntity } from './product-attribute.entity';

/**
 * Localized: `name` (required label, varchar(100)) and `value` (required
 * free text, varchar(500)) — both required because the base
 * ProductAttributeEntity columns they mirror are themselves NOT NULL,
 * unlike Category.description/Product.shortDescription which are nullable
 * on the base entity too. `unit` (e.g. "kg", "cm") is treated as a
 * non-localized technical/measurement code and stays on
 * ProductAttributeEntity only.
 *
 * ProductAttributesService.remove() uses softDelete() (an UPDATE of
 * deleted_at), so `onDelete: 'CASCADE'` here — which only fires on a real
 * DELETE — never removes translations when an attribute is soft-deleted.
 * Same reasoning as CategoryTranslationEntity/ProductTranslationEntity.
 */
@Entity({ name: 'product_attribute_translations' })
@Index(
  'UQ_product_attribute_translations_attribute_id_locale',
  ['attributeId', 'locale'],
  { unique: true },
)
export class ProductAttributeTranslationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'attribute_id', type: 'uuid' })
  attributeId: string;

  @ManyToOne(() => ProductAttributeEntity, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'attribute_id' })
  attribute: ProductAttributeEntity;

  @Column({ type: 'varchar', length: 10 })
  locale: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 500 })
  value: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
