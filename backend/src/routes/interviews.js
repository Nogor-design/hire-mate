const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { createCalendarEvent, updateCalendarEvent } = require('../services/calendar');
const { sendInterviewEmail } = require('../services/email');

const router = express.Router();
const prisma = new PrismaClient();

// GET /api/interviews
router.get('/', authenticate, async (req, res) => {
  try {
    const { jobId } = req.query;
    const where = req.user.role === 'ADMIN' ? {} : { studentId: req.user.id };
    if (jobId) where.jobId = jobId;

    const interviews = await prisma.interview.findMany({
      where,
      include: {
        student: { select: { id: true, name: true, email: true } },
        job: { select: { id: true, title: true } },
      },
      orderBy: { scheduledAt: 'asc' },
    });
    res.json(interviews);
  } catch (err) {
    console.error('list interviews error:', err);
    res.status(500).json({ error: 'Failed to fetch interviews' });
  }
});

// POST /api/interviews
router.post('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { studentId, scheduledAt, duration, jobId } = req.body;
    if (!studentId || !scheduledAt) return res.status(400).json({ error: 'Student ID and scheduled time required' });

    const student = await prisma.user.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Student not found' });

    const jobTitle = jobId ? (await prisma.jobPosition.findUnique({ where: { id: jobId } }))?.title : '';

    const calEvent = await createCalendarEvent({
      summary: `StringMetaverse Interview${jobTitle ? ` — ${jobTitle}` : ''} — ${student.name}`,
      description: `Interview with ${student.name} (${student.email})${jobTitle ? ` for ${jobTitle}` : ''}`,
      startTime: scheduledAt,
      durationMinutes: duration || 30,
      attendeeEmails: [student.email],
    });

    const interview = await prisma.interview.create({
      data: {
        studentId,
        jobId: jobId || null,
        scheduledAt: new Date(scheduledAt),
        duration: duration || 30,
        googleCalendarEventId: calEvent.id,
        meetLink: calEvent.meetLink,
        status: 'SCHEDULED',
      },
      include: {
        student: { select: { id: true, name: true, email: true } },
        job: { select: { id: true, title: true } },
      },
    });

    await prisma.application.updateMany({
      where: { studentId, ...(jobId ? { jobId } : {}) },
      data: { status: 'INTERVIEW_SCHEDULED' },
    });

    await sendInterviewEmail(student.email, student.name, interview);
    res.status(201).json(interview);
  } catch (err) {
    console.error('create interview error:', err);
    res.status(500).json({ error: 'Failed to schedule interview' });
  }
});

// PATCH /api/interviews/:id/reschedule
router.patch('/:id/reschedule', authenticate, async (req, res) => {
  try {
    const interview = await prisma.interview.findUnique({ where: { id: req.params.id } });
    if (!interview) return res.status(404).json({ error: 'Interview not found' });

    if (req.user.role === 'STUDENT' && interview.studentId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { requestedAt } = req.body;

    if (req.user.role === 'ADMIN' && requestedAt) {
      if (interview.googleCalendarEventId) {
        await updateCalendarEvent(interview.googleCalendarEventId, { startTime: requestedAt, durationMinutes: interview.duration });
      }
      const updated = await prisma.interview.update({
        where: { id: req.params.id },
        data: { scheduledAt: new Date(requestedAt), status: 'RESCHEDULED' },
        include: { student: { select: { id: true, name: true, email: true } }, job: { select: { id: true, title: true } } },
      });
      await sendInterviewEmail(updated.student.email, updated.student.name, updated);
      return res.json(updated);
    }

    const updated = await prisma.interview.update({
      where: { id: req.params.id },
      data: { status: 'RESCHEDULE_REQUESTED' },
      include: { student: { select: { id: true, name: true, email: true } }, job: { select: { id: true, title: true } } },
    });
    res.json(updated);
  } catch (err) {
    console.error('reschedule error:', err);
    res.status(500).json({ error: 'Failed to update interview' });
  }
});

// PATCH /api/interviews/:id/status
router.patch('/:id/status', authenticate, requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['SCHEDULED', 'RESCHEDULE_REQUESTED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED'];
    if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const updated = await prisma.interview.update({
      where: { id: req.params.id },
      data: { status },
      include: { student: { select: { id: true, name: true, email: true } }, job: { select: { id: true, title: true } } },
    });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update interview status' });
  }
});

module.exports = router;
