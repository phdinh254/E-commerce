import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

const LOCALE_PATTERN = /^[a-z]{2}(-[a-z]{2})?$/i;

/**
 * Ch20-B206 — one item of CreateProductOptionDto's optional `translations`
 * array. Mirrors CategoryTranslationInputDto exactly: deliberately does NOT
 * accept `id` / `optionId` / `productId` / `createdAt` / `updatedAt` (DB-owned,
 * mass-assignment protection); ValidationPipe's whitelist strips anything
 * else. `locale` support and cross-item duplicate-locale rejection are
 * validated in ProductOptionsService (runtime config + cross-field, same as
 * Category/Product). ProductOption has no update endpoint today, so every
 * write of this DTO is necessarily a fresh (option_id, locale) row — `name`
 * is therefore always required in practice, enforced service-side.
 */
export class ProductOptionTranslationInputDto {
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
  name?: string;
}
