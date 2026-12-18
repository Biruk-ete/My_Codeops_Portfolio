import { Test, TestingModule } from '@nestjs/testing';
import { jest } from '@jest/globals';

import type { AuthenticatedUser } from '../auth/auth.types';
import { FindOrdersQuery } from './dto/find-orders-query.dto';
import { OrdersController } from './orders.controller';
import { OrderPolicyGuard } from './order-policy.guard';
import { OrderService } from './order.service';

describe('OrdersController', () => {
  let controller: OrdersController;

  const mockOrderService = {
    findAll: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
    updateStatus: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [
        {
          provide: OrderService,
          useValue: mockOrderService,
        },
      ],
    })
      .overrideGuard(OrderPolicyGuard)
      .useValue({ canActivate: jest.fn(() => true) })
      .compile();

    controller = module.get<OrdersController>(OrdersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return paginated orders for the authenticated user', () => {
      const user: AuthenticatedUser = {
        id: 'customer-user-1',
        email: 'customer@addiseats.com',
        roles: ['customer'],
      };

      const query = new FindOrdersQuery();

      const page = {
        items: [],
        total: 0,
        limit: 20,
        offset: 0,
      };

      mockOrderService.findAll.mockReturnValue(page);

      const result = controller.findAll(query, { user } as never);

      expect(mockOrderService.findAll).toHaveBeenCalledWith(query, user);
      expect(result).toEqual(page);
    });

    it('should pass pagination parameters to the order service', () => {
      const user: AuthenticatedUser = {
        id: 'customer-user-1',
        email: 'customer@addiseats.com',
        roles: ['customer'],
      };

      const query = Object.assign(new FindOrdersQuery(), {
        limit: 5,
        offset: 10,
      });

      const page = {
        items: [],
        total: 15,
        limit: 5,
        offset: 10,
      };

      mockOrderService.findAll.mockReturnValue(page);

      const result = controller.findAll(query, { user } as never);

      expect(mockOrderService.findAll).toHaveBeenCalledWith(query, user);
      expect(result).toEqual(page);
      expect(result.limit).toBe(5);
      expect(result.offset).toBe(10);
    });
  });
});
