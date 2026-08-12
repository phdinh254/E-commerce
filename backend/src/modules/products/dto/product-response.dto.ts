import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CategoryRefDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;
}

export class ProductResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty()
  sku: string;

  @ApiPropertyOptional({ nullable: true })
  shortDescription: string | null;

  @ApiPropertyOptional({ nullable: true })
  description: string | null;

  @ApiProperty({ description: 'Giá tính bằng VND (số nguyên)' })
  price: number;

  @ApiPropertyOptional({ nullable: true })
  thumbnailUrl: string | null;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  isFeatured: boolean;

  @ApiProperty()
  featuredOrder: number;

  @ApiPropertyOptional({ type: CategoryRefDto, nullable: true })
  category: CategoryRefDto | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  /**
   * Ch20-B205 — which locale name/shortDescription/description above
   * actually came from after the read-path fallback algorithm ran
   * (requested locale -> fallback locale -> base column). See
   * CategoryResponseDto.resolvedLocale / ProductsService.resolveLocalizedFields
   * for the identical algorithm applied here.
   */
  @ApiProperty({
    example: 'vi',
    description:
      'Ngôn ngữ thực tế của name/shortDescription/description sau khi áp dụng fallback',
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

export class PaginatedProductResponseDto {
  @ApiProperty({ type: [ProductResponseDto] })
  items: ProductResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}

/** Minimal landing/featured projection — no long description or audit fields. */
export class FeaturedProductResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty()
  price: number;

  @ApiPropertyOptional({ nullable: true })
  thumbnailUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  shortDescription: string | null;

  @ApiPropertyOptional({ type: CategoryRefDto, nullable: true })
  category: CategoryRefDto | null;

  /** See ProductResponseDto.resolvedLocale. */
  @ApiProperty({ example: 'vi' })
  resolvedLocale: string;
}

export class SuggestionResponseDto {
  @ApiProperty({ type: [String] })
  data: string[];
}

/**
 * Ch22 — Admin dashboard metrics, Product-scoped only. Deliberately does
 * NOT include revenue/order/customer/stock/trend fields: those either have
 * no backing module yet (Inventory) or no historical snapshot data to
 * compute a real trend from — fabricating either would violate the Ch22
 * spec. Aggregate-only; never leaks per-product data or `deletedAt`.
 */
export class AdminDashboardMetricsDto {
  @ApiProperty({ description: 'Tổng số sản phẩm chưa bị xóa mềm' })
  totalProducts: number;

  @ApiProperty({ description: 'Số sản phẩm đang hoạt động (isActive=true)' })
  activeProducts: number;

  @ApiProperty({
    description: 'Số sản phẩm ngừng hoạt động (isActive=false)',
  })
  inactiveProducts: number;

  @ApiProperty({ description: 'Số sản phẩm nổi bật (isFeatured=true)' })
  featuredProducts: number;
}
