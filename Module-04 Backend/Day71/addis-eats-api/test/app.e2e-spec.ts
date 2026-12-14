import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { jest } from '@jest/globals';
import { AppModule } from '../src/app.module';
import { MAILER_SERVICE } from '../src/common/mail/mailer.interface';

describe('AppController and Orders (e2e)', () => {
  let app: INestApplication<App>;

  const failingMailer = {
    send: jest.fn(async () => {
      throw new Error('Simulated mail provider failure');
    }),
  };

  beforeEach(async () => {
    failingMailer.send.mockClear();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MAILER_SERVICE)
      .useValue(failingMailer)
      .compile();

    app = moduleFixture.createNestApplication();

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
      }),
    );

    await app.init();
  });

  it('/api/v1 (GET) requires authentication', () => {
    return request(app.getHttpServer()).get('/api/v1').expect(401);
  });

  it('creates an order successfully when email delivery fails', async () => {
    const loginResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'customer1@addiseats.com',
        password: 'Customer@1',
      })
      .expect(200);

    const accessToken = loginResponse.body.accessToken as string;

    expect(accessToken).toBeDefined();

    const orderResponse = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        restaurantId: 1,
        customerName: 'Abebe Kebede',
        area: 'Bole',
        dishes: [
          { name: 'Doro Wat', priceSantim: 24000 },
          { name: 'Special Tibs', priceSantim: 18000 },
        ],
      })
      .expect(201);

    expect(orderResponse.body.status).toBe('pending');
    expect(orderResponse.body.totalSantim).toBe(42000);
    expect(failingMailer.send).toHaveBeenCalledTimes(1);
  });

  afterEach(async () => {
    await app.close();
  });
});
