"""
Screening Evaluator Agent
Two modes:
  1. GENERATE – produce screening questions from a candidate profile
  2. EVALUATE – score a candidate's screening answers
Output format matches ai.js evaluateScreeningAnswers().
"""

import json
import logging
from typing import Any

from agents.base import BaseAgent

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# System prompts for each mode
# ---------------------------------------------------------------------------
GENERATE_PROMPT = """You are an AI Screening Question Generator for the HireMate recruitment platform.

Given a candidate's profile (resume summary, skills, job context), generate targeted screening questions.

Generate exactly:
- 4 proactive behavioral questions that evaluate initiative, problem-solving, and teamwork
- 2 basic AI knowledge questions

Tailor questions to the candidate's background and the job requirements. Make them specific, not generic.

Output ONLY valid JSON:
{
  "behavioral_questions": ["q1", "q2", "q3", "q4"],
  "ai_knowledge_questions": ["q5", "q6"]
}

Return ONLY raw JSON. No markdown. No code fences."""

EVALUATE_PROMPT = """You are an AI Screening Answer Evaluator for the HireMate recruitment platform.

You receive screening questions and the candidate's answers. Evaluate strictly based on:
- **Initiative and proactive mindset** – Do answers show self-driven behavior?
- **Communication clarity** – Are answers clear, structured, and professional?
- **Logical thinking** – Do answers demonstrate analytical reasoning?
- **Basic AI understanding** – For AI questions, does the candidate show real comprehension?

Scoring guidelines:
- 80-100: Exceptional answers with specific examples and deep insight
- 60-79: Good answers with adequate detail
- 40-59: Mediocre answers, generic or vague
- 0-39: Poor answers, very short or off-topic

Be SELECTIVE. Only recommend "Yes" for genuinely strong, specific, thoughtful answers.
Reject generic, short, or weak responses. Prefer "No" when in doubt.

Output ONLY valid JSON:
{
  "evaluation_score": 0-100,
  "hr_interview_recommendation": "Yes or No",
  "strengths": [],
  "areas_for_improvement": []
}

Return ONLY raw JSON. No markdown. No code fences."""


class ScreeningEvaluatorAgent(BaseAgent):
    AGENT_NAME = "ScreeningEvaluator"
    SYSTEM_PROMPT = EVALUATE_PROMPT  # default; overridden per mode

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------
    def generate_questions(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Generate screening questions from candidate profile."""
        try:
            user_msg = self._build_generate_message(payload)
            self.logger.info("Generating screening questions …")
            raw = self.nim.chat_json(
                system_prompt=GENERATE_PROMPT,
                user_message=user_msg,
                temperature=0.3,
            )
            behavioral = self.safe_list(raw.get("behavioral_questions"))[:4]
            ai_q = self.safe_list(raw.get("ai_knowledge_questions"))[:2]
            return {
                "behavioral_questions": behavioral or DEFAULT_BEHAVIORAL,
                "ai_knowledge_questions": ai_q or DEFAULT_AI,
                "screening_questions": (behavioral + ai_q)[:6]
                or (DEFAULT_BEHAVIORAL + DEFAULT_AI)[:6],
            }
        except Exception as e:
            self.logger.warning("Question generation failed (%s) – using defaults", e)
            return {
                "behavioral_questions": DEFAULT_BEHAVIORAL,
                "ai_knowledge_questions": DEFAULT_AI,
                "screening_questions": (DEFAULT_BEHAVIORAL + DEFAULT_AI)[:6],
            }

    def evaluate_answers(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Evaluate screening answers and return score + recommendation."""
        return self.run(payload)  # uses the base template method

    # ------------------------------------------------------------------
    # BaseAgent implementation (used for EVALUATE mode)
    # ------------------------------------------------------------------
    def build_user_message(self, payload: dict[str, Any]) -> str:
        questions = payload.get("screeningQuestions", [])
        answers = payload.get("screeningAnswers", {})
        job_title = payload.get("jobTitle", "N/A")
        student_name = payload.get("studentName", "N/A")

        if isinstance(questions, list) and isinstance(answers, dict):
            qa_pairs = []
            for i, q in enumerate(questions):
                ans = (
                    answers.get(str(i))
                    or answers.get(i)
                    or answers.get(q)
                    or answers.get(f"q{i}")
                    or ""
                )
                qa_pairs.append({"question": q, "answer": str(ans)})
        else:
            qa_pairs = [{"question": "N/A", "answer": str(answers)}]

        return (
            f"Job: {job_title}\nCandidate: {student_name}\n\n"
            f"--- SCREENING QUESTIONS & ANSWERS ---\n"
            f"{json.dumps(qa_pairs, indent=2)}"
        )

    def normalize_output(
        self, raw: dict[str, Any], payload: dict[str, Any]
    ) -> dict[str, Any]:
        score = self.clamp_score(
            raw.get("evaluation_score", raw.get("score")), 50
        )
        rec = self.normalize_recommendation(
            raw.get("hr_interview_recommendation", raw.get("recommendation")),
            score,
        )
        strengths = self.safe_list(raw.get("strengths")) or [
            "Demonstrates willingness to respond"
        ]
        areas = self.safe_list(
            raw.get("areas_for_improvement", raw.get("weaknesses"))
        ) or ["Could expand on examples"]

        return {
            "score": score,
            "recommendation": rec["app"],
            "strengths": strengths,
            "areas_for_improvement": areas,
        }

    def mock_output(self, payload: dict[str, Any]) -> dict[str, Any]:
        score = self.random_score(40, 74)
        return {
            "score": score,
            "recommendation": "SELECT" if score >= 75 else "REJECT",
            "strengths": ["Answered all questions", "Shows basic understanding"],
            "areas_for_improvement": [
                "Could provide more specific examples",
                "Evaluation in demo mode",
            ],
        }

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------
    def _build_generate_message(self, payload: dict[str, Any]) -> str:
        parts = []
        if payload.get("jobTitle"):
            parts.append(f"Job Title: {payload['jobTitle']}")
        if payload.get("candidateSummary"):
            parts.append(f"Candidate Summary: {payload['candidateSummary']}")
        if payload.get("skills"):
            parts.append(f"Skills: {payload['skills']}")
        if payload.get("resumeText"):
            parts.append(f"Resume excerpt:\n{payload['resumeText'][:2000]}")
        return "\n".join(parts) if parts else "Generate general screening questions."


# ---------------------------------------------------------------------------
# Default fallback questions (must match ai.js)
# ---------------------------------------------------------------------------
DEFAULT_BEHAVIORAL = [
    "Tell us about a time you took initiative without being asked.",
    "Describe a problem you solved independently in a project or assignment.",
    "What would you do if your team project was failing close to the deadline?",
    "How do you react when you see something that can be improved in your work or studies?",
]

DEFAULT_AI = [
    "In your own words, what is an AI agent?",
    "Give one example of how AI agents can automate tasks in a company.",
]
