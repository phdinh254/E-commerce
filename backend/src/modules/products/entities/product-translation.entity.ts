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
import { ProductEntity } from './product.entity';

/**
 * Localized: `name` (required, mirrors ProductEntity.name varchar(255)),
 * `shortDescription` (nullable, varchar(500)), `description` (nullable,
 * text). Non-localized (sku, slug, price, thumbnailUrl, isActive,
 * isFeatured, featuredOrder, categoryId) stay on ProductEntity — sku/slug
 * are identifiers, price is currency, the rest are flags/ordering/FK.
 *
 * ProductsService.remove() uses softDelete(), an UPDATE not a DELETE, so
 * `onDelete: 'CASCADE'` never fires on soft-delete — translations survive a
 * soft-deleted product exactly like CategoryTranslationEntity. See that
 * entity's class comment for the full reasoning, which applies identically
 * here.
 */
@Entity({ name: 'product_translations' })
@Index('UQ_product_translations_product_id_locale', ['productId', 'locale'], {
  unique: true,
})
export class ProductTranslationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId: string;

  @ManyToOne(() => ProductEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: ProductEntity;

  @Column({ type: 'varchar', length: 10 })
  locale: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({
    name: 'short_description',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  shortDescription: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
