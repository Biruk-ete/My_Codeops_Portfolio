import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { AREAS } from '../../restaurants/restaurant.types';
import { ORDER_STATUSES } from '../order.types';

export class FindOrdersQuery {
  @ApiPropertyOptional({
    description:
      'Filter orders by status. Multiple statuses can be provided as comma-separated values.',
    enum: ORDER_STATUSES,
    isArray: true,
    example: ['pending', 'preparing'],
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsArray()
  @IsIn(ORDER_STATUSES, { each: true })
  status?: (typeof ORDER_STATUSES)[number][];

  @ApiPropertyOptional({
    description:
      'Filter orders by delivery area. Multiple areas can be provided as comma-separated values.',
    enum: AREAS,
    isArray: true,
    example: ['Bole', 'Kazanchis'],
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsArray()
  @IsIn(AREAS, { each: true })
  area?: (typeof AREAS)[number][];

  @ApiPropertyOptional({
    description: 'Maximum number of orders to return.',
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
    description: 'Number of orders to skip.',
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
      'Sort orders by customer name, area, or status. Prefix a field with "-" for descending order.',
    enum: [
      'customerName',
      'area',
      'status',
      '-customerName',
      '-area',
      '-status',
    ],
    default: 'customerName',
  })
  @IsOptional()
  @IsIn(['customerName', 'area', 'status', '-customerName', '-area', '-status'])
  sort:
    'customerName' | 'area' | 'status' | '-customerName' | '-area' | '-status' =
    'customerName';

  @ApiPropertyOptional({
    description:
      'Select which order fields to include. Multiple fields can be provided as comma-separated values.',
    enum: [
      'id',
      'customerName',
      'area',
      'status',
      'dishes',
      'telebirrPhone',
      'totalSantim',
    ],
    isArray: true,
    example: ['id', 'customerName', 'status', 'totalSantim'],
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsArray()
  @IsIn(
    [
      'id',
      'customerName',
      'area',
      'status',
      'dishes',
      'telebirrPhone',
      'totalSantim',
    ],
    { each: true },
  )
  fields?: (
    | 'id'
    | 'customerName'
    | 'area'
    | 'status'
    | 'dishes'
    | 'telebirrPhone'
    | 'totalSantim'
  )[];
}
