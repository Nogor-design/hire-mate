const express = require('express');
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const pdfParseModule = require('pdf-parse');
const pdfParse = pdfParseModule.PDFParse || pdfParseModule;
const { authenticate, requireAdmin } = require('../middleware/auth');
const { evaluateCandidate, evaluateScreeningAnswers } = require('../services/ai');
const bandBridge = require('../services/bandBridge');
const {
  sendApplicationReceivedEmail,
  sendAIResultEmail,
  sendFinalDecisionEmail,
  sendStatusUpdateEmail,
  sendInterviewScheduledEmail,
} = require('../services/email');
const { createCalendarEvent } = require('../services/calendar');
const { AI_SCORE_THRESHOLD } = require('../config/env');

const router = express.Router();
const prisma = new PrismaClient();

const uploadsRoot = path.join(__dirname, '../../uploads/resumes');
if (!fs.existsSync(uploadsRoot)) {
  fs.mkdirSync(uploadsRoot, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsRoot),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `resume_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedExt = new Set(['.pdf', '.doc', '.docx']);
  if (!allowedExt.has(ext)) return cb(new Error('Only PDF, DOC, and DOCX files are allowed'));
  cb(null, true);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 10 * 1024 * 1024 } });

async function extractResumeTextFromUrl(resumeUrl) {
  if (!resumeUrl) return '';
  try {
    const url = new URL(resumeUrl);
    if (!url.pathname.startsWith('/uploads/resumes/')) return '';
    const resumePath = path.join(__dirname, '../../', url.pathname);
    if (!resumePath.toLowerCase().endsWith('.pdf')) return '';

    const fileBuffer = await fs.promises.readFile(resumePath);
    const parsed = await pdfParse(fileBuffer);
    return String(parsed.text || '').trim();
  } catch (err) {
    console.warn('Failed to extract resume text:', err.message);
    return '';
  }
}

// POST /api/applications/upload-resume — student uploads resume document
router.post('/upload-resume', authenticate, (req, res) => {
  upload.single('resume')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Resume file is too large. Max allowed size is 10MB.' });
      }
      return res.status(400).json({ error: err.message || 'Invalid resume upload request' });
    }

    try {
      if (!req.file) return res.status(400).json({ error: 'Resume file is required' });
      const publicPath = `/uploads/resumes/${req.file.filename}`;
      const base = `${req.protocol}://${req.get('host')}`;
      return res.status(201).json({
        url: `${base}${publicPath}`,
        path: publicPath,
        name: req.file.originalname,
        size: req.file.size,
        mimeType: req.file.mimetype,
      });
    } catch (uploadErr) {
      console.error('upload resume error:', uploadErr);
      return res.status(500).json({ error: uploadErr.message || 'Failed to upload resume' });
    }
  });
});

// GET /api/applications
router.get('/', authenticate, async (req, res) => {
  try {
    const { jobId } = req.query;
    const where = req.user.role === 'ADMIN' ? {} : { studentId: req.user.id };
    if (jobId) where.jobId = jobId;

    const applications = await prisma.application.findMany({
      where,
      include: {
        student: { select: { id: true, name: true, email: true, phone: true } },
        job: { select: { id: true, title: true, department: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(applications);
  } catch (err) {
    console.error('list applications error:', err);
    res.status(500).json({ error: 'Failed to fetch applications' });
  }
});

// GET /api/applications/stats
router.get('/stats', authenticate, requireAdmin, async (req, res) => {
  try {
    const [total, pending, aiReviewed, selected, rejected, interviewed, hired] = await Promise.all([
      prisma.application.count(),
      prisma.application.count({ where: { status: 'PENDING' } }),
      prisma.application.count({ where: { status: 'AI_REVIEWED' } }),
      prisma.application.count({ where: { status: 'SELECTED_FOR_TASK' } }),
      prisma.application.count({ where: { status: 'REJECTED' } }),
      prisma.application.count({ where: { status: 'INTERVIEW_SCHEDULED' } }),
      prisma.application.count({ where: { status: 'HIRED' } }),
    ]);
    const openPositions = await prisma.jobPosition.count({ where: { status: 'OPEN' } });
    res.json({ total, pending, aiReviewed, selected, rejected, interviewed, hired, openPositions });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// POST /api/applications/:id/screening-answers — student submits screening answers, AI evaluates, auto-schedules interview if pass
router.post('/:id/screening-answers', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { answers } = req.body;
    if (!answers || typeof answers !== 'object') {
      return res.status(400).json({ error: 'Screening answers object required' });
    }

    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        student: { select: { id: true, name: true, email: true } },
        job: { select: { id: true, title: true } },
      },
    });
    if (!application) return res.status(404).json({ error: 'Application not found' });
    if (application.studentId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    if (application.status !== 'SELECTED_FOR_TASK') {
      return res.status(400).json({ error: 'Screening is only available for applications selected for screening' });
    }
    if (application.screeningAnswers) {
      return res.status(400).json({ error: 'Screening answers already submitted' });
    }

    const questions = Array.isArray(application.aiScreeningQuestions)
      ? application.aiScreeningQuestions
      : [];
    if (questions.length === 0) {
      return res.status(400).json({ error: 'No screening questions configured for this application' });
    }

    // Try Band agent bridge first, fall back to direct AI evaluation
    let evalResult;
    const evalJobCtx = {
      jobTitle: application.job?.title,
      studentName: application.student?.name,
      studentEmail: application.student?.email,
    };
    if (bandBridge.isAvailable()) {
      evalResult = await bandBridge.evaluateScreeningAnswers(questions, answers, evalJobCtx);
    }
    if (!evalResult) {
      evalResult = await evaluateScreeningAnswers(questions, answers, evalJobCtx);
    }

    await prisma.application.update({
      where: { id },
      data: {
        screeningAnswers: answers,
        screeningScore: evalResult.score,
        screeningRecommendation: evalResult.recommendation,
        screeningEvaluatedAt: new Date(),
      },
    });

    const SCREENING_THRESHOLD = Math.max(Number(AI_SCORE_THRESHOLD || 0) || 0, 75);
    const passed = evalResult.score >= SCREENING_THRESHOLD && evalResult.recommendation === 'SELECT';

    if (passed) {
      // Auto-schedule HR interview for strong screening performance
      const duration = 30;
      const scheduledAt = new Date();
      scheduledAt.setDate(scheduledAt.getDate() + 3);
      scheduledAt.setHours(10, 0, 0, 0);

      const calEvent = await createCalendarEvent({
        summary: `StringMetaverse Interview — ${application.job?.title || 'HR Interview'} — ${application.student?.name}`,
        description: `HR Interview with ${application.student?.name} (${application.student?.email}) for ${application.job?.title || 'position'}`,
        startTime: scheduledAt,
        durationMinutes: duration,
        attendeeEmails: [application.student?.email],
      });

      const interview = await prisma.interview.create({
        data: {
          studentId: application.studentId,
          jobId: application.jobId,
          scheduledAt,
          duration,
          googleCalendarEventId: calEvent.id,
          meetLink: calEvent.meetLink,
          status: 'SCHEDULED',
        },
        include: {
          student: { select: { id: true, name: true, email: true } },
          job: { select: { id: true, title: true } },
        },
      });

      await prisma.application.update({
        where: { id },
        data: { status: 'INTERVIEW_SCHEDULED' },
      });

      await sendInterviewScheduledEmail(application.student.email, application.student.name, {
        jobTitle: application.job?.title || 'HR Interview',
        scheduledAt: interview.scheduledAt,
        duration: interview.duration,
        meetLink: interview.meetLink,
      }).catch((err) => console.error('Interview email error:', err));
    } else {
      // Screening failed — mark application as rejected and notify student
      await prisma.application.update({
        where: { id },
        data: { status: 'REJECTED' },
      });
      sendFinalDecisionEmail(
        application.student.email,
        application.student.name,
        application.job?.title || 'Position',
        'REJECTED',
      ).catch((err) => console.error('Screening rejection email error:', err));
    }

    const updated = await prisma.application.findUnique({
      where: { id },
      include: {
        student: { select: { id: true, name: true, email: true } },
        job: { select: { id: true, title: true } },
      },
    });

    res.json({
      application: updated,
      screeningScore: evalResult.score,
      screeningRecommendation: evalResult.recommendation,
      passed,
      strengths: evalResult.strengths,
      areasForImprovement: evalResult.areas_for_improvement,
    });
  } catch (err) {
    console.error('screening answers error:', err);
    res.status(500).json({ error: err.message || 'Failed to submit screening answers' });
  }
});

// GET /api/applications/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const application = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: {
        student: { select: { id: true, name: true, email: true, phone: true } },
        job: { select: { id: true, title: true, department: true, description: true, skills: true } },
      },
    });
    if (!application) return res.status(404).json({ error: 'Application not found' });
    if (req.user.role === 'STUDENT' && application.studentId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    res.json(application);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch application' });
  }
});

// POST /api/applications — student applies to a job
router.post('/', authenticate, async (req, res) => {
  try {
    const { jobId, answers, resumeUrl, portfolioUrl, githubUrl } = req.body;
    if (!jobId) return res.status(400).json({ error: 'Job ID is required' });
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
      return res.status(400).json({ error: 'Answers must be an object' });
    }
    const normalizedResumeUrl = String(resumeUrl || '').trim();
    if (!normalizedResumeUrl) {
      return res.status(400).json({ error: 'Resume URL or uploaded resume document is required' });
    }

    // Verify job exists and is open
    const job = await prisma.jobPosition.findUnique({
      where: { id: jobId },
      include: { questions: true },
    });
    if (!job) return res.status(404).json({ error: 'Position not found' });
    if (job.status !== 'OPEN') return res.status(400).json({ error: 'This position is no longer accepting applications' });
    if (new Date() > job.deadline) return res.status(400).json({ error: 'Application deadline has passed' });

    const missingRequiredAnswers = (job.questions || [])
      .filter((q) => q.required !== false)
      .filter((q) => !String(answers[q.id] ?? '').trim());
    if (missingRequiredAnswers.length > 0) {
      return res.status(400).json({ error: 'Please answer all required application questions' });
    }

    // Check if already applied
    const existing = await prisma.application.findUnique({
      where: { jobId_studentId: { jobId, studentId: req.user.id } },
    });
    if (existing) return res.status(400).json({ error: 'You have already applied for this position' });

    // Create application
    const application = await prisma.application.create({
      data: {
        jobId,
        studentId: req.user.id,
        answers,
        resumeUrl: normalizedResumeUrl,
        portfolioUrl: portfolioUrl || null,
        githubUrl: githubUrl || null,
      },
    });

    // Send application received email
    const student = await prisma.user.findUnique({ where: { id: req.user.id } });
    sendApplicationReceivedEmail(student.email, student.name, job.title).catch(err => console.error('App received email error:', err));

    // Run AI evaluation with job context
    let aiResult;
    try {
      const resumeText = await extractResumeTextFromUrl(normalizedResumeUrl);
      const evalJobContext = {
        jobTitle: job.title,
        jobDescription: job.description,
        skills: job.skills,
        requirements: job.requirements,
        studentName: student.name,
        studentEmail: student.email,
        resumeUrl: normalizedResumeUrl,
        resumeText,
        portfolioUrl,
        githubUrl,
      };

      // Try Band agent bridge first, fall back to direct AI evaluation
      if (bandBridge.isAvailable()) {
        aiResult = await bandBridge.evaluateCandidate(answers, evalJobContext);
      }
      if (!aiResult) {
        aiResult = await evaluateCandidate(answers, evalJobContext);
      }
    } catch (err) {
      console.error('AI evaluation failed:', err);
      aiResult = {
        score: 50,
        reasoning: 'AI evaluation unavailable. Please try again or contact support.',
        strengths: [],
        weaknesses: ['AI evaluation could not be completed'],
        recommendation: 'REJECT',
      };
    }

    // Update with AI results — SELECT → screening; REJECT → rejected
    const status = aiResult.recommendation === 'SELECT' ? 'SELECTED_FOR_TASK' : 'REJECTED';
    const baseAiUpdateData = {
      aiScore: aiResult.score,
      aiRecommendation: aiResult.recommendation,
      aiReasoning: aiResult.reasoning,
      aiStrengths: aiResult.strengths,
      aiWeaknesses: aiResult.weaknesses,
      status,
    };
    const extendedAiUpdateData = {
      ...baseAiUpdateData,
      aiCandidateName: aiResult.candidate_name || null,
      aiCandidateEmail: aiResult.email || null,
      aiSkills: aiResult.skills || [],
      aiEducation: aiResult.education || null,
      aiExperience: aiResult.experience || null,
      aiScreeningQuestions: aiResult.screening_questions || [],
      agentSteps: aiResult.agent_steps || null,
      evaluationTimeSeconds: aiResult.evaluation_time_seconds || null,
    };

    let updated;
    try {
      updated = await prisma.application.update({
        where: { id: application.id },
        data: extendedAiUpdateData,
        include: {
          student: { select: { id: true, name: true, email: true } },
          job: { select: { id: true, title: true } },
        },
      });
    } catch (updateErr) {
      const msg = String(updateErr?.message || '');
      const missingNewColumns =
        msg.includes('Unknown argument `aiCandidateName`') ||
        msg.includes('Unknown argument `aiCandidateEmail`') ||
        msg.includes('Unknown argument `aiSkills`') ||
        msg.includes('Unknown argument `aiEducation`') ||
        msg.includes('Unknown argument `aiExperience`') ||
        msg.includes('Unknown argument `aiScreeningQuestions`');

      if (!missingNewColumns) throw updateErr;

      console.warn('Application table is not migrated with new AI review columns yet. Saving legacy AI fields only.');
      updated = await prisma.application.update({
        where: { id: application.id },
        data: baseAiUpdateData,
        include: {
          student: { select: { id: true, name: true, email: true } },
          job: { select: { id: true, title: true } },
        },
      });
    }

    // Send AI result email (includes screening questions when selected)
    sendAIResultEmail(
      updated.student.email,
      updated.student.name,
      updated.job.title,
      aiResult.score,
      aiResult.recommendation,
      aiResult.screening_questions || [],
    )
      .catch(err => console.error('AI result email error:', err));

    res.status(201).json(updated);
  } catch (err) {
    console.error('create application error:', err);
    res.status(500).json({ error: err.message || 'Failed to submit application' });
  }
});

// PATCH /api/applications/:id/status
router.patch('/:id/status', authenticate, requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['PENDING', 'AI_REVIEWED', 'SELECTED_FOR_TASK', 'TASK_SUBMITTED', 'INTERVIEW_SCHEDULED', 'HIRED', 'REJECTED'];
    if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const application = await prisma.application.update({
      where: { id: req.params.id },
      data: { status },
      include: { student: { select: { name: true, email: true } }, job: { select: { title: true } } },
    });

    // Send appropriate email based on status
    if (status === 'HIRED' || status === 'REJECTED') {
      sendFinalDecisionEmail(application.student.email, application.student.name, application.job.title, status)
        .catch(err => console.error('Final decision email error:', err));
    } else {
      sendStatusUpdateEmail(application.student.email, application.student.name, status)
        .catch(err => console.error('Status update email error:', err));
    }

    res.json(application);
  } catch (err) {
    console.error('update status error:', err);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

module.exports = router;
