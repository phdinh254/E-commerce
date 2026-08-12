/** Redis key namespace, mirroring the `guest:session:` style already used
 * elsewhere in this codebase. */
export const PRODUCT_SEARCH_CACHE_PREFIX = 'product:search:';
export const PRODUCT_SEARCH_GENERATION_KEY = 'product:search:gen';
export const PRODUCT_FEATURED_CACHE_PREFIX = 'product:featured:';
export const PRODUCT_FEATURED_GENERATION_KEY = 'product:featured:gen';

/**
 * Ch20-B205 — bumped 1 -> 2: cached payloads now carry localized content
 * (name/shortDescription/description resolved for a specific requested
 * locale, plus `resolvedLocale`) instead of always-`vi` base-column text.
 * An old v1 entry must never be served after this deploy — it would be
 * ambiguous which locale it was built for. Relying on version mismatch to
 * discard old entries (see ProductsCacheService.isValidEnvelope) rather than
 * a manual flush.
 */
export const PRODUCT_CACHE_SCHEMA_VERSION = 2;
