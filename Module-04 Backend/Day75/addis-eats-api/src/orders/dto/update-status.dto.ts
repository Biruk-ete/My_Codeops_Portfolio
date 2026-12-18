import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { ORDER_STATUSES } from '../order.types';

export class UpdateStatusDto {
  @ApiProperty({
    description: 'New status for the order.',
    enum: ORDER_STATUSES,
    example: 'preparing',
  })
  @IsIn(ORDER_STATUSES)
  status!: (typeof ORDER_STATUSES)[number];
}
