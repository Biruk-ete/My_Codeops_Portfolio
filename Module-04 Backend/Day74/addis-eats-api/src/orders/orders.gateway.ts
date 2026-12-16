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
import { Inject, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Server, Socket } from 'socket.io';

import type { JwtPayload, AuthenticatedUser } from '../auth/auth.types';
import { OrderService } from './order.service';
import { OrderPolicy } from '../common/policies/order.policy';
import { OrderNotFoundError } from './order.errors';
import {
  DISH_UPDATED,
  ORDER_CREATED,
  ORDER_STATUS_CHANGED,
  DishUpdatedEvent,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from './order.events';
import { DishesService } from '../dishes/dishes.service';
import { DishDescriptionCache } from '../dishes/dish-description.cache';
import { AI_SERVICE } from '../common/ai/ai.types';
import type { AiService } from '../common/ai/ai.types';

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
    private readonly dishesService: DishesService,
    private readonly descriptionCache: DishDescriptionCache,
    @Inject(AI_SERVICE) private readonly ai: AiService,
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

  @SubscribeMessage('draftDishDescription')
  async draftDishDescription(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { dishId?: number },
  ): Promise<void> {
    const user = client.data.user as AuthenticatedUser | undefined;

    if (!user) {
      throw new WsException('Unauthorized');
    }

    if (
      !user.roles.includes('restaurant') ||
      !Number.isSafeInteger(user.restaurantId) ||
      Number(user.restaurantId) <= 0
    ) {
      throw new WsException('Forbidden');
    }

    const dishId = payload?.dishId;

    if (!Number.isSafeInteger(dishId) || Number(dishId) <= 0) {
      throw new WsException('Invalid dish ID');
    }

    let dish;

    try {
      dish = this.dishesService.findOne(Number(dishId));
    } catch {
      throw new WsException('Dish not found');
    }

    if (dish.restaurantId !== user.restaurantId) {
      throw new WsException('Dish not found');
    }

    try {
      const metadata = this.ai.getDishDescriptionMetadata();

      const cachedDescription = this.descriptionCache.get(
        dish.name,
        metadata.promptVersion,
      );

      let generatedDescription = '';

      if (cachedDescription) {
        generatedDescription = cachedDescription.description;

        this.logger.log(`Using cached description for dish ${dish.id}`);

        const chunkSize = 40;

        for (
          let index = 0;
          index < generatedDescription.length;
          index += chunkSize
        ) {
          const piece = generatedDescription.slice(index, index + chunkSize);

          client.emit('dish.description.chunk', {
            dishId: dish.id,
            piece,
          });
        }
      } else {
        this.logger.log(`Generating new description for dish ${dish.id}`);

        for await (const piece of this.ai.streamDescription({
          name: dish.name,
        })) {
          generatedDescription += piece;

          client.emit('dish.description.chunk', {
            dishId: dish.id,
            piece,
          });
        }
      }

      if (!generatedDescription.trim()) {
        throw new Error('AI provider returned an empty description');
      }

      const suggestionMetadata = cachedDescription ?? metadata;

      this.dishesService.createDescriptionSuggestion({
        dishId: dish.id,
        restaurantId: dish.restaurantId,
        generatedByUserId: user.id,
        suggestedDescription: generatedDescription.trim(),
        rawOutput: generatedDescription,
        model: suggestionMetadata.model,
        promptVersion: suggestionMetadata.promptVersion,
      });

      if (!cachedDescription) {
        this.descriptionCache.set(dish.name, metadata.promptVersion, {
          description: generatedDescription,
          model: metadata.model,
          promptVersion: metadata.promptVersion,
        });

        this.logger.log(`Cached description for dish ${dish.id}`);
      }

      client.emit('dish.description.done', {
        dishId: dish.id,
      });
    } catch (error) {
      this.logger.error(
        `Dish description generation failed for dish ${dish.id}: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );

      client.emit('dish.description.error', {
        dishId: dish.id,
        message: 'Unable to generate dish description',
      });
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

  @OnEvent(DISH_UPDATED)
  handleDishUpdated(event: DishUpdatedEvent): void {
    this.server
      .to(`restaurant:${event.restaurantId}`)
      .emit(DISH_UPDATED, event);

    this.logger.log(
      `Broadcast dish update ${event.dishId} to restaurant ${event.restaurantId}`,
    );
  }
}
