import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';

import type { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../common/decorators/roles.decorator';
import { OrderResponseDto } from '../common/swagger/order-response.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { FindOrdersQuery } from './dto/find-orders-query.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { CurrentOrder, CheckPolicy } from './order-policy.decorator';
import { OrderPolicyGuard } from './order-policy.guard';
import { OrderService } from './order.service';
import type { Order } from './order.types';

interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

@ApiTags('orders')
@ApiBearerAuth('bearer')
@ApiExtraModels(OrderResponseDto)
@Controller({ path: 'orders', version: '1' })
export class OrdersController {
  constructor(private readonly orderService: OrderService) {}

  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  @Get()
  @ApiOperation({ summary: 'Get orders accessible to the current user' })
  @ApiOkResponse({
    description: 'Paginated orders retrieved successfully.',
    schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: { $ref: getSchemaPath(OrderResponseDto) },
        },
        total: { type: 'integer' },
        limit: { type: 'integer' },
        offset: { type: 'integer' },
      },
      required: ['items', 'total', 'limit', 'offset'],
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  findAll(
    @Query() query: FindOrdersQuery,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.orderService.findAll(query, request.user);
  }

  @UseGuards(OrderPolicyGuard)
  @CheckPolicy('read')
  @Get(':id')
  @ApiOperation({ summary: 'Get an order by ID' })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'The ID of the order to retrieve.',
  })
  @ApiOkResponse({
    description: 'Order retrieved successfully.',
    type: OrderResponseDto,
  })
  @ApiNotFoundResponse({ description: 'Order not found.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  findOne(@CurrentOrder() order: Order) {
    return order;
  }

  @UseGuards(OrderPolicyGuard)
  @CheckPolicy('updateStatus')
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update an order status' })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'The ID of the order to update.',
  })
  @ApiOkResponse({
    description: 'Order status updated successfully.',
    type: OrderResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid order status.' })
  @ApiNotFoundResponse({ description: 'Order not found.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({
    description: 'Insufficient permission to update this order.',
  })
  updateStatus(
    @CurrentOrder() order: Order,
    @Body() dto: UpdateStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const requestId = request.headers['x-request-id'];

    return this.orderService.updateStatus(
      order,
      dto.status,
      typeof requestId === 'string' ? requestId : undefined,
    );
  }

  @Roles('staff')
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Permanently delete an order (staff only)' })
  @ApiNoContentResponse({ description: 'Order deleted successfully.' })
  @ApiNotFoundResponse({ description: 'Order not found.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({
    description: 'Staff role required to permanently delete an order.',
  })
  remove(@Param('id', ParseIntPipe) id: number): void {
    const order = this.orderService.find(id);
    this.orderService.remove(order.id);
  }

  @Roles('customer')
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @Post()
  @ApiOperation({ summary: 'Create an order for the authenticated customer' })
  @ApiCreatedResponse({
    description: 'Order created successfully.',
    type: OrderResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid order data.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({ description: 'Customer role required.' })
  create(
    @Body() createOrderDto: CreateOrderDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const requestId = request.headers['x-request-id'];

    const order = this.orderService.create(
      createOrderDto,
      request.user.id,
      typeof requestId === 'string' ? requestId : undefined,
    );

    response.location(`/api/v1/orders/${order.id}`);
    return order;
  }
}
