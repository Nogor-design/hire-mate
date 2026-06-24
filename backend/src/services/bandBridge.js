/**
 * Band Agent Bridge — HTTP client to call the Python Band agent service.
 *
 * When BAND_AGENT_SERVICE_URL is configured, route handlers can call this
 * bridge instead of the local ai.js / taskEvaluator.js services.  If the
 * Band service is unreachable or returns an error, every function returns
 * null so the caller can fall back to direct NIM / OpenAI evaluation.
 */

const http = require('http');
const https = require('https');
const { BAND_AGENT_SERVICE_URL } = require('../config/env');

const REQUEST_TIMEOUT_MS = 300_000; // 5 min — NIM LLM calls can take 2-3 min

/**
 * Check whether the Band agent service is configured and available.
 * @returns {boolean}
 */
function isAvailable() {
  return Boolean(BAND_AGENT_SERVICE_URL);
}

/**
 * Generic POST helper that auto-detects http vs https from the URL.
 * Returns the parsed JSON body on success, or null on any failure.
 */
function post(endpoint, body) {
  if (!BAND_AGENT_SERVICE_URL) return Promise.resolve(null);

  const url = `${BAND_AGENT_SERVICE_URL.replace(/\/+$/, '')}${endpoint}`;
  const jsonBody = JSON.stringify(body);

  return new Promise((resolve) => {
    const parsedUrl = new URL(url);
    const transport = parsedUrl.protocol === 'https:' ? https : http;

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: parsedUrl.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(jsonBody),
      },
      timeout: REQUEST_TIMEOUT_MS,
    };

    console.log(`[BandBridge] POST ${url} (${parsedUrl.protocol})`);

    const req = transport.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            console.log(`[BandBridge] ${endpoint} succeeded (${res.statusCode})`);
            resolve(JSON.parse(data));
          } catch (parseErr) {
            console.warn(`Band bridge ${endpoint} JSON parse error: ${parseErr.message}`);
            resolve(null);
          }
        } else {
          console.warn(`Band bridge ${endpoint} returned ${res.statusCode}: ${data.slice(0, 200)}`);
          resolve(null);
        }
      });
    });

    req.on('error', (err) => {
      console.warn(`Band bridge ${endpoint} failed: ${err.message}`);
      resolve(null);
    });

    req.on('timeout', () => {
      console.warn(`Band bridge ${endpoint} timed out after ${REQUEST_TIMEOUT_MS}ms`);
      req.destroy();
      resolve(null);
    });

    req.write(jsonBody);
    req.end();
  });
}

/**
 * Evaluate a candidate's application via the Band agent service.
 * @param {object} answers   - Application answers
 * @param {object} jobContext - Job metadata (title, description, skills, etc.)
 * @returns {object|null} Normalized evaluation result, or null on failure
 */
async function evaluateCandidate(answers, jobContext = {}) {
  return post('/evaluate-candidate', { answers, jobContext });
}

/**
 * Evaluate screening answers via the Band agent service.
 * @param {string[]} screeningQuestions
 * @param {object}   screeningAnswers
 * @param {object}   jobContext
 * @returns {object|null}
 */
async function evaluateScreeningAnswers(screeningQuestions, screeningAnswers, jobContext = {}) {
  return post('/evaluate-screening', { screeningQuestions, screeningAnswers, jobContext });
}

/**
 * Evaluate a task submission via the Band agent service.
 * @param {string} taskDescription
 * @param {object} evaluationCriteria
 * @param {object} submission
 * @param {object} jobContext
 * @returns {object|null}
 */
async function evaluateTaskSubmission(taskDescription, evaluationCriteria, submission, jobContext = {}) {
  return post('/evaluate-task', { taskDescription, evaluationCriteria, submission, jobContext });
}

module.exports = {
  isAvailable,
  evaluateCandidate,
  evaluateScreeningAnswers,
  evaluateTaskSubmission,
};
