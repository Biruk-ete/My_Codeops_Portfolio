import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class CreateSupportMessageDto {
  @ApiProperty({
    description: 'Support message submitted by the customer.',
    example: 'I need help with my recent order.',
    minLength: 5,
    maxLength: 1000,
  })
  @IsString()
  @Length(5, 1000)
  message!: string;
}
