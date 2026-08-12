import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CategoryResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional({ nullable: true })
  parentId: string | null;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiPropertyOptional({ nullable: true })
  description: string | null;

  @ApiPropertyOptional({ nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  displayOrder: number;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  /**
   * Ch20-B204 — which locale `name`/`description` above actually came from
   * after the read-path fallback algorithm ran (requested locale ->
   * fallback locale -> base column, in that order). Included so API
   * consumers can tell "this content is in the language you asked for" vs
   * "this content fell back to another language" without a second
   * request. When content came from the base column (legacy row / no
   * translation rows at all), this is the configured fallback locale,
   * since the base column is treated as that locale's content — see
   * CategoriesService.resolveLocalizedFields.
   */
  @ApiProperty({
    example: 'vi',
    description:
      'Ngôn ngữ thực tế của name/description sau khi áp dụng fallback',
  })
  resolvedLocale: string;
}

export class PaginationMetaDto {
  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  total: number;

  @ApiProperty()
  totalPages: number;
}

export class PaginatedCategoryResponseDto {
  @ApiProperty({ type: [CategoryResponseDto] })
  items: CategoryResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
