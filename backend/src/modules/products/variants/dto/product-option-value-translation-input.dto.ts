import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

const LOCALE_PATTERN = /^[a-z]{2}(-[a-z]{2})?$/i;

/**
 * Ch20-B206 — one item of CreateOptionValueDto's optional `translations`
 * array. Mirrors ProductOptionTranslationInputDto exactly, but for the
 * value's own localized `value` field instead of an option's `name`. Never
 * accepts `id` / `valueId` / `optionId` / timestamps. ProductOptionValue has
 * no update endpoint today, so every write is a fresh (value_id, locale)
 * row — `value` is required in practice, enforced service-side.
 */
export class ProductOptionValueTranslationInputDto {
  @ApiProperty({ example: 'en', description: 'Mã ngôn ngữ (vd: vi, en)' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @Matches(LOCALE_PATTERN, {
    message: i18nValidationMessage('validation.invalid_locale_format'),
  })
  locale: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(100, { message: i18nValidationMessage('validation.max_length') })
  value?: string;
}
