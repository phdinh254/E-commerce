import * as fs from 'fs';
import * as path from 'path';

/**
 * Ch20-B199/B207 groundwork — every locale directory under src/i18n must
 * expose the exact same set of namespace files and the exact same set of
 * (deeply nested) keys within each file. This fails loudly the moment
 * someone adds an English key without a Vietnamese counterpart (or vice
 * versa), instead of that gap surfacing later as a silent raw-key leak.
 *
 * Lives under src/config (not src/i18n) on purpose: nest-cli.json's assets
 * glob is `i18n/**\/*`, which copies everything under src/i18n verbatim
 * into dist/i18n — putting a .spec.ts there would ship raw test source
 * alongside the JSON resource files.
 */

const I18N_ROOT = path.join(__dirname, '../i18n');
const LOCALES = ['en', 'vi'];

function flattenKeys(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    return [prefix];
  }

  return Object.entries(obj as Record<string, unknown>).flatMap(
    ([key, value]) => flattenKeys(value, prefix ? `${prefix}.${key}` : key),
  );
}

function listNamespaceFiles(locale: string): string[] {
  return fs
    .readdirSync(path.join(I18N_ROOT, locale))
    .filter((file) => file.endsWith('.json'))
    .sort();
}

describe('i18n resource parity (src/i18n/{en,vi})', () => {
  it('exposes the same namespace files in every locale', () => {
    const [first, ...rest] = LOCALES.map((locale) => ({
      locale,
      files: listNamespaceFiles(locale),
    }));

    for (const other of rest) {
      expect({ locale: other.locale, files: other.files }).toEqual({
        locale: other.locale,
        files: first.files,
      });
    }
  });

  const namespaceFiles = listNamespaceFiles(LOCALES[0]);

  it.each(namespaceFiles)(
    'has identical keys across locales for %s',
    (namespaceFile) => {
      const keysByLocale = LOCALES.map((locale) => {
        const filePath = path.join(I18N_ROOT, locale, namespaceFile);
        const content = JSON.parse(
          fs.readFileSync(filePath, 'utf-8'),
        ) as unknown;
        return { locale, keys: flattenKeys(content).sort() };
      });

      const [base, ...rest] = keysByLocale;

      for (const other of rest) {
        expect({ locale: other.locale, keys: other.keys }).toEqual({
          locale: other.locale,
          keys: base.keys,
        });
      }
    },
  );
});
