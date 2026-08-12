import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { slugify } from '../../../common/utils/slug.util';
import { ProductTranslationInputDto } from './product-translation-input.dto';

const SLUG_MAX_LENGTH = 255;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SKU_PATTERN = /^[A-Z0-9](?:[A-Z0-9_-]*[A-Z0-9])?$/;
const MAX_PRICE_VND = 999_999_999_999;

export class CreateProductDto {
  @ApiProperty({ example: 'Áo thun nam basic', maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.is_not_empty') })
  @MaxLength(255, { message: i18nValidationMessage('validation.max_length') })
  name: string;

  /** Optional client-suggested slug — always normalized server-side. */
  @ApiPropertyOptional({
    example: 'ao-thun-nam-basic',
    description:
      'Đề xuất slug (tùy chọn); backend luôn chuẩn hóa giá trị cuối cùng',
    maxLength: SLUG_MAX_LENGTH,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? slugify(value) : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.is_not_empty') })
  @MaxLength(SLUG_MAX_LENGTH, {
    message: i18nValidationMessage('validation.max_length'),
  })
  @Matches(SLUG_PATTERN, {
    message: i18nValidationMessage('validation.invalid_slug_format'),
  })
  slug?: string;

  /**
   * Always normalized to uppercase, trimmed server-side (see
   * ProductsService) — client casing/whitespace never reaches storage.
   */
  @ApiProperty({ example: 'ATN-BASIC-001', maxLength: 64 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.is_not_empty') })
  @MaxLength(64, { message: i18nValidationMessage('validation.max_length') })
  @Matches(SKU_PATTERN, {
    message: i18nValidationMessage('validation.invalid_sku_format'),
  })
  sku: string;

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

  /** Integer VND amount. 0 is allowed (e.g. promotional giveaways). */
  @ApiProperty({ example: 199000, minimum: 0, maximum: MAX_PRICE_VND })
  @IsInt({ message: i18nValidationMessage('validation.is_int') })
  @Min(0, { message: i18nValidationMessage('validation.min') })
  @Max(MAX_PRICE_VND, { message: i18nValidationMessage('validation.max') })
  price: number;

  @ApiPropertyOptional({ maxLength: 2048 })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(2048, { message: i18nValidationMessage('validation.max_length') })
  thumbnailUrl?: string;

  @ApiProperty({ description: 'ID danh mục — bắt buộc' })
  @IsUUID(undefined, { message: i18nValidationMessage('validation.is_uuid') })
  categoryId: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: i18nValidationMessage('validation.is_boolean') })
  isActive?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean({ message: i18nValidationMessage('validation.is_boolean') })
  isFeatured?: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt({ message: i18nValidationMessage('validation.is_int') })
  @Min(0, { message: i18nValidationMessage('validation.min') })
  @Max(1_000_000, { message: i18nValidationMessage('validation.max') })
  featuredOrder?: number;

  /**
   * Ch20-B205 — optional per-locale content translations, mirroring
   * CreateCategoryDto's `translations` field exactly. `name`/
   * `shortDescription`/`description` above keep meaning "the fallback-locale
   * (`vi`) content", written to the base `ProductEntity` columns as before;
   * this array is ADDITIONAL locale-specific rows (e.g. `en`) written to
   * `product_translations`. `locale` allowlist + no-duplicate-locale checks
   * happen in ProductsService (need runtime config / cross-item context).
   * Never accepts sku/price/categoryId/slug/isActive/isFeatured/
   * featuredOrder — those stay exclusively on the top-level DTO fields
   * above (mass-assignment protection).
   */
  @ApiPropertyOptional({
    type: [ProductTranslationInputDto],
    description:
      'Bản dịch bổ sung theo ngôn ngữ (tùy chọn); name/shortDescription/description ở trên luôn là nội dung ngôn ngữ mặc định (vi)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductTranslationInputDto)
  translations?: ProductTranslationInputDto[];
}
