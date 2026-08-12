import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
import { ProductOptionValueTranslationInputDto } from './product-option-value-translation-input.dto';

export class CreateOptionValueDto {
  @ApiProperty({ example: 'Đỏ', maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.is_not_empty') })
  @MaxLength(100, { message: i18nValidationMessage('validation.max_length') })
  value: string;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @IsInt({ message: i18nValidationMessage('validation.is_int') })
  @Min(0, { message: i18nValidationMessage('validation.min') })
  @Max(10_000, { message: i18nValidationMessage('validation.max') })
  displayOrder?: number;

  /** Ch20-B206 — optional per-locale translations for this value's `value`
   * text. See ProductOptionTranslationInputDto's docblock for the identical
   * rationale (base column == vi/fallback content, this array is additive). */
  @ApiPropertyOptional({
    type: [ProductOptionValueTranslationInputDto],
    description:
      'Bản dịch bổ sung theo ngôn ngữ cho value (tùy chọn); value ở trên luôn là nội dung ngôn ngữ mặc định (vi)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductOptionValueTranslationInputDto)
  translations?: ProductOptionValueTranslationInputDto[];
}
