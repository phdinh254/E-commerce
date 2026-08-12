import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

/**
 * Ch20-B200 — shape carried by domain exceptions that want the message to
 * localize per-request instead of being frozen at throw time.
 *
 * `code` and the HTTP status stay stable across locales (contract owned by
 * `GlobalExceptionFilter` / `ErrorResponseDto`) — only `message` changes.
 * `message` here is the literal Vietnamese text that was hardcoded before
 * this migration; it doubles as the resource-file `vi` translation (so it is
 * what renders when no i18nKey can be resolved, e.g. outside an HTTP
 * request) and as a safety-net fallback if the key is ever missing from the
 * resource files.
 *
 * Only pass safe, non-sensitive interpolation args (e.g. a slug being
 * validated) — never raw request bodies, tokens, or full entities.
 */
export interface TranslatableExceptionBody {
  code: string;
  i18nKey: string;
  message: string;
  args?: Record<string, unknown>;
}

function buildBody(
  code: string,
  i18nKey: string,
  message: string,
  args?: Record<string, unknown>,
): TranslatableExceptionBody {
  return args ? { code, i18nKey, message, args } : { code, i18nKey, message };
}

export function translatableNotFoundException(
  code: string,
  i18nKey: string,
  message: string,
  args?: Record<string, unknown>,
): NotFoundException {
  return new NotFoundException(buildBody(code, i18nKey, message, args));
}

export function translatableConflictException(
  code: string,
  i18nKey: string,
  message: string,
  args?: Record<string, unknown>,
): ConflictException {
  return new ConflictException(buildBody(code, i18nKey, message, args));
}

export function translatableBadRequestException(
  code: string,
  i18nKey: string,
  message: string,
  args?: Record<string, unknown>,
): BadRequestException {
  return new BadRequestException(buildBody(code, i18nKey, message, args));
}
