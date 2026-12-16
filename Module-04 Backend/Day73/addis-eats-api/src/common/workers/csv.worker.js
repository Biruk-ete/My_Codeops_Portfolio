
const { parentPort, workerData } = require('node:worker_threads');

function generateCsv(rowCount) {
    const rows = ['id,name,email,total'];

    for (let i = 1; i <= rowCount; i++) {
        rows.push(
            `${i},Customer ${i},customer${i}@example.com,${(i * 125.5).toFixed(2)}`,
        );
    }

    return rows.join('\n');
}

try {
    const csv = generateCsv(workerData.rowCount);

    parentPort.postMessage({
        success: true,
        rowCount: workerData.rowCount,
        csv,
    });
} catch (error) {
    parentPort.postMessage({
        success: false,
        error: error instanceof Error ? error.message : String(error),
    });
}
