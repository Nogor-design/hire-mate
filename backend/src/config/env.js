const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load primary env from backend/.env
dotenv.config();

// If OpenAI vars are still missing, try to hydrate them from the root .env.production
if (!process.env.OPENAI_API_KEY) {
  try {
    const rootEnvPath = path.join(__dirname, '../../..', '.env.production');
    if (fs.existsSync(rootEnvPath)) {
      const parsed = dotenv.parse(fs.readFileSync(rootEnvPath));
      if (parsed.OPENAI_API_KEY && !process.env.OPENAI_API_KEY) {
        process.env.OPENAI_API_KEY = parsed.OPENAI_API_KEY;
      }
      if (parsed.OPENAI_MODEL && !process.env.OPENAI_MODEL) {
        process.env.OPENAI_MODEL = parsed.OPENAI_MODEL;
      }
      // Hydrate NVIDIA vars from .env.production if not already set
      if (parsed.NVIDIA_API_KEY && !process.env.NVIDIA_API_KEY) {
        process.env.NVIDIA_API_KEY = parsed.NVIDIA_API_KEY;
      }
      if (parsed.NVIDIA_BASE_URL && !process.env.NVIDIA_BASE_URL) {
        process.env.NVIDIA_BASE_URL = parsed.NVIDIA_BASE_URL;
      }
      if (parsed.NVIDIA_MODEL && !process.env.NVIDIA_MODEL) {
        process.env.NVIDIA_MODEL = parsed.NVIDIA_MODEL;
      }
      if (parsed.BAND_AGENT_SERVICE_URL && !process.env.BAND_AGENT_SERVICE_URL) {
        process.env.BAND_AGENT_SERVICE_URL = parsed.BAND_AGENT_SERVICE_URL;
      }
    }
  } catch (err) {
    // Fail silently and let downstream code fall back to mock AI
    console.warn('Failed to read OpenAI config from .env.production:', err.message);
  }
}

// Resolve AI provider: prefer NVIDIA NIM, fall back to OpenAI
const AI_API_KEY = process.env.NVIDIA_API_KEY || process.env.OPENAI_API_KEY;
const AI_BASE_URL = process.env.NVIDIA_API_KEY
  ? (process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1')
  : 'https://api.openai.com/v1';
const AI_MODEL = process.env.NVIDIA_API_KEY
  ? (process.env.NVIDIA_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b')
  : (process.env.OPENAI_MODEL || 'gpt-4o-mini');
const AI_PROVIDER = process.env.NVIDIA_API_KEY ? 'nvidia' : 'openai';

module.exports = {
  PORT: process.env.PORT || 5000,
  JWT_SECRET: process.env.JWT_SECRET || 'dev-secret-change-in-production',
  DATABASE_URL: process.env.DATABASE_URL,
  // Legacy OpenAI vars (kept for backward compat)
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  // NVIDIA NIM vars
  NVIDIA_API_KEY: process.env.NVIDIA_API_KEY,
  NVIDIA_BASE_URL: process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1',
  NVIDIA_MODEL: process.env.NVIDIA_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b',
  // Resolved AI provider vars (used by services)
  AI_API_KEY,
  AI_BASE_URL,
  AI_MODEL,
  AI_PROVIDER,
  // Band agent service
  BAND_AGENT_SERVICE_URL: process.env.BAND_AGENT_SERVICE_URL || '',
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587'),
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  SMTP_FROM: process.env.SMTP_FROM || 'HireMate <noreply@hiremate.com>',
  GOOGLE_CALENDAR_ID: process.env.GOOGLE_CALENDAR_ID,
  GOOGLE_SERVICE_ACCOUNT_EMAIL: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  GOOGLE_PRIVATE_KEY: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  AI_SCORE_THRESHOLD: parseInt(process.env.AI_SCORE_THRESHOLD || '60'),
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',
};
