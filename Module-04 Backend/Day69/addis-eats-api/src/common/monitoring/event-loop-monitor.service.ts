import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { monitorEventLoopDelay } from 'node:perf_hooks';

@Injectable()
export class EventLoopMonitorService implements OnModuleInit, OnModuleDestroy {
  private readonly histogram = monitorEventLoopDelay({
    resolution: 20,
  });

  private interval?: NodeJS.Timeout;

  constructor(private readonly logger: PinoLogger) {}

  onModuleInit(): void {
    this.histogram.enable();

    this.interval = setInterval(() => {
      const meanMs = Number((this.histogram.mean / 1_000_000).toFixed(2));

      const p99Ms = Number(
        (this.histogram.percentile(99) / 1_000_000).toFixed(2),
      );

      this.logger.info(
        {
          eventLoopLagMeanMs: meanMs,
          eventLoopLagP99Ms: p99Ms,
        },
        'Event loop delay (10-second window)',
      );

      this.histogram.reset();
    }, 10_000);

    this.interval.unref();
  }

  onModuleDestroy(): void {
    if (this.interval) {
      clearInterval(this.interval);
    }

    this.histogram.disable();
  }
}
