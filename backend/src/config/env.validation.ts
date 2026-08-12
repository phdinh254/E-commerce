import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  API_PREFIX: Joi.string().default('api'),
  APP_ORIGIN: Joi.string().uri().required(),
  CORS_ORIGINS: Joi.string().required(),

  DATABASE_HOST: Joi.string().required(),
  DATABASE_PORT: Joi.number().port().default(5432),
  DATABASE_NAME: Joi.string().required(),
  DATABASE_USER: Joi.string().required(),
  DATABASE_PASSWORD: Joi.string().allow('').required(),
  DATABASE_SSL: Joi.boolean().default(false),
  DB_POOL_MAX: Joi.number().integer().min(1).max(100).default(10),
  DB_CONNECTION_TIMEOUT_MS: Joi.number().integer().min(1).default(5000),
  DB_IDLE_TIMEOUT_MS: Joi.number().integer().min(1).default(10000),

  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),

  JWT_ACCESS_SECRET: Joi.string().min(16).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().min(16).required(),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  COOKIE_SECURE: Joi.boolean().default(false),
  COOKIE_DOMAIN: Joi.string().allow('').optional(),

  SMTP_HOST: Joi.string().required(),
  SMTP_PORT: Joi.number().port().default(1025),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASSWORD: Joi.string().allow('').optional(),
  SMTP_FROM: Joi.string().required(),

  FRONTEND_URL: Joi.string().uri().required(),
  APP_NAME: Joi.string().default('E-commerce'),

  // Google OAuth is optional: leave all three unset/empty to disable
  // "Sign in with Google" entirely. If any is set, all three should be.
  GOOGLE_CLIENT_ID: Joi.string().allow('').optional(),
  GOOGLE_CLIENT_SECRET: Joi.string().allow('').optional(),
  GOOGLE_CALLBACK_URL: Joi.string().uri().allow('').optional(),

  // Required in production (real upload endpoints depend on them);
  // optional in development/test so the app still boots without a
  // configured Supabase project — the storage provider fails fast with a
  // clear error only when an upload/remove/signed-url call is actually made.
  SUPABASE_URL: Joi.string().uri().allow('').when('NODE_ENV', {
    is: 'production',
    then: Joi.string().uri().required(),
    otherwise: Joi.optional(),
  }),
  SUPABASE_SERVICE_ROLE_KEY: Joi.string().allow('').when('NODE_ENV', {
    is: 'production',
    then: Joi.string().required(),
    otherwise: Joi.optional(),
  }),
  SUPABASE_STORAGE_BUCKET: Joi.string().allow('').when('NODE_ENV', {
    is: 'production',
    then: Joi.string().required(),
    otherwise: Joi.optional(),
  }),
  SUPABASE_SIGNED_URL_TTL_SECONDS: Joi.number().integer().min(1).default(3600),

  // PayOS is optional (mirrors Google OAuth's pattern): PAYOS_ENABLED
  // gates it explicitly. When enabled, credentials + return/cancel URL
  // become required so production never silently runs with missing
  // config; when disabled (default in dev/test), the app still boots.
  PAYOS_ENABLED: Joi.boolean().default(false),
  PAYOS_CLIENT_ID: Joi.string().allow('').when('PAYOS_ENABLED', {
    is: true,
    then: Joi.string().required(),
    otherwise: Joi.optional(),
  }),
  PAYOS_API_KEY: Joi.string().allow('').when('PAYOS_ENABLED', {
    is: true,
    then: Joi.string().required(),
    otherwise: Joi.optional(),
  }),
  PAYOS_CHECKSUM_KEY: Joi.string().allow('').when('PAYOS_ENABLED', {
    is: true,
    then: Joi.string().required(),
    otherwise: Joi.optional(),
  }),
  PAYOS_RETURN_URL: Joi.string().uri().allow('').when('PAYOS_ENABLED', {
    is: true,
    then: Joi.string().uri().required(),
    otherwise: Joi.optional(),
  }),
  PAYOS_CANCEL_URL: Joi.string().uri().allow('').when('PAYOS_ENABLED', {
    is: true,
    then: Joi.string().uri().required(),
    otherwise: Joi.optional(),
  }),
  PAYOS_REQUEST_TIMEOUT_MS: Joi.number().integer().min(1).default(15000),
  PAYOS_SYNC_COOLDOWN_SECONDS: Joi.number().integer().min(1).default(10),

  PRODUCT_SEARCH_CACHE_TTL_SECONDS: Joi.number().integer().min(1).default(60),
  PRODUCT_FEATURED_CACHE_TTL_SECONDS: Joi.number()
    .integer()
    .min(1)
    .default(300),

  // i18n (UI/system translations only — see I18nModule registration in
  // app.module.ts for the UI-vs-content translation split). Deeper
  // validation (locale-code shape, fallback-must-be-supported) happens in
  // src/config/configuration.ts so it can normalize (trim/lowercase/dedupe)
  // the comma-separated list before checking it — that's awkward to express
  // as a single Joi rule, but it still runs at boot and fails fast.
  I18N_FALLBACK_LANGUAGE: Joi.string().default('vi'),
  I18N_SUPPORTED_LANGUAGES: Joi.string().default('vi,en'),

  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .when('NODE_ENV', {
      switch: [
        { is: 'production', then: Joi.string().default('info') },
        { is: 'test', then: Joi.string().default('silent') },
      ],
      otherwise: Joi.string().default('debug'),
    }),
});
