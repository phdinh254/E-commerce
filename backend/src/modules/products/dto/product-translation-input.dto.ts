import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

const LOCALE_PATTERN = /^[a-z]{2}(-[a-z]{2})?$/i;

/**
 * Ch20-B205 — one item of CreateProductDto/UpdateProductDto's optional
 * `translations` array. Mirrors CategoryTranslationInputDto exactly (see
 * that file's docblock for the full rationale — same one applies here
 * verbatim): does NOT accept `id` / `productId` / `createdAt` / `updatedAt`
 * (mass-assignment protection, also enforced by ValidationPipe's whitelist);
 * `locale` allowlist + cross-item duplicate-locale rejection happen in
 * ProductsService (need runtime config / cross-item context); `name` is
 * optional here because an UPDATE item may only be patching
 * `shortDescription`/`description` for a locale that already has a row
 * (merge/upsert semantics) — ProductsService.assertTranslationNamesPresent
 * is where "name required for a brand-new (productId, locale) row" is
 * enforced.
 */
export class ProductTranslationInputDto {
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

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(500, { message: i18nValidationMessage('validation.max_length') })
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  description?: string;
}
