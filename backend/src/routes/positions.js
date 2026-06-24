const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { generateSlots } = require('../services/scheduler');

const router = express.Router();
const prisma = new PrismaClient();

// GET /api/positions — public: list open positions
router.get('/', async (req, res) => {
  try {
    const { status, department } = req.query;
    const where = {};
    if (status) where.status = status;
    else where.status = 'OPEN';
    if (department) where.department = department;

    const positions = await prisma.jobPosition.findMany({
      where,
      include: {
        _count: { select: { applications: true } },
        questions: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(positions);
  } catch (err) {
    console.error('list positions error:', err);
    res.status(500).json({ error: 'Failed to fetch positions' });
  }
});

// GET /api/positions/all — admin: list all positions including closed
router.get('/all', authenticate, requireAdmin, async (req, res) => {
  try {
    const positions = await prisma.jobPosition.findMany({
      include: {
        _count: { select: { applications: true, tasks: true, interviewSlots: true } },
        questions: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(positions);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch positions' });
  }
});

// GET /api/positions/:id — detail with questions
router.get('/:id', async (req, res) => {
  try {
    const position = await prisma.jobPosition.findUnique({
      where: { id: req.params.id },
      include: {
        questions: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { applications: true } },
      },
    });
    if (!position) return res.status(404).json({ error: 'Position not found' });
    res.json(position);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch position' });
  }
});

// POST /api/positions — admin creates position
router.post('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const {
      title, department, location, description, responsibilities, requirements, skills, deadline, questions,
      interviewStartDate, interviewEndDate, dailyStartTime, dailyEndTime, interviewDuration, maxInterviewsPerDay,
    } = req.body;
    if (!title || !description || !deadline) {
      return res.status(400).json({ error: 'Title, description, and deadline are required' });
    }

    const position = await prisma.jobPosition.create({
      data: {
        title,
        department: department || null,
        location: location || null,
        description,
        responsibilities: responsibilities || null,
        requirements: requirements || null,
        skills: skills || null,
        deadline: new Date(deadline),
        interviewStartDate: interviewStartDate ? new Date(interviewStartDate) : null,
        interviewEndDate: interviewEndDate ? new Date(interviewEndDate) : null,
        dailyStartTime: dailyStartTime || null,
        dailyEndTime: dailyEndTime || null,
        interviewDuration: interviewDuration ? parseInt(interviewDuration) : null,
        maxInterviewsPerDay: maxInterviewsPerDay ? parseInt(maxInterviewsPerDay) : null,
        questions: questions?.length ? {
          create: questions.map((q, i) => ({
            questionText: q.questionText,
            type: q.type || 'TEXT',
            required: q.required !== false,
            sortOrder: i,
          })),
        } : undefined,
      },
      include: { questions: true },
    });

    // Auto-generate slots if interview config is complete
    if (interviewStartDate && interviewEndDate && dailyStartTime && dailyEndTime && interviewDuration) {
      try {
        const result = await generateSlots(position.id);
        console.log(`✅ Auto-generated ${result.count} interview slots for ${title}`);
      } catch (err) {
        console.error('Auto-slot generation error:', err.message);
      }
    }

    res.status(201).json(position);
  } catch (err) {
    console.error('create position error:', err);
    res.status(500).json({ error: 'Failed to create position' });
  }
});

// PATCH /api/positions/:id — admin updates
router.patch('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const {
      title, department, location, description, responsibilities, requirements, skills, deadline, status, questions, clearQuestions,
      interviewStartDate, interviewEndDate, dailyStartTime, dailyEndTime, interviewDuration, maxInterviewsPerDay,
    } = req.body;

    const data = {};
    if (title !== undefined) data.title = title;
    if (department !== undefined) data.department = department;
    if (location !== undefined) data.location = location;
    if (description !== undefined) data.description = description;
    if (responsibilities !== undefined) data.responsibilities = responsibilities;
    if (requirements !== undefined) data.requirements = requirements;
    if (skills !== undefined) data.skills = skills;
    if (deadline !== undefined) data.deadline = new Date(deadline);
    if (status !== undefined) data.status = status;
    if (interviewStartDate !== undefined) data.interviewStartDate = interviewStartDate ? new Date(interviewStartDate) : null;
    if (interviewEndDate !== undefined) data.interviewEndDate = interviewEndDate ? new Date(interviewEndDate) : null;
    if (dailyStartTime !== undefined) data.dailyStartTime = dailyStartTime || null;
    if (dailyEndTime !== undefined) data.dailyEndTime = dailyEndTime || null;
    if (interviewDuration !== undefined) data.interviewDuration = interviewDuration ? parseInt(interviewDuration) : null;
    if (maxInterviewsPerDay !== undefined) data.maxInterviewsPerDay = maxInterviewsPerDay ? parseInt(maxInterviewsPerDay) : null;

    const position = await prisma.jobPosition.update({
      where: { id: req.params.id },
      data,
      include: { questions: true, _count: { select: { applications: true } } },
    });

    // If questions are provided, replace them.
    // Empty arrays are ignored unless clearQuestions=true to prevent accidental wipes.
    if (Array.isArray(questions) && (questions.length > 0 || clearQuestions === true)) {
      await prisma.jobQuestion.deleteMany({ where: { jobId: req.params.id } });
      if (questions.length > 0) {
        await prisma.jobQuestion.createMany({
          data: questions.map((q, i) => ({
            jobId: req.params.id,
            questionText: q.questionText,
            type: q.type || 'TEXT',
            required: q.required !== false,
            sortOrder: i,
          })),
        });
      }
    }

    const updated = await prisma.jobPosition.findUnique({
      where: { id: req.params.id },
      include: { questions: { orderBy: { sortOrder: 'asc' } }, _count: { select: { applications: true } } },
    });

    res.json(updated);
  } catch (err) {
    console.error('update position error:', err);
    res.status(500).json({ error: 'Failed to update position' });
  }
});

// DELETE /api/positions/:id — admin deletes
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    await prisma.jobPosition.delete({ where: { id: req.params.id } });
    res.json({ message: 'Position deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete position' });
  }
});

// POST /api/positions/:id/generate-slots — generate interview slots
router.post('/:id/generate-slots', authenticate, requireAdmin, async (req, res) => {
  try {
    const result = await generateSlots(req.params.id);
    res.json({ message: `Generated ${result.count} interview slots`, ...result });
  } catch (err) {
    console.error('generate slots error:', err);
    res.status(400).json({ error: err.message });
  }
});

// GET /api/positions/:id/slots — list interview slots
router.get('/:id/slots', authenticate, requireAdmin, async (req, res) => {
  try {
    const slots = await prisma.interviewSlot.findMany({
      where: { jobId: req.params.id },
      include: {
        interview: {
          include: { student: { select: { id: true, name: true, email: true } } },
        },
      },
      orderBy: { startTime: 'asc' },
    });
    res.json(slots);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch slots' });
  }
});

module.exports = router;
