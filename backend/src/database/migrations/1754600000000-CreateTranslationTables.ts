import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Chapter 20 (i18n), Ch20-B203.
 *
 * Adds 5 typed translation tables (not a polymorphic entity_type+entity_id
 * table — see the class comments on the corresponding *TranslationEntity
 * files for the full design rationale):
 *   - category_translations          (parent: categories)
 *   - product_translations           (parent: products)
 *   - product_option_translations    (parent: product_options)
 *   - product_option_value_translations (parent: product_option_values)
 *   - product_attribute_translations (parent: product_attributes)
 *
 * Every table gets: uuid PK, parent FK (ON DELETE CASCADE — fires only on a
 * genuine SQL DELETE, never on the soft-delete UPDATEs that
 * Categories/Products/ProductAttributes services actually use), a
 * `locale varchar(10)` NOT NULL column, the localized column(s) with the
 * same type/length/nullability as their base-entity counterpart, and a
 * UNIQUE (parent_id, locale) index which also serves as the lookup index
 * for "all translations of a parent" (leftmost-prefix match) — no
 * redundant separate single-column index is added.
 *
 * Backfill: for each parent row, a `vi` translation row is inserted from
 * that row's existing base columns via set-based SQL — this materializes
 * data that already exists (not fabricated content) into the new
 * translation-table shape so every pre-existing row has a translation from
 * day one. The fallback locale is read from
 * `process.env.I18N_FALLBACK_LANGUAGE`, defaulting to 'vi' (migrations run
 * outside Nest's DI container and cannot read the validated
 * ConfigService — this mirrors the same default already hardcoded in
 * .env/.env.test via I18N_FALLBACK_LANGUAGE). All rows are backfilled
 * regardless of the parent's soft-delete state (deleted_at) — translations
 * follow the parent 1:1, and a row that gets restored later should already
 * have its translation rather than losing it. Nullable localized columns
 * (categories.description, products.short_description,
 * products.description) are only backfilled when the base value is
 * non-null and non-blank after trim, since a blank/whitespace-only value is
 * not meaningful translated content.
 */
export class CreateTranslationTables1754600000000 implements MigrationInterface {
  name = 'CreateTranslationTables1754600000000';

  private readonly fallbackLocale = process.env.I18N_FALLBACK_LANGUAGE ?? 'vi';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const locale = this.fallbackLocale;

    // --- category_translations -------------------------------------------
    await queryRunner.query(`
      CREATE TABLE "category_translations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "category_id" uuid NOT NULL,
        "locale" varchar(10) NOT NULL,
        "name" varchar(255) NOT NULL,
        "description" varchar(1000),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_category_translations_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_category_translations_category_id" FOREIGN KEY ("category_id")
          REFERENCES "categories" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_category_translations_category_id_locale"
        ON "category_translations" ("category_id", "locale")
    `);

    // --- product_translations ---------------------------------------------
    await queryRunner.query(`
      CREATE TABLE "product_translations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "product_id" uuid NOT NULL,
        "locale" varchar(10) NOT NULL,
        "name" varchar(255) NOT NULL,
        "short_description" varchar(500),
        "description" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_translations_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_product_translations_product_id" FOREIGN KEY ("product_id")
          REFERENCES "products" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_product_translations_product_id_locale"
        ON "product_translations" ("product_id", "locale")
    `);

    // --- product_option_translations ---------------------------------------
    await queryRunner.query(`
      CREATE TABLE "product_option_translations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "option_id" uuid NOT NULL,
        "locale" varchar(10) NOT NULL,
        "name" varchar(100) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_option_translations_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_product_option_translations_option_id" FOREIGN KEY ("option_id")
          REFERENCES "product_options" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_product_option_translations_option_id_locale"
        ON "product_option_translations" ("option_id", "locale")
    `);

    // --- product_option_value_translations ----------------------------------
    await queryRunner.query(`
      CREATE TABLE "product_option_value_translations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "value_id" uuid NOT NULL,
        "locale" varchar(10) NOT NULL,
        "value" varchar(100) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_option_value_translations_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_product_option_value_translations_value_id" FOREIGN KEY ("value_id")
          REFERENCES "product_option_values" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_product_option_value_translations_value_id_locale"
        ON "product_option_value_translations" ("value_id", "locale")
    `);

    // --- product_attribute_translations -------------------------------------
    await queryRunner.query(`
      CREATE TABLE "product_attribute_translations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "attribute_id" uuid NOT NULL,
        "locale" varchar(10) NOT NULL,
        "name" varchar(100) NOT NULL,
        "value" varchar(500) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_attribute_translations_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_product_attribute_translations_attribute_id" FOREIGN KEY ("attribute_id")
          REFERENCES "product_attributes" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_product_attribute_translations_attribute_id_locale"
        ON "product_attribute_translations" ("attribute_id", "locale")
    `);

    // --- backfill: materialize existing base-column content as the
    // fallback-locale translation row for every parent row -----------------
    await queryRunner.query(
      `
      INSERT INTO "category_translations" ("category_id", "locale", "name", "description")
      SELECT "id", $1, "name",
        CASE WHEN "description" IS NOT NULL AND btrim("description") <> ''
          THEN "description" ELSE NULL END
      FROM "categories"
      `,
      [locale],
    );

    await queryRunner.query(
      `
      INSERT INTO "product_translations"
        ("product_id", "locale", "name", "short_description", "description")
      SELECT "id", $1, "name",
        CASE WHEN "short_description" IS NOT NULL AND btrim("short_description") <> ''
          THEN "short_description" ELSE NULL END,
        CASE WHEN "description" IS NOT NULL AND btrim("description") <> ''
          THEN "description" ELSE NULL END
      FROM "products"
      `,
      [locale],
    );

    await queryRunner.query(
      `
      INSERT INTO "product_option_translations" ("option_id", "locale", "name")
      SELECT "id", $1, "name"
      FROM "product_options"
      `,
      [locale],
    );

    await queryRunner.query(
      `
      INSERT INTO "product_option_value_translations" ("value_id", "locale", "value")
      SELECT "id", $1, "value"
      FROM "product_option_values"
      `,
      [locale],
    );

    await queryRunner.query(
      `
      INSERT INTO "product_attribute_translations" ("attribute_id", "locale", "name", "value")
      SELECT "id", $1, "name", "value"
      FROM "product_attributes"
      `,
      [locale],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "product_attribute_translations"`);
    await queryRunner.query(`DROP TABLE "product_option_value_translations"`);
    await queryRunner.query(`DROP TABLE "product_option_translations"`);
    await queryRunner.query(`DROP TABLE "product_translations"`);
    await queryRunner.query(`DROP TABLE "category_translations"`);
  }
}
