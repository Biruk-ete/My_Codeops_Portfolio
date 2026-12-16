import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import express, { json, urlencoded } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { RedisIoAdapter } from './common/adapters/redis-io.adapter';
import { Logger } from 'nestjs-pino';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  const configService = app.get(ConfigService);

  app.useLogger(app.get(Logger));

  // Enable graceful shutdown for application workers and connections.
  app.enableShutdownHooks();

  // Configure Redis-backed Socket.IO broadcasting.
  const redisIoAdapter = new RedisIoAdapter(app, configService);

  await redisIoAdapter.connectToRedis();

  app.useWebSocketAdapter(redisIoAdapter);

  // Disable Express identification headers.
  app.getHttpAdapter().getInstance().disable('x-powered-by');

  // Serve uploaded images from the configured upload directory.
  const uploadDirectory = resolve(
    process.cwd(),
    configService.get<string>('UPLOAD_DIR', 'uploads'),
  );

  app.use('/uploads', express.static(uploadDirectory));

  // Serve the WebSocket test client only outside production.
  if (configService.get<string>('NODE_ENV') !== 'production') {
    const publicDirectory = resolve(process.cwd(), 'public');
    app.use(express.static(publicDirectory));
  }

  // Assign a request ID before parsing the request body.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const id =
      typeof req.headers['x-request-id'] === 'string'
        ? req.headers['x-request-id']
        : randomUUID();

    req.headers['x-request-id'] = id;
    res.setHeader('x-request-id', id);

    next();
  });

  // Apply security headers before parsing the request body.
  app.use(
    helmet({
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
      },
    }),
  );

  app.enableCors({
    origin: [
      'http://localhost:3001',
      'https://addiseats.et',
      'https://kitchen.addiseats.et',
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  });

  // Limit incoming request bodies to 1 MB.
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));

  // Keep oversized-body errors in the standard API error format.
  app.use(
    (
      error: Error & { status?: number },
      req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      if (error.status === 413) {
        return res.status(413).json({
          statusCode: 413,
          message: 'Request body is too large',
          path: req.originalUrl,
          timestamp: new Date().toISOString(),
          requestId: req.headers['x-request-id'],
        });
      }

      next(error);
    },
  );

  app.setGlobalPrefix('api');

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
      stopAtFirstError: false,
      disableErrorMessages: false,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  if (configService.get<string>('NODE_ENV') !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Addis Eats API')
      .setDescription(
        'Food delivery API for Addis Ababa. Monetary amounts are represented in santim, and phone numbers use TeleBirr format.',
      )
      .setVersion('1.0')
      .addTag('restaurants', 'Restaurant resources')
      .addTag('dishes', 'Menu and dish resources')
      .addTag('orders', 'Customer order resources')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        'bearer',
      )
      .build();

    const document = SwaggerModule.createDocument(app, config);

    // Export the OpenAPI specification for version control and Postman.
    const openApiPath = resolve(process.cwd(), 'openapi.json');

    writeFileSync(openApiPath, JSON.stringify(document, null, 2), 'utf8');

    SwaggerModule.setup('docs', app, document, {
      swaggerOptions: {
        persistAuthorization: true,
      },
    });
  }

  await app.listen(Number(configService.get<string>('PORT', '3000')));
}

void bootstrap();
