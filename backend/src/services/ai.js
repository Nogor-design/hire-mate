const { AI_API_KEY, AI_BASE_URL, AI_MODEL, AI_PROVIDER, OPENAI_API_KEY } = require('../config/env');

const SYSTEM_PROMPT = `You are an AI HR Recruitment Agent designed to identify proactive students during the early hiring process.

Your main goal is to analyze student resumes, identify proactive qualities, and conduct an initial screening before the HR interview stage.

You may receive:
- Resume URL
- Uploaded document (PDF, DOC, DOCX) with extracted text
- Basic profile information and application answers

Your responsibilities:

1. Resume Analysis
Analyse the resume information and extract:
- Candidate Name
- Email (if available)
- Education
- Skills
- Projects
- Certifications
- Achievements
- Leadership or initiative activities

2. Candidate Summary
Write a short professional summary highlighting:
- Learning ability
- Initiative and proactive behaviour
- Technical curiosity
- Collaboration and teamwork

3. Proactive Behavioural Questions
Generate 4 screening questions that evaluate a proactive mindset.
Examples:
- Tell us about a time you took initiative without being asked.
- Describe a problem you solved independently.
- What would you do if your team project was failing?
- How do you learn new technologies when you do not understand something?

4. Basic AI Knowledge Questions
Generate 2 simple questions to evaluate basic understanding of AI agents.
Examples:
- What is an AI agent?
- How can AI agents automate tasks in a company?

5. Screening Email
Base your questions on the candidate profile, but DO NOT generate the full email body.
The calling system will send the email.

6. Evaluation
Based on the information provided (resume + answers), evaluate:
- Initiative
- Communication clarity
- Logical thinking
- Basic AI understanding

Provide a score from 0 to 100 where higher is better.

7. Recommendation
Recommend whether the candidate should proceed to the HR interview stage.
- Be SELECTIVE. Do NOT recommend the majority of candidates. Only recommend those who clearly demonstrate strong fit.
- Reject candidates with weak or generic answers, insufficient initiative, or poor alignment with the role.
- Prefer "No" when in doubt. The company has limited interview capacity.

Output format (JSON only):
{
  "candidate_name": "",
  "education": "",
  "skills": [],
  "candidate_summary": "",
  "proactive_indicators": [],
  "behavioral_questions": [],
  "ai_knowledge_questions": [],
  "evaluation_score": "",
  "strengths": [],
  "areas_for_improvement": [],
  "hr_interview_recommendation": "Yes or No"
}

Return ONLY raw JSON. No markdown. No code fences.`;

const DEFAULT_BEHAVIOURAL_QUESTIONS = [
  'Tell us about a time you took initiative without being asked.',
  'Describe a problem you solved independently in a project or assignment.',
  'What would you do if your team project was failing close to the deadline?',
  'How do you react when you see something that can be improved in your work or studies?',
];

const DEFAULT_AI_QUESTIONS = [
  'In your own words, what is an AI agent?',
  'Give one example of how AI agents can automate tasks in a company.',
];

function toNumberScore(value, fallback = 50) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function normalizeRecommendation(value, score) {
  const text = String(value || '').trim().toLowerCase();
  // Even if model says Yes, require minimum score to avoid over-selecting
  const minScoreForSelect = 72;
  if (text === 'yes' || text === 'select') {
    return score >= minScoreForSelect ? { hr: 'Yes', app: 'SELECT' } : { hr: 'No', app: 'REJECT' };
  }
  if (text === 'no' || text === 'reject') return { hr: 'No', app: 'REJECT' };
  return score >= 78 ? { hr: 'Yes', app: 'SELECT' } : { hr: 'No', app: 'REJECT' };
}

function normalizeAgentOutput(raw = {}, jobContext = {}) {
  const score = toNumberScore(raw.evaluation_score ?? raw.score, 50);
  const rec = normalizeRecommendation(
    raw.hr_interview_recommendation ?? raw.recommend_for_hr_interview ?? raw.recommendation,
    score,
  );

  const candidateNameFromModel = String(raw.candidate_name || '').trim();
  const candidateNameFromContext = String(jobContext.studentName || jobContext.candidateName || '').trim();
  const candidateName = candidateNameFromModel || candidateNameFromContext || 'Candidate';
  const candidateEmail = String(raw.email || '').trim() || String(jobContext.studentEmail || '').trim() || '';
  const candidateSkills = Array.isArray(raw.skills) ? raw.skills.filter(Boolean).map(String) : [];
  const candidateEducation = String(raw.education || '').trim();
  const candidateExperience = String(raw.experience || '').trim();
  const candidateSummary = String(raw.candidate_summary || raw.reasoning || '').trim() ||
    `Candidate shows potential for ${jobContext.jobTitle || 'this role'} based on available profile details.`;

  const proactiveIndicators = Array.isArray(raw.proactive_indicators)
    ? raw.proactive_indicators.filter(Boolean).map(String)
    : [];

  const strengths = Array.isArray(raw.strengths) ? raw.strengths.filter(Boolean).map(String) : [];
  const areasForImprovement = Array.isArray(raw.areas_for_improvement)
    ? raw.areas_for_improvement.filter(Boolean).map(String)
    : Array.isArray(raw.weaknesses)
      ? raw.weaknesses.filter(Boolean).map(String)
      : [];

  const behaviouralQuestions = Array.isArray(raw.behavioral_questions)
    ? raw.behavioral_questions.filter(Boolean).map(String)
    : [];
  const aiKnowledgeQuestions = Array.isArray(raw.ai_knowledge_questions)
    ? raw.ai_knowledge_questions.filter(Boolean).map(String)
    : [];

  const mergedBehavioural = behaviouralQuestions.length ? behaviouralQuestions : DEFAULT_BEHAVIOURAL_QUESTIONS;
  const mergedAi = aiKnowledgeQuestions.length ? aiKnowledgeQuestions : DEFAULT_AI_QUESTIONS;

  const screeningQuestions = [...mergedBehavioural, ...mergedAi].slice(0, 6);

  return {
    candidate_name: candidateName,
    email: candidateEmail,
    skills: candidateSkills,
    education: candidateEducation,
    experience: candidateExperience,
    candidate_summary: candidateSummary,
    proactive_indicators: proactiveIndicators.length ? proactiveIndicators : strengths,
    behavioral_questions: mergedBehavioural,
    ai_knowledge_questions: mergedAi,
    screening_questions: screeningQuestions,
    evaluation_score: score,
    strengths: strengths.length ? strengths : proactiveIndicators,
    areas_for_improvement: areasForImprovement.length ? areasForImprovement : ['Provide more specific outcome-based examples'],
    recommend_for_hr_interview: rec.hr,
    // Backward-compatible fields used by current app flow
    score,
    reasoning: candidateSummary,
    weaknesses: areasForImprovement.length ? areasForImprovement : ['Provide more specific outcome-based examples'],
    recommendation: rec.app,
  };
}

function getMockResult(jobContext = {}) {
  // More conservative: spread scores so many land below threshold
  const score = 40 + Math.floor(Math.random() * 45);
  const base = {
    candidate_name: jobContext.studentName || 'Candidate',
    email: String(jobContext.studentEmail || '').trim(),
    skills: (jobContext.skills && String(jobContext.skills).split(',')) || [],
    education: '',
    experience: '',
    candidate_summary: `Candidate shows good potential for ${jobContext.jobTitle || 'this role'}, with signs of curiosity and willingness to learn.`,
    proactive_indicators: [
      'Takes ownership of assigned work',
      'Shows interest in learning new tools and technologies',
    ],
    behavioral_questions: DEFAULT_BEHAVIOURAL_QUESTIONS,
    ai_knowledge_questions: DEFAULT_AI_QUESTIONS,
    evaluation_score: score,
    strengths: [
      'Shows initiative in examples provided',
      'Communicates clearly and professionally',
      'Demonstrates problem-solving mindset',
    ],
    areas_for_improvement: [
      'Can provide more measurable, outcome-based examples',
      'Can explain AI concepts with more clarity and depth',
    ],
    hr_interview_recommendation: score >= 72 ? 'Yes' : 'No',
  };
  return normalizeAgentOutput(base, jobContext);
}

function extractMissingModelError(message = '', status = 0) {
  return (
    status === 404 ||
    message.includes('does not exist') ||
    message.includes('not available') ||
    message.includes('unsupported')
  );
}

async function createOpenAICompletion(systemPrompt, userMessage, model) {
  const requestBody = {
    model,
    temperature: 0.2,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
  };
  // Only add response_format for OpenAI provider (NIM doesn't reliably support it)
  if (AI_PROVIDER === 'openai') {
    requestBody.response_format = { type: 'json_object' };
  }

  const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_API_KEY}`,
    },
    body: JSON.stringify(requestBody),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = String(payload?.error?.message || `AI API error ${response.status}`);
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return String(payload?.choices?.[0]?.message?.content || '').trim();
}

async function evaluateCandidate(answers, jobContext = {}) {
  if (!AI_API_KEY) {
    console.warn('AI API key not set (neither NVIDIA_API_KEY nor OPENAI_API_KEY) - using mock AI evaluation');
    return getMockResult(jobContext);
  }

  try {
    // Model fallback chain: configured model first, then provider-specific alternatives
    const modelCandidates = AI_PROVIDER === 'nvidia'
      ? [AI_MODEL, 'meta/llama-3.1-70b-instruct'].filter(Boolean)
      : [AI_MODEL, 'gpt-4o-mini', 'gpt-4.1-mini'].filter(Boolean);

    let contextBlock = '';
    if (jobContext.jobTitle) contextBlock += `Job Title: ${jobContext.jobTitle}\n`;
    if (jobContext.jobDescription) contextBlock += `Job Description: ${jobContext.jobDescription}\n`;
    if (jobContext.skills) contextBlock += `Required Skills: ${jobContext.skills}\n`;
    if (jobContext.requirements) contextBlock += `Requirements: ${jobContext.requirements}\n`;
    if (jobContext.resumeUrl) contextBlock += `Resume Link: ${jobContext.resumeUrl}\n`;
    if (jobContext.resumeText) contextBlock += `Resume Text:\n${jobContext.resumeText}\n`;
    if (jobContext.portfolioUrl) contextBlock += `Portfolio: ${jobContext.portfolioUrl}\n`;
    if (jobContext.githubUrl) contextBlock += `GitHub: ${jobContext.githubUrl}\n`;

    const userMessage =
      `${contextBlock ? `--- JOB CONTEXT ---\n${contextBlock}\n` : ''}` +
      `--- CANDIDATE ANSWERS ---\n${JSON.stringify(answers || {}, null, 2)}`;

    let result;
    let lastError;
    for (const modelName of modelCandidates) {
      try {
        result = await createOpenAICompletion(SYSTEM_PROMPT, userMessage, modelName);
        if (!result) throw new Error('AI returned an empty response');
        console.log(`AI evaluation successful using ${AI_PROVIDER} model: ${modelName}`);
        break;
      } catch (err) {
        const message = String(err?.message || '');
        if (extractMissingModelError(message, err?.status)) {
          lastError = err;
          continue;
        }
        throw err;
      }
    }

    if (!result) {
      throw lastError || new Error('No available AI model could be used.');
    }

    const cleaned = result.replace(/```json\s*/gi, '').replace(/```\s*/gi, '').trim();

    try {
      const parsed = JSON.parse(cleaned);
      return normalizeAgentOutput(parsed, jobContext);
    } catch (err) {
      console.error('Failed to parse AI response:', result);
      throw new Error('AI returned invalid JSON');
    }
  } catch (err) {
    console.warn(`AI API call failed (${err.message}) - falling back to mock evaluation`);
    return getMockResult(jobContext);
  }
}

const SCREENING_EVAL_PROMPT = `You are an AI HR Recruitment Agent evaluating a student's screening test answers.

You receive:
- The screening questions that were sent
- The student's answers to those questions
- Job context (title, candidate name)

Evaluate strictly based on:
- Initiative and proactive mindset
- Communication clarity
- Logical thinking
- Basic AI understanding (for AI-related questions)

Be SELECTIVE. Only recommend "Yes" for strong, specific, thoughtful answers. Reject generic, short, or weak responses.
Provide a score from 0 to 100. Prefer lower scores when answers are mediocre.
Recommend Yes or No for HR interview. Prefer No when in doubt.

Return JSON only:
{
  "evaluation_score": 0-100,
  "hr_interview_recommendation": "Yes or No",
  "strengths": [],
  "areas_for_improvement": []
}

Return ONLY raw JSON. No markdown. No code fences.`;

async function evaluateScreeningAnswers(screeningQuestions, screeningAnswers, jobContext = {}) {
  if (!AI_API_KEY) {
    const score = 45 + Math.floor(Math.random() * 40);
    return {
      score,
      recommendation: score >= 75 ? 'SELECT' : 'REJECT',
      strengths: ['Answered all questions'],
      areas_for_improvement: ['Could provide more specific examples'],
    };
  }

  try {
    const modelCandidates = AI_PROVIDER === 'nvidia'
      ? [AI_MODEL, 'meta/llama-3.1-70b-instruct'].filter(Boolean)
      : [AI_MODEL, 'gpt-4o-mini'].filter(Boolean);
    const questionsList = Array.isArray(screeningQuestions) ? screeningQuestions : [];
    const answersObj = screeningAnswers && typeof screeningAnswers === 'object' ? screeningAnswers : {};

    const userMessage =
      `Job: ${jobContext.jobTitle || 'N/A'}\nCandidate: ${jobContext.studentName || 'N/A'}\n\n` +
      `--- SCREENING QUESTIONS & ANSWERS ---\n` +
      JSON.stringify(
        questionsList.map((q, i) => ({ question: q, answer: answersObj[i] ?? answersObj[q] ?? answersObj[`q${i}`] ?? '' })),
        null,
        2,
      );

    let result;
    for (const modelName of modelCandidates) {
      try {
        result = await createOpenAICompletion(SCREENING_EVAL_PROMPT, userMessage, modelName);
        if (result) break;
      } catch (err) {
        if (extractMissingModelError(String(err?.message || ''), err?.status)) continue;
        throw err;
      }
    }
    if (!result) throw new Error('AI screening eval failed');

    const cleaned = result.replace(/```json\s*/gi, '').replace(/```\s*/gi, '').trim();
    const parsed = JSON.parse(cleaned);
    const score = toNumberScore(parsed.evaluation_score ?? parsed.score, 50);
    const rec = normalizeRecommendation(
      parsed.hr_interview_recommendation ?? parsed.recommendation,
      score,
    );
    const strengths = Array.isArray(parsed.strengths) ? parsed.strengths.filter(Boolean).map(String) : [];
    const areasForImprovement = Array.isArray(parsed.areas_for_improvement)
      ? parsed.areas_for_improvement.filter(Boolean).map(String)
      : [];

    return {
      score,
      recommendation: rec.app,
      strengths: strengths.length ? strengths : ['Demonstrates willingness to respond'],
      areas_for_improvement: areasForImprovement.length ? areasForImprovement : ['Could expand on examples'],
    };
  } catch (err) {
    console.warn(`Screening eval failed (${err.message}) - using fallback`);
    const score = 40 + Math.floor(Math.random() * 35);
    return {
      score,
      recommendation: score >= 75 ? 'SELECT' : 'REJECT',
      strengths: ['Screening completed'],
      areas_for_improvement: ['Evaluation in demo mode'],
    };
  }
}

module.exports = { evaluateCandidate, evaluateScreeningAnswers };
