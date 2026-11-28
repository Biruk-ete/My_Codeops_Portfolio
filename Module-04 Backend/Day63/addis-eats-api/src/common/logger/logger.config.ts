import { IncomingMessage } from 'node:http';

export const loggerConfig = {
  pinoHttp: {
    level: process.env.LOG_LEVEL ?? 'info',

    genReqId: (req: IncomingMessage) => req.headers['x-request-id'] as string,

    redact: {
      paths: [
        'req.headers.authorization',
        'req.body.password',
        'req.body.refreshToken',
        'req.body.passwordHash',
        'req.body.refreshTokenHash',
        '*.passwordHash',
        '*.refreshTokenHash',
        'req.body.telebirrPhone',
        '*.phone',
        'req.user.passwordHash',
        'req.user.refreshTokenHash',
      ],
      censor: '[redacted]',
    },

    transport:
      process.env.NODE_ENV === 'development'
        ? { target: 'pino-pretty' }
        : undefined,
  },
};
