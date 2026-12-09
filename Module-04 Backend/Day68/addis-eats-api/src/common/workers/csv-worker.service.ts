import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { Worker } from 'node:worker_threads';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

interface CsvWorkerResult {
  success: boolean;
  rowCount?: number;
  csv?: string;
  error?: string;
}

@Injectable()
export class CsvWorkerService {
  generateCsv(rowCount: number): Promise<{
    rowCount: number;
    csv: string;
    durationMs: number;
  }> {
    const start = performance.now();

    return new Promise((resolve, reject) => {
      const worker = new Worker(join(__dirname, 'csv.worker.js'), {
        workerData: { rowCount },
      });

      let settled = false;

      worker.once('message', (result: CsvWorkerResult) => {
        settled = true;

        if (!result.success || !result.csv) {
          reject(
            new InternalServerErrorException(
              result.error ?? 'CSV generation failed.',
            ),
          );
          return;
        }

        resolve({
          rowCount: result.rowCount ?? rowCount,
          csv: result.csv,
          durationMs: Number((performance.now() - start).toFixed(2)),
        });
      });

      worker.once('error', (error) => {
        settled = true;
        reject(error);
      });

      worker.once('exit', (code) => {
        if (!settled) {
          settled = true;
          reject(
            new InternalServerErrorException(
              `CSV worker stopped unexpectedly with exit code ${code}.`,
            ),
          );
        }
      });
    });
  }
}
