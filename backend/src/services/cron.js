const cron = require('node-cron');
const { PrismaClient } = require('@prisma/client');
const { sendInterviewReminderEmail, sendTaskDeadlineReminderEmail } = require('./email');

const prisma = new PrismaClient();

function startCronJobs() {
  console.log('⏰ Starting background cron jobs...');

  // Daily at 8 AM — send interview reminders for interviews 24h away
  cron.schedule('0 8 * * *', async () => {
    console.log('🔔 Running interview reminder job...');
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStart = new Date(tomorrow);
      tomorrowStart.setHours(0, 0, 0, 0);
      const tomorrowEnd = new Date(tomorrow);
      tomorrowEnd.setHours(23, 59, 59, 999);

      const interviews = await prisma.interview.findMany({
        where: {
          scheduledAt: { gte: tomorrowStart, lte: tomorrowEnd },
          status: 'SCHEDULED',
        },
        include: {
          student: { select: { name: true, email: true } },
          job: { select: { title: true } },
        },
      });

      for (const iv of interviews) {
        await sendInterviewReminderEmail(iv.student.email, iv.student.name, {
          jobTitle: iv.job?.title || 'Interview',
          scheduledAt: iv.scheduledAt,
          duration: iv.duration,
          meetLink: iv.meetLink,
        });
      }

      console.log(`   ✅ Sent ${interviews.length} interview reminders`);
    } catch (err) {
      console.error('Interview reminder job error:', err);
    }
  });

  // Daily at 8 AM — send task deadline reminders for tasks due in 24h
  cron.schedule('0 8 * * *', async () => {
    console.log('🔔 Running task deadline reminder job...');
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStart = new Date(tomorrow);
      tomorrowStart.setHours(0, 0, 0, 0);
      const tomorrowEnd = new Date(tomorrow);
      tomorrowEnd.setHours(23, 59, 59, 999);

      const tasks = await prisma.task.findMany({
        where: {
          deadline: { gte: tomorrowStart, lte: tomorrowEnd },
        },
        include: {
          submissions: { select: { studentId: true } },
          job: { select: { title: true } },
        },
      });

      for (const task of tasks) {
        // Find students who are selected for this task but haven't submitted
        const selectedApps = await prisma.application.findMany({
          where: {
            ...(task.jobId ? { jobId: task.jobId } : {}),
            status: 'SELECTED_FOR_TASK',
          },
          include: { student: { select: { name: true, email: true, id: true } } },
        });

        const submittedIds = new Set(task.submissions.map(s => s.studentId));

        for (const app of selectedApps) {
          if (!submittedIds.has(app.studentId)) {
            await sendTaskDeadlineReminderEmail(app.student.email, app.student.name, {
              taskTitle: task.title,
              deadline: task.deadline,
              jobTitle: task.job?.title,
            });
          }
        }
      }

      console.log(`   ✅ Processed ${tasks.length} task deadline checks`);
    } catch (err) {
      console.error('Task deadline reminder job error:', err);
    }
  });

  console.log('   ✅ Cron jobs registered (runs daily at 8 AM)');
}

module.exports = { startCronJobs };
