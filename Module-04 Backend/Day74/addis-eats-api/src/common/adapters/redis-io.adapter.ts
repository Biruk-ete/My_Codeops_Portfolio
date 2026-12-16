import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis, { type RedisOptions } from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';

type RedisClientFactory = (options: RedisOptions) => Redis;

export class RedisIoAdapter extends IoAdapter {
  private pubClient?: Redis;
  private subClient?: Redis;

  private readonly host: string;
  private readonly port: number;
  private readonly createRedisClient: RedisClientFactory;

  constructor(
    app: INestApplication,
    configService: ConfigService,
    createRedisClient: RedisClientFactory = (options) => new Redis(options),
  ) {
    super(app);

    this.host = configService.get<string>('REDIS_HOST', 'localhost');
    this.port = Number(configService.get<string>('REDIS_PORT', '6379'));
    this.createRedisClient = createRedisClient;
  }

  async connectToRedis(): Promise<void> {
    this.pubClient = this.createRedisClient({
      host: this.host,
      port: this.port,
      lazyConnect: true,
    });

    this.subClient = this.createRedisClient({
      host: this.host,
      port: this.port,
      lazyConnect: true,
    });

    try {
      await Promise.all([this.pubClient.connect(), this.subClient.connect()]);
    } catch (error) {
      await this.dispose();
      throw error;
    }
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    if (
      this.pubClient?.status !== 'ready' ||
      this.subClient?.status !== 'ready'
    ) {
      throw new Error(
        'Redis clients must be connected before creating a Socket.IO server.',
      );
    }

    const server = super.createIOServer(port, options);

    server.adapter(createAdapter(this.pubClient, this.subClient));

    return server;
  }

  override async dispose(): Promise<void> {
    const pubClient = this.pubClient;
    const subClient = this.subClient;

    this.pubClient = undefined;
    this.subClient = undefined;

    await Promise.all([
      this.closeRedisClient(pubClient),
      this.closeRedisClient(subClient),
    ]);
  }

  private async closeRedisClient(client: Redis | undefined): Promise<void> {
    if (!client) {
      return;
    }

    if (client.status !== 'ready') {
      client.disconnect();
      return;
    }

    try {
      await client.quit();
    } catch {
      client.disconnect();
    }
  }
}
