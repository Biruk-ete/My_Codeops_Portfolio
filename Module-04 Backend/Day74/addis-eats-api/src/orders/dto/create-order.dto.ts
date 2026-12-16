import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
  ValidateNested,
} from 'class-validator';

import { IsTeleBirrNumber } from '../../common/validators/is-telebirr-number.decorator';
import { AREAS } from '../../restaurants/restaurant.types';
import type { Area } from '../order.types';

class CreateOrderDishDto {
  @ApiProperty({
    description: 'ID of the dish to include in the order.',
    example: 1,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  dishId: number;
}

export class CreateOrderDto {
  @ApiProperty({
    description: 'ID of the restaurant receiving the order.',
    example: 1,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  restaurantId: number;

  @ApiProperty({
    description: 'Name of the customer placing the order.',
    example: 'Almaz Bekele',
    minLength: 2,
    maxLength: 80,
  })
  @IsString()
  @Length(2, 80)
  customerName: string;

  @ApiProperty({
    description: 'Delivery area in Addis Ababa.',
    enum: AREAS,
    example: 'Bole',
  })
  @IsIn(AREAS)
  area: Area;

  @ApiProperty({
    description: 'At least one dish must be included in the order.',
    type: [CreateOrderDishDto],
    example: [{ dishId: 1 }],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderDishDto)
  dishes: CreateOrderDishDto[];

  @ApiPropertyOptional({
    description:
      'Optional TeleBirr phone number. Accepted formats: 09xxxxxxxx or +2519xxxxxxxx.',
    example: '0912345678',
    pattern: '^(?:\\+251|0)9\\d{8}$',
  })
  @IsOptional()
  @IsTeleBirrNumber()
  telebirrPhone?: string;
}
