const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { sendTaskAssignedEmail, sendTaskSubmittedEmail, sendFinalDecisionEmail } = require('../services/email');
const { autoAssignInterview } = require('../services/scheduler');
const { evaluateTaskSubmission } = require('../services/taskEvaluator');
const bandBridge = require('../services/bandBridge');

const router = express.Router();
const prisma = new PrismaClient();

function normalizeSubmissionLink(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    const host = (parsed.hostname || '').toLowerCase();
    const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    if (!isLocalHost && !host.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

// GET /api/tasks
router.get('/', authenticate, async (req, res) => {
  try {
    const { jobId } = req.query;
    const where = {};
    if (jobId) where.jobId = jobId;

    const tasks = await prisma.task.findMany({
      where,
      include: {
        job: { select: { id: true, title: true } },
        submissions: {
          include: { student: { select: { id: true, name: true, email: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (req.user.role === 'STUDENT') {
      const enriched = tasks.map((t) => ({
        ...t,
        mySubmission: t.submissions.find((s) => s.studentId === req.user.id) || null,
        submissions: undefined,
      }));
      return res.json(enriched);
    }

    res.json(tasks);
  } catch (err) {
    console.error('list tasks error:', err);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

// GET /api/tasks/submissions — MUST be before /:id routes
router.get('/submissions', authenticate, requireAdmin, async (req, res) => {
  try {
    const submissions = await prisma.taskSubmission.findMany({
      include: {
        student: { select: { id: true, name: true, email: true } },
        task: { select: { id: true, title: true, jobId: true, evaluationCriteria: true, passingScore: true, job: { select: { title: true } } } },
      },
      orderBy: { submittedAt: 'desc' },
    });
    res.json(submissions);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch submissions' });
  }
});

// POST /api/tasks — create task with evaluation criteria
router.post('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { title, description, deadline, jobId, evaluationCriteria, passingScore } = req.body;
    if (!title || !description || !deadline) {
      return res.status(400).json({ error: 'Title, description, and deadline are required' });
    }

    const task = await prisma.task.create({
      data: {
        title,
        description,
        deadline: new Date(deadline),
        jobId: jobId || null,
        evaluationCriteria: evaluationCriteria || null,
        passingScore: passingScore ? parseInt(passingScore) : 60,
      },
      include: { job: { select: { id: true, title: true } } },
    });

    res.status(201).json(task);
  } catch (err) {
    console.error('create task error:', err);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// POST /api/tasks/:id/assign
router.post('/:id/assign', authenticate, requireAdmin, async (req, res) => {
  try {
    const { studentIds } = req.body;
    if (!studentIds || !studentIds.length) {
      return res.status(400).json({ error: 'Student IDs required' });
    }

    const task = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const students = await prisma.user.findMany({ where: { id: { in: studentIds } } });

    for (const student of students) {
      await sendTaskAssignedEmail(student.email, student.name, task);
    }

    await prisma.application.updateMany({
      where: { studentId: { in: studentIds }, ...(task.jobId ? { jobId: task.jobId } : {}) },
      data: { status: 'SELECTED_FOR_TASK' },
    });

    res.json({ message: `Task assigned to ${students.length} student(s)` });
  } catch (err) {
    console.error('assign task error:', err);
    res.status(500).json({ error: 'Failed to assign task' });
  }
});

// POST /api/tasks/:id/submit — student submits + AI evaluates
router.post('/:id/submit', authenticate, async (req, res) => {
  try {
    const { submissionLink, submissionText, uploadedFiles } = req.body;
    if (!submissionLink && !submissionText) return res.status(400).json({ error: 'Submission link or text is required' });
    const normalizedLink = submissionLink ? normalizeSubmissionLink(submissionLink) : null;
    if (submissionLink && !normalizedLink) {
      return res.status(400).json({ error: 'Invalid submission link. Use a full URL.' });
    }

    const task = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: { job: { select: { id: true, title: true, description: true } } },
    });
    if (!task) return res.status(404).json({ error: 'Task not found' });
    if (new Date() > task.deadline) return res.status(400).json({ error: 'Submission deadline has passed' });

    const submission = await prisma.taskSubmission.upsert({
      where: { taskId_studentId: { taskId: req.params.id, studentId: req.user.id } },
      update: { submissionLink: normalizedLink || '', submissionText: submissionText || null, uploadedFiles: uploadedFiles || null, submittedAt: new Date() },
      create: { taskId: req.params.id, studentId: req.user.id, submissionLink: normalizedLink || '', submissionText: submissionText || null, uploadedFiles: uploadedFiles || null },
    });

    // Update application status
    await prisma.application.updateMany({
      where: { studentId: req.user.id, ...(task.jobId ? { jobId: task.jobId } : {}) },
      data: { status: 'TASK_SUBMITTED' },
    });

    // Send confirmation email
    const student = await prisma.user.findUnique({ where: { id: req.user.id } });
    sendTaskSubmittedEmail(student.email, student.name, task.title, task.job?.title)
      .catch(err => console.error('Task submitted email error:', err));

    // Trigger AI evaluation asynchronously
    runTaskEvaluation(submission.id, task, student).catch(err => console.error('AI task evaluation error:', err));

    res.json(submission);
  } catch (err) {
    console.error('submit task error:', err);
    res.status(500).json({ error: 'Failed to submit task' });
  }
});

// POST /api/tasks/submissions/:id/re-evaluate — admin re-runs AI
router.post('/submissions/:id/re-evaluate', authenticate, requireAdmin, async (req, res) => {
  try {
    const submission = await prisma.taskSubmission.findUnique({
      where: { id: req.params.id },
      include: {
        task: { include: { job: { select: { id: true, title: true, description: true } } } },
        student: { select: { id: true, name: true, email: true } },
      },
    });
    if (!submission) return res.status(404).json({ error: 'Submission not found' });

    await runTaskEvaluation(submission.id, submission.task, submission.student);

    const updated = await prisma.taskSubmission.findUnique({ where: { id: req.params.id } });
    res.json(updated);
  } catch (err) {
    console.error('re-evaluate error:', err);
    res.status(500).json({ error: 'Re-evaluation failed' });
  }
});

// PATCH /api/tasks/submissions/:id/override — admin overrides AI decision
router.patch('/submissions/:id/override', authenticate, requireAdmin, async (req, res) => {
  try {
    const { passed } = req.body;
    if (typeof passed !== 'boolean') return res.status(400).json({ error: 'passed (boolean) is required' });

    const submission = await prisma.taskSubmission.update({
      where: { id: req.params.id },
      data: { passed, evaluatedAt: new Date() },
      include: {
        task: { include: { job: true } },
        student: { select: { id: true, name: true, email: true } },
      },
    });

    if (passed && submission.task.jobId) {
      // Update status and auto-schedule interview
      await prisma.application.updateMany({
        where: { studentId: submission.studentId, jobId: submission.task.jobId },
        data: { status: 'TASK_SUBMITTED' },
      });
      autoAssignInterview(submission.studentId, submission.task.jobId)
        .then(iv => { if (iv) console.log(`🗓️ Override → auto-scheduled interview for ${submission.student.name}`); })
        .catch(err => console.error('Override auto-schedule error:', err));
    } else if (!passed) {
      // Send rejection email
      sendFinalDecisionEmail(submission.student.email, submission.student.name, submission.task.job?.title || submission.task.title, 'REJECTED')
        .catch(err => console.error('Override rejection email error:', err));
    }

    res.json(submission);
  } catch (err) {
    console.error('override error:', err);
    res.status(500).json({ error: 'Override failed' });
  }
});

module.exports = router;


// ── Helper: Run AI evaluation and process result ──
async function runTaskEvaluation(submissionId, task, student) {
  const submission = await prisma.taskSubmission.findUnique({ where: { id: submissionId } });
  if (!submission) return;

  console.log(`🤖 Running AI task evaluation for ${student.name} on "${task.title}"...`);

  const submissionData = { submissionText: submission.submissionText, submissionLink: submission.submissionLink, uploadedFiles: submission.uploadedFiles };
  const evalJobCtx = { jobTitle: task.job?.title, jobDescription: task.job?.description };

  // Try Band agent bridge first, fall back to direct AI evaluation
  let result;
  if (bandBridge.isAvailable()) {
    result = await bandBridge.evaluateTaskSubmission(
      task.description,
      task.evaluationCriteria,
      submissionData,
      evalJobCtx,
    );
  }
  if (!result) {
    result = await evaluateTaskSubmission(
      task.description,
      task.evaluationCriteria,
      submissionData,
      evalJobCtx,
    );
  }

  const passed = result.recommendation === 'PASS' && result.totalScore >= (task.passingScore || 60);
  const needsReview = result.status === 'NEEDS_REVIEW' || result.recommendation === 'NEEDS_REVIEW';

  await prisma.taskSubmission.update({
    where: { id: submissionId },
    data: {
      aiScore: result.totalScore,
      aiFeedback: result.feedback,
      aiBreakdown: result.breakdown,
      passed: needsReview ? null : passed,
      evaluatedAt: new Date(),
    },
  });

  console.log(`   ✅ Score: ${result.totalScore} | ${needsReview ? 'NEEDS REVIEW' : passed ? 'PASSED' : 'FAILED'}`);

  if (needsReview) return;

  if (passed && task.jobId) {
    // Auto-schedule interview
    autoAssignInterview(student.id, task.jobId)
      .then(iv => { if (iv) console.log(`   🗓️ Auto-scheduled interview for ${student.name}`); })
      .catch(err => console.error('Auto-schedule after task eval error:', err));
  } else if (!passed) {
    // Send task failed email
    sendFinalDecisionEmail(student.email, student.name, task.job?.title || task.title, 'REJECTED')
      .catch(err => console.error('Task fail email error:', err));
  }
}
