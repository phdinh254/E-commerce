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
import { ProductOptionEntity } from './product-option.entity';

/**
 * Localized: `name` (required, the client-facing DISPLAY name for this
 * option, varchar(100) to match ProductOptionEntity.name). This is
 * deliberately independent of `ProductOptionEntity.name` /
 * `normalizedName` — the base entity's own `name` remains the vi/fallback
 * source of truth used for normalized-duplicate detection
 * (`normalizedName`), which is NOT localized and stays on the base entity.
 * Non-localized: normalizedName, productId, displayOrder (all stay on
 * ProductOptionEntity).
 *
 * ProductOptionEntity has no soft-delete column — its rows are only ever
 * removed by a real hard DELETE (directly, or transitively via
 * ProductEntity's CASCADE when a product row is hard-deleted, which does
 * not currently happen through the service layer since ProductsService
 * uses softDelete()). `onDelete: 'CASCADE'` here means option translations
 * are removed whenever the option row itself is actually deleted.
 */
@Entity({ name: 'product_option_translations' })
@Index(
  'UQ_product_option_translations_option_id_locale',
  ['optionId', 'locale'],
  {
    unique: true,
  },
)
export class ProductOptionTranslationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'option_id', type: 'uuid' })
  optionId: string;

  @ManyToOne(() => ProductOptionEntity, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'option_id' })
  option: ProductOptionEntity;

  @Column({ type: 'varchar', length: 10 })
  locale: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
