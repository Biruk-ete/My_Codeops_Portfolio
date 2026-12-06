import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Server, Socket } from 'socket.io';

import type { JwtPayload, AuthenticatedUser } from '../auth/auth.types';
import { OrderService } from './order.service';
import { OrderPolicy } from '../common/policies/order.policy';
import { OrderNotFoundError } from './order.errors';
import {
  ORDER_CREATED,
  ORDER_STATUS_CHANGED,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from './order.events';

@WebSocketGateway({
  namespace: '/orders',
  cors: {
    origin: [
      'http://localhost:3001',
      'https://addiseats.et',
      'https://kitchen.addiseats.et',
    ],
    credentials: true,
  },
})
export class OrdersGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(OrdersGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly orderService: OrderService,
    private readonly orderPolicy: OrderPolicy,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token = client.handshake.auth?.token;

      if (typeof token !== 'string' || !token.trim()) {
        throw new Error('Missing access token');
      }

      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        algorithms: ['HS256'],
        issuer: 'addis-eats',
      });

      if (
        payload.type !== 'access' ||
        typeof payload.sub !== 'string' ||
        typeof payload.email !== 'string' ||
        !Array.isArray(payload.roles)
      ) {
        throw new Error('Invalid access token payload');
      }

      const user: AuthenticatedUser = {
        id: payload.sub,
        email: payload.email,
        roles: payload.roles,
        restaurantId: payload.restaurantId,
      };

      client.data.user = user;

      await client.join(`user:${user.id}`);

      if (
        user.roles.includes('restaurant') &&
        user.restaurantId !== undefined
      ) {
        await client.join(`restaurant:${user.restaurantId}`);
      }

      this.logger.log(`Client connected: ${client.id}, user: ${user.id}`);
    } catch {
      this.logger.warn(`Rejected WebSocket connection: ${client.id}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('watchOrder')
  async watchOrder(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { orderId?: number },
  ): Promise<{ event: string; data: { orderId: number } }> {
    const user = client.data.user as AuthenticatedUser | undefined;

    if (!user) {
      throw new WsException('Unauthorized');
    }

    const orderId = payload?.orderId;

    if (!Number.isSafeInteger(orderId) || Number(orderId) <= 0) {
      throw new WsException('Invalid order ID');
    }

    try {
      const order = this.orderService.find(Number(orderId));

      if (!this.orderPolicy.can(user, 'read', order)) {
        throw new WsException('Not found');
      }

      await client.join(`order:${order.id}`);

      this.logger.log(`User ${user.id} joined order room: ${order.id}`);

      return {
        event: 'watchOrder',
        data: { orderId: order.id },
      };
    } catch (error) {
      if (error instanceof WsException) {
        throw error;
      }

      if (error instanceof OrderNotFoundError) {
        throw new WsException('Not found');
      }

      throw error;
    }
  }

  @OnEvent(ORDER_CREATED)
  handleOrderCreated(event: OrderCreatedEvent): void {
    this.server
      .to(`restaurant:${event.restaurantId}`)
      .emit(ORDER_CREATED, event);

    this.logger.log(
      `Broadcast new order ${event.orderId} to restaurant ${event.restaurantId}`,
    );
  }

  @OnEvent(ORDER_STATUS_CHANGED)
  handleOrderStatusChanged(event: OrderStatusChangedEvent): void {
    this.server.to(`order:${event.orderId}`).emit(ORDER_STATUS_CHANGED, event);

    this.logger.log(
      `Broadcast order status change: order ${event.orderId}, ${event.previousStatus} -> ${event.status}`,
    );
  }
}
