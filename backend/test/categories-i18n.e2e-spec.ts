import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './utils/test-app';
import { UserEntity } from '../src/modules/users/entities/user.entity';
import { UserRole } from '../src/common/enums/user-role.enum';
import { RedisService } from '../src/infrastructure/cache/redis.service';

/**
 * Ch20-B204 — content-translation read/write behavior for Category, kept in
 * its own file (separate from test/categories.e2e-spec.ts, which is already
 * large and covers non-i18n CRUD/RBAC behavior) so both stay readable.
 */
describe('Categories content i18n (e2e)', () => {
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
    await dataSource.query('TRUNCATE TABLE "categories" CASCADE');
    await dataSource.query('TRUNCATE TABLE "refresh_tokens" CASCADE');
    await dataSource.query('TRUNCATE TABLE "users" CASCADE');
    await redisService.getClient().flushdb();
  });

  const server = () => app.getHttpServer();

  let adminEmailCounter = 0;
  let customerEmailCounter = 0;

  async function getAdminToken(): Promise<string> {
    adminEmailCounter += 1;
    const email = `i18n-admin${adminEmailCounter}@example.com`;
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
    const email = `i18n-customer${customerEmailCounter}@example.com`;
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

  describe('GET read path localization', () => {
    it('returns vi vs en content depending on Accept-Language when both translations exist', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Điện thoại',
          description: 'Mô tả tiếng Việt',
          translations: [
            { locale: 'en', name: 'Phones', description: 'English desc' },
          ],
        });
      expect(created.status).toBe(201);

      const viRes = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .set('Accept-Language', 'vi');
      expect(viRes.body.name).toBe('Điện thoại');
      expect(viRes.body.description).toBe('Mô tả tiếng Việt');
      expect(viRes.body.resolvedLocale).toBe('vi');

      const enRes = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(enRes.body.name).toBe('Phones');
      expect(enRes.body.description).toBe('English desc');
      expect(enRes.body.resolvedLocale).toBe('en');
    });

    it('also honors the ?lang= query resolver, same as vi/en Accept-Language', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Máy tính',
          translations: [{ locale: 'en', name: 'Computers' }],
        });

      const res = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .query({ lang: 'en' });
      expect(res.body.name).toBe('Computers');
    });

    it('falls back to the vi translation row when only vi exists and en is requested', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Chỉ có tiếng Việt',
          translations: [{ locale: 'vi', name: 'VI translation row' }],
        });

      const res = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .set('Accept-Language', 'en');

      expect(res.body.name).toBe('VI translation row');
      expect(res.body.resolvedLocale).toBe('vi');
    });

    it('falls back to the base column when there are zero translation rows (legacy row)', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Không có bản dịch nào' });

      const res = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .set('Accept-Language', 'en');

      expect(res.body.name).toBe('Không có bản dịch nào');
      expect(res.body.resolvedLocale).toBe('vi');
    });

    it('localizes list items independently, mixed depth of translation coverage', async () => {
      const token = await getAdminToken();
      await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Có bản dịch',
          translations: [{ locale: 'en', name: 'Has translation' }],
        });
      await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Không bản dịch' });

      const res = await request(server())
        .get('/api/v1/categories')
        .set('Accept-Language', 'en');

      expect(res.status).toBe(200);
      const names = (res.body.items as Array<{ name: string }>).map(
        (i) => i.name,
      );
      expect(names).toContain('Has translation');
      expect(names).toContain('Không bản dịch');
    });

    it('response body never leaks raw translation id/categoryId/timestamps or a translations array', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Kiểm tra shape',
          translations: [{ locale: 'en', name: 'Shape check' }],
        });

      const res = await request(server()).get(
        `/api/v1/categories/${created.body.id}`,
      );

      expect(res.body.translations).toBeUndefined();
      expect(Object.keys(res.body).sort()).toEqual(
        [
          'id',
          'parentId',
          'name',
          'slug',
          'description',
          'imageUrl',
          'displayOrder',
          'isActive',
          'createdAt',
          'updatedAt',
          'resolvedLocale',
        ].sort(),
      );
    });
  });

  describe('POST/PATCH write path', () => {
    it('creates translation rows via `translations`, visible on a subsequent localized GET', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Sản phẩm',
          translations: [{ locale: 'en', name: 'Products' }],
        });
      expect(created.status).toBe(201);
      // base column / vi content is untouched by the `en` translation write
      expect(created.body.name).toBe('Sản phẩm');

      const res = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(res.body.name).toBe('Products');
    });

    it('PATCH updates an existing translation row (merge/upsert, does not disturb other locales)', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Ban đầu',
          translations: [{ locale: 'en', name: 'Initial EN' }],
        });

      const patched = await request(server())
        .patch(`/api/v1/categories/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ translations: [{ locale: 'en', name: 'Updated EN' }] });
      expect(patched.status).toBe(200);

      const res = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(res.body.name).toBe('Updated EN');

      // vi (base column) must be untouched by the en-only PATCH
      const viRes = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .set('Accept-Language', 'vi');
      expect(viRes.body.name).toBe('Ban đầu');
    });

    it('PATCH translations is merge/upsert: a locale not mentioned in the payload is left untouched', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Giữ nguyên',
          translations: [{ locale: 'en', name: 'Keep me' }],
        });

      // unrelated PATCH that does not mention `translations` at all
      const patched = await request(server())
        .patch(`/api/v1/categories/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ displayOrder: 5 });
      expect(patched.status).toBe(200);

      const res = await request(server())
        .get(`/api/v1/categories/${created.body.id}`)
        .set('Accept-Language', 'en');
      expect(res.body.name).toBe('Keep me');
    });

    it('rejects a duplicate locale within the same translations payload', async () => {
      const token = await getAdminToken();
      const res = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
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
      const res = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Locale không hỗ trợ',
          translations: [{ locale: 'fr', name: 'Bonjour' }],
        });
      expect(res.status).toBe(400);
    });

    it('rejects a brand-new translation locale item with no name', async () => {
      const token = await getAdminToken();
      const res = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Thiếu tên bản dịch',
          translations: [{ locale: 'en', description: 'no name given' }],
        });
      expect(res.status).toBe(400);
    });

    it('rejects raw translation id/categoryId fields via whitelist (mass-assignment protection)', async () => {
      const token = await getAdminToken();
      const res = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Chan mass-assign',
          translations: [
            {
              locale: 'en',
              name: 'X',
              id: '11111111-1111-1111-1111-111111111111',
              categoryId: '11111111-1111-1111-1111-111111111111',
            },
          ],
        });
      expect(res.status).toBe(400);
    });

    it('CUSTOMER cannot write translations (RBAC unchanged on the same protected endpoint)', async () => {
      const token = await getCustomerToken();
      const res = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Khong duoc',
          translations: [{ locale: 'en', name: 'Nope' }],
        });
      expect(res.status).toBe(403);
    });

    it('soft-deleting a category does not delete its translation rows', async () => {
      const token = await getAdminToken();
      const created = await request(server())
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Sẽ bị xóa mềm',
          translations: [{ locale: 'en', name: 'Soft deleted EN' }],
        });

      await request(server())
        .delete(`/api/v1/categories/${created.body.id}`)
        .set('Authorization', `Bearer ${token}`);

      const rows = await dataSource.query(
        'SELECT * FROM "category_translations" WHERE category_id = $1',
        [created.body.id],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].locale).toBe('en');
    });
  });
});
