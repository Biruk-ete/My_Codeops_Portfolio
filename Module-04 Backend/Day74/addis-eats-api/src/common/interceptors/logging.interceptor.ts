import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { Observable, tap } from 'rxjs';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(LoggingInterceptor.name);
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const handler = context.getHandler().name;
    const startTime = Date.now();

    const logContext: Record<string, unknown> = {
      handler,
      contextType: context.getType(),
    };

    if (context.getType() === 'http') {
      const request = context.switchToHttp().getRequest<Request>();

      if (request) {
        const requestId = request.headers?.['x-request-id'];

        Object.assign(logContext, {
          method: request.method,
          url: request.path,
          ...(typeof requestId === 'string' ? { requestId } : {}),
        });
      }
    } else if (context.getType() === 'ws') {
      const client = context.switchToWs().getClient<{
        id?: string;
      }>();

      Object.assign(logContext, {
        clientId: client?.id,
      });
    }

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.info(
            {
              ...logContext,
              durationMs: Date.now() - startTime,
              outcome: 'success',
            },
            'Request completed',
          );
        },
        error: (error: unknown) => {
          const statusCode =
            error instanceof HttpException ? error.getStatus() : 500;

          const logData = {
            ...logContext,
            statusCode,
            durationMs: Date.now() - startTime,
            errorMessage:
              error instanceof Error ? error.message : String(error),
            errorStack: error instanceof Error ? error.stack : undefined,
          };

          if (statusCode >= 500) {
            this.logger.error(logData, 'Request failed');
          } else {
            this.logger.warn(logData, 'Request rejected');
          }
        },
      }),
    );
  }
}
