import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Length, Min } from 'class-validator';

export class UpdateDishDto {
  @ApiPropertyOptional({
    description: 'Updated dish name.',
    example: 'Special Doro Wat',
    minLength: 2,
    maxLength: 80,
  })
  @IsOptional()
  @IsString()
  @Length(2, 80)
  name?: string;

  @ApiPropertyOptional({
    description:
      'Updated dish price in santim. 24000 santim equals ETB 240.00.',
    example: 26000,
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  priceSantim?: number;
}
