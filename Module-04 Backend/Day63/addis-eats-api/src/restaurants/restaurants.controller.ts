import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  UsePipes,
  ValidationPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { DishesService } from '../dishes/dishes.service';
import { RestaurantsService } from './restaurants.service';
import type { Area, Restaurant } from './restaurant.types';
import { CreateRestaurantDto } from './dto/create-restaurant.dto';
import type { Response } from 'express';
import { FindRestaurantsQuery } from './dto/find-restaurants-query.dto';
import { OrderService } from '../orders/order.service';
import { FindOrdersQuery } from '../orders/dto/find-orders-query.dto';
import { ParseAreaPipe } from '../common/pipes/parse-area.pipe';
import { RestaurantResponseDto } from '../common/swagger/restaurant-response.dto';
import { DishResponseDto } from '../common/swagger/dish-response.dto';
import { OrderResponseDto } from '../common/swagger/order-response.dto';
import { Public } from '../auth/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

@ApiTags('restaurants')
@Controller({ path: 'restaurants', version: '1' })
export class RestaurantsController {
  constructor(
    private readonly restaurantsService: RestaurantsService,
    private readonly dishesService: DishesService,
    private readonly orderService: OrderService,
  ) {}

  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all restaurants' })
  @ApiOkResponse({
    description: 'Restaurants retrieved successfully.',
    type: RestaurantResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'Invalid area or query parameters.' })
  @ApiQuery({
    name: 'area',
    required: false,
    enum: ['Bole', 'Kazanchis', 'Piassa', 'Megenagna'],
    description: 'Filter restaurants by area.',
  })
  findAll(
    @Query('area', ParseAreaPipe) area: Area | undefined,
    @Query() query: FindRestaurantsQuery,
  ) {
    return this.restaurantsService.findAll(query, area);
  }

  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  @Public()
  @Get(':id/dishes')
  @ApiOperation({ summary: 'Get dishes for a restaurant' })
  @ApiOkResponse({
    description: 'Restaurant dishes retrieved successfully.',
    type: DishResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'Invalid restaurant ID.' })
  @ApiNotFoundResponse({ description: 'Restaurant not found.' })
  findDishes(@Param('id', ParseIntPipe) id: number) {
    this.restaurantsService.findOne(id);
    return this.dishesService.findAll(id);
  }

  @Roles('restaurant', 'staff')
  @Get(':id/orders')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get orders for a restaurant' })
  @ApiOkResponse({
    description: 'Restaurant orders retrieved successfully.',
    type: OrderResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({
    description: 'Invalid restaurant ID or query parameters.',
  })
  @ApiUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  @ApiNotFoundResponse({ description: 'Restaurant not found.' })
  findOrders(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: FindOrdersQuery,
    @Req() request: AuthenticatedRequest,
  ) {
    const restaurant = this.restaurantsService.findOne(id);
    const user = request.user;

    if (
      user.roles.includes('restaurant') &&
      !user.roles.includes('staff') &&
      user.restaurantId !== restaurant.id
    ) {
      throw new NotFoundException('Restaurant not found');
    }

    if (!user.roles.includes('restaurant') && !user.roles.includes('staff')) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return this.orderService.findByRestaurantId(id, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a restaurant by ID' })
  @ApiOkResponse({
    description: 'Restaurant retrieved successfully.',
    type: RestaurantResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid restaurant ID.' })
  @ApiNotFoundResponse({ description: 'Restaurant not found.' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.restaurantsService.findOne(id);
  }

  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @Post()
  @ApiOperation({ summary: 'Create a new restaurant' })
  @ApiCreatedResponse({
    description: 'Restaurant created successfully.',
    type: RestaurantResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid restaurant data.' })
  create(
    @Body() dto: CreateRestaurantDto,
    @Res({ passthrough: true }) response: Response,
  ): Restaurant {
    const restaurant = this.restaurantsService.create(dto);

    response.location(`/api/v1/restaurants/${restaurant.id}`);

    return restaurant;
  }
}
