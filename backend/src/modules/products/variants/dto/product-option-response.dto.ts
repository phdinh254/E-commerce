import { ApiProperty } from '@nestjs/swagger';

export class ProductOptionValueResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  value: string;

  @ApiProperty()
  displayOrder: number;

  /** Ch20-B206 — which locale `value` above actually came from after the
   * read-path fallback algorithm ran (requested -> vi -> base column). See
   * CategoryResponseDto.resolvedLocale for the identical algorithm. */
  @ApiProperty({ example: 'vi' })
  resolvedLocale: string;
}

export class ProductOptionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  displayOrder: number;

  @ApiProperty({ type: [ProductOptionValueResponseDto] })
  values: ProductOptionValueResponseDto[];

  /** Ch20-B206 — which locale `name` above actually came from. See
   * CategoryResponseDto.resolvedLocale for the identical algorithm. */
  @ApiProperty({ example: 'vi' })
  resolvedLocale: string;
}
