"""
Final Judge Agent
Makes a HIRE / REJECT recommendation based on all prior evaluation reports.
"""

import json
import logging
from typing import Any

from agents.base import BaseAgent

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are the Final Hiring Judge for the HireMate recruitment platform.

You receive a complete evaluation dossier for a candidate:
- Resume analysis score and summary
- Screening evaluation score and feedback
- Task submission score and feedback (if applicable)
- Job context

Your job is to make a final HIRE or REJECT decision.

Decision framework:
1. **Weight the scores**: Resume (30%), Screening (35%), Task (35%)
   - If no task score, use: Resume (40%), Screening (60%)
2. **Consider qualitative factors**: strengths, weaknesses, initiative indicators
3. **Apply threshold**: Weighted score >= 70 AND no critical red flags → HIRE
4. **Be selective**: When in doubt, REJECT. The company has limited capacity.

Red flags that force REJECT:
- Any component score below 30
- Generic or copy-pasted answers detected
- No demonstrated initiative or proactive behavior
- Significant skill mismatch with job requirements

Output ONLY valid JSON:
{
  "decision": "HIRE or REJECT",
  "confidence": 0-100,
  "weighted_score": 0-100,
  "score_breakdown": {
    "resume_weight": 0.3,
    "resume_score": 0,
    "screening_weight": 0.35,
    "screening_score": 0,
    "task_weight": 0.35,
    "task_score": 0
  },
  "reasoning": "",
  "key_strengths": [],
  "key_concerns": [],
  "interview_notes": ""
}

Return ONLY raw JSON. No markdown. No code fences."""


class FinalJudgeAgent(BaseAgent):
    AGENT_NAME = "FinalJudge"
    SYSTEM_PROMPT = SYSTEM_PROMPT

    def build_user_message(self, payload: dict[str, Any]) -> str:
        parts = []

        # Job context
        job_title = payload.get("jobTitle", "N/A")
        parts.append(f"Job Title: {job_title}")

        candidate = payload.get("studentName", "Unknown")
        parts.append(f"Candidate: {candidate}\n")

        # Resume analysis
        resume = payload.get("resumeAnalysis", {})
        if resume:
            parts.append("--- RESUME ANALYSIS ---")
            parts.append(f"Score: {resume.get('score', 'N/A')}/100")
            parts.append(f"Summary: {resume.get('candidate_summary', resume.get('reasoning', 'N/A'))}")
            parts.append(f"Strengths: {json.dumps(resume.get('strengths', []))}")
            parts.append(f"Weaknesses: {json.dumps(resume.get('weaknesses', resume.get('areas_for_improvement', [])))}")
            parts.append(f"Recommendation: {resume.get('recommendation', 'N/A')}")
            parts.append("")

        # Screening evaluation
        screening = payload.get("screeningEvaluation", {})
        if screening:
            parts.append("--- SCREENING EVALUATION ---")
            parts.append(f"Score: {screening.get('score', 'N/A')}/100")
            parts.append(f"Strengths: {json.dumps(screening.get('strengths', []))}")
            parts.append(f"Areas for Improvement: {json.dumps(screening.get('areas_for_improvement', []))}")
            parts.append(f"Recommendation: {screening.get('recommendation', 'N/A')}")
            parts.append("")

        # Task evaluation
        task = payload.get("taskEvaluation", {})
        if task:
            parts.append("--- TASK EVALUATION ---")
            parts.append(f"Score: {task.get('score', task.get('percentage', 'N/A'))}")
            parts.append(f"Feedback: {task.get('overall_feedback', task.get('reasoning', 'N/A'))}")
            parts.append(f"Strengths: {json.dumps(task.get('strengths', []))}")
            parts.append(f"Areas for Improvement: {json.dumps(task.get('areas_for_improvement', []))}")
            parts.append(f"Recommendation: {task.get('recommendation', 'N/A')}")
            parts.append("")

        return "\n".join(parts)

    def normalize_output(
        self, raw: dict[str, Any], payload: dict[str, Any]
    ) -> dict[str, Any]:
        decision_text = self.safe_str(raw.get("decision"), "").upper()
        decision = "HIRE" if decision_text == "HIRE" else "REJECT"

        confidence = self.clamp_score(raw.get("confidence"), 50)
        weighted_score = self.clamp_score(raw.get("weighted_score"), 50)

        score_breakdown = raw.get("score_breakdown", {})
        if not isinstance(score_breakdown, dict):
            score_breakdown = {}

        reasoning = self.safe_str(
            raw.get("reasoning"), "Evaluation complete."
        )
        key_strengths = self.safe_list(raw.get("key_strengths"))
        key_concerns = self.safe_list(raw.get("key_concerns"))
        interview_notes = self.safe_str(
            raw.get("interview_notes"), ""
        )

        return {
            "decision": decision,
            "confidence": confidence,
            "weighted_score": weighted_score,
            "score_breakdown": score_breakdown,
            "reasoning": reasoning,
            "key_strengths": key_strengths,
            "key_concerns": key_concerns,
            "interview_notes": interview_notes,
            # Backward-compat
            "score": weighted_score,
            "recommendation": "SELECT" if decision == "HIRE" else "REJECT",
        }

    def mock_output(self, payload: dict[str, Any]) -> dict[str, Any]:
        # Compute weighted score from available data
        resume = payload.get("resumeAnalysis", {})
        screening = payload.get("screeningEvaluation", {})
        task = payload.get("taskEvaluation", {})

        r_score = self.clamp_score(resume.get("score"), 50)
        s_score = self.clamp_score(screening.get("score"), 50)

        if task:
            t_score = self.clamp_score(
                task.get("score", task.get("percentage")), 50
            )
            weighted = round(r_score * 0.3 + s_score * 0.35 + t_score * 0.35)
            breakdown = {
                "resume_weight": 0.3,
                "resume_score": r_score,
                "screening_weight": 0.35,
                "screening_score": s_score,
                "task_weight": 0.35,
                "task_score": t_score,
            }
        else:
            weighted = round(r_score * 0.4 + s_score * 0.6)
            breakdown = {
                "resume_weight": 0.4,
                "resume_score": r_score,
                "screening_weight": 0.6,
                "screening_score": s_score,
            }

        decision = "HIRE" if weighted >= 70 else "REJECT"

        return {
            "decision": decision,
            "confidence": min(weighted + 10, 100),
            "weighted_score": weighted,
            "score_breakdown": breakdown,
            "reasoning": f"Based on weighted evaluation (score: {weighted}/100), candidate is {'recommended' if decision == 'HIRE' else 'not recommended'} for hiring.",
            "key_strengths": ["Completed all evaluation stages"],
            "key_concerns": ["Evaluation performed in demo mode"],
            "interview_notes": "Discuss specific project contributions and growth areas.",
            "score": weighted,
            "recommendation": "SELECT" if decision == "HIRE" else "REJECT",
        }
