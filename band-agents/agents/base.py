"""
Base Agent class for HireMate Band agents.
Provides shared NIM calling logic, error handling, and mock fallbacks.
"""

import json
import logging
import random
from abc import ABC, abstractmethod
from typing import Any

from nim_client import NIMClient, get_nim_client

logger = logging.getLogger(__name__)


class BaseAgent(ABC):
    """Abstract base for all HireMate evaluation agents."""

    # Subclasses must set these
    AGENT_NAME: str = "BaseAgent"
    SYSTEM_PROMPT: str = ""

    def __init__(self, nim_client: NIMClient | None = None):
        self.nim = nim_client or get_nim_client()
        self.logger = logging.getLogger(f"agent.{self.AGENT_NAME}")

    # ------------------------------------------------------------------
    # Template method pattern
    # ------------------------------------------------------------------
    def run(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Execute the agent's evaluation pipeline.

        1. Build user message from payload
        2. Call NIM for JSON response
        3. Normalize output
        4. Fall back to mock on any failure
        """
        try:
            user_message = self.build_user_message(payload)
            self.logger.info("Calling NIM for %s ...", self.AGENT_NAME)
            raw_result = self.nim.chat_json(
                system_prompt=self.SYSTEM_PROMPT,
                user_message=user_message,
                temperature=0.2,
            )
            self.logger.info("NIM response received for %s", self.AGENT_NAME)
            return self.normalize_output(raw_result, payload)
        except Exception as e:
            self.logger.warning(
                "%s NIM call failed (%s) – using mock fallback", self.AGENT_NAME, e
            )
            return self.mock_output(payload)

    # ------------------------------------------------------------------
    # Abstract methods that subclasses implement
    # ------------------------------------------------------------------
    @abstractmethod
    def build_user_message(self, payload: dict[str, Any]) -> str:
        """Construct the user message for the NIM prompt."""
        ...

    @abstractmethod
    def normalize_output(
        self, raw: dict[str, Any], payload: dict[str, Any]
    ) -> dict[str, Any]:
        """Transform raw NIM JSON into the expected response format."""
        ...

    @abstractmethod
    def mock_output(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Return a plausible mock result when NIM is unavailable."""
        ...

    # ------------------------------------------------------------------
    # Shared helpers
    # ------------------------------------------------------------------
    @staticmethod
    def clamp_score(value: Any, fallback: int = 50) -> int:
        """Clamp a score value to 0-100 integer."""
        try:
            n = float(value)
            return max(0, min(100, round(n)))
        except (TypeError, ValueError):
            return fallback

    @staticmethod
    def safe_list(value: Any) -> list[str]:
        """Ensure a value is a list of non-empty strings."""
        if isinstance(value, list):
            return [str(s) for s in value if s]
        return []

    @staticmethod
    def safe_str(value: Any, fallback: str = "") -> str:
        """Ensure a value is a stripped string."""
        return str(value or "").strip() or fallback

    @staticmethod
    def normalize_recommendation(value: Any, score: int) -> dict[str, str]:
        """Normalize yes/no recommendation, applying score threshold."""
        text = str(value or "").strip().lower()
        min_score = 72
        if text in ("yes", "select"):
            if score >= min_score:
                return {"hr": "Yes", "app": "SELECT"}
            return {"hr": "No", "app": "REJECT"}
        if text in ("no", "reject"):
            return {"hr": "No", "app": "REJECT"}
        # Ambiguous – use score
        if score >= 78:
            return {"hr": "Yes", "app": "SELECT"}
        return {"hr": "No", "app": "REJECT"}

    @staticmethod
    def random_score(low: int = 40, high: int = 85) -> int:
        """Generate a random score in range for mocks."""
        return random.randint(low, high)
