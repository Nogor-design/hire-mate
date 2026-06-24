const nodemailer = require('nodemailer');
const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, FRONTEND_URL } = require('../config/env');

let transporter = null;

function getTransporter() {
    if (!transporter) {
        if (!SMTP_HOST || !SMTP_USER) {
            console.warn('SMTP not configured — emails will be logged to console');
            return null;
        }
        transporter = nodemailer.createTransport({
            host: SMTP_HOST,
            port: SMTP_PORT,
            secure: SMTP_PORT === 465,
            auth: { user: SMTP_USER, pass: SMTP_PASS },
        });
    }
    return transporter;
}

async function sendMail(to, subject, html) {
    const t = getTransporter();
    if (!t) {
        console.log(`📧 [EMAIL] To: ${to} | Subject: ${subject}`);
        return;
    }
    try {
        await t.sendMail({ from: SMTP_FROM, to, subject, html });
        console.log(`📧 [EMAIL SENT] To: ${to} | Subject: ${subject}`);
    } catch (err) {
        console.warn(`📧 [EMAIL FAILED] To: ${to} | Subject: ${subject} | Error: ${err.message}`);
        // Fall back to console log — don't crash
    }
}

// ── Plain professional email wrapper (no cards, no icons) ──
function emailShell(content) {
    return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#ffffff;color:#333333;font-size:15px;line-height:1.6;">
      ${content}
      <p style="margin-top:32px;font-size:12px;color:#666666;">StringMetaverse Careers</p>
    </div>`;
}

function plainLink(text, url) {
    return `<p style="margin-top:20px;"><a href="${url}" style="color:#2563eb;text-decoration:underline;">${text}</a></p>`;
}

// ── 1. Welcome / Registration Confirmation ──
async function sendWelcomeEmail(email, name) {
    await sendMail(email, 'Welcome to StringMetaverse Careers', emailShell(`
      <p>Hello ${name},</p>
      <p>Your account has been created. You can now browse open positions and apply for roles.</p>
      ${plainLink('Browse positions', `${FRONTEND_URL}/student/careers`)}
    `));
}

// ── 2. Application Received ──
async function sendApplicationReceivedEmail(email, name, jobTitle) {
    await sendMail(email, `Application Received – ${jobTitle}`, emailShell(`
      <p>Hi ${name},</p>
      <p>We have received your application for <strong>${jobTitle}</strong>.</p>
      <p>Our team is reviewing your application. You will receive an update by email soon.</p>
      ${plainLink('View my applications', `${FRONTEND_URL}/student/applications`)}
    `));
}

// ── 3. AI Evaluation Result + Screening Questions ──
async function sendAIResultEmail(email, name, jobTitle, score, recommendation, screeningQuestions = []) {
    const isSelected = recommendation === 'SELECT';
    const hasQuestions = Array.isArray(screeningQuestions) && screeningQuestions.length > 0;

    const questionsHtml = hasQuestions
        ? `
      <p style="margin-top:16px;"><strong>Screening questions</strong></p>
      <p>Please answer the following within 24 hours. You can submit your answers in the student portal.</p>
      <ol style="padding-left:20px;margin:12px 0 0;">
        ${screeningQuestions.slice(0, 5).map(q => `<li style="margin-bottom:6px;">${q}</li>`).join('')}
      </ol>`
        : '';

    await sendMail(email, `Application update – ${jobTitle}`, emailShell(`
      <p>Hi ${name},</p>
      <p>Your application for <strong>${jobTitle}</strong> has been reviewed.</p>
      <p>Score: ${score}/100. ${isSelected ? 'You have been selected for the next step: a short screening test.' : 'Thank you for your interest. We encourage you to apply for other positions.'}</p>
      ${isSelected ? questionsHtml : ''}
      ${plainLink('View my applications', `${FRONTEND_URL}/student/applications`)}
    `));
}

// ── 4. Task Assigned ──
async function sendTaskAssignedEmail(email, name, task) {
    await sendMail(email, `Task assigned: ${task.title}`, emailShell(`
      <p>Hi ${name},</p>
      <p>You have been assigned a task: <strong>${task.title}</strong>.</p>
      <p>${task.description}</p>
      <p>Deadline: ${new Date(task.deadline).toLocaleString()}</p>
      <p>Please complete and submit before the deadline.</p>
      ${plainLink('View task', `${FRONTEND_URL}/student/tasks`)}
    `));
}

// ── 5. Task Submitted Confirmation ──
async function sendTaskSubmittedEmail(email, name, taskTitle, jobTitle) {
    await sendMail(email, `Task submitted – ${taskTitle}`, emailShell(`
      <p>Hi ${name},</p>
      <p>Your submission for <strong>${taskTitle}</strong>${jobTitle ? ` (${jobTitle})` : ''} has been received.</p>
      <p>If you are shortlisted, we will contact you about the next steps.</p>
      ${plainLink('View dashboard', `${FRONTEND_URL}/student/dashboard`)}
    `));
}

// ── 6. Task Deadline Reminder ──
async function sendTaskDeadlineReminderEmail(email, name, { taskTitle, deadline, jobTitle }) {
    await sendMail(email, `Reminder: Task deadline – ${taskTitle}`, emailShell(`
      <p>Hi ${name},</p>
      <p>Reminder: Your task <strong>${taskTitle}</strong>${jobTitle ? ` for ${jobTitle}` : ''} is due tomorrow.</p>
      <p>Deadline: ${new Date(deadline).toLocaleString()}</p>
      ${plainLink('Submit task', `${FRONTEND_URL}/student/tasks`)}
    `));
}

// ── 7. Interview Scheduled ──
async function sendInterviewScheduledEmail(email, name, { jobTitle, scheduledAt, duration, meetLink }) {
    const date = new Date(scheduledAt);
    await sendMail(email, `Interview scheduled – ${jobTitle}`, emailShell(`
      <p>Hello ${name},</p>
      <p>Your interview for <strong>${jobTitle}</strong> has been scheduled.</p>
      <p>Date: ${date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
      <p>Time: ${date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</p>
      <p>Duration: ${duration} minutes</p>
      ${meetLink ? `<p>Meeting link: <a href="${meetLink}" style="color:#2563eb;text-decoration:underline;">${meetLink}</a></p>` : ''}
      <p>Please join 5 minutes early.</p>
      ${meetLink ? plainLink('Join meeting', meetLink) : plainLink('View details', `${FRONTEND_URL}/student/interviews`)}
    `));
}

// ── 8. Interview Reminder (24h before) ──
async function sendInterviewReminderEmail(email, name, { jobTitle, scheduledAt, duration, meetLink }) {
    const date = new Date(scheduledAt);
    await sendMail(email, `Reminder: Interview tomorrow – ${jobTitle}`, emailShell(`
      <p>Hi ${name},</p>
      <p>Reminder: Your interview for <strong>${jobTitle}</strong> is tomorrow.</p>
      <p>Date: ${date.toLocaleDateString()}</p>
      <p>Time: ${date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</p>
      <p>Duration: ${duration} minutes</p>
      ${meetLink ? `<p>Link: <a href="${meetLink}" style="color:#2563eb;text-decoration:underline;">${meetLink}</a></p>` : ''}
      ${meetLink ? plainLink('Join meeting', meetLink) : plainLink('View details', `${FRONTEND_URL}/student/interviews`)}
    `));
}

// ── 9. Final Decision (Hired / Rejected) ──
async function sendFinalDecisionEmail(email, name, jobTitle, status) {
    const isHired = status === 'HIRED';
    await sendMail(email, `Application update – ${jobTitle}`, emailShell(`
      <p>Hi ${name},</p>
      <p>${isHired ? 'Congratulations! You have been selected for the ' + jobTitle + ' position. Our team will reach out with next steps.' : 'Thank you for your interest. We will not be moving forward with your application for ' + jobTitle + '. We encourage you to apply for other positions.'}</p>
      ${plainLink('View dashboard', `${FRONTEND_URL}/student/dashboard`)}
    `));
}

// ── Legacy: status update email (kept for backward compatibility) ──
async function sendStatusUpdateEmail(email, name, status) {
    const statusMessages = {
        AI_REVIEWED: 'Your application has been reviewed.',
        SELECTED_FOR_TASK: 'You have been selected for the next round.',
        TASK_SUBMITTED: 'Your task submission has been received.',
        INTERVIEW_SCHEDULED: 'Your interview has been scheduled.',
        HIRED: 'Congratulations! You have been selected.',
        REJECTED: 'Thank you for your interest. We will not be moving forward with your application.',
    };

    await sendMail(email, 'Application update – StringMetaverse Careers', emailShell(`
      <p>Hi ${name},</p>
      <p>${statusMessages[status] || `Your application status has been updated to: ${status}`}</p>
      ${plainLink('View dashboard', `${FRONTEND_URL}/student/dashboard`)}
    `));
}

// ── Legacy: interview email (kept for backward compat) ──
async function sendInterviewEmail(email, name, interview) {
    await sendInterviewScheduledEmail(email, name, {
        jobTitle: interview.job?.title || 'Interview',
        scheduledAt: interview.scheduledAt,
        duration: interview.duration,
        meetLink: interview.meetLink,
    });
}

// ── Legacy: OTP Email ──
async function sendOtpEmail(email, otp, context = 'Your verification code') {
    await sendMail(email, `StringMetaverse Careers – ${context}`, emailShell(`
      <p>${context}</p>
      <p>Your one-time code: <strong>${otp}</strong></p>
      <p style="font-size:13px;color:#666666;">This code expires in 10 minutes. Do not share it.</p>
    `));
}

module.exports = {
    sendWelcomeEmail,
    sendApplicationReceivedEmail,
    sendAIResultEmail,
    sendTaskAssignedEmail,
    sendTaskSubmittedEmail,
    sendTaskDeadlineReminderEmail,
    sendInterviewScheduledEmail,
    sendInterviewReminderEmail,
    sendFinalDecisionEmail,
    sendStatusUpdateEmail,
    sendInterviewEmail,
    sendOtpEmail,
};
