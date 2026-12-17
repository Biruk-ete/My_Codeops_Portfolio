import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Length, Min } from 'class-validator';

export class CreateDishDto {
  @ApiProperty({
    description: 'Dish name.',
    example: 'Doro Wat',
    minLength: 2,
    maxLength: 80,
  })
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiProperty({
    description: 'Dish price in santim. 24000 santim equals ETB 240.00.',
    example: 24000,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  priceSantim!: number;
}
