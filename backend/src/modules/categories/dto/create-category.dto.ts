import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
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
import { CategoryTranslationInputDto } from './category-translation-input.dto';

const SLUG_MAX_LENGTH = 255;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class CreateCategoryDto {
  @ApiProperty({ example: 'Điện thoại', maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.is_not_empty') })
  @MaxLength(255, { message: i18nValidationMessage('validation.max_length') })
  name: string;

  /**
   * Optional client-suggested slug. Always normalized server-side via
   * `slugify` before validation/storage — the client never controls the
   * final slug value directly, only proposes source text for it.
   */
  @ApiPropertyOptional({
    example: 'dien-thoai',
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

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(1000, { message: i18nValidationMessage('validation.max_length') })
  description?: string;

  @ApiPropertyOptional({ maxLength: 2048 })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(2048, { message: i18nValidationMessage('validation.max_length') })
  imageUrl?: string;

  @ApiPropertyOptional({
    description: 'ID danh mục cha (bỏ trống để tạo danh mục gốc)',
  })
  @IsOptional()
  @IsUUID(undefined, { message: i18nValidationMessage('validation.is_uuid') })
  parentId?: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt({ message: i18nValidationMessage('validation.is_int') })
  @Min(0, { message: i18nValidationMessage('validation.min') })
  @Max(1_000_000, { message: i18nValidationMessage('validation.max') })
  displayOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: i18nValidationMessage('validation.is_boolean') })
  isActive?: boolean;

  /**
   * Ch20-B204 — optional per-locale content translations. `name`/`description`
   * above keep meaning "the fallback-locale (`vi`) content", written to the
   * base `CategoryEntity` columns as before; this array is ADDITIONAL
   * locale-specific rows (e.g. `en`) written to `category_translations`.
   * `locale` allowlist + no-duplicate-locale checks happen in
   * CategoriesService (need runtime config / cross-item context) — see
   * CategoryTranslationInputDto's docblock for why they aren't decorators
   * here.
   */
  @ApiPropertyOptional({
    type: [CategoryTranslationInputDto],
    description:
      'Bản dịch bổ sung theo ngôn ngữ (tùy chọn); name/description ở trên luôn là nội dung ngôn ngữ mặc định (vi)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CategoryTranslationInputDto)
  translations?: CategoryTranslationInputDto[];
}
