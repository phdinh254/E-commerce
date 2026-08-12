import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { CreateOptionValueDto } from './create-option-value.dto';
import { ProductOptionTranslationInputDto } from './product-option-translation-input.dto';

export class CreateProductOptionDto {
  @ApiProperty({ example: 'Màu sắc', maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.is_not_empty') })
  @MaxLength(100, { message: i18nValidationMessage('validation.max_length') })
  name: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt({ message: i18nValidationMessage('validation.is_int') })
  @Min(0, { message: i18nValidationMessage('validation.min') })
  @Max(10_000, { message: i18nValidationMessage('validation.max') })
  displayOrder?: number;

  @ApiProperty({ type: [CreateOptionValueDto], minItems: 1 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateOptionValueDto)
  values: CreateOptionValueDto[];

  /**
   * Ch20-B206 — optional per-locale translations for this option's `name`.
   * `name` above keeps meaning "the fallback-locale (`vi`) content", written
   * to the base ProductOptionEntity column; this array is ADDITIONAL
   * locale-specific rows written to product_option_translations. Locale
   * allowlist + duplicate checks happen in ProductOptionsService (need
   * runtime config / cross-item context).
   */
  @ApiPropertyOptional({
    type: [ProductOptionTranslationInputDto],
    description:
      'Bản dịch bổ sung theo ngôn ngữ cho tên option (tùy chọn); name ở trên luôn là nội dung ngôn ngữ mặc định (vi)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductOptionTranslationInputDto)
  translations?: ProductOptionTranslationInputDto[];
}
