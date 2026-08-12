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
import { ProductOptionValueEntity } from './product-option-value.entity';

/**
 * Localized: `value` (required, the client-facing display value,
 * varchar(100) to match ProductOptionValueEntity.value). Non-localized:
 * normalizedValue, optionId, displayOrder (stay on the base entity).
 *
 * Like ProductOptionEntity, ProductOptionValueEntity has no soft-delete
 * column, so `onDelete: 'CASCADE'` here only fires on a genuine hard
 * DELETE of the option-value row (directly, or transitively via
 * ProductOptionEntity's own CASCADE to ProductEntity).
 */
@Entity({ name: 'product_option_value_translations' })
@Index(
  'UQ_product_option_value_translations_value_id_locale',
  ['valueId', 'locale'],
  { unique: true },
)
export class ProductOptionValueTranslationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'value_id', type: 'uuid' })
  valueId: string;

  @ManyToOne(() => ProductOptionValueEntity, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'value_id' })
  optionValue: ProductOptionValueEntity;

  @Column({ type: 'varchar', length: 10 })
  locale: string;

  @Column({ type: 'varchar', length: 100 })
  value: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
