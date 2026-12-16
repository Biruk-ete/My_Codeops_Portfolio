import { IsInt, IsString, Length, Min } from 'class-validator';

export class CreateDishDto {
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsInt()
  @Min(1)
  priceSantim!: number;
}
