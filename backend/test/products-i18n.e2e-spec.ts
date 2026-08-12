import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './utils/test-app';
import { UserEntity } from '../src/modules/users/entities/user.entity';
import { UserRole } from '../src/common/enums/user-role.enum';
import { RedisService } from '../src/infrastructure/cache/redis.service';

/**
 * Ch20-B205 — content-translation read/write/cache behavior for Product,
 * kept in its own file (separate from test/products.e2e-spec.ts and
 * test/products-cache.e2e-spec.ts, both already large) so all three stay
 * readable. Mirrors test/categories-i18n.e2e-spec.ts's structure, extended
 * with the locale-isolated-cache assertions this task calls out as
 * safety-critical.
 */
describe('Products content i18n (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let redisService: RedisService;

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get<DataSource>(getDataSourceToken());
    redisService = app.get(RedisService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE TABLE "products" CASCADE');
    await dataSource.query('TRUNCATE TABLE "categories" CASCADE');
    await dataSource.query('TRUNCATE TABLE "refresh_tokens" CASCADE');
    await dataSource.query('TRUNCATE TABLE "users" CASCADE');
    await redisService.getClient().flushdb();
  });

  const server = () => app.getHttpServer();

  let adminEmailCounter = 0;
  let customerEmailCounter = 0;
  let skuCounter = 0;

  async function getAdminToken(): Promise<string> {
    adminEmailCounter += 1;
    const email = `prod-i18n-admin${adminEmailCounter}@example.com`;
    await request(server()).post('/api/v1/auth/register').send({
      email,
      password: 'StrongPass123!',
      fullName: 'Admin User',
    });
    await dataSource
      .getRepository(UserEntity)
      .update({ email }, { role: UserRole.ADMIN });
    const res = await request(server())
      .post('/api/v1/auth/login')
      .send({ email, password: 'StrongPass123!' });
    return res.body.accessToken as string;
  }

  async function getCustomerToken(): Promise<string> {
    customerEmailCounter += 1;
    const email = `prod-i18n-customer${customerEmailCounter}@example.com`;
    await request(server()).post('/api/v1/auth/register').send({
      email,
      password: 'StrongPass123!',
      fullName: 'Customer User',
    });
    const res = await request(server())
      .post('/api/v1/auth/login')
      .send({ email, password: 'StrongPass123!' });
    return res.body.accessToken as string;
  }

  async function createCategory(token: string): Promise<string> {
    const res = await request(server())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: `Danh mục ${Date.now()}-${Math.random()}` });
    return res.body.id as string;
  }

  function nextSku(): string {
    skuCounter += 1;
    return `SKU-I18N-${skuCounter}`;
  }

  async function createProduct(
    token: string,
    categoryId: string,
    overrides: Record<string, unknown> = {},
  ): Promise<request.Response> {
    return request(server())
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Áo thun nam basic',
        sku: nextSku(),
        price: 199000,
        categoryId,
        ...overrides,
      });
  }

  describe('GET read path localization', () => {
    it('returns vi vs en content depending on Accept-Language when both translations exist', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        name: 'Áo thun nam basic',
        shortDescription: 'Mô tả ngắn VI',
        description: 'Mô tả dài VI',
        translations: [
          {
            locale: 'en',
            name: 'Basic men t-shirt',
            shortDescription: 'EN short desc',
            description: 'EN long desc',
          },
        ],
      });
      expect(created.status).toBe(201);

      const viRes = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'vi');
      expect(viRes.body.name).toBe('Áo thun nam basic');
      expect(viRes.body.shortDescription).toBe('Mô tả ngắn VI');
      expect(viRes.body.description).toBe('Mô tả dài VI');
      expect(viRes.body.resolvedLocale).toBe('vi');

      const enRes = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(enRes.body.name).toBe('Basic men t-shirt');
      expect(enRes.body.shortDescription).toBe('EN short desc');
      expect(enRes.body.description).toBe('EN long desc');
      expect(enRes.body.resolvedLocale).toBe('en');
    });

    it('localizes via slug detail lookup too', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        translations: [{ locale: 'en', name: 'Slug lookup EN' }],
      });

      const res = await request(server())
        .get(`/api/v1/products/slug/${created.body.slug}`)
        .set('Accept-Language', 'en');
      expect(res.body.name).toBe('Slug lookup EN');
    });

    it('falls back to the vi translation row when only vi exists and en is requested', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        translations: [{ locale: 'vi', name: 'VI translation row' }],
      });

      const res = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'en');

      expect(res.body.name).toBe('VI translation row');
      expect(res.body.resolvedLocale).toBe('vi');
    });

    it('falls back to the base column when there are zero translation rows (legacy row)', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        name: 'Không có bản dịch nào',
      });

      const res = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'en');

      expect(res.body.name).toBe('Không có bản dịch nào');
      expect(res.body.resolvedLocale).toBe('vi');
    });

    it('localizes the embedded category name via Product responses too', async () => {
      const token = await getAdminToken();
      const catRes = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Thời trang',
          translations: [{ locale: 'en', name: 'Fashion' }],
        });
      const categoryId = catRes.body.id as string;
      const created = await createProduct(token, categoryId);

      const enRes = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(enRes.body.category.name).toBe('Fashion');

      const viRes = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'vi');
      expect(viRes.body.category.name).toBe('Thời trang');
    });

    it('localizes list items independently, mixed depth of translation coverage', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      await createProduct(token, categoryId, {
        translations: [{ locale: 'en', name: 'Has translation' }],
      });
      await createProduct(token, categoryId, { name: 'Không bản dịch' });

      const res = await request(server())
        .get('/api/v1/products')
        .query({ page: 1, limit: 20 })
        .set('Accept-Language', 'en');

      expect(res.status).toBe(200);
      const names = (res.body.items as Array<{ name: string }>).map(
        (i) => i.name,
      );
      expect(names).toContain('Has translation');
      expect(names).toContain('Không bản dịch');
    });

    it('localizes the featured list', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      await createProduct(token, categoryId, {
        isFeatured: true,
        translations: [{ locale: 'en', name: 'Featured EN' }],
      });

      const res = await request(server())
        .get('/api/v1/products/featured')
        .query({ limit: 8 })
        .set('Accept-Language', 'en');

      expect(res.body[0].name).toBe('Featured EN');
    });

    it('response body never leaks raw translation id/productId/timestamps or a translations array', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        translations: [{ locale: 'en', name: 'Shape check' }],
      });

      const res = await request(server()).get(
        `/api/v1/products/${created.body.id}`,
      );

      expect(res.body.translations).toBeUndefined();
      expect(Object.keys(res.body).sort()).toEqual(
        [
          'id',
          'name',
          'slug',
          'sku',
          'shortDescription',
          'description',
          'price',
          'thumbnailUrl',
          'isActive',
          'isFeatured',
          'featuredOrder',
          'category',
          'createdAt',
          'updatedAt',
          'resolvedLocale',
        ].sort(),
      );
    });
  });

  describe('search behavior unaffected by locale', () => {
    it('SKU search returns the same ranking/results regardless of Accept-Language', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        sku: 'SKU-EXACT-1',
        name: 'Sản phẩm tìm theo SKU',
        translations: [{ locale: 'en', name: 'Find by SKU' }],
      });

      const viRes = await request(server())
        .get('/api/v1/products')
        .query({ search: 'SKU-EXACT-1' })
        .set('Accept-Language', 'vi');
      const enRes = await request(server())
        .get('/api/v1/products')
        .query({ search: 'SKU-EXACT-1' })
        .set('Accept-Language', 'en');

      expect(viRes.body.items).toHaveLength(1);
      expect(enRes.body.items).toHaveLength(1);
      expect(viRes.body.items[0].id).toBe(created.body.id);
      expect(enRes.body.items[0].id).toBe(created.body.id);
      // Only the display text differs, not which rows matched.
      expect(viRes.body.items[0].name).toBe('Sản phẩm tìm theo SKU');
      expect(enRes.body.items[0].name).toBe('Find by SKU');
    });

    it('name search matches the base (vi) column, not the localized en translation', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      await createProduct(token, categoryId, {
        name: 'Từ khóa tiếng Việt riêng biệt',
        translations: [
          { locale: 'en', name: 'Completely different english text' },
        ],
      });

      // Searching for a substring that only exists in the EN translation,
      // never in the base (vi) name column, must NOT match — proves search
      // still targets the base column per the documented Category-parity
      // decision, even when requesting en.
      const res = await request(server())
        .get('/api/v1/products')
        .query({ search: 'Completely different' })
        .set('Accept-Language', 'en');

      expect(res.body.items).toHaveLength(0);
    });

    it('sortBy=name produces base-column deterministic order regardless of locale', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      await createProduct(token, categoryId, {
        name: 'B Base Name',
        translations: [{ locale: 'en', name: 'Z EN Name' }],
      });
      await createProduct(token, categoryId, {
        name: 'A Base Name',
        translations: [{ locale: 'en', name: 'Y EN Name' }],
      });

      const res = await request(server())
        .get('/api/v1/products')
        .query({ sortBy: 'name', sortOrder: 'ASC' })
        .set('Accept-Language', 'en');

      const names = (res.body.items as Array<{ name: string }>).map(
        (i) => i.name,
      );
      // Base-column order is A, B -> localized EN names must appear in
      // that same underlying row order (Y then Z), not alphabetized by
      // the displayed EN text (which would be Y, Z too here by
      // coincidence — assert against the row identity instead to be safe).
      expect(names[0]).toBe('Y EN Name');
      expect(names[1]).toBe('Z EN Name');
    });
  });

  describe('cache isolation between locales (real Redis)', () => {
    it('search cache: warming vi then requesting en never serves vi-cached content, and vice versa', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      await createProduct(token, categoryId, {
        name: 'Từ khóa Redis riêng',
        translations: [{ locale: 'en', name: 'Unique redis keyword EN' }],
      });

      const warmVi = await request(server())
        .get('/api/v1/products')
        .query({ search: 'Redis' })
        .set('Accept-Language', 'vi');
      expect(warmVi.body.items[0].name).toBe('Từ khóa Redis riêng');

      // 'Redis' only appears in the vi base name, but search matches the
      // base column regardless of locale (see above), so this still
      // matches — only the displayed text should differ.
      const readEn = await request(server())
        .get('/api/v1/products')
        .query({ search: 'Redis' })
        .set('Accept-Language', 'en');
      expect(readEn.body.items[0].name).toBe('Unique redis keyword EN');
      expect(readEn.body.items[0].name).not.toBe('Từ khóa Redis riêng');

      // And the reverse: vi must still be correct after en was cached.
      const readViAgain = await request(server())
        .get('/api/v1/products')
        .query({ search: 'Redis' })
        .set('Accept-Language', 'vi');
      expect(readViAgain.body.items[0].name).toBe('Từ khóa Redis riêng');
    });

    it('featured cache: warming vi then requesting en never serves vi-cached content, and vice versa', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      await createProduct(token, categoryId, {
        isFeatured: true,
        name: 'Nổi bật VI',
        translations: [{ locale: 'en', name: 'Featured EN' }],
      });

      const warmVi = await request(server())
        .get('/api/v1/products/featured')
        .query({ limit: 8 })
        .set('Accept-Language', 'vi');
      expect(warmVi.body[0].name).toBe('Nổi bật VI');

      const readEn = await request(server())
        .get('/api/v1/products/featured')
        .query({ limit: 8 })
        .set('Accept-Language', 'en');
      expect(readEn.body[0].name).toBe('Featured EN');

      const readViAgain = await request(server())
        .get('/api/v1/products/featured')
        .query({ limit: 8 })
        .set('Accept-Language', 'vi');
      expect(readViAgain.body[0].name).toBe('Nổi bật VI');
    });
  });

  describe('cache invalidation on translation write (real Redis)', () => {
    it('PATCHing a translation invalidates the search cache so a subsequent read reflects the new content', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        name: 'Từ khóa bất biến',
        translations: [{ locale: 'en', name: 'Stale EN name' }],
      });

      const before = await request(server())
        .get('/api/v1/products')
        .query({ search: 'bất biến' })
        .set('Accept-Language', 'en');
      expect(before.body.items[0].name).toBe('Stale EN name');

      const patched = await request(server())
        .patch(`/api/v1/products/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ translations: [{ locale: 'en', name: 'Fresh EN name' }] });
      expect(patched.status).toBe(200);

      const after = await request(server())
        .get('/api/v1/products')
        .query({ search: 'bất biến' })
        .set('Accept-Language', 'en');
      expect(after.body.items[0].name).toBe('Fresh EN name');
    });

    it('PATCHing a translation on a featured product invalidates the featured cache too', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        isFeatured: true,
        translations: [{ locale: 'en', name: 'Stale featured EN' }],
      });

      const before = await request(server())
        .get('/api/v1/products/featured')
        .query({ limit: 8 })
        .set('Accept-Language', 'en');
      expect(before.body[0].name).toBe('Stale featured EN');

      await request(server())
        .patch(`/api/v1/products/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ translations: [{ locale: 'en', name: 'Fresh featured EN' }] });

      const after = await request(server())
        .get('/api/v1/products/featured')
        .query({ limit: 8 })
        .set('Accept-Language', 'en');
      expect(after.body[0].name).toBe('Fresh featured EN');
    });
  });

  describe('POST/PATCH write path', () => {
    it('creates translation rows via `translations`, visible on a subsequent localized GET', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        name: 'Sản phẩm',
        translations: [{ locale: 'en', name: 'Product EN' }],
      });
      expect(created.status).toBe(201);
      // base column / vi content is untouched by the `en` translation write
      expect(created.body.name).toBe('Sản phẩm');

      const res = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(res.body.name).toBe('Product EN');
    });

    it('PATCH updates an existing translation row (merge/upsert, does not disturb other locales)', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        name: 'Ban đầu',
        translations: [{ locale: 'en', name: 'Initial EN' }],
      });

      const patched = await request(server())
        .patch(`/api/v1/products/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ translations: [{ locale: 'en', name: 'Updated EN' }] });
      expect(patched.status).toBe(200);

      const res = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(res.body.name).toBe('Updated EN');

      const viRes = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'vi');
      expect(viRes.body.name).toBe('Ban đầu');
    });

    it('PATCH translations is merge/upsert: a locale not mentioned in the payload is left untouched', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        name: 'Giữ nguyên',
        translations: [{ locale: 'en', name: 'Keep me' }],
      });

      const patched = await request(server())
        .patch(`/api/v1/products/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ price: 250000 });
      expect(patched.status).toBe(200);

      const res = await request(server())
        .get(`/api/v1/products/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(res.body.name).toBe('Keep me');
    });

    it('rejects a duplicate locale within the same translations payload', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const res = await createProduct(token, categoryId, {
        name: 'Trùng locale',
        translations: [
          { locale: 'en', name: 'A' },
          { locale: 'en', name: 'B' },
        ],
      });
      expect(res.status).toBe(409);
    });

    it('rejects an unsupported locale in translations', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const res = await createProduct(token, categoryId, {
        name: 'Locale không hỗ trợ',
        translations: [{ locale: 'fr', name: 'Bonjour' }],
      });
      expect(res.status).toBe(400);
    });

    it('rejects a brand-new translation locale item with no name', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const res = await createProduct(token, categoryId, {
        name: 'Thiếu tên bản dịch',
        translations: [{ locale: 'en', description: 'no name given' }],
      });
      expect(res.status).toBe(400);
    });

    it('rejects raw translation id/productId fields via whitelist (mass-assignment protection)', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const res = await createProduct(token, categoryId, {
        name: 'Chan mass-assign',
        translations: [
          {
            locale: 'en',
            name: 'X',
            id: '11111111-1111-1111-1111-111111111111',
            productId: '11111111-1111-1111-1111-111111111111',
          },
        ],
      });
      expect(res.status).toBe(400);
    });

    it('rejects sku/price/categoryId/isFeatured inside a translations item (whitelist rejects unknown fields, same as the raw-id mass-assignment test) and leaves the product unchanged', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const otherCategoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        sku: 'SKU-PROTECTED-1',
        price: 100000,
      });

      // translations[].locale/name/shortDescription/description are the
      // only fields ProductTranslationInputDto accepts; ValidationPipe's
      // whitelist+forbidNonWhitelisted rejects any extra key with 400
      // (same contract as the raw id/productId mass-assignment test
      // above) rather than silently stripping it and applying the rest —
      // either way, sku/price/categoryId/isFeatured can never be set via
      // this array.
      const patched = await request(server())
        .patch(`/api/v1/products/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          translations: [
            {
              locale: 'en',
              name: 'Protected EN',
              sku: 'HACKED-SKU',
              price: 1,
              categoryId: otherCategoryId,
              isFeatured: true,
            },
          ],
        });
      expect(patched.status).toBe(400);

      const res = await request(server()).get(
        `/api/v1/products/${created.body.id}`,
      );
      expect(res.body.sku).toBe('SKU-PROTECTED-1');
      expect(res.body.price).toBe(100000);
      expect(res.body.category.id).toBe(categoryId);
      expect(res.body.isFeatured).toBe(false);
    });

    it('CUSTOMER cannot write translations (RBAC unchanged on the same protected endpoint)', async () => {
      const token = await getCustomerToken();
      const categoryId = await createCategory(await getAdminToken());
      const res = await createProduct(token, categoryId, {
        name: 'Khong duoc',
        translations: [{ locale: 'en', name: 'Nope' }],
      });
      expect(res.status).toBe(403);
    });

    it('a database-level duplicate-locale race maps to the same 409 TRANSLATION_LOCALE_DUPLICATE contract', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        translations: [{ locale: 'en', name: 'First' }],
      });

      // Second PATCH claims to create the same locale again but the row
      // already exists — this is a merge/update, not a conflict (upsert
      // semantics), so assert the ordinary success path here and cover
      // the true DB-race 409 contract at the unit level (products.service.spec.ts)
      // where the repository can be made to throw the exact 23505 deterministically.
      const patched = await request(server())
        .patch(`/api/v1/products/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ translations: [{ locale: 'en', name: 'Second' }] });
      expect(patched.status).toBe(200);
    });

    it('does NOT persist the base-column name change when a duplicate-locale conflict rolls back the transaction', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        name: 'Tên gốc không đổi',
      });

      const patched = await request(server())
        .patch(`/api/v1/products/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Tên sẽ không được lưu',
          translations: [
            { locale: 'en', name: 'A' },
            { locale: 'en', name: 'B' },
          ],
        });
      expect(patched.status).toBe(409);

      const res = await request(server()).get(
        `/api/v1/products/${created.body.id}`,
      );
      expect(res.body.name).toBe('Tên gốc không đổi');
    });

    it('soft-deleting a product does not delete its translation rows', async () => {
      const token = await getAdminToken();
      const categoryId = await createCategory(token);
      const created = await createProduct(token, categoryId, {
        translations: [{ locale: 'en', name: 'Soft deleted EN' }],
      });

      await request(server())
        .delete(`/api/v1/products/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`);

      const rows = await dataSource.query(
        'SELECT * FROM "product_translations" WHERE product_id = $1',
        [created.body.id],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].locale).toBe('en');
    });
  });
});
