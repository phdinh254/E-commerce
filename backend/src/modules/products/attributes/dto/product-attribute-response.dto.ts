import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ProductAttributeResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  value: string;

  @ApiPropertyOptional({ nullable: true })
  unit: string | null;

  @ApiProperty()
  displayOrder: number;

  @ApiProperty()
  isVisible: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  /** Ch20-B206 — which locale `name`/`value` above actually came from after
   * the read-path fallback algorithm ran (requested -> vi -> base column).
   * See CategoryResponseDto.resolvedLocale for the identical algorithm. */
  @ApiProperty({ example: 'vi' })
  resolvedLocale: string;
}
