import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  ValidationError,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { MulterError } from 'multer';
import { I18nContext, I18nValidationException } from 'nestjs-i18n';
import { ErrorResponseDto } from '../dto/error-response.dto';

interface HttpExceptionBody {
  message?: string | string[];
  code?: string;
  error?: string;
  /**
   * Ch20-B200 — set by `src/common/exceptions/translatable-http-exceptions.ts`
   * factories. When present, this filter re-resolves `message` for the
   * current request's locale via `I18nContext`, overriding whatever literal
   * `message` the exception body already carries (that literal stays only as
   * a fallback for when no I18nContext is available, e.g. outside an HTTP
   * request).
   */
  i18nKey?: string;
  args?: Record<string, unknown>;
}

const DEFAULT_ERROR_CODE = 'INTERNAL_SERVER_ERROR';

const STATUS_CODE_MAP: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_ENTITY',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
};

/**
 * Multer throws its own `MulterError` (not an `HttpException`) directly out
 * of the interceptor, before any controller/service code runs — so this is
 * the only place that can turn "file too large" / "too many files" into the
 * status codes Ch11-B100/B102 require, instead of falling through to a
 * generic 500.
 */
const MULTER_ERROR_STATUS: Partial<Record<string, HttpStatus>> = {
  LIMIT_FILE_SIZE: HttpStatus.PAYLOAD_TOO_LARGE,
  LIMIT_FILE_COUNT: HttpStatus.BAD_REQUEST,
  LIMIT_UNEXPECTED_FILE: HttpStatus.BAD_REQUEST,
  LIMIT_PART_COUNT: HttpStatus.BAD_REQUEST,
  LIMIT_FIELD_COUNT: HttpStatus.BAD_REQUEST,
  LIMIT_FIELD_KEY: HttpStatus.BAD_REQUEST,
  LIMIT_FIELD_VALUE: HttpStatus.BAD_REQUEST,
};

const MULTER_ERROR_MESSAGE: Partial<Record<string, string>> = {
  LIMIT_FILE_SIZE: 'File vượt quá kích thước tối đa cho phép',
  LIMIT_FILE_COUNT: 'Vượt quá số lượng file cho phép trong một lần upload',
  LIMIT_UNEXPECTED_FILE: 'Field upload không hợp lệ',
};

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttpException = exception instanceof HttpException;
    const isMulterError = exception instanceof MulterError;
    const isI18nValidationException =
      exception instanceof I18nValidationException;
    const statusCode = isHttpException
      ? exception.getStatus()
      : isMulterError
        ? (MULTER_ERROR_STATUS[exception.code] ?? HttpStatus.BAD_REQUEST)
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let message = 'Đã xảy ra lỗi không xác định';
    let code = DEFAULT_ERROR_CODE;
    let details: unknown[] = [];

    if (isMulterError) {
      message = MULTER_ERROR_MESSAGE[exception.code] ?? exception.message;
      code = exception.code;
    } else if (isI18nValidationException) {
      // Ch20-B201 — produced by main.ts's ValidationPipe exceptionFactory
      // (i18nValidationErrorFactory). `.errors` already carry per-constraint
      // messages translated to the current request's locale (or, if no
      // I18nContext was available, the raw "key|json-args" string — handled
      // gracefully by flattenValidationMessages below). Only translated
      // message *text* is extracted here — never the raw class-validator
      // `value`/`target`, which stay on the (discarded) error objects.
      const messages = flattenValidationMessages(exception.errors);
      code = STATUS_CODE_MAP[statusCode] ?? DEFAULT_ERROR_CODE;
      if (messages.length > 0) {
        message = messages[0];
        details = messages;
      }
    } else if (isHttpException) {
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else {
        const typedBody = body as HttpExceptionBody;
        if (Array.isArray(typedBody.message)) {
          message = typedBody.message[0] ?? message;
          details = typedBody.message;
        } else if (typedBody.message) {
          message = typedBody.message;
        }
        code =
          typedBody.code ?? STATUS_CODE_MAP[statusCode] ?? DEFAULT_ERROR_CODE;

        if (typedBody.i18nKey) {
          const translated = translateOrUndefined(
            typedBody.i18nKey,
            typedBody.args,
            host,
          );
          if (translated) {
            message = translated;
          }
        }
      }
      if (code === DEFAULT_ERROR_CODE) {
        code = STATUS_CODE_MAP[statusCode] ?? DEFAULT_ERROR_CODE;
      }
    }

    const requestId = request.requestId ?? 'unknown';

    if (!isHttpException && !isMulterError) {
      this.logger.error(
        `Unhandled exception on ${request.method} ${request.originalUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const errorResponse: ErrorResponseDto = {
      statusCode,
      code,
      message,
      details,
      path: request.originalUrl,
      requestId,
      timestamp: new Date().toISOString(),
    };

    response.status(statusCode).json(errorResponse);
  }
}

/**
 * Ch20-B200 — resolves an i18n key against the current request's locale.
 * `I18nContext.current()` reads from an `AsyncLocalStorage` populated by
 * nestjs-i18n's middleware for the whole request lifecycle, so it is
 * available here even though the originating exception was thrown deep
 * inside a service, several `await`s away from any controller/decorator.
 * `host` is also passed through as a fallback lookup path for the (rare)
 * case where the async-local-storage context was lost.
 * Returns `undefined` (never throws) if no context/translation is available,
 * so the caller can fall back to the exception's literal `message`.
 */
function translateOrUndefined(
  key: string,
  args: Record<string, unknown> | undefined,
  host: ArgumentsHost,
): string | undefined {
  try {
    const i18n = I18nContext.current(host);
    if (!i18n) return undefined;
    const result = i18n.translate(key, args ? { args } : undefined);
    return typeof result === 'string' ? result : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Ch20-B201 — flattens nestjs-i18n's (possibly nested, for DTO sub-objects)
 * `I18nValidationError[]` into a flat list of *translated message strings
 * only* — deliberately dropping `property`/`value`/`target`/`contexts` so no
 * raw submitted value or class-validator internals ever reaches the client.
 */
function flattenValidationMessages(errors: ValidationError[]): string[] {
  return errors.flatMap((error) => [
    ...Object.values(error.constraints ?? {}),
    ...flattenValidationMessages(error.children ?? []),
  ]);
}
