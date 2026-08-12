import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { Test } from '@nestjs/testing';
import {
  I18nContext,
  I18nModule,
  I18nService,
  i18nValidationErrorFactory,
} from 'nestjs-i18n';
import { I18nMessageFormat } from 'nestjs-i18n/dist/utils/i18n-messageformat';
import * as path from 'path';
import { GlobalExceptionFilter } from './http-exception.filter';
import { ErrorResponseDto } from '../dto/error-response.dto';
import {
  translatableConflictException,
  translatableNotFoundException,
} from '../exceptions/translatable-http-exceptions';
import { CreateCategoryDto } from '../../modules/categories/dto/create-category.dto';

/**
 * Ch20-B200/B201 — proves the actual runtime localization behavior of
 * GlobalExceptionFilter against the real src/i18n resource files: same
 * `code`/HTTP status across locales for a domain exception, localized
 * validation messages with correct constraint interpolation, unsupported
 * locale falling back gracefully, and no raw class-validator
 * `target`/`value` leaking into the response.
 */
describe('i18n error localization (GlobalExceptionFilter + real resources)', () => {
  let i18n: I18nService;
  let filter: GlobalExceptionFilter;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        I18nModule.forRoot({
          fallbackLanguage: 'vi',
          loaderOptions: {
            path: path.join(__dirname, '../../i18n/'),
            watch: false,
          },
        }),
      ],
    }).compile();

    i18n = moduleRef.get(I18nService);
    filter = new GlobalExceptionFilter();
  });

  function makeHost(): {
    host: ArgumentsHost;
    json: jest.Mock<void, [ErrorResponseDto]>;
    status: jest.Mock;
    body: () => ErrorResponseDto;
  } {
    const json = jest.fn<void, [ErrorResponseDto]>();
    const status = jest.fn().mockReturnValue({ json });
    const request = { method: 'GET', originalUrl: '/api/v1/categories/x' };
    const response = { status };
    const host = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost;
    const body = (): ErrorResponseDto => json.mock.calls[0][0];
    return { host, json, status, body };
  }

  /** Runs `fn` inside an AsyncLocalStorage-backed I18nContext for `lang`,
   * exactly like nestjs-i18n's middleware does for a real request — so
   * `I18nContext.current()` inside the filter (and inside services) resolves
   * correctly. */
  function withLocale<T>(lang: string, fn: () => T): T {
    const ctx = new I18nContext(lang, i18n, new I18nMessageFormat({}));
    let result!: T;
    I18nContext.create(ctx, () => {
      result = fn();
    });
    return result;
  }

  describe('domain exceptions — stable code/status, localized message', () => {
    it('CATEGORY_NOT_FOUND: same code (404/CATEGORY_NOT_FOUND) for vi and en, different message', () => {
      const exception = translatableNotFoundException(
        'CATEGORY_NOT_FOUND',
        'categories.errors.not_found',
        'Không tìm thấy danh mục',
      );

      const vi = makeHost();
      withLocale('vi', () => filter.catch(exception, vi.host));
      const en = makeHost();
      withLocale('en', () => filter.catch(exception, en.host));

      expect(vi.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
      expect(en.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);

      const viBody = vi.body();
      const enBody = en.body();

      expect(viBody.code).toBe('CATEGORY_NOT_FOUND');
      expect(enBody.code).toBe('CATEGORY_NOT_FOUND');
      expect(viBody.statusCode).toBe(HttpStatus.NOT_FOUND);
      expect(enBody.statusCode).toBe(HttpStatus.NOT_FOUND);

      expect(viBody.message).toBe('Không tìm thấy danh mục');
      expect(enBody.message).toBe('Category not found');
      expect(viBody.message).not.toBe(enBody.message);
    });

    it('CATEGORY_SLUG_ALREADY_EXISTS: same code (409) for vi and en, different message', () => {
      const exception = translatableConflictException(
        'CATEGORY_SLUG_ALREADY_EXISTS',
        'categories.errors.slug_already_exists',
        'Slug danh mục đã tồn tại',
      );

      const vi = makeHost();
      withLocale('vi', () => filter.catch(exception, vi.host));
      const en = makeHost();
      withLocale('en', () => filter.catch(exception, en.host));

      const viBody = vi.body();
      const enBody = en.body();

      expect(viBody.statusCode).toBe(HttpStatus.CONFLICT);
      expect(enBody.statusCode).toBe(HttpStatus.CONFLICT);
      expect(viBody.code).toBe('CATEGORY_SLUG_ALREADY_EXISTS');
      expect(enBody.code).toBe('CATEGORY_SLUG_ALREADY_EXISTS');
      expect(viBody.message).toBe('Slug danh mục đã tồn tại');
      expect(enBody.message).toBe('This category slug already exists');
    });

    it('falls back to the literal message when no I18nContext is available (e.g. non-HTTP)', () => {
      const exception = translatableNotFoundException(
        'CATEGORY_NOT_FOUND',
        'categories.errors.not_found',
        'Không tìm thấy danh mục',
      );
      const { host, body } = makeHost();
      filter.catch(exception, host); // no withLocale() wrapper
      expect(body().message).toBe('Không tìm thấy danh mục');
      expect(body().code).toBe('CATEGORY_NOT_FOUND');
    });

    it('an unsupported locale falls back to the fallbackLanguage (vi) message, not the raw key', () => {
      const exception = translatableNotFoundException(
        'CATEGORY_NOT_FOUND',
        'categories.errors.not_found',
        'Không tìm thấy danh mục',
      );
      const { host, body } = makeHost();
      withLocale('fr', () => filter.catch(exception, host));
      expect(body().message).toBe('Không tìm thấy danh mục');
      expect(body().message).not.toBe('categories.errors.not_found');
      expect(body().code).toBe('CATEGORY_NOT_FOUND');
    });
  });

  describe('validation errors — localized, no raw target/value leak', () => {
    async function buildI18nValidationException(dto: unknown, lang: string) {
      const instance = plainToInstance(CreateCategoryDto, dto);
      const errors = await validate(instance);
      return withLocale(lang, () => i18nValidationErrorFactory(errors));
    }

    it('localizes a missing-required-field error identically in shape for vi and en', async () => {
      const viException = await buildI18nValidationException({}, 'vi');
      const enException = await buildI18nValidationException({}, 'en');

      const vi = makeHost();
      filter.catch(viException, vi.host);
      const en = makeHost();
      filter.catch(enException, en.host);

      const viBody = vi.body();
      const enBody = en.body();

      expect(viBody.statusCode).toBe(HttpStatus.BAD_REQUEST);
      expect(enBody.statusCode).toBe(HttpStatus.BAD_REQUEST);
      expect(viBody.code).toBe('VALIDATION_ERROR');
      expect(enBody.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(viBody.details)).toBe(true);
      expect(Array.isArray(enBody.details)).toBe(true);
      expect(viBody.details.length).toBeGreaterThan(0);

      // Same underlying constraints, different language text (order of
      // simultaneously-failing constraints on `name` is not guaranteed, so
      // check across the full `details` list rather than just `message`).
      const viDetails = (viBody.details as string[]).join(' | ');
      const enDetails = (enBody.details as string[]).join(' | ');
      expect(viDetails).toContain('không được để trống');
      expect(enDetails).toContain('must not be empty');
    });

    it('interpolates the MaxLength constraint value into the localized message', async () => {
      const tooLong = 'a'.repeat(300);
      const exception = await buildI18nValidationException(
        { name: tooLong },
        'en',
      );
      const { host, body } = makeHost();
      filter.catch(exception, host);
      const combined = (body().details as string[]).join(' | ');
      expect(combined).toContain('255');
    });

    it('never leaks raw class-validator target/value into the response', async () => {
      const exception = await buildI18nValidationException(
        {
          name: '',
          imageUrl: 'not-a-url-but-is-a-string-so-only-length-checked',
        },
        'vi',
      );
      const { host, json } = makeHost();
      filter.catch(exception, host);
      const raw = JSON.stringify(json.mock.calls[0][0]);
      expect(raw).not.toContain('CreateCategoryDto');
      expect(raw).not.toMatch(/"target"\s*:/);
      expect(raw).not.toMatch(/"value"\s*:/);
    });

    it('falls back to the fallbackLanguage (vi) for validation messages under an unsupported locale', async () => {
      const exception = await buildI18nValidationException({}, 'fr');
      const { host, body } = makeHost();
      filter.catch(exception, host);
      const details = (body().details as string[]).join(' | ');
      expect(details).toContain('không được để trống');
      expect(details).not.toContain('validation.is_not_empty');
    });
  });
});
