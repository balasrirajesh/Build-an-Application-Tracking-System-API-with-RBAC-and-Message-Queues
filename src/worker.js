const { Worker } = require('bullmq');
const Redis = require('ioredis');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const queueUrl = process.env.QUEUE_URL || 'redis://127.0.0.1:6379';
const logFilePath = path.resolve(process.cwd(), 'mock_emails.log');

const connection = new Redis(queueUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false
});

console.log(`Worker process starting... Listening on queue 'notificationQueue'`);
console.log(`Email logs will be appended to: ${logFilePath}`);

const worker = new Worker(
  'notificationQueue',
  async (job) => {
    const { to, subject, body } = job.data;
    const timestamp = new Date().toISOString();

    const logEntry = {
      timestamp,
      to,
      subject,
      body
    };

    const logLine = JSON.stringify(logEntry) + '\n';

    fs.appendFileSync(logFilePath, logLine, 'utf8');
    console.log(`[Worker] Processed job ${job.id} (${job.name}) -> Email logged to ${to}`);
  },
  {
    connection,
    concurrency: 5
  }
);

worker.on('completed', (job) => {
  console.log(`[Worker] Job ${job.id} completed successfully.`);
});

worker.on('failed', (job, err) => {
  console.error(`[Worker] Job ${job ? job.id : 'unknown'} failed: ${err.message}`);
});

process.on('SIGINT', async () => {
  console.log('Worker shutting down...');
  await worker.close();
  process.exit(0);
});

module.exports = worker;
