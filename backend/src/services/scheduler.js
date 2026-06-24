const { PrismaClient } = require('@prisma/client');
const { createCalendarEvent } = require('./calendar');
const { sendInterviewScheduledEmail } = require('./email');
const { eventBus, Events } = require('./eventBus');

const prisma = new PrismaClient();

/**
 * Generate interview slots for a job position based on its interview config.
 */
async function generateSlots(jobId) {
  const job = await prisma.jobPosition.findUnique({ where: { id: jobId } });
  if (!job) throw new Error('Job not found');
  if (!job.interviewStartDate || !job.interviewEndDate || !job.dailyStartTime || !job.dailyEndTime || !job.interviewDuration) {
    throw new Error('Interview configuration is incomplete. Set start/end dates, daily time window, and duration.');
  }

  // Delete existing unbooked slots for this job (keep booked ones)
  await prisma.interviewSlot.deleteMany({ where: { jobId, isBooked: false } });

  const slots = [];
  const startDate = new Date(job.interviewStartDate);
  const endDate = new Date(job.interviewEndDate);
  const duration = job.interviewDuration;
  const [startHour, startMin] = job.dailyStartTime.split(':').map(Number);
  const [endHour, endMin] = job.dailyEndTime.split(':').map(Number);

  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    const dayStart = new Date(d);
    dayStart.setHours(startHour, startMin, 0, 0);

    const dayEnd = new Date(d);
    dayEnd.setHours(endHour, endMin, 0, 0);

    let slotStart = new Date(dayStart);
    let daySlotCount = 0;

    while (slotStart.getTime() + duration * 60 * 1000 <= dayEnd.getTime()) {
      if (job.maxInterviewsPerDay && daySlotCount >= job.maxInterviewsPerDay) break;

      const slotEnd = new Date(slotStart.getTime() + duration * 60 * 1000);
      slots.push({
        jobId,
        startTime: new Date(slotStart),
        endTime: new Date(slotEnd),
        isBooked: false,
      });
      daySlotCount++;
      slotStart = new Date(slotEnd);
    }
  }

  if (slots.length === 0) throw new Error('No slots could be generated with the given configuration.');

  await prisma.interviewSlot.createMany({ data: slots });
  return { count: slots.length };
}

/**
 * Automatically assign an interview slot to a student for a job.
 * Called when a student submits a task.
 */
async function autoAssignInterview(studentId, jobId) {
  if (!jobId) return null;

  // Check if student already has an interview for this job
  const existing = await prisma.interview.findFirst({ where: { studentId, jobId } });
  if (existing) return null;

  // Find earliest available slot
  const slot = await prisma.interviewSlot.findFirst({
    where: { jobId, isBooked: false },
    orderBy: { startTime: 'asc' },
  });

  if (!slot) {
    console.warn(`No available interview slots for job ${jobId}`);
    return null;
  }

  // Get job and student info
  const [job, student] = await Promise.all([
    prisma.jobPosition.findUnique({ where: { id: jobId } }),
    prisma.user.findUnique({ where: { id: studentId } }),
  ]);

  // Book the slot
  await prisma.interviewSlot.update({
    where: { id: slot.id },
    data: { isBooked: true },
  });

  // Create Google Calendar event
  const calEvent = await createCalendarEvent({
    summary: `Interview – ${student.name} – ${job.title}`,
    description: `Interview with ${student.name} (${student.email}) for ${job.title}`,
    startTime: slot.startTime,
    durationMinutes: job.interviewDuration || 30,
    attendeeEmails: [student.email],
  });

  // Create interview record
  const interview = await prisma.interview.create({
    data: {
      jobId,
      studentId,
      slotId: slot.id,
      scheduledAt: slot.startTime,
      duration: job.interviewDuration || 30,
      meetLink: calEvent.meetLink,
      googleCalendarEventId: calEvent.id,
      status: 'SCHEDULED',
    },
    include: {
      student: { select: { id: true, name: true, email: true } },
      job: { select: { id: true, title: true } },
    },
  });

  // Update application status
  await prisma.application.updateMany({
    where: { studentId, jobId },
    data: { status: 'INTERVIEW_SCHEDULED' },
  });

  // Send email
  await sendInterviewScheduledEmail(student.email, student.name, {
    jobTitle: job.title,
    scheduledAt: slot.startTime,
    duration: job.interviewDuration || 30,
    meetLink: calEvent.meetLink,
  });

  // Emit event
  eventBus.emit(Events.INTERVIEW_SCHEDULED, { interview, student, job });

  console.log(`✅ Auto-scheduled interview for ${student.name} → ${job.title} at ${slot.startTime}`);
  return interview;
}

module.exports = { generateSlots, autoAssignInterview };
