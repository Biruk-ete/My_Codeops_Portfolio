import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class FindDishesQuery {
  @ApiPropertyOptional({
    description: 'Filter dishes by restaurant ID.',
    type: 'integer',
    minimum: 1,
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  restaurantId?: number;

  @ApiPropertyOptional({
    description: 'Maximum number of dishes to return.',
    type: 'integer',
    minimum: 1,
    maximum: 50,
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;

  @ApiPropertyOptional({
    description: 'Number of dishes to skip.',
    type: 'integer',
    minimum: 0,
    default: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset = 0;

  @ApiPropertyOptional({
    description:
      'Sort dishes by name or price. Prefix a field with "-" for descending order.',
    enum: ['name', 'priceSantim', '-name', '-priceSantim'],
    default: 'name',
  })
  @IsOptional()
  @IsIn(['name', 'priceSantim', '-name', '-priceSantim'])
  sort: 'name' | 'priceSantim' | '-name' | '-priceSantim' = 'name';
}
