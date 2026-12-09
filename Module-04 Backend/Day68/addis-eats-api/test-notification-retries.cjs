
const { Queue, Worker } = require('bullmq');
const Redis = require('ioredis');
const { performance } = require('node:perf_hooks');

const connection = new Redis({
  host: 'localhost',
  port: 6379,
  maxRetriesPerRequest: null,
});

const queueName = 'notification-retry-test';
const attempts = [];

async function main() {
  const queue = new Queue(queueName, { connection });

  const worker = new Worker(
    queueName,
    async (job) => {
      const timestamp = new Date().toISOString();

      attempts.push({
        attempt: job.attemptsMade + 1,
        timestamp,
        elapsedMs: Math.round(performance.now() - startedAt),
      });

      console.log(
        `Attempt ${job.attemptsMade + 1}/${job.opts.attempts} at ${timestamp}`,
      );

      throw new Error('Simulated mailer failure');
    },
    { connection },
  );

  const startedAt = performance.now();

  try {
    const job = await queue.add(
      'test-email',
      { recipient: 'test@example.com' },
      {
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );

    console.log(`Created test job: ${job.id}`);

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Retry test timed out.'));
      }, 120000);

      worker.on('failed', async (failedJob, error) => {
        if (failedJob?.id !== job.id) return;

        console.log(`Job failed: ${error.message}`);

        if (failedJob.attemptsMade >= 5) {
          clearTimeout(timeout);
          resolve();
        }
      });
    });

    const failedJob = await queue.getJob(job.id);

    console.log('\nRetry summary:');
    console.table(attempts);
    console.log('Final job state:', await failedJob.getState());
    console.log('Total attempts:', attempts.length);
  } finally {
    await worker.close();
    await queue.obliterate({ force: true });
    await queue.close();
    await connection.quit();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
