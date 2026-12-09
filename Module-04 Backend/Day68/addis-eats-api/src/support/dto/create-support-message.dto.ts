import { IsString, Length } from 'class-validator';

export class CreateSupportMessageDto {
  @IsString()
  @Length(5, 1000)
  message!: string;
}
