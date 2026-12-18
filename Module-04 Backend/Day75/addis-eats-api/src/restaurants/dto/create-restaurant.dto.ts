import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { AREAS } from '../restaurant.types';
import type { Area } from '../restaurant.types';

export class CreateRestaurantDto {
  @ApiProperty({
    description: 'Restaurant name.',
    example: 'Yod Abyssinia',
    minLength: 2,
    maxLength: 80,
  })
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiProperty({
    description: 'Restaurant location area in Addis Ababa.',
    enum: AREAS,
    example: 'Bole',
  })
  @IsIn(AREAS)
  area!: Area;

  @ApiPropertyOptional({
    description: 'Whether the restaurant is currently accepting orders.',
    example: true,
    default: true,
  })
  @IsBoolean()
  @IsOptional()
  isOpen?: boolean;
}
