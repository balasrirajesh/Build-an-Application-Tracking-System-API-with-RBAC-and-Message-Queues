const { Queue } = require('bullmq');
const Redis = require('ioredis');
require('dotenv').config();

const queueUrl = process.env.QUEUE_URL || 'redis://127.0.0.1:6379';

const connection = new Redis(queueUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: true
});

connection.on('error', (err) => {
  console.error('Redis Connection Error:', err.message);
});

const notificationQueue = new Queue('notificationQueue', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000
    },
    removeOnComplete: true,
    removeOnFail: false
  }
});

async function enqueueApplicationReceived(candidateEmail, jobTitle) {
  try {
    await notificationQueue.add('send_application_received_email', {
      to: candidateEmail,
      subject: `Application Received: ${jobTitle}`,
      body: `Thank you for applying for the position of ${jobTitle}. We have received your application.`
    });
  } catch (err) {
    console.error('Failed to enqueue candidate received email:', err.message);
  }
}

async function enqueueNewApplicantNotification(recruiterEmail, jobTitle, candidateEmail) {
  try {
    if (!recruiterEmail) return;
    await notificationQueue.add('send_new_applicant_email', {
      to: recruiterEmail,
      subject: `New Applicant for ${jobTitle}`,
      body: `Candidate ${candidateEmail} has submitted an application for ${jobTitle}.`
    });
  } catch (err) {
    console.error('Failed to enqueue recruiter notification email:', err.message);
  }
}

async function enqueueStageUpdate(candidateEmail, newStage, jobTitle) {
  try {
    await notificationQueue.add('send_stage_update_email', {
      to: candidateEmail,
      subject: `Application Stage Update: ${jobTitle}`,
      body: `Your application stage for ${jobTitle} has been updated to: ${newStage}.`
    });
  } catch (err) {
    console.error('Failed to enqueue stage update email:', err.message);
  }
}

module.exports = {
  notificationQueue,
  connection,
  enqueueApplicationReceived,
  enqueueNewApplicantNotification,
  enqueueStageUpdate
};
