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
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { ProductAttributeTranslationInputDto } from './product-attribute-translation-input.dto';

export class CreateProductAttributeDto {
  @ApiProperty({ example: 'Xuất xứ', maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.is_not_empty') })
  @MaxLength(100, { message: i18nValidationMessage('validation.max_length') })
  name: string;

  @ApiProperty({ example: 'Việt Nam', maxLength: 500 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.is_not_empty') })
  @MaxLength(500, { message: i18nValidationMessage('validation.max_length') })
  value: string;

  @ApiPropertyOptional({ example: 'g', maxLength: 50, nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(50, { message: i18nValidationMessage('validation.max_length') })
  unit?: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt({ message: i18nValidationMessage('validation.is_int') })
  @Min(0, { message: i18nValidationMessage('validation.min') })
  @Max(10_000, { message: i18nValidationMessage('validation.max') })
  displayOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: i18nValidationMessage('validation.is_boolean') })
  isVisible?: boolean;

  /**
   * Ch20-B206 — optional per-locale translations covering BOTH `name` and
   * `value` above (one attribute row = one label+value pair). `name`/`value`
   * above keep meaning "the fallback-locale (`vi`) content", written to the
   * base ProductAttributeEntity columns; this array is ADDITIONAL
   * locale-specific rows written to product_attribute_translations. `unit`
   * is never localized and is not part of this DTO.
   */
  @ApiPropertyOptional({
    type: [ProductAttributeTranslationInputDto],
    description:
      'Bản dịch bổ sung theo ngôn ngữ (tùy chọn); name/value ở trên luôn là nội dung ngôn ngữ mặc định (vi)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductAttributeTranslationInputDto)
  translations?: ProductAttributeTranslationInputDto[];
}
