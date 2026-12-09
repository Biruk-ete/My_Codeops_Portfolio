
const { Queue, Worker } = require('bullmq');
const Redis = require('ioredis');

const connection = new Redis({
    host: 'localhost',
    port: 6379,
    maxRetriesPerRequest: null,
});

const queueName = 'notification-restart-test';

async function main() {
    const queue = new Queue(queueName, { connection });

    let firstWorker;
    let secondWorker;

    try {
        await queue.obliterate({ force: true });

        const job = await queue.add(
            'restart-check',
            { message: 'Verify job survives worker restart' },
            {
                attempts: 5,
                backoff: { type: 'exponential', delay: 2000 },
                removeOnComplete: false,
                removeOnFail: false,
            },
        );

        console.log(`Created job: ${job.id}`);

        firstWorker = new Worker(
            queueName,
            async (currentJob) => {
                console.log(
                    `Worker A processing attempt ${currentJob.attemptsMade + 1}`,
                );

                throw new Error('Intentional first-worker failure');
            },
            { connection },
        );

        await new Promise((resolve, reject) => {
            const timeout = setTimeout(
                () => reject(new Error('Worker A timed out')),
                15000,
            );

            firstWorker.on('failed', async (failedJob) => {
                if (failedJob?.id !== job.id) return;

                if (failedJob.attemptsMade === 1) {
                    clearTimeout(timeout);
                    resolve();
                }
            });
        });

        console.log('First attempt failed. Job should now be waiting for retry.');

        await firstWorker.close();
        firstWorker = undefined;

        console.log('Worker A stopped during backoff.');

        secondWorker = new Worker(
            queueName,
            async (currentJob) => {
                console.log(
                    `Worker B processing attempt ${currentJob.attemptsMade + 1}`,
                );

                return { success: true, message: 'Job completed after restart' };
            },
            { connection },
        );

        const result = await new Promise((resolve, reject) => {
            const timeout = setTimeout(
                () => reject(new Error('Worker B timed out')),
                30000,
            );

            secondWorker.on('completed', (completedJob, returnValue) => {
                if (completedJob.id !== job.id) return;

                clearTimeout(timeout);
                resolve(returnValue);
            });

            secondWorker.on('failed', (failedJob, error) => {
                if (failedJob?.id !== job.id) return;

                clearTimeout(timeout);
                reject(error);
            });
        });

        const savedJob = await queue.getJob(job.id);

        console.log('\nRestart test result:');
        console.log('Job ID:', job.id);
        console.log('Total attempts:', savedJob.attemptsMade);
        console.log('Final state:', await savedJob.getState());
        console.log('Worker B result:', result);
    } finally {
        if (firstWorker) await firstWorker.close();
        if (secondWorker) await secondWorker.close();

        await queue.obliterate({ force: true });
        await queue.close();
        await connection.quit();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
