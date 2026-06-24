"""
Resume Analyzer Agent
Extracts structured data from resumes and scores candidates 0-100.
Output format is backward-compatible with the existing ai.js evaluateCandidate().
"""

import json
import logging
from typing import Any

from agents.base import BaseAgent

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert AI Resume Analyzer for a recruitment platform called HireMate.

Your job is to analyze a candidate's resume and application data to extract structured information and score them.

You will receive:
- Resume text (extracted from PDF)
- Job context (title, description, required skills)
- Application answers
- Optional portfolio/GitHub links

Your responsibilities:
1. **Extract** candidate information: name, email, education, skills, projects, certifications, achievements
2. **Summarize** the candidate highlighting: learning ability, initiative, technical curiosity, collaboration
3. **Generate** 4 proactive behavioral screening questions tailored to the candidate
4. **Generate** 2 basic AI knowledge questions
5. **Score** the candidate 0-100 based on resume quality, skill match, and proactive indicators
6. **Recommend** whether to proceed (Yes/No). Be SELECTIVE – only recommend strong fits.

Scoring guidelines:
- 80-100: Exceptional match, strong skills and initiative
- 60-79: Good match, adequate skills
- 40-59: Moderate match, some gaps
- 0-39: Poor match, significant gaps

Output ONLY valid JSON in this exact format:
{
  "candidate_name": "",
  "email": "",
  "education": "",
  "experience": "",
  "skills": [],
  "candidate_summary": "",
  "proactive_indicators": [],
  "behavioral_questions": [],
  "ai_knowledge_questions": [],
  "evaluation_score": 0,
  "strengths": [],
  "areas_for_improvement": [],
  "hr_interview_recommendation": "Yes or No"
}

Return ONLY raw JSON. No markdown. No code fences. No explanation."""

DEFAULT_BEHAVIORAL_QUESTIONS = [
    "Tell us about a time you took initiative without being asked.",
    "Describe a problem you solved independently in a project or assignment.",
    "What would you do if your team project was failing close to the deadline?",
    "How do you react when you see something that can be improved in your work or studies?",
]

DEFAULT_AI_QUESTIONS = [
    "In your own words, what is an AI agent?",
    "Give one example of how AI agents can automate tasks in a company.",
]


class ResumeAnalyzerAgent(BaseAgent):
    AGENT_NAME = "ResumeAnalyzer"
    SYSTEM_PROMPT = SYSTEM_PROMPT

    def build_user_message(self, payload: dict[str, Any]) -> str:
        """Build user message from job context and candidate data."""
        parts: list[str] = []

        # Job context block
        job_title = payload.get("jobTitle", "")
        job_desc = payload.get("jobDescription", "")
        skills = payload.get("skills", "")
        requirements = payload.get("requirements", "")

        if any([job_title, job_desc, skills, requirements]):
            parts.append("--- JOB CONTEXT ---")
            if job_title:
                parts.append(f"Job Title: {job_title}")
            if job_desc:
                parts.append(f"Job Description: {job_desc}")
            if skills:
                parts.append(f"Required Skills: {skills}")
            if requirements:
                parts.append(f"Requirements: {requirements}")
            parts.append("")

        # Resume and profile data
        resume_text = payload.get("resumeText", "")
        resume_url = payload.get("resumeUrl", "")
        portfolio_url = payload.get("portfolioUrl", "")
        github_url = payload.get("githubUrl", "")

        if resume_text:
            parts.append(f"--- RESUME TEXT ---\n{resume_text}\n")
        if resume_url:
            parts.append(f"Resume Link: {resume_url}")
        if portfolio_url:
            parts.append(f"Portfolio: {portfolio_url}")
        if github_url:
            parts.append(f"GitHub: {github_url}")

        # Application answers
        answers = payload.get("answers", {})
        if answers:
            parts.append(
                f"\n--- CANDIDATE ANSWERS ---\n{json.dumps(answers, indent=2)}"
            )

        return "\n".join(parts) if parts else "No candidate data provided."

    def normalize_output(
        self, raw: dict[str, Any], payload: dict[str, Any]
    ) -> dict[str, Any]:
        """Transform NIM response to match ai.js output format exactly."""
        score = self.clamp_score(
            raw.get("evaluation_score", raw.get("score")), 50
        )
        rec = self.normalize_recommendation(
            raw.get("hr_interview_recommendation", raw.get("recommendation")),
            score,
        )

        # Candidate name from model or payload context
        candidate_name = (
            self.safe_str(raw.get("candidate_name"))
            or self.safe_str(payload.get("studentName"))
            or "Candidate"
        )
        email = (
            self.safe_str(raw.get("email"))
            or self.safe_str(payload.get("studentEmail"))
        )
        skills = self.safe_list(raw.get("skills"))
        education = self.safe_str(raw.get("education"))
        experience = self.safe_str(raw.get("experience"))
        candidate_summary = self.safe_str(
            raw.get("candidate_summary", raw.get("reasoning")),
            f"Candidate shows potential for {payload.get('jobTitle', 'this role')}.",
        )

        proactive_indicators = self.safe_list(raw.get("proactive_indicators"))
        strengths = self.safe_list(raw.get("strengths"))
        areas = self.safe_list(
            raw.get("areas_for_improvement", raw.get("weaknesses"))
        ) or ["Provide more specific outcome-based examples"]

        behavioral_q = self.safe_list(raw.get("behavioral_questions"))
        ai_q = self.safe_list(raw.get("ai_knowledge_questions"))

        merged_behavioral = behavioral_q if behavioral_q else DEFAULT_BEHAVIORAL_QUESTIONS
        merged_ai = ai_q if ai_q else DEFAULT_AI_QUESTIONS
        screening_questions = (merged_behavioral + merged_ai)[:6]

        return {
            # Extended fields
            "candidate_name": candidate_name,
            "email": email,
            "skills": skills,
            "education": education,
            "experience": experience,
            "candidate_summary": candidate_summary,
            "proactive_indicators": proactive_indicators or strengths,
            "behavioral_questions": merged_behavioral,
            "ai_knowledge_questions": merged_ai,
            "screening_questions": screening_questions,
            "evaluation_score": score,
            "strengths": strengths or proactive_indicators,
            "areas_for_improvement": areas,
            "recommend_for_hr_interview": rec["hr"],
            # Backward-compatible fields (used by app flow)
            "score": score,
            "reasoning": candidate_summary,
            "weaknesses": areas,
            "recommendation": rec["app"],
        }

    def mock_output(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Return a conservative mock result."""
        score = self.random_score(40, 84)
        rec_app = "SELECT" if score >= 72 else "REJECT"
        rec_hr = "Yes" if score >= 72 else "No"
        name = self.safe_str(payload.get("studentName"), "Candidate")
        email = self.safe_str(payload.get("studentEmail"))

        screening_questions = (DEFAULT_BEHAVIORAL_QUESTIONS + DEFAULT_AI_QUESTIONS)[:6]

        return {
            "candidate_name": name,
            "email": email,
            "skills": [],
            "education": "",
            "experience": "",
            "candidate_summary": f"Candidate shows potential for {payload.get('jobTitle', 'this role')} with signs of curiosity and willingness to learn.",
            "proactive_indicators": [
                "Takes ownership of assigned work",
                "Shows interest in learning new tools and technologies",
            ],
            "behavioral_questions": DEFAULT_BEHAVIORAL_QUESTIONS,
            "ai_knowledge_questions": DEFAULT_AI_QUESTIONS,
            "screening_questions": screening_questions,
            "evaluation_score": score,
            "strengths": [
                "Shows initiative in examples provided",
                "Communicates clearly and professionally",
                "Demonstrates problem-solving mindset",
            ],
            "areas_for_improvement": [
                "Can provide more measurable, outcome-based examples",
                "Can explain AI concepts with more clarity and depth",
            ],
            "recommend_for_hr_interview": rec_hr,
            # Backward-compat
            "score": score,
            "reasoning": f"Candidate shows potential for {payload.get('jobTitle', 'this role')}.",
            "weaknesses": [
                "Can provide more measurable, outcome-based examples",
                "Can explain AI concepts with more clarity and depth",
            ],
            "recommendation": rec_app,
        }
