import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { DishesService } from './dishes.service';
import type { Response, Request } from 'express';
import type { Dish } from './dish.types';
import { CreateDishDto } from './dto/create-dish.dto';
import { UpdateDishDto } from './dto/update-dish.dto';
import { FindDishesQuery } from './dto/find-dishes-query.dto';
import { DishResponseDto } from '../common/swagger/dish-response.dto';
import { Public } from '../auth/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

@ApiTags('dishes')
@Controller({ path: 'dishes', version: '1' })
export class DishesController {
  constructor(private readonly dishesService: DishesService) {}

  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all dishes' })
  @ApiOkResponse({
    description: 'Dishes retrieved successfully.',
    type: DishResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({
    description: 'Invalid restaurant ID or query parameters.',
  })
  @ApiQuery({
    name: 'restaurantId',
    required: false,
    type: Number,
    description: 'Filter dishes by restaurant ID.',
  })
  findAll(
    @Query('restaurantId') restaurantId?: string,
    @Query() query?: FindDishesQuery,
  ) {
    if (restaurantId === undefined) {
      return this.dishesService.findAll(undefined, query);
    }

    const parsedId = Number(restaurantId);

    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      throw new BadRequestException('restaurantId must be a positive integer');
    }

    return this.dishesService.findAll(parsedId, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a dish by ID' })
  @ApiOkResponse({
    description: 'Dish retrieved successfully.',
    type: DishResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid dish ID.' })
  @ApiNotFoundResponse({ description: 'Dish not found.' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.dishesService.findOne(id);
  }

  @Roles('restaurant')
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @Post()
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: 'Create a dish for the authenticated restaurant',
  })
  @ApiCreatedResponse({
    description: 'Dish created successfully.',
    type: DishResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid dish data.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({
    description: 'Restaurant role or assigned restaurant required.',
  })
  @ApiNotFoundResponse({ description: 'Restaurant not found.' })
  create(
    @Body() dto: CreateDishDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Dish {
    const restaurantId = request.user.restaurantId;

    if (restaurantId === undefined) {
      throw new ForbiddenException(
        'Restaurant account has no assigned restaurant',
      );
    }

    const dish = this.dishesService.create(dto, restaurantId);

    response.location(`/api/v1/dishes/${dish.id}`);

    return dish;
  }

  @Roles('restaurant')
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @Patch(':id')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: 'Update a dish belonging to the authenticated restaurant',
  })
  @ApiOkResponse({
    description: 'Dish updated successfully.',
    type: DishResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid dish ID or update data.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({ description: 'Restaurant role required.' })
  @ApiNotFoundResponse({ description: 'Dish not found.' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDishDto,
    @Req() request: AuthenticatedRequest,
  ): Dish {
    const restaurantId = request.user.restaurantId;

    if (restaurantId === undefined) {
      throw new ForbiddenException(
        'Restaurant account has no assigned restaurant',
      );
    }

    return this.dishesService.update(id, dto, restaurantId);
  }

  @Roles('restaurant')
  @Delete(':id')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: 'Delete a dish belonging to the authenticated restaurant',
  })
  @ApiNoContentResponse({ description: 'Dish deleted successfully.' })
  @ApiBadRequestResponse({ description: 'Invalid dish ID.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({ description: 'Restaurant role required.' })
  @ApiNotFoundResponse({ description: 'Dish not found.' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: AuthenticatedRequest,
  ): void {
    const restaurantId = request.user.restaurantId;

    if (restaurantId === undefined) {
      throw new ForbiddenException(
        'Restaurant account has no assigned restaurant',
      );
    }

    this.dishesService.remove(id, restaurantId);
  }
}
