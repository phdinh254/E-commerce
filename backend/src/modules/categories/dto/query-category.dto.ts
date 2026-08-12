import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

export const CATEGORY_SORT_FIELDS = [
  'name',
  'displayOrder',
  'createdAt',
] as const;
export type CategorySortField = (typeof CATEGORY_SORT_FIELDS)[number];

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export class QueryCategoryDto {
  @ApiPropertyOptional({ default: DEFAULT_PAGE, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: i18nValidationMessage('validation.is_int') })
  @Min(1, { message: i18nValidationMessage('validation.min') })
  page: number = DEFAULT_PAGE;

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

  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên danh mục' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: i18nValidationMessage('validation.is_string') })
  @MaxLength(255, { message: i18nValidationMessage('validation.max_length') })
  search?: string;

  @ApiPropertyOptional({
    description: 'Lọc theo danh mục cha trực tiếp (bỏ trống để lấy tất cả)',
  })
  @IsOptional()
  @IsUUID(undefined, { message: i18nValidationMessage('validation.is_uuid') })
  parentId?: string;

  @ApiPropertyOptional({
    enum: CATEGORY_SORT_FIELDS,
    default: 'displayOrder',
  })
  @IsOptional()
  @IsIn(CATEGORY_SORT_FIELDS, {
    message: i18nValidationMessage('validation.is_enum'),
  })
  sortBy: CategorySortField = 'displayOrder';

  @ApiPropertyOptional({ enum: ['ASC', 'DESC'], default: 'ASC' })
  @IsOptional()
  @IsIn(['ASC', 'DESC'], {
    message: i18nValidationMessage('validation.is_enum'),
  })
  sortOrder: 'ASC' | 'DESC' = 'ASC';
}
