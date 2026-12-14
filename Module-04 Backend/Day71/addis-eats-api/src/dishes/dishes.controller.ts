import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  MaxFileSizeValidator,
  FileTypeValidator,
  ParseFilePipe,
  Param,
  ParseIntPipe,
  Patch,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
  UnprocessableEntityException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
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
import type {
  DishDescriptionSuggestion,
  ReviewDishDescriptionSuggestion,
} from './dish-description.types';
import { DishImageOwnershipGuard } from './guards/dish-image-ownership.guard';
import { ImageUploadService } from '../storage/image-upload.service';
import { MAX_UPLOAD_SIZE } from '../storage/upload.constants';

interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

@ApiTags('dishes')
@Controller({ path: 'dishes', version: '1' })
export class DishesController {
  constructor(
    private readonly dishesService: DishesService,
    private readonly imageUploadService: ImageUploadService,
  ) {}

  // @UsePipes(
  //   new ValidationPipe({
  //     whitelist: true,
  //     forbidNonWhitelisted: false,
  //     transform: true,
  //   }),
  // )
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

  @Roles('staff')
  @Get('description-suggestions/pending')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: 'Get pending AI-generated dish description suggestions',
  })
  @ApiOkResponse({
    description: 'Pending suggestions retrieved successfully.',
  })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({ description: 'Staff role required.' })
  findPendingDescriptionSuggestions(): DishDescriptionSuggestion[] {
    return this.dishesService.findPendingDescriptionSuggestions();
  }

  @Roles('staff')
  @Post('description-suggestions/:suggestionId/approve')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: 'Approve and publish an AI-generated dish description',
  })
  @ApiOkResponse({
    description: 'Suggestion approved and published successfully.',
  })
  @ApiBadRequestResponse({ description: 'Invalid suggestion ID.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({ description: 'Staff role required.' })
  @ApiNotFoundResponse({ description: 'Suggestion or dish not found.' })
  approveDescriptionSuggestion(
    @Param('suggestionId', ParseIntPipe) suggestionId: number,
    @Req() request: AuthenticatedRequest,
  ): DishDescriptionSuggestion {
    const review: ReviewDishDescriptionSuggestion = {
      status: 'APPROVED',
      reviewerId: request.user.id,
      reviewedAt: new Date().toISOString(),
    };

    return this.dishesService.reviewDescriptionSuggestion(suggestionId, review);
  }

  @Roles('staff')
  @Post('description-suggestions/:suggestionId/reject')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: 'Reject an AI-generated dish description suggestion',
  })
  @ApiOkResponse({
    description: 'Suggestion rejected successfully.',
  })
  @ApiBadRequestResponse({ description: 'Invalid suggestion ID.' })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({ description: 'Staff role required.' })
  @ApiNotFoundResponse({ description: 'Suggestion not found.' })
  rejectDescriptionSuggestion(
    @Param('suggestionId', ParseIntPipe) suggestionId: number,
    @Req() request: AuthenticatedRequest,
  ): DishDescriptionSuggestion {
    const review: ReviewDishDescriptionSuggestion = {
      status: 'REJECTED',
      reviewerId: request.user.id,
      reviewedAt: new Date().toISOString(),
    };

    return this.dishesService.reviewDescriptionSuggestion(suggestionId, review);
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

  @Roles('restaurant', 'staff')
  @UseGuards(DishImageOwnershipGuard)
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
  @ApiOperation({ summary: 'Upload or replace a dish image' })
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
    description: 'Dish image uploaded successfully.',
    type: DishResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Missing file or invalid file field.',
  })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  @ApiNotFoundResponse({ description: 'Dish not found.' })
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
    const dish = this.dishesService.findOne(id);

    return this.imageUploadService.upload({
      resource: 'dishes',
      resourceId: id,
      buffer: file.buffer,
      mimeType: file.mimetype,
      currentImageKey: dish.imageKey,
      currentThumbnailKey: dish.thumbnailKey,
      updateRecord: (imageKey, thumbnailKey) =>
        this.dishesService.updateImage(id, imageKey, thumbnailKey),
    });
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
