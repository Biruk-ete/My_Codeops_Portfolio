import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { OrderNotFoundError } from './order.errors';
import { OrderPolicy } from '../common/policies/order.policy';
import { OrderService } from './order.service';
import { ORDER_ACTION_KEY } from './order-policy.decorator';
import type { OrderAction } from '../common/policies/order.policy';
import type { Order, OrderStatus } from './order.types';

interface OrderRequest extends Request {
  user: AuthenticatedUser;
  order?: Order;
  params: {
    id: string;
  };
  body: {
    status?: OrderStatus;
  };
}

@Injectable()
export class OrderPolicyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly orderService: OrderService,
    private readonly orderPolicy: OrderPolicy,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const action = this.reflector.get<OrderAction>(
      ORDER_ACTION_KEY,
      context.getHandler(),
    );

    if (!action) {
      return true;
    }

    const request = context.switchToHttp().getRequest<OrderRequest>();
    const order = this.orderService.find(Number(request.params.id));

    const allowed = this.orderPolicy.can(
      request.user,
      action,
      order,
      request.body?.status,
    );

    if (!allowed) {
      if (action === 'read') {
        throw new OrderNotFoundError(order.id);
      }

      throw new ForbiddenException('Insufficient permission');
    }

    request.order = order;
    return true;
  }
}
