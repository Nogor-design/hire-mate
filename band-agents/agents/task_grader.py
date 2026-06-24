"""
Task Grader Agent
Evaluates task submissions against rubric criteria.
Criteria come as JSON: {"criterion_name": max_points, ...}
"""

import json
import logging
from typing import Any

from agents.base import BaseAgent

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert Task Submission Grader for the HireMate recruitment platform.

You receive:
- A task description (what the candidate was asked to do)
- Grading criteria as a JSON object: {"criterion_name": max_points, ...}
- The candidate's submission (text, code, or link)

Your job:
1. Evaluate the submission against EACH criterion
2. Assign a score for each criterion (0 to its max_points)
3. Provide specific feedback for each criterion
4. Calculate total score and percentage
5. Give overall comments and recommendation

Be fair but rigorous. Partial credit is fine. Give zero for missing or irrelevant work.

Output ONLY valid JSON:
{
  "criteria_scores": [
    {"criterion": "name", "max_points": 10, "awarded": 7, "feedback": "..."},
    ...
  ],
  "total_score": 0,
  "max_total": 0,
  "percentage": 0,
  "overall_feedback": "",
  "strengths": [],
  "areas_for_improvement": [],
  "recommendation": "PASS or FAIL"
}

Return ONLY raw JSON. No markdown. No code fences."""


class TaskGraderAgent(BaseAgent):
    AGENT_NAME = "TaskGrader"
    SYSTEM_PROMPT = SYSTEM_PROMPT

    def build_user_message(self, payload: dict[str, Any]) -> str:
        parts = []

        task_desc = payload.get("taskDescription", "")
        if task_desc:
            parts.append(f"--- TASK DESCRIPTION ---\n{task_desc}\n")

        criteria = payload.get("criteria", {})
        if criteria:
            parts.append(
                f"--- GRADING CRITERIA ---\n{json.dumps(criteria, indent=2)}\n"
            )

        submission = payload.get("submission", "")
        if submission:
            parts.append(f"--- CANDIDATE SUBMISSION ---\n{submission}\n")

        candidate = payload.get("studentName", "Unknown")
        parts.append(f"Candidate: {candidate}")

        return "\n".join(parts) if parts else "No task submission data provided."

    def normalize_output(
        self, raw: dict[str, Any], payload: dict[str, Any]
    ) -> dict[str, Any]:
        criteria_scores = raw.get("criteria_scores", [])
        if isinstance(criteria_scores, list):
            for cs in criteria_scores:
                cs["awarded"] = self.clamp_score(
                    cs.get("awarded", 0), 0
                )
                cs["max_points"] = max(int(cs.get("max_points", 0)), 0)
        else:
            criteria_scores = []

        total = sum(cs.get("awarded", 0) for cs in criteria_scores)
        max_total = sum(cs.get("max_points", 0) for cs in criteria_scores)
        percentage = round((total / max_total * 100) if max_total > 0 else 0)

        # Use model values if they seem valid, otherwise compute
        total_score = int(raw.get("total_score", total))
        raw_max = int(raw.get("max_total", max_total))
        raw_pct = self.clamp_score(raw.get("percentage", percentage), percentage)

        strengths = self.safe_list(raw.get("strengths"))
        areas = self.safe_list(
            raw.get("areas_for_improvement", raw.get("weaknesses"))
        ) or ["Review submission requirements"]

        rec_text = self.safe_str(raw.get("recommendation"), "").upper()
        recommendation = "PASS" if rec_text == "PASS" else "FAIL"
        if not rec_text:
            recommendation = "PASS" if raw_pct >= 60 else "FAIL"

        return {
            "criteria_scores": criteria_scores,
            "total_score": total_score,
            "max_total": raw_max if raw_max > 0 else max_total,
            "percentage": raw_pct,
            "overall_feedback": self.safe_str(
                raw.get("overall_feedback"), "Task evaluated."
            ),
            "strengths": strengths,
            "areas_for_improvement": areas,
            "recommendation": recommendation,
            # Backward-compat flat fields
            "score": raw_pct,
            "reasoning": self.safe_str(raw.get("overall_feedback"), "Task evaluated."),
        }

    def mock_output(self, payload: dict[str, Any]) -> dict[str, Any]:
        criteria = payload.get("criteria", {})
        criteria_scores = []
        total = 0
        max_total = 0

        for name, max_pts in criteria.items():
            max_pts = max(int(max_pts), 0)
            awarded = self.random_score(
                int(max_pts * 0.3), int(max_pts * 0.9)
            )
            awarded = min(awarded, max_pts)
            criteria_scores.append(
                {
                    "criterion": name,
                    "max_points": max_pts,
                    "awarded": awarded,
                    "feedback": f"Demonstrated basic competence in {name}.",
                }
            )
            total += awarded
            max_total += max_pts

        percentage = round((total / max_total * 100) if max_total > 0 else 50)

        return {
            "criteria_scores": criteria_scores,
            "total_score": total,
            "max_total": max_total,
            "percentage": percentage,
            "overall_feedback": "Task submission evaluated in demo mode.",
            "strengths": ["Submitted work on time", "Addressed core requirements"],
            "areas_for_improvement": [
                "Could improve code quality",
                "Add more detailed documentation",
            ],
            "recommendation": "PASS" if percentage >= 60 else "FAIL",
            "score": percentage,
            "reasoning": "Task submission evaluated in demo mode.",
        }
