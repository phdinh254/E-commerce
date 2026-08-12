import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

const LOCALE_PATTERN = /^[a-z]{2}(-[a-z]{2})?$/i;

/**
 * Ch20-B206 — one item of CreateProductAttributeDto/UpdateProductAttributeDto's
 * optional `translations` array. Mirrors CategoryTranslationInputDto's shape,
 * covering BOTH of ProductAttribute's localized fields (`name` label +
 * `value` free text) since one attribute row is one label+value pair; `unit`
 * is a non-localized measurement code and is never part of this DTO. Never
 * accepts `id` / `attributeId` / timestamps (mass-assignment protection).
 * Both `name` and `value` are NOT NULL on product_attribute_translations, so
 * BOTH are required whenever this item creates a brand-new (attribute_id,
 * locale) row — enforced service-side (ProductAttributesService), same
 * runtime-config-dependent reasoning as Category/Product.
 */
export class ProductAttributeTranslationInputDto {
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

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(500, { message: i18nValidationMessage('validation.max_length') })
  value?: string;
}
