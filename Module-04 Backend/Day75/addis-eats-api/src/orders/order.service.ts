import { BadRequestException, Injectable, Inject } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PinoLogger } from 'nestjs-pino';

import { Order, Area } from './order.types';
import { OrderNotFoundError, InvalidTransitionError } from './order.errors';
import { ORDER_REPOSITORY } from './order.repository';
import type { OrderRepository } from './order.repository';
import type { Page } from '../common/page.types';
import { FindOrdersQuery } from './dto/find-orders-query.dto';
import type { OrderStatus } from './order.types';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RestaurantsService } from '../restaurants/restaurants.service';
import { DishesService } from '../dishes/dishes.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { TRANSITIONS } from './order.transitions';
import {
  ORDER_CREATED,
  ORDER_STATUS_CHANGED,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from './order.events';

@Injectable()
export class OrderService {
  constructor(
    @Inject(ORDER_REPOSITORY)
    private readonly repo: OrderRepository,
    private readonly logger: PinoLogger,
    private readonly restaurantsService: RestaurantsService,
    private readonly dishesService: DishesService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  findAll(
    query: FindOrdersQuery,
    user: AuthenticatedUser,
  ): Page<Partial<Order>> {
    let orders = this.repo.all();

    if (user.roles.includes('staff')) {
      // Staff can see all orders.
    } else if (user.roles.includes('customer')) {
      orders = orders.filter((order) => order.customerId === user.id);
    } else if (user.roles.includes('courier')) {
      orders = orders.filter((order) => order.courierId === user.id);
    } else if (user.roles.includes('restaurant')) {
      orders = orders.filter(
        (order) =>
          user.restaurantId !== undefined &&
          order.restaurantId === user.restaurantId,
      );
    } else {
      orders = [];
    }

    return this.paginateOrders(orders, query);
  }

  findByArea(
    area: Area,
    query: FindOrdersQuery,
    user?: AuthenticatedUser,
  ): Page<Partial<Order>> {
    if (!user) {
      const orders = this.repo.all().filter((order) => order.area === area);
      return this.paginateOrders(orders, query);
    }

    const areaQuery = Object.assign(new FindOrdersQuery(), query, {
      area: [area],
    });

    return this.findAll(areaQuery, user);
  }

  findByRestaurantId(
    restaurantId: number,
    query: FindOrdersQuery,
  ): Page<Partial<Order>> {
    const orders = this.repo
      .all()
      .filter((order) => order.restaurantId === restaurantId);

    return this.paginateOrders(orders, query);
  }

  private paginateOrders(
    orders: Order[],
    query: FindOrdersQuery,
  ): Page<Partial<Order>> {
    if (query.status?.length) {
      orders = orders.filter((order) => query.status!.includes(order.status));
    }

    if (query.area?.length) {
      orders = orders.filter((order) => query.area!.includes(order.area));
    }

    const descending = query.sort.startsWith('-');
    const sortField = (descending ? query.sort.slice(1) : query.sort) as
      'customerName' | 'area' | 'status';

    orders.sort((a, b) => {
      const result = a[sortField].localeCompare(b[sortField]);
      return descending ? -result : result;
    });

    const total = orders.length;

    const paginatedOrders = orders.slice(
      query.offset,
      query.offset + query.limit,
    );

    const items = query.fields
      ? paginatedOrders.map((order) =>
          Object.fromEntries(
            query.fields!.map((field) => [field, order[field]]),
          ),
        )
      : paginatedOrders;

    return {
      items,
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  create(data: CreateOrderDto, customerId: string, requestId?: string): Order {
    const restaurant = this.restaurantsService.findOne(data.restaurantId);

    const dishes = data.dishes.map(({ dishId }) => {
      const dish = this.dishesService.findOne(dishId);

      if (dish.restaurantId !== data.restaurantId) {
        throw new BadRequestException(
          `Dish with ID ${dishId} does not belong to restaurant ${data.restaurantId}`,
        );
      }

      return {
        name: dish.name,
        priceSantim: dish.priceSantim,
      };
    });

    const totalSantim = dishes.reduce(
      (total, dish) => total + dish.priceSantim,
      0,
    );

    const order: Order = {
      id: Date.now(),
      customerId,
      restaurantId: data.restaurantId,
      customerName: data.customerName,
      area: data.area,
      dishes,
      telebirrPhone: data.telebirrPhone,
      totalSantim,
      status: 'pending',
    };

    this.repo.create(order);

    this.eventEmitter.emit(ORDER_CREATED, new OrderCreatedEvent(order));

    if (requestId) {
      this.notificationsService.orderPlaced(order, restaurant, requestId);
    } else {
      this.notificationsService.orderPlaced(order, restaurant);
    }

    this.logger.info(
      {
        orderId: order.id,
        customerId,
        area: order.area,
        ...(requestId ? { requestId } : {}),
      },
      'Order created',
    );

    return order;
  }

  find(id: number): Order {
    const order = this.repo.byId(id);

    if (!order) {
      throw new OrderNotFoundError(id);
    }

    return order;
  }

  updateStatus(
    orderOrId: Order | number,
    status: OrderStatus,
    requestId?: string,
  ): Order {
    const order =
      typeof orderOrId === 'number' ? this.find(orderOrId) : orderOrId;

    const transitionExists = TRANSITIONS[order.status].some(
      (transition) => transition.to === status,
    );

    if (!transitionExists) {
      throw new InvalidTransitionError(order.status, status);
    }

    const previousStatus = order.status;
    order.status = status;

    this.eventEmitter.emit(
      ORDER_STATUS_CHANGED,
      new OrderStatusChangedEvent(order.id, previousStatus, status, requestId),
    );

    return order;
  }

  remove(id: number): void {
    this.repo.delete(id);
  }

  feesByArea(): Record<Area, number> {
    return {
      Bole: 4000,
      Kazanchis: 6000,
      Piassa: 6000,
      Megenagna: 6000,
    };
  }

  summarise<K extends keyof Order>(key: K): Order[K][] {
    return this.repo.all().map((order) => order[key]);
  }
}
