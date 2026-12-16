import { jest } from '@jest/globals';
import {
  createServer as createHttpServer,
  type Server as HttpServer,
} from 'node:http';
import type { AddressInfo } from 'node:net';

import { ConfigService } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import type { Server as SocketServer } from 'socket.io';

import { RedisIoAdapter } from './redis-io.adapter';

const runRedisIntegration = process.env.RUN_REDIS_INTEGRATION === 'true';

const configService = {
  get: (key: string, defaultValue: string) => {
    if (key === 'REDIS_HOST') {
      return process.env.REDIS_HOST ?? defaultValue;
    }

    if (key === 'REDIS_PORT') {
      return process.env.REDIS_PORT ?? '6380';
    }

    return defaultValue;
  },
} as unknown as ConfigService;

function listen(server: HttpServer): Promise<AddressInfo> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);

    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve(server.address() as AddressInfo);
    });
  });
}

function connectClient(client: Socket): Promise<void> {
  return new Promise((resolve, reject) => {
    client.once('connect', () => resolve());
    client.once('connect_error', reject);
  });
}

function joinRoom(client: Socket, room: string): Promise<void> {
  return new Promise((resolve) => {
    client.emit('join-room', room, () => resolve());
  });
}

(runRedisIntegration ? describe : describe.skip)(
  'RedisIoAdapter cross-instance integration',
  () => {
    jest.setTimeout(15000);

    it('should broadcast an event from one Socket.IO instance to a client on another instance', async () => {
      const httpServerA = createHttpServer();
      const httpServerB = createHttpServer();

      const adapterA = new RedisIoAdapter(
        httpServerA as unknown as INestApplication,
        configService,
      );

      const adapterB = new RedisIoAdapter(
        httpServerB as unknown as INestApplication,
        configService,
      );

      let socketServerA: SocketServer | undefined;
      let socketServerB: SocketServer | undefined;
      let clientA: Socket | undefined;
      let clientB: Socket | undefined;

      try {
        await Promise.all([
          adapterA.connectToRedis(),
          adapterB.connectToRedis(),
        ]);

        socketServerA = adapterA.createIOServer(0);
        socketServerB = adapterB.createIOServer(0);

        for (const socketServer of [socketServerA, socketServerB]) {
          socketServer.on('connection', (socket) => {
            socket.on(
              'join-room',
              async (room: string, acknowledge: () => void) => {
                await socket.join(room);
                acknowledge();
              },
            );
          });
        }

        const [addressA, addressB] = await Promise.all([
          listen(httpServerA),
          listen(httpServerB),
        ]);

        clientA = createSocketClient(`http://127.0.0.1:${addressA.port}`, {
          transports: ['websocket'],
          reconnection: false,
        });

        clientB = createSocketClient(`http://127.0.0.1:${addressB.port}`, {
          transports: ['websocket'],
          reconnection: false,
        });

        await Promise.all([connectClient(clientA), connectClient(clientB)]);

        await Promise.all([
          joinRoom(clientA, 'shared-test-room'),
          joinRoom(clientB, 'shared-test-room'),
        ]);

        const receivedEvent = new Promise<unknown>((resolve) => {
          clientB!.once('cross-instance-event', resolve);
        });

        socketServerA.to('shared-test-room').emit('cross-instance-event', {
          message: 'hello from server A',
        });

        await expect(receivedEvent).resolves.toEqual({
          message: 'hello from server A',
        });
      } finally {
        clientA?.disconnect();
        clientB?.disconnect();

        if (socketServerA) {
          await socketServerA.close();
        }

        if (socketServerB) {
          await socketServerB.close();
        }

        for (const httpServer of [httpServerA, httpServerB]) {
          if (httpServer.listening) {
            await new Promise<void>((resolve) => {
              httpServer.close(() => resolve());
            });
          }
        }

        await Promise.all([adapterA.dispose(), adapterB.dispose()]);
      }
    });
  },
);
