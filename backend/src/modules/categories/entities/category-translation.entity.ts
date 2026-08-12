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
import { CategoryEntity } from './category.entity';

/**
 * Design decision (Ch20-B202): typed per-entity translation tables, not a
 * polymorphic entity_type+entity_id table — keeps FK integrity, per-column
 * NOT NULL/length constraints, and avoids a shared-table hotspot/lock
 * contention across unrelated domains (categories vs products vs options).
 *
 * Localized: `name` (required, mirrors CategoryEntity.name varchar(255)),
 * `description` (nullable, mirrors CategoryEntity.description varchar(1000)).
 * Non-localized fields (slug, imageUrl, displayOrder, isActive, parentId)
 * stay on CategoryEntity — they are not user-facing free text that varies by
 * language.
 *
 * `onDelete: 'CASCADE'` fires only on an actual SQL DELETE of the parent
 * row. CategoriesService.remove() uses `softDelete()` (an UPDATE of
 * deleted_at, not a DELETE), so soft-deleting a category never cascades and
 * never removes its translations — satisfying "soft delete must not delete
 * translation rows" without any extra application code. Public queries that
 * join category -> category_translations must still filter on the parent's
 * deleted_at IS NULL themselves (service-layer concern, out of scope here).
 *
 * The composite unique index on (category_id, locale) already supports
 * "find all translations for a category" lookups (it's a leftmost-prefix
 * match on category_id), so no separate single-column index is added.
 */
@Entity({ name: 'category_translations' })
@Index(
  'UQ_category_translations_category_id_locale',
  ['categoryId', 'locale'],
  {
    unique: true,
  },
)
export class CategoryTranslationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => CategoryEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'category_id' })
  category: CategoryEntity;

  @Column({ type: 'varchar', length: 10 })
  locale: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  description: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
