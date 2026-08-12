import { Test } from '@nestjs/testing';
import { I18nModule, I18nService } from 'nestjs-i18n';
import * as path from 'path';

/**
 * Ch20-B199 — proves the actual runtime behavior of nestjs-i18n's
 * I18nJsonLoader for exact, regional and unsupported locale codes against
 * our resource files. This is groundwork for the exception/validation
 * localization work (Ch20-B200/B201): those subagents need to know what the
 * loader already does before deciding whether a locale-normalization layer
 * is needed on top of it.
 *
 * Lives under src/config (not src/i18n) on purpose: nest-cli.json's assets
 * glob is `i18n/**\/*`, which copies everything under src/i18n verbatim
 * into dist/i18n — putting a .spec.ts there would ship raw test source
 * alongside the JSON resource files.
 */
describe('nestjs-i18n locale resolution (src/i18n resources)', () => {
  let i18n: I18nService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        I18nModule.forRoot({
          fallbackLanguage: 'vi',
          loaderOptions: {
            path: path.join(__dirname, '../i18n/'),
            watch: false,
          },
        }),
      ],
    }).compile();

    i18n = moduleRef.get(I18nService);
  });

  it('resolves vi content for the exact "vi" locale', () => {
    expect(i18n.translate('common.welcome', { lang: 'vi' })).toBe('Chào mừng');
  });

  it('resolves en content for the exact "en" locale', () => {
    expect(i18n.translate('common.welcome', { lang: 'en' })).toBe('Welcome');
  });

  it('resolves a regional "vi-VN" locale to vi content (loader falls back to base language)', () => {
    expect(i18n.translate('common.welcome', { lang: 'vi-VN' })).toBe(
      'Chào mừng',
    );
  });

  it('resolves a regional "en-US" locale to en content (loader falls back to base language)', () => {
    expect(i18n.translate('common.welcome', { lang: 'en-US' })).toBe('Welcome');
  });

  it('falls back to fallbackLanguage (vi) content for an unsupported locale, without throwing or leaking the raw key', () => {
    const result = i18n.translate('common.welcome', { lang: 'fr' });
    expect(result).toBe('Chào mừng');
    expect(result).not.toBe('common.welcome');
  });

  it('falls back to fallbackLanguage content for a completely unknown locale string', () => {
    const result = i18n.translate('common.welcome', { lang: 'xx-YY' });
    expect(result).toBe('Chào mừng');
    expect(result).not.toBe('common.welcome');
  });
});
