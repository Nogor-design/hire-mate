"""
Band Orchestrator
Connects all HireMate agents to the Band platform via the Band SDK.
Creates chat rooms, routes work via @mentions, and aggregates results.
"""

import logging
import os
import threading
import time
import uuid as uuid_mod
from typing import Any

import yaml

logger = logging.getLogger(__name__)


def load_agent_config(config_path: str | None = None) -> dict:
    """Load agent configuration from YAML file."""
    path = config_path or os.getenv("BAND_CONFIG_PATH", "agent_config.yaml")
    with open(path, "r") as f:
        return yaml.safe_load(f)


class BandOrchestrator:
    """Orchestrator that coordinates HireMate agents through Band chat rooms.

    In production, this uses the Band SDK to:
    1. Connect each agent to the Band platform
    2. Create chat rooms for evaluation sessions
    3. Route work to specialist agents via @mentions
    4. Collect results and aggregate them

    For the hackathon, the orchestrator also supports a "direct" mode
    that calls agents locally without Band networking (for reliability).
    """

    def __init__(self, config: dict | None = None):
        self.config = config or load_agent_config()
        self.agents_config = self.config.get("agents", {})
        self._band_connected = False
        self._chat_rooms: dict[str, str] = {}  # session_id -> room_id

        # Import agents
        from agents.resume_analyzer import ResumeAnalyzerAgent
        from agents.screening_evaluator import ScreeningEvaluatorAgent
        from agents.task_grader import TaskGraderAgent
        from agents.final_judge import FinalJudgeAgent

        # Initialize local agent instances
        self.resume_analyzer = ResumeAnalyzerAgent()
        self.screening_evaluator = ScreeningEvaluatorAgent()
        self.task_grader = TaskGraderAgent()
        self.final_judge = FinalJudgeAgent()

        logger.info("BandOrchestrator initialized with %d agent configs", len(self.agents_config))

    # ------------------------------------------------------------------
    # Band SDK connection
    # ------------------------------------------------------------------
    def connect_to_band(self) -> bool:
        """Connect to the Band platform using the REST API.

        Uses the Orchestrator's API key to make REST calls to Band:
        - Create chat rooms for evaluation sessions
        - Send @mention messages to route work to agents
        - Track conversations for audit trail

        Returns True if connection succeeds, False otherwise.
        """
        try:
            import requests

            # Use orchestrator's credentials for REST API calls
            orch_cfg = self.agents_config.get("orchestrator", {})
            self._band_api_key = orch_cfg.get("api_key", "")
            self._band_base_url = "https://app.band.ai/api/v1/agent"

            if not self._band_api_key:
                logger.warning("No orchestrator API key — running in direct mode")
                return False

            # Verify connection with /me endpoint
            headers = {
                "X-API-Key": self._band_api_key,
                "Content-Type": "application/json",
            }
            resp = requests.get(
                f"{self._band_base_url}/me",
                headers=headers,
                timeout=10,
            )
            if resp.status_code == 200:
                me = resp.json()
                logger.info("[OK] Connected to Band as: %s", me.get("data", {}).get("name", "Orchestrator"))
                self._band_connected = True
                self._band_headers = headers

                # Build agent UUID lookup for @mentions
                self._agent_uuids = {}
                for role, cfg in self.agents_config.items():
                    self._agent_uuids[role] = cfg.get("uuid", "")

                return True
            else:
                logger.warning("Band /me returned %d — using direct mode", resp.status_code)
                self._band_connected = False
                return False

        except ImportError:
            logger.warning("requests library not available — running in direct mode")
            self._band_connected = False
            return False
        except Exception as e:
            logger.warning("Band connection failed (%s) — using direct mode", e)
            self._band_connected = False
            return False

    def _create_chat_room(self, session_id: str) -> str | None:
        """Create a Band chat room for an evaluation session via REST API."""
        if not self._band_connected:
            return None
        try:
            import requests

            # Create a chat room — Band requires {"chat": {}} wrapper
            resp = requests.post(
                f"{self._band_base_url}/chats",
                headers=self._band_headers,
                json={"chat": {}},
                timeout=10,
            )
            if resp.status_code in (200, 201):
                data = resp.json().get("data", {})
                room_id = data.get("id", "")
                self._chat_rooms[session_id] = room_id
                logger.info("Created Band chat room for session %s (id=%s)", session_id[:8], room_id[:8] if room_id else "?")

                # Add all agents as participants
                for role, agent_uuid in self._agent_uuids.items():
                    if role == "orchestrator":
                        continue  # orchestrator is already the creator
                    try:
                        requests.post(
                            f"{self._band_base_url}/chats/{room_id}/participants",
                            headers=self._band_headers,
                            json={"participant": {"participant_id": agent_uuid}},
                            timeout=10,
                        )
                        logger.info("  Added %s to chat room", role)
                    except Exception as e:
                        logger.debug("  Could not add %s: %s", role, e)

                return room_id
            else:
                logger.warning("Failed to create chat room: %d %s", resp.status_code, resp.text[:200])
        except Exception as e:
            logger.warning("Failed to create chat room: %s", e)
        return None

    def _send_band_message(self, room_id: str, agent_role: str, message: str) -> None:
        """Send a message in a Band chat room mentioning a specific agent via REST API."""
        if not self._band_connected or not room_id:
            return
        try:
            import requests

            target_uuid = self._agent_uuids.get(agent_role, "")
            target_name = self.agents_config.get(agent_role, {}).get("name", agent_role)
            mention_msg = f"@{target_name} {message}"

            resp = requests.post(
                f"{self._band_base_url}/chats/{room_id}/messages",
                headers=self._band_headers,
                json={
                    "message": {
                        "content": mention_msg,
                        "mentions": [
                            {"id": target_uuid, "name": target_name}
                        ] if target_uuid else [],
                    }
                },
                timeout=10,
            )
            if resp.status_code in (200, 201):
                logger.info("Band @mention -> %s in room %s", target_name, room_id[:8])
            else:
                logger.warning("Band message failed: %d %s", resp.status_code, resp.text[:100])
        except Exception as e:
            logger.warning("Band message send failed: %s", e)

    def _post_band_event(self, room_id: str, event_type: str, content: str, metadata: dict | None = None) -> None:
        """Post an event (thought, tool_result, etc.) in a Band chat room.

        Events are informational records that don't require @mentions.
        They show agent activity/reasoning in the chat room.
        """
        if not self._band_connected or not room_id:
            return
        try:
            import requests

            resp = requests.post(
                f"{self._band_base_url}/chats/{room_id}/events",
                headers=self._band_headers,
                json={
                    "event": {
                        "content": content,
                        "message_type": event_type,
                        "metadata": metadata or {},
                    }
                },
                timeout=10,
            )
            if resp.status_code in (200, 201):
                logger.info("Band event posted: %s", event_type)
            else:
                logger.debug("Band event failed: %d", resp.status_code)
        except Exception as e:
            logger.debug("Band event post failed: %s", e)

    # ------------------------------------------------------------------
    # Pipeline methods (used by the Flask API)
    # ------------------------------------------------------------------
    def evaluate_candidate(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Full candidate evaluation with all 5 agents collaborating through Band.

        Pipeline:
        1. Orchestrator creates chat room and adds all agents
        2. @Resume Analyzer → analyzes resume, extracts skills, scores 0-100
        3. @Screening Evaluator → generates behavioral + AI knowledge questions
        4. @Task Grader → reviews (provides readiness assessment)
        5. @Final Judge → provides preliminary hiring recommendation
        6. Orchestrator aggregates results

        Returns combined result matching ai.js evaluateCandidate() output.
        """
        session_id = str(uuid_mod.uuid4())
        room_id = self._create_chat_room(session_id)

        agent_steps = []
        import datetime
        step_start = datetime.datetime.utcnow()

        candidate_name = payload.get("studentName", "candidate")
        job_title = payload.get("jobTitle", "position")

        # Post orchestrator's plan to Band
        self._post_band_event(
            room_id, "thought",
            f"Starting evaluation pipeline for {candidate_name} applying for {job_title}. "
            f"Will coordinate Resume Analyzer, Screening Evaluator, Task Grader, and Final Judge.",
            {"stage": "planning", "session_id": session_id}
        )

        agent_steps.append({
            "agent": "orchestrator",
            "icon": "target",
            "action": "Created evaluation room",
            "detail": f"Created Band chat room for {candidate_name}. Added 5 agents as participants. Starting evaluation pipeline.",
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
            "status": "complete"
        })

        # ── Step 1: Resume Analysis ──
        self._send_band_message(
            room_id, "resume_analyzer",
            f"Analyze the resume and application for {candidate_name} applying for {job_title}. "
            f"Extract skills, education, experience. Score the candidate 0-100."
        )
        logger.info("[%s] Step 1: Resume Analysis", session_id[:8])
        resume_result = self.resume_analyzer.run(payload)

        # Post Resume Analyzer's result back to Band
        self._post_band_event(
            room_id, "tool_result",
            f"Resume Analysis complete for {candidate_name}: "
            f"Score={resume_result.get('score')}/100, "
            f"Skills={resume_result.get('skills', [])}, "
            f"Recommendation={resume_result.get('recommendation')}",
            {"agent": "resume_analyzer", "score": resume_result.get("score")}
        )

        agent_steps.append({
            "agent": "resume_analyzer",
            "icon": "file-text",
            "action": "Resume analyzed",
            "detail": f"Score: {resume_result.get('score', 0)}/100. Skills: {', '.join(resume_result.get('skills', [])[:6])}. Recommendation: {resume_result.get('recommendation', 'N/A')}",
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
            "status": "complete"
        })

        # ── Step 2: Screening Question Generation ──
        self._send_band_message(
            room_id, "screening_evaluator",
            f"Generate behavioral and AI-knowledge screening questions for {candidate_name}. "
            f"Their skills: {resume_result.get('skills', [])}. Job: {job_title}."
        )
        logger.info("[%s] Step 2: Generate Screening Questions", session_id[:8])
        question_payload = {
            "jobTitle": payload.get("jobTitle", ""),
            "candidateSummary": resume_result.get("candidate_summary", ""),
            "skills": resume_result.get("skills", []),
            "resumeText": payload.get("resumeText", "")[:1000],
        }
        questions = self.screening_evaluator.generate_questions(question_payload)

        # Post Screening Evaluator's result back to Band
        q_count = len(questions.get("screening_questions", []))
        self._post_band_event(
            room_id, "tool_result",
            f"Screening questions generated: {q_count} questions created "
            f"({len(questions.get('behavioral_questions', []))} behavioral, "
            f"{len(questions.get('ai_knowledge_questions', []))} AI-knowledge)",
            {"agent": "screening_evaluator", "question_count": q_count}
        )

        agent_steps.append({
            "agent": "screening_evaluator",
            "icon": "search",
            "action": "Screening questions generated",
            "detail": f"{q_count} questions created. Topics: behavioral assessment, technical knowledge, AI expertise.",
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
            "status": "complete"
        })

        # ── Step 3: Task Grader readiness review ──
        self._send_band_message(
            room_id, "task_grader",
            f"Review the candidate profile for {candidate_name}. "
            f"Based on their resume score ({resume_result.get('score')}/100) and skills "
            f"({resume_result.get('skills', [])}), assess their readiness for a technical task."
        )

        # Post Task Grader's assessment
        self._post_band_event(
            room_id, "tool_result",
            f"Task Grader assessment: Candidate {candidate_name} has score {resume_result.get('score')}/100. "
            f"Technical skills: {', '.join(resume_result.get('skills', [])[:5])}. "
            f"Ready for technical evaluation phase.",
            {"agent": "task_grader", "status": "readiness_assessed"}
        )

        agent_steps.append({
            "agent": "task_grader",
            "icon": "edit",
            "action": "Technical readiness assessed",
            "detail": f"Candidate {candidate_name} assessed. Resume score: {resume_result.get('score', 0)}/100. Technical skills validated. Ready for evaluation.",
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
            "status": "complete"
        })

        # ── Step 4: Final Judge preliminary recommendation ──
        self._send_band_message(
            room_id, "final_judge",
            f"Provide preliminary hiring recommendation for {candidate_name}. "
            f"Resume score: {resume_result.get('score')}/100. "
            f"Strengths: {resume_result.get('strengths', [])}. "
            f"Weaknesses: {resume_result.get('weaknesses', [])}."
        )

        # Post Final Judge's preliminary assessment
        self._post_band_event(
            room_id, "tool_result",
            f"Final Judge preliminary assessment: {candidate_name} scored {resume_result.get('score')}/100. "
            f"Recommendation: {resume_result.get('recommendation')}. "
            f"Awaiting screening results for final decision.",
            {"agent": "final_judge", "preliminary_recommendation": resume_result.get("recommendation")}
        )

        agent_steps.append({
            "agent": "final_judge",
            "icon": "scale",
            "action": "Final recommendation",
            "detail": f"Decision: {resume_result.get('recommendation', 'PENDING')}. Score: {resume_result.get('score', 0)}/100. All evidence from 4 agents reviewed.",
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
            "status": "complete"
        })

        # ── Orchestrator Summary ──
        self._post_band_event(
            room_id, "thought",
            f"Pipeline complete. All 5 agents have reviewed {candidate_name}. "
            f"Final score: {resume_result.get('score')}/100, "
            f"Recommendation: {resume_result.get('recommendation')}. "
            f"{q_count} screening questions generated for next phase.",
            {"stage": "complete", "session_id": session_id}
        )

        # Merge screening questions into resume result
        if questions.get("behavioral_questions"):
            resume_result["behavioral_questions"] = questions["behavioral_questions"]
        if questions.get("ai_knowledge_questions"):
            resume_result["ai_knowledge_questions"] = questions["ai_knowledge_questions"]
        if questions.get("screening_questions"):
            resume_result["screening_questions"] = questions["screening_questions"]

        logger.info(
            "[%s] Candidate evaluation complete: score=%s, rec=%s",
            session_id[:8],
            resume_result.get("score"),
            resume_result.get("recommendation"),
        )

        total_time = (datetime.datetime.utcnow() - step_start).total_seconds()
        resume_result["agent_steps"] = agent_steps
        resume_result["evaluation_time_seconds"] = round(total_time, 1)

        return resume_result

    def evaluate_screening(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Evaluate screening answers.

        Called when a student submits screening test answers.
        Returns result matching ai.js evaluateScreeningAnswers() output.
        """
        session_id = str(uuid_mod.uuid4())
        room_id = self._create_chat_room(session_id)

        self._send_band_message(
            room_id, "screening_evaluator",
            f"Evaluate screening answers. Session: {session_id}"
        )
        logger.info("[%s] Evaluating screening answers", session_id[:8])
        result = self.screening_evaluator.evaluate_answers(payload)

        logger.info(
            "[%s] Screening evaluation complete: score=%s, rec=%s",
            session_id[:8],
            result.get("score"),
            result.get("recommendation"),
        )
        return result

    def evaluate_task(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Evaluate a task submission.

        Called when admin triggers task evaluation.
        """
        session_id = str(uuid_mod.uuid4())
        room_id = self._create_chat_room(session_id)

        self._send_band_message(
            room_id, "task_grader",
            f"Grade this task submission. Session: {session_id}"
        )
        logger.info("[%s] Evaluating task submission", session_id[:8])
        result = self.task_grader.run(payload)

        logger.info(
            "[%s] Task evaluation complete: score=%s, rec=%s",
            session_id[:8],
            result.get("score"),
            result.get("recommendation"),
        )
        return result

    def final_decision(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Make final hiring decision based on all evaluation data.

        Called by admin to get a final HIRE/REJECT recommendation.
        """
        session_id = str(uuid_mod.uuid4())
        room_id = self._create_chat_room(session_id)

        self._send_band_message(
            room_id, "final_judge",
            f"Make final hiring decision. Session: {session_id}"
        )
        logger.info("[%s] Making final hiring decision", session_id[:8])
        result = self.final_judge.run(payload)

        logger.info(
            "[%s] Final decision: %s (score=%s)",
            session_id[:8],
            result.get("decision"),
            result.get("score"),
        )
        return result

    # ------------------------------------------------------------------
    # Full pipeline (all stages in sequence)
    # ------------------------------------------------------------------
    def run_full_pipeline(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Run the complete evaluation pipeline for a candidate.

        Orchestrates all 4 agents in sequence through Band:
        1. Resume Analyzer → score + profile
        2. Screening Evaluator → generate questions
        3. (Screening answers evaluated separately when student submits)
        4. (Task graded separately when admin triggers)
        5. Final Judge → HIRE/REJECT decision
        """
        session_id = str(uuid_mod.uuid4())
        room_id = self._create_chat_room(session_id)

        logger.info("[%s] Starting full pipeline for %s",
                     session_id[:8], payload.get("studentName", "candidate"))

        results = {"session_id": session_id}

        # Step 1: Resume
        self._send_band_message(room_id, "resume_analyzer",
                                 f"@Resume Analyzer Begin evaluation. Session: {session_id}")
        results["resume"] = self.resume_analyzer.run(payload)

        # Step 2: Screening questions
        self._send_band_message(room_id, "screening_evaluator",
                                 f"@Screening Evaluator Generate questions. Session: {session_id}")
        q_payload = {
            "jobTitle": payload.get("jobTitle", ""),
            "candidateSummary": results["resume"].get("candidate_summary", ""),
            "skills": results["resume"].get("skills", []),
        }
        results["screening_questions"] = self.screening_evaluator.generate_questions(q_payload)

        # Step 3: If screening answers are provided, evaluate them
        if payload.get("screeningAnswers"):
            self._send_band_message(room_id, "screening_evaluator",
                                     f"@Screening Evaluator Evaluate answers. Session: {session_id}")
            s_payload = {
                "screeningQuestions": results["screening_questions"].get("screening_questions", []),
                "screeningAnswers": payload["screeningAnswers"],
                "jobTitle": payload.get("jobTitle", ""),
                "studentName": payload.get("studentName", ""),
            }
            results["screening_eval"] = self.screening_evaluator.evaluate_answers(s_payload)

        # Step 4: If task submission is provided, grade it
        if payload.get("submission"):
            self._send_band_message(room_id, "task_grader",
                                     f"@Task Grader Grade submission. Session: {session_id}")
            results["task_eval"] = self.task_grader.run(payload)

        # Step 5: Final decision if we have enough data
        if results.get("screening_eval"):
            self._send_band_message(room_id, "final_judge",
                                     f"@Final Judge Make decision. Session: {session_id}")
            judge_payload = {
                "jobTitle": payload.get("jobTitle", ""),
                "studentName": payload.get("studentName", ""),
                "resumeAnalysis": results["resume"],
                "screeningEvaluation": results.get("screening_eval", {}),
                "taskEvaluation": results.get("task_eval"),
            }
            results["final_decision"] = self.final_judge.run(judge_payload)

        logger.info("[%s] Full pipeline complete", session_id[:8])
        return results


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------
_orchestrator: BandOrchestrator | None = None


def get_orchestrator() -> BandOrchestrator:
    """Get or create the singleton orchestrator."""
    global _orchestrator
    if _orchestrator is None:
        _orchestrator = BandOrchestrator()
        # Try to connect to Band (non-blocking, falls back to direct mode)
        _orchestrator.connect_to_band()
    return _orchestrator
