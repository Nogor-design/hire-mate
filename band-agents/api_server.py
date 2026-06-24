"""
Flask HTTP API Server
Bridge between the Express.js backend and the Band agent orchestrator.

Endpoints match what the Express.js backend expects, returning JSON in
the same format as the existing ai.js functions.
"""

import logging
import os
import sys

from flask import Flask, jsonify, request
from flask_cors import CORS

# Ensure project root is on sys.path for local imports
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from orchestrator import get_orchestrator

logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------

@app.route("/health", methods=["GET"])
def health():
    """Health check endpoint."""
    return jsonify({
        "status": "ok",
        "service": "hiremate-band-agents",
        "agents": [
            "orchestrator",
            "resume_analyzer",
            "screening_evaluator",
            "task_grader",
            "final_judge",
        ],
    })


# ---------------------------------------------------------------------------
# POST /evaluate-candidate
# Called when a student applies – runs Resume Analyzer + Screening Q Gen.
# Request body matches what the Express backend sends.
# Response format matches ai.js evaluateCandidate() output.
# ---------------------------------------------------------------------------

@app.route("/evaluate-candidate", methods=["POST"])
def evaluate_candidate():
    """Evaluate a candidate's resume and application.

    Expected JSON body:
    {
        "answers": {...},
        "jobTitle": "...",
        "jobDescription": "...",
        "skills": "...",
        "requirements": "...",
        "studentName": "...",
        "studentEmail": "...",
        "resumeUrl": "...",
        "resumeText": "...",
        "portfolioUrl": "...",
        "githubUrl": "..."
    }

    Returns: same format as ai.js evaluateCandidate()
    """
    try:
        raw = request.get_json(force=True, silent=True) or {}

        # The Express.js backend sends: {answers: {...}, jobContext: {jobTitle, studentName, resumeText, ...}}
        # But the orchestrator expects a flat payload. Flatten if needed.
        if "jobContext" in raw:
            job_ctx = raw.get("jobContext", {})
            payload = {
                "answers": raw.get("answers", {}),
                "jobTitle": job_ctx.get("jobTitle", ""),
                "jobDescription": job_ctx.get("jobDescription", ""),
                "skills": job_ctx.get("skills", ""),
                "requirements": job_ctx.get("requirements", ""),
                "studentName": job_ctx.get("studentName", ""),
                "studentEmail": job_ctx.get("studentEmail", ""),
                "resumeUrl": job_ctx.get("resumeUrl", ""),
                "resumeText": job_ctx.get("resumeText", ""),
                "portfolioUrl": job_ctx.get("portfolioUrl", ""),
                "githubUrl": job_ctx.get("githubUrl", ""),
            }
        else:
            payload = raw

        logger.info(
            "POST /evaluate-candidate for %s",
            payload.get("studentName", "unknown"),
        )

        orchestrator = get_orchestrator()
        result = orchestrator.evaluate_candidate(payload)

        return jsonify(result)

    except Exception as e:
        logger.exception("evaluate-candidate failed")
        return jsonify({
            "error": str(e),
            "score": 50,
            "reasoning": "AI evaluation unavailable. Please try again.",
            "strengths": [],
            "weaknesses": ["AI evaluation could not be completed"],
            "recommendation": "REJECT",
        }), 500


# ---------------------------------------------------------------------------
# POST /evaluate-screening
# Called when a student submits screening answers.
# Response format matches ai.js evaluateScreeningAnswers() output.
# ---------------------------------------------------------------------------

@app.route("/evaluate-screening", methods=["POST"])
def evaluate_screening():
    """Evaluate screening answers.

    Expected JSON body:
    {
        "screeningQuestions": [...],
        "screeningAnswers": {...},
        "jobTitle": "...",
        "studentName": "...",
        "studentEmail": "..."
    }

    Returns:
    {
        "score": 0-100,
        "recommendation": "SELECT" or "REJECT",
        "strengths": [...],
        "areas_for_improvement": [...]
    }
    """
    try:
        payload = request.get_json(force=True, silent=True) or {}
        logger.info(
            "POST /evaluate-screening for %s",
            payload.get("studentName", "unknown"),
        )

        orchestrator = get_orchestrator()
        result = orchestrator.evaluate_screening(payload)

        return jsonify(result)

    except Exception as e:
        logger.exception("evaluate-screening failed")
        return jsonify({
            "error": str(e),
            "score": 50,
            "recommendation": "REJECT",
            "strengths": ["Screening completed"],
            "areas_for_improvement": ["Evaluation unavailable"],
        }), 500


# ---------------------------------------------------------------------------
# POST /evaluate-task
# Called to grade a task submission.
# ---------------------------------------------------------------------------

@app.route("/evaluate-task", methods=["POST"])
def evaluate_task():
    """Evaluate a task submission.

    Expected JSON body:
    {
        "taskDescription": "...",
        "criteria": {"criterion": maxPoints, ...},
        "submission": "...",
        "studentName": "..."
    }

    Returns: task grading result with per-criterion scores
    """
    try:
        payload = request.get_json(force=True, silent=True) or {}
        logger.info(
            "POST /evaluate-task for %s",
            payload.get("studentName", "unknown"),
        )

        orchestrator = get_orchestrator()
        result = orchestrator.evaluate_task(payload)

        return jsonify(result)

    except Exception as e:
        logger.exception("evaluate-task failed")
        return jsonify({
            "error": str(e),
            "score": 50,
            "recommendation": "FAIL",
            "reasoning": "Task evaluation unavailable.",
        }), 500


# ---------------------------------------------------------------------------
# POST /final-decision
# Called to make the final HIRE/REJECT decision.
# ---------------------------------------------------------------------------

@app.route("/final-decision", methods=["POST"])
def final_decision():
    """Make final hiring decision.

    Expected JSON body:
    {
        "jobTitle": "...",
        "studentName": "...",
        "resumeAnalysis": {...},
        "screeningEvaluation": {...},
        "taskEvaluation": {...}  (optional)
    }

    Returns: final decision with HIRE/REJECT, weighted score, reasoning
    """
    try:
        payload = request.get_json(force=True, silent=True) or {}
        logger.info(
            "POST /final-decision for %s",
            payload.get("studentName", "unknown"),
        )

        orchestrator = get_orchestrator()
        result = orchestrator.final_decision(payload)

        return jsonify(result)

    except Exception as e:
        logger.exception("final-decision failed")
        return jsonify({
            "error": str(e),
            "decision": "REJECT",
            "score": 50,
            "reasoning": "Decision engine unavailable.",
        }), 500


# ---------------------------------------------------------------------------
# POST /full-pipeline
# Runs the entire evaluation pipeline (all agents in sequence).
# For admin/testing use.
# ---------------------------------------------------------------------------

@app.route("/full-pipeline", methods=["POST"])
def full_pipeline():
    """Run the complete evaluation pipeline.

    This is a convenience endpoint that runs all agents in sequence.
    Primarily for testing and admin dashboard use.
    """
    try:
        payload = request.get_json(force=True, silent=True) or {}
        logger.info(
            "POST /full-pipeline for %s",
            payload.get("studentName", "unknown"),
        )

        orchestrator = get_orchestrator()
        result = orchestrator.run_full_pipeline(payload)

        return jsonify(result)

    except Exception as e:
        logger.exception("full-pipeline failed")
        return jsonify({"error": str(e)}), 500


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def create_app() -> Flask:
    """Factory function for the Flask app."""
    return app


def start_server(host: str = "0.0.0.0", port: int = 6000, debug: bool = False):
    """Start the Flask API server."""
    logger.info("Starting HireMate Band Agent API on %s:%d", host, port)
    app.run(host=host, port=port, debug=debug)


if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv()

    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
    )

    host = os.getenv("FLASK_HOST", "0.0.0.0")
    port = int(os.getenv("FLASK_PORT", "6000"))
    debug = os.getenv("FLASK_DEBUG", "false").lower() == "true"

    start_server(host=host, port=port, debug=debug)
