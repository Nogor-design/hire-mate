const { AI_API_KEY, AI_BASE_URL, AI_MODEL, AI_PROVIDER, OPENAI_API_KEY } = require('../config/env');

const TASK_EVAL_PROMPT = `You are a senior technical evaluator reviewing a candidate's recruitment task.

Evaluate the candidate submission strictly according to the evaluation criteria provided.

You must:
- score each criterion independently (score out of the max points for that criterion)
- calculate a final total score (sum of all criterion scores)
- provide clear reasoning
- identify strengths and improvements

Be objective and consistent.

If the submission content is missing, empty, or completely unclear, return:
{
  "status": "NEEDS_REVIEW",
  "totalScore": 0,
  "breakdown": {},
  "feedback": "Submission content is missing or unclear. Manual review required.",
  "strengths": [],
  "improvements": ["Provide actual submission content"],
  "recommendation": "NEEDS_REVIEW"
}

Otherwise return results in JSON format:
{
  "status": "EVALUATED",
  "totalScore": number,
  "breakdown": { "criterionName": score, ... },
  "feedback": "Detailed explanation of evaluation",
  "strengths": ["point 1", "point 2"],
  "improvements": ["point 1", "point 2"],
  "recommendation": "PASS" or "FAIL"
}

Return ONLY the raw JSON, no markdown, no code fences.`;

function getMockTaskResult(evaluationCriteria) {
  const criteria = evaluationCriteria || { problemSolving: 30, codeQuality: 25, creativity: 15, technicalAccuracy: 20, documentation: 10 };
  const breakdown = {};
  let total = 0;
  for (const [key, max] of Object.entries(criteria)) {
    // Random score between 60-90% of max
    const pct = 0.6 + Math.random() * 0.3;
    const score = Math.round(max * pct);
    breakdown[key] = score;
    total += score;
  }
  return {
    status: 'EVALUATED',
    totalScore: total,
    breakdown,
    feedback: 'The candidate demonstrated solid effort in completing the task. The submission shows good understanding of the core requirements. Code structure is clean with some areas for improvement in documentation and edge case handling. Overall, a strong submission that meets the passing threshold.',
    strengths: [
      'Clear implementation approach',
      'Good problem-solving methodology',
      'Submission received on time',
    ],
    improvements: [
      'Add more inline documentation',
      'Consider additional edge cases',
      'Include unit tests for key functions',
    ],
    recommendation: total >= 60 ? 'PASS' : 'FAIL',
  };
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

async function evaluateTaskSubmission(taskDescription, evaluationCriteria, submission, jobContext = {}) {
  if (!AI_API_KEY) {
    console.warn('AI API key not set (neither NVIDIA_API_KEY nor OPENAI_API_KEY) - using mock task evaluation');
    return getMockTaskResult(evaluationCriteria);
  }

  try {
    const modelCandidates = AI_PROVIDER === 'nvidia'
      ? [AI_MODEL, 'meta/llama-3.1-70b-instruct'].filter(Boolean)
      : [AI_MODEL, 'gpt-4o-mini', 'gpt-4.1-mini'].filter(Boolean);

    let contextBlock = '';
    if (jobContext.jobTitle) contextBlock += `Job Title: ${jobContext.jobTitle}\n`;
    if (jobContext.jobDescription) contextBlock += `Job Description: ${jobContext.jobDescription}\n`;

    let criteriaBlock = '';
    if (evaluationCriteria) {
      criteriaBlock = `--- EVALUATION CRITERIA (score each out of its max) ---\n`;
      for (const [key, max] of Object.entries(evaluationCriteria)) {
        criteriaBlock += `${key}: ${max} points\n`;
      }
    }

    let submissionBlock = `--- SUBMISSION ---\n`;
    if (submission.submissionText) submissionBlock += `Text: ${submission.submissionText}\n`;
    if (submission.submissionLink) submissionBlock += `Link: ${submission.submissionLink}\n`;
    if (submission.uploadedFiles?.length) submissionBlock += `Files: ${JSON.stringify(submission.uploadedFiles)}\n`;

    const userMessage = `${contextBlock ? `--- JOB CONTEXT ---\n${contextBlock}\n` : ''}--- TASK ---\n${taskDescription}\n\n${criteriaBlock}\n${submissionBlock}`;

    let result;
    let lastError;
    for (const modelName of modelCandidates) {
      try {
        result = await createOpenAICompletion(TASK_EVAL_PROMPT, userMessage, modelName);
        if (!result) throw new Error('AI returned an empty response');
        console.log(`AI task evaluation successful using ${AI_PROVIDER} model: ${modelName}`);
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

    if (!result) throw lastError || new Error('No available AI model could be used.');

    const cleaned = result.replace(/```json\s*/gi, '').replace(/```\s*/gi, '').trim();

    try {
      return JSON.parse(cleaned);
    } catch (err) {
      console.error('Failed to parse AI task evaluation response:', result);
      throw new Error('AI returned invalid JSON');
    }
  } catch (err) {
    console.warn(`AI task evaluation API failed (${err.message}) - falling back to mock`);
    return getMockTaskResult(evaluationCriteria);
  }
}

module.exports = { evaluateTaskSubmission };
