import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;
const MAX_QUERY_LENGTH = 100;

export class SuggestionQueryDto {
  /**
   * Minimum length 2: a single character over a large catalog is an
   * expensive, low-value prefix scan — reject it outright (400) rather than
   * silently running it or silently returning an empty list.
   */
  @ApiProperty({ minLength: 2, maxLength: MAX_QUERY_LENGTH })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MinLength(2, { message: i18nValidationMessage('validation.min_length') })
  @MaxLength(MAX_QUERY_LENGTH, {
    message: i18nValidationMessage('validation.max_length'),
  })
  q: string;

  @ApiPropertyOptional({
    default: DEFAULT_LIMIT,
    minimum: 1,
    maximum: MAX_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: i18nValidationMessage('validation.is_int') })
  @Min(1, { message: i18nValidationMessage('validation.min') })
  @Max(MAX_LIMIT, { message: i18nValidationMessage('validation.max') })
  limit: number = DEFAULT_LIMIT;
}
