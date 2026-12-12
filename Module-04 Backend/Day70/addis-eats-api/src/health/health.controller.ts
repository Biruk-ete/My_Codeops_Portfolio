import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { performance } from 'node:perf_hooks';

import { Public } from '../auth/public.decorator';
import { CsvWorkerService } from '../common/workers/csv-worker.service';

@ApiTags('Health')
@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(private readonly csvWorkerService: CsvWorkerService) {}

  @Public()
  @SkipThrottle()
  @Get()
  @ApiOperation({ summary: 'Check API health' })
  @ApiOkResponse({ description: 'API is running.' })
  checkHealth() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @SkipThrottle()
  @Get('block')
  @ApiOperation({ summary: 'Demonstrate event-loop blocking' })
  @ApiOkResponse({
    description: 'Event loop was blocked for approximately 3 seconds.',
  })
  blockEventLoop() {
    const start = performance.now();
    const blockDurationMs = 3_000;

    while (performance.now() - start < blockDurationMs) {
      // Intentionally block the event loop for demonstration.
    }

    return {
      message: 'Event loop blocking demonstration completed.',
      blockedForMs: Math.round(performance.now() - start),
    };
  }

  @Public()
  @SkipThrottle()
  @Get('csv-worker')
  @ApiOperation({ summary: 'Generate CSV using a worker thread' })
  @ApiOkResponse({
    description: 'CSV generated successfully using a worker thread.',
  })
  generateCsvWithWorker() {
    return this.csvWorkerService.generateCsv(100_000);
  }
}
