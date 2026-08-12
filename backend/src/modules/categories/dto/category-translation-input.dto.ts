import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

const LOCALE_PATTERN = /^[a-z]{2}(-[a-z]{2})?$/i;

/**
 * Ch20-B204 — one item of CreateCategoryDto/UpdateCategoryDto's optional
 * `translations` array. Deliberately does NOT accept `id` / `categoryId` /
 * `createdAt` / `updatedAt` — those are DB-owned (mass-assignment
 * protection); ValidationPipe's whitelist strips anything else anyway.
 *
 * `locale` support (must be in `I18nConfig.supportedLanguages`) and
 * cross-item duplicate-locale rejection are validated in
 * `CategoriesService.validateTranslationsPayload`, not here — those checks
 * depend on runtime config (`I18N_SUPPORTED_LANGUAGES`) that a static
 * class-validator decorator can't see without extra DI wiring, and the
 * duplicate check is inherently cross-field (needs the whole array).
 *
 * `name` is optional at the DTO level because UPDATE allows a
 * translation item that only patches `description` for a locale that
 * already has a row (merge/upsert semantics) — see
 * CategoriesService.assertTranslationNamesPresent for the rule that
 * `name` IS required when the (categoryId, locale) pair does not exist yet.
 */
export class CategoryTranslationInputDto {
  @ApiProperty({ example: 'en', description: 'Mã ngôn ngữ (vd: vi, en)' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @Matches(LOCALE_PATTERN, {
    message: i18nValidationMessage('validation.invalid_locale_format'),
  })
  locale: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(255, { message: i18nValidationMessage('validation.max_length') })
  name?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(1000, { message: i18nValidationMessage('validation.max_length') })
  description?: string;
}
