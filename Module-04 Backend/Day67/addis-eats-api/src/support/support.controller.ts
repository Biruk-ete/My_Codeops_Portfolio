import {
  Body,
  Controller,
  Post,
  Req,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';

import type { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateSupportMessageDto } from './dto/create-support-message.dto';
import { SupportService } from './support.service';

interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

@ApiTags('support')
@ApiBearerAuth('bearer')
@Controller({ path: 'support-messages', version: '1' })
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Roles('customer')
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @Post()
  @ApiOperation({ summary: 'Submit a customer support message' })
  @ApiCreatedResponse({
    description: 'Support message received successfully.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid support message.',
  })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid access token.',
  })
  @ApiForbiddenResponse({
    description: 'Customer role required.',
  })
  create(
    @Body() dto: CreateSupportMessageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.supportService.create(request.user.id, dto.message);
  }
}
