import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { Queue } from 'bullmq';

import { MaintenanceScheduler } from './maintenance.scheduler';

describe('MaintenanceScheduler', () => {
  const getJob = jest.fn<(jobId: string) => Promise<unknown>>();

  const add =
    jest.fn<
      (name: string, data: unknown, options?: unknown) => Promise<unknown>
    >();

  const queueMock = {
    getJob,
    add,
  };

  let scheduler: MaintenanceScheduler;

  beforeEach(() => {
    jest.clearAllMocks();

    getJob.mockResolvedValue(undefined);
    add.mockResolvedValue({});

    scheduler = new MaintenanceScheduler(queueMock as unknown as Queue);
  });

  it('should queue the weekly orphan cleanup job', async () => {
    await scheduler.scheduleWeeklyOrphanSweep();

    expect(getJob).toHaveBeenCalledWith(
      expect.stringMatching(/^sweep-\d{4}-\d{2}-\d{2}$/),
    );

    expect(add).toHaveBeenCalledWith(
      'orphan-image-sweep',
      expect.objectContaining({
        requestedAt: expect.any(String),
      }),
      expect.objectContaining({
        jobId: expect.stringMatching(/^sweep-\d{4}-\d{2}-\d{2}$/),
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5_000,
        },
        removeOnComplete: 1_000,
        removeOnFail: false,
      }),
    );
  });

  it('should skip scheduling when the job already exists', async () => {
    getJob.mockResolvedValue({ id: 'existing-job' });

    await scheduler.scheduleWeeklyOrphanSweep();

    expect(getJob).toHaveBeenCalledTimes(1);
    expect(add).not.toHaveBeenCalled();
  });

  it('should handle queue errors without crashing', async () => {
    getJob.mockRejectedValue(new Error('Redis unavailable'));

    await expect(
      scheduler.scheduleWeeklyOrphanSweep(),
    ).resolves.toBeUndefined();

    expect(add).not.toHaveBeenCalled();
  });
});
