
const { Queue } = require('bullmq');
const Redis = require('ioredis');

const connection = new Redis({
    host: 'localhost',
    port: 6379,
    maxRetriesPerRequest: null,
});

async function main() {
    const queue = new Queue('notification-duplicate-test', {
        connection,
    });

    try {
        await queue.obliterate({ force: true });

        const options = {
            jobId: 'order-confirmed-101',
            attempts: 5,
            removeOnComplete: 1000,
            removeOnFail: false,
        };

        const firstJob = await queue.add(
            'order-confirmation',
            { orderId: 101 },
            options,
        );

        const secondJob = await queue.add(
            'order-confirmation',
            { orderId: 101 },
            options,
        );

        const jobs = await queue.getJobs([
            'waiting',
            'active',
            'delayed',
            'completed',
            'failed',
        ]);

        console.log('First job ID:', firstJob.id);
        console.log('Second job ID:', secondJob.id);
        console.log('Jobs retained in queue:', jobs.length);
        console.log(
            'Duplicate submission ignored:',
            jobs.length === 1 && firstJob.id === secondJob.id,
        );
    } finally {
        await queue.obliterate({ force: true });
        await queue.close();
        await connection.quit();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
