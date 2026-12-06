import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Order } from './order.types';
import type { OrderAction } from '../common/policies/order.policy';

export const ORDER_ACTION_KEY = 'order_action';

export const CheckPolicy = (action: OrderAction) =>
  SetMetadata(ORDER_ACTION_KEY, action);

interface OrderRequest extends Request {
  order: Order;
}

export const CurrentOrder = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Order => {
    const request = context.switchToHttp().getRequest<OrderRequest>();
    return request.order;
  },
);
