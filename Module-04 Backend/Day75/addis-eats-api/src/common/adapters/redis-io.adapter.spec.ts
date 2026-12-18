import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import Redis, { type RedisOptions } from 'ioredis';

import { RedisIoAdapter } from './redis-io.adapter';

type RedisClientFactory = (options: RedisOptions) => Redis;

describe('RedisIoAdapter', () => {
  const configService = {
    get: jest.fn((key: string, defaultValue: string) => {
      if (key === 'REDIS_HOST') {
        return '127.0.0.1';
      }

      if (key === 'REDIS_PORT') {
        return '6380';
      }

      return defaultValue;
    }),
  } as unknown as ConfigService;

  const createRedisClient = (status: string = 'wait') => {
    return {
      status,
      connect: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      quit: jest.fn<() => Promise<'OK'>>().mockResolvedValue('OK'),
      disconnect: jest.fn<() => void>(),
    } as unknown as Redis;
  };

  const createApp = () =>
    ({}) as ConstructorParameters<typeof RedisIoAdapter>[0];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should create and connect separate publisher and subscriber clients', async () => {
    const publisher = createRedisClient();
    const subscriber = createRedisClient();

    const factory = jest
      .fn<RedisClientFactory>()
      .mockReturnValueOnce(publisher)
      .mockReturnValueOnce(subscriber);

    const adapter = new RedisIoAdapter(createApp(), configService, factory);

    await adapter.connectToRedis();

    expect(factory).toHaveBeenCalledTimes(2);

    expect(factory).toHaveBeenNthCalledWith(1, {
      host: '127.0.0.1',
      port: 6380,
      lazyConnect: true,
    });

    expect(factory).toHaveBeenNthCalledWith(2, {
      host: '127.0.0.1',
      port: 6380,
      lazyConnect: true,
    });

    expect(publisher.connect).toHaveBeenCalledTimes(1);
    expect(subscriber.connect).toHaveBeenCalledTimes(1);

    await adapter.dispose();
  });

  it('should gracefully close connected Redis clients', async () => {
    const publisher = createRedisClient('ready');
    const subscriber = createRedisClient('ready');

    const factory = jest
      .fn<RedisClientFactory>()
      .mockReturnValueOnce(publisher)
      .mockReturnValueOnce(subscriber);

    const adapter = new RedisIoAdapter(createApp(), configService, factory);

    await adapter.connectToRedis();
    await adapter.dispose();

    expect(publisher.quit).toHaveBeenCalledTimes(1);
    expect(subscriber.quit).toHaveBeenCalledTimes(1);

    expect(publisher.disconnect).not.toHaveBeenCalled();
    expect(subscriber.disconnect).not.toHaveBeenCalled();
  });

  it('should disconnect clients that are not ready during shutdown', async () => {
    const publisher = createRedisClient();
    const subscriber = createRedisClient();

    const factory = jest
      .fn<RedisClientFactory>()
      .mockReturnValueOnce(publisher)
      .mockReturnValueOnce(subscriber);

    const adapter = new RedisIoAdapter(createApp(), configService, factory);

    await adapter.connectToRedis();
    await adapter.dispose();

    expect(publisher.disconnect).toHaveBeenCalledTimes(1);
    expect(subscriber.disconnect).toHaveBeenCalledTimes(1);

    expect(publisher.quit).not.toHaveBeenCalled();
    expect(subscriber.quit).not.toHaveBeenCalled();
  });

  it('should clean up both clients when a Redis connection fails', async () => {
    const publisher = createRedisClient();
    const subscriber = createRedisClient();

    const connectionError = new Error('Redis connection failed');

    publisher.connect = jest
      .fn<() => Promise<void>>()
      .mockRejectedValue(connectionError);

    const factory = jest
      .fn<RedisClientFactory>()
      .mockReturnValueOnce(publisher)
      .mockReturnValueOnce(subscriber);

    const adapter = new RedisIoAdapter(createApp(), configService, factory);

    await expect(adapter.connectToRedis()).rejects.toThrow(
      'Redis connection failed',
    );

    expect(publisher.disconnect).toHaveBeenCalledTimes(1);
    expect(subscriber.disconnect).toHaveBeenCalledTimes(1);
  });
});
