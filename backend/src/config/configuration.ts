export interface AppConfig {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  appOrigin: string;
  corsOrigins: string[];
  frontendUrl: string;
  appName: string;
}

export interface DatabaseConfig {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
  ssl: boolean;
  poolMax: number;
  connectionTimeoutMs: number;
  idleTimeoutMs: number;
}

export const DEFAULT_DB_POOL_MAX = 10;
export const DEFAULT_DB_CONNECTION_TIMEOUT_MS = 5000;
export const DEFAULT_DB_IDLE_TIMEOUT_MS = 10000;

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
}

export interface JwtConfig {
  accessSecret: string;
  accessExpiresIn: string;
  refreshSecret: string;
  refreshExpiresIn: string;
}

export interface CookieConfig {
  secure: boolean;
  domain?: string;
}

/**
 * `clientId`/`clientSecret` are empty strings when Google OAuth has not
 * been configured for this environment. Callers must check
 * `isConfigured` before starting the OAuth flow — passport-google-oauth20
 * requires non-empty strings just to construct the strategy, so the
 * module always registers it with a placeholder value and gates actual
 * use behind this flag instead of conditionally registering the module.
 */
export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  isConfigured: boolean;
}

export interface MailConfig {
  host: string;
  port: number;
  user?: string;
  password?: string;
  from: string;
}

export interface SupabaseConfig {
  url?: string;
  serviceRoleKey?: string;
  storageBucket?: string;
  /** Signed URL TTL for private-bucket product image reads (never persisted). */
  signedUrlTtlSeconds: number;
}

/**
 * PayOS is optional, mirroring GoogleOAuthConfig's `isConfigured` pattern:
 * `enabled` gates whether the gateway/checkout endpoints actually call
 * PayOS. When disabled, `/checkout/payos` responds 503 instead of
 * starting a broken flow — never silently runs with missing credentials.
 */
export interface PayOsConfig {
  enabled: boolean;
  clientId: string;
  apiKey: string;
  checksumKey: string;
  returnUrl: string;
  cancelUrl: string;
  requestTimeoutMs: number;
  syncCooldownSeconds: number;
}

export type LogLevel =
  'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';

export interface LoggerConfig {
  level: LogLevel;
}

/**
 * Featured is read far more often relative to how rarely it changes than
 * search is, so it gets a longer TTL — see docs/product-search-cache.md.
 * Both are eventual-consistency-only backstops: the real invalidation path
 * is the generation bump in ProductsCacheService, not TTL expiry.
 */
export interface ProductCacheConfig {
  searchTtlSeconds: number;
  featuredTtlSeconds: number;
}

/**
 * UI/system translation config only (nestjs-i18n resource files under
 * src/i18n/{locale}/*.json). Content translations (Category/Product name &
 * description per locale, etc.) are a separate future concern — see the
 * doc comment above I18nModule.forRootAsync in app.module.ts.
 */
export interface I18nConfig {
  fallbackLanguage: string;
  supportedLanguages: string[];
}

const LOCALE_CODE_REGEX = /^[a-z]{2}(-[a-z]{2})?$/i;

function parseSupportedLanguages(raw: string): string[] {
  const languages = Array.from(
    new Set(
      raw
        .split(',')
        .map((lang) => lang.trim().toLowerCase())
        .filter(Boolean),
    ),
  );

  if (languages.length === 0) {
    throw new Error(
      'I18N_SUPPORTED_LANGUAGES must contain at least one locale code',
    );
  }

  for (const lang of languages) {
    if (!LOCALE_CODE_REGEX.test(lang)) {
      throw new Error(
        `I18N_SUPPORTED_LANGUAGES contains an invalid locale code: "${lang}"`,
      );
    }
  }

  return languages;
}

function buildI18nConfig(): I18nConfig {
  const fallbackLanguage = (process.env.I18N_FALLBACK_LANGUAGE ?? 'vi')
    .trim()
    .toLowerCase();
  const supportedLanguages = parseSupportedLanguages(
    process.env.I18N_SUPPORTED_LANGUAGES ?? 'vi,en',
  );

  if (!LOCALE_CODE_REGEX.test(fallbackLanguage)) {
    throw new Error(
      `I18N_FALLBACK_LANGUAGE is not a valid locale code: "${fallbackLanguage}"`,
    );
  }

  if (!supportedLanguages.includes(fallbackLanguage)) {
    throw new Error(
      `I18N_FALLBACK_LANGUAGE ("${fallbackLanguage}") must be included in ` +
        `I18N_SUPPORTED_LANGUAGES (${supportedLanguages.join(', ')})`,
    );
  }

  return { fallbackLanguage, supportedLanguages };
}

function defaultLogLevel(nodeEnv: string): LogLevel {
  if (nodeEnv === 'production') return 'info';
  if (nodeEnv === 'test') return 'silent';
  return 'debug';
}

export default () => ({
  app: {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: parseInt(process.env.PORT ?? '3000', 10),
    apiPrefix: process.env.API_PREFIX ?? 'api',
    appOrigin: process.env.APP_ORIGIN as string,
    corsOrigins: (process.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    frontendUrl: process.env.FRONTEND_URL as string,
    appName: process.env.APP_NAME ?? 'E-commerce',
  },
  database: {
    host: process.env.DATABASE_HOST as string,
    port: parseInt(process.env.DATABASE_PORT ?? '5432', 10),
    name: process.env.DATABASE_NAME as string,
    user: process.env.DATABASE_USER as string,
    password: process.env.DATABASE_PASSWORD ?? '',
    ssl: process.env.DATABASE_SSL === 'true',
    poolMax: parseInt(
      process.env.DB_POOL_MAX ?? String(DEFAULT_DB_POOL_MAX),
      10,
    ),
    connectionTimeoutMs: parseInt(
      process.env.DB_CONNECTION_TIMEOUT_MS ??
        String(DEFAULT_DB_CONNECTION_TIMEOUT_MS),
      10,
    ),
    idleTimeoutMs: parseInt(
      process.env.DB_IDLE_TIMEOUT_MS ?? String(DEFAULT_DB_IDLE_TIMEOUT_MS),
      10,
    ),
  },
  redis: {
    host: process.env.REDIS_HOST as string,
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  } as RedisConfig,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET as string,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET as string,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
  },
  cookie: {
    secure: process.env.COOKIE_SECURE === 'true',
    domain: process.env.COOKIE_DOMAIN || undefined,
  } as CookieConfig,
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    callbackUrl: process.env.GOOGLE_CALLBACK_URL ?? '',
    isConfigured: Boolean(
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
    ),
  },
  mail: {
    host: process.env.SMTP_HOST as string,
    port: parseInt(process.env.SMTP_PORT ?? '1025', 10),
    user: process.env.SMTP_USER || undefined,
    password: process.env.SMTP_PASSWORD || undefined,
    from: process.env.SMTP_FROM as string,
  } as MailConfig,
  supabase: {
    url: process.env.SUPABASE_URL || undefined,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET || undefined,
    signedUrlTtlSeconds: parseInt(
      process.env.SUPABASE_SIGNED_URL_TTL_SECONDS ?? '3600',
      10,
    ),
  } as SupabaseConfig,
  logger: {
    level:
      (process.env.LOG_LEVEL as LogLevel | undefined) ??
      defaultLogLevel(process.env.NODE_ENV ?? 'development'),
  },
  payos: {
    enabled: process.env.PAYOS_ENABLED === 'true',
    clientId: process.env.PAYOS_CLIENT_ID ?? '',
    apiKey: process.env.PAYOS_API_KEY ?? '',
    checksumKey: process.env.PAYOS_CHECKSUM_KEY ?? '',
    returnUrl: process.env.PAYOS_RETURN_URL ?? '',
    cancelUrl: process.env.PAYOS_CANCEL_URL ?? '',
    requestTimeoutMs: parseInt(
      process.env.PAYOS_REQUEST_TIMEOUT_MS ?? '15000',
      10,
    ),
    syncCooldownSeconds: parseInt(
      process.env.PAYOS_SYNC_COOLDOWN_SECONDS ?? '10',
      10,
    ),
  },
  productCache: {
    searchTtlSeconds: parseInt(
      process.env.PRODUCT_SEARCH_CACHE_TTL_SECONDS ?? '60',
      10,
    ),
    featuredTtlSeconds: parseInt(
      process.env.PRODUCT_FEATURED_CACHE_TTL_SECONDS ?? '300',
      10,
    ),
  },
  i18n: buildI18nConfig(),
});
