import {
  BadRequestException,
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
  UploadedFile,
  UseGuards,
  UseInterceptors,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
  PayloadTooLargeException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request, Response } from 'express';

import { DishesService } from '../dishes/dishes.service';
import { RestaurantsService } from './restaurants.service';
import type { Area, Restaurant } from './restaurant.types';
import { CreateRestaurantDto } from './dto/create-restaurant.dto';
import { FindRestaurantsQuery } from './dto/find-restaurants-query.dto';
import { FindDishesQuery } from '../dishes/dto/find-dishes-query.dto';
import { OrderService } from '../orders/order.service';
import { FindOrdersQuery } from '../orders/dto/find-orders-query.dto';
import { ParseAreaPipe } from '../common/pipes/parse-area.pipe';
import { RestaurantResponseDto } from '../common/swagger/restaurant-response.dto';
import { DishResponseDto } from '../common/swagger/dish-response.dto';
import { OrderResponseDto } from '../common/swagger/order-response.dto';
import { Public } from '../auth/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RestaurantImageOwnershipGuard } from './guards/restaurant-image-ownership.guard';
import { ImageUploadService } from '../storage/image-upload.service';
import { MAX_UPLOAD_SIZE } from '../storage/upload.constants';

interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

@ApiTags('restaurants')
@ApiExtraModels(RestaurantResponseDto, DishResponseDto, OrderResponseDto)
@Controller({ path: 'restaurants', version: '1' })
export class RestaurantsController {
  constructor(
    private readonly restaurantsService: RestaurantsService,
    private readonly dishesService: DishesService,
    private readonly orderService: OrderService,
    private readonly imageUploadService: ImageUploadService,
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
    description: 'Paginated restaurants retrieved successfully.',
    schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: { $ref: getSchemaPath(RestaurantResponseDto) },
        },
        total: { type: 'integer' },
        limit: { type: 'integer' },
        offset: { type: 'integer' },
      },
      required: ['items', 'total', 'limit', 'offset'],
    },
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
    description: 'Paginated restaurant dishes retrieved successfully.',
    schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: { $ref: getSchemaPath(DishResponseDto) },
        },
        total: { type: 'integer' },
        limit: { type: 'integer' },
        offset: { type: 'integer' },
      },
      required: ['items', 'total', 'limit', 'offset'],
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid restaurant ID or query parameters.',
  })
  @ApiNotFoundResponse({ description: 'Restaurant not found.' })
  findDishes(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: FindDishesQuery,
  ) {
    this.restaurantsService.findOne(id);

    return this.dishesService.findAll(id, query);
  }

  @Roles('restaurant', 'staff')
  @Get(':id/orders')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Get orders for a restaurant' })
  @ApiOkResponse({
    description: 'Paginated restaurant orders retrieved successfully.',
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

  @Roles('restaurant', 'staff')
  @UseGuards(RestaurantImageOwnershipGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_UPLOAD_SIZE,
      },
    }),
  )
  @Post(':id/image')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Upload or replace a restaurant image' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
      required: ['file'],
    },
  })
  @ApiCreatedResponse({
    description: 'Restaurant image uploaded successfully.',
    type: RestaurantResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Missing file or invalid file field.',
  })
  @ApiUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  @ApiNotFoundResponse({ description: 'Restaurant not found.' })
  @ApiPayloadTooLargeResponse({
    description: 'Uploaded image exceeds the 2 MB size limit.',
  })
  @ApiUnprocessableEntityResponse({
    description: 'Uploaded file does not contain a valid supported image.',
  })
  uploadImage(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({
            maxSize: MAX_UPLOAD_SIZE,
            errorMessage: 'Uploaded file exceeds the 2 MB limit',
          }),
          new FileTypeValidator({
            fileType: /^image\/(jpeg|png|webp)$/,
            skipMagicNumbersValidation: true,
          }),
        ],
        exceptionFactory: (error) => {
          if (error.includes('2 MB limit')) {
            return new PayloadTooLargeException(error);
          }

          if (error.startsWith('Validation failed (current file type')) {
            return new UnprocessableEntityException(error);
          }

          return new BadRequestException(error);
        },
      }),
    )
    file: Express.Multer.File,
  ) {
    const restaurant = this.restaurantsService.findOne(id);

    return this.imageUploadService.upload({
      resource: 'restaurants',
      resourceId: id,
      buffer: file.buffer,
      mimeType: file.mimetype,
      currentImageKey: restaurant.imageKey,
      currentThumbnailKey: restaurant.thumbnailKey,
      updateRecord: (imageKey, thumbnailKey) =>
        this.restaurantsService.updateImage(id, imageKey, thumbnailKey),
    });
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
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Create a new restaurant' })
  @ApiCreatedResponse({
    description: 'Restaurant created successfully.',
    type: RestaurantResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid restaurant data.' })
  @ApiUnauthorizedResponse({ description: 'Authentication required.' })
  create(
    @Body() dto: CreateRestaurantDto,
    @Res({ passthrough: true }) response: Response,
  ): Restaurant {
    const restaurant = this.restaurantsService.create(dto);

    response.location(`/api/v1/restaurants/${restaurant.id}`);

    return restaurant;
  }
}
