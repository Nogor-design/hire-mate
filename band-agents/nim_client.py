"""
NVIDIA NIM Client Wrapper
Shared client for all HireMate agents to call the NVIDIA NIM API
(OpenAI-compatible endpoint).
"""

import json
import logging
import os
import re
from typing import Any

from openai import OpenAI

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Defaults
# ---------------------------------------------------------------------------
DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1"
DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b"


class NIMClient:
    """Thin wrapper around the OpenAI SDK pointed at NVIDIA NIM."""

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        model: str | None = None,
    ):
        self.api_key = api_key or os.getenv("NVIDIA_API_KEY", "")
        self.base_url = base_url or os.getenv("NVIDIA_BASE_URL", DEFAULT_BASE_URL)
        self.model = model or os.getenv("NVIDIA_MODEL", DEFAULT_MODEL)

        if not self.api_key:
            logger.warning("NVIDIA_API_KEY is not set – NIM calls will fail")

        self._client = OpenAI(
            api_key=self.api_key,
            base_url=self.base_url,
            timeout=90.0,  # 90-second timeout for NIM calls
        )

    # ------------------------------------------------------------------
    # Core completion helper
    # ------------------------------------------------------------------
    def chat(
        self,
        system_prompt: str,
        user_message: str,
        temperature: float = 0.2,
        max_tokens: int = 4096,
    ) -> str:
        """Send a chat completion request and return the raw text response."""
        try:
            response = self._client.chat.completions.create(
                model=self.model,
                temperature=temperature,
                max_tokens=max_tokens,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_message},
                ],
            )
            content = response.choices[0].message.content or ""
            return content.strip()
        except Exception as e:
            logger.error("NIM API call failed: %s", e)
            raise

    # ------------------------------------------------------------------
    # JSON-specific helper
    # ------------------------------------------------------------------
    def chat_json(
        self,
        system_prompt: str,
        user_message: str,
        temperature: float = 0.2,
        max_tokens: int = 4096,
    ) -> dict[str, Any]:
        """Call NIM and parse the response as JSON.

        Strips markdown code fences if the model wraps its output.
        Returns parsed dict or raises ValueError on parse failure.
        """
        raw = self.chat(system_prompt, user_message, temperature, max_tokens)
        return self.parse_json_response(raw)

    # ------------------------------------------------------------------
    # Static helpers
    # ------------------------------------------------------------------
    @staticmethod
    def parse_json_response(raw: str) -> dict[str, Any]:
        """Best-effort extraction of JSON from an LLM response string."""
        # Strip markdown fences
        cleaned = re.sub(r"```(?:json)?\s*", "", raw).strip()
        cleaned = re.sub(r"```\s*$", "", cleaned).strip()

        # Try direct parse first
        try:
            return json.loads(cleaned)
        except json.JSONDecodeError:
            pass

        # Try to find a JSON object in the text
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if match:
            try:
                return json.loads(match.group())
            except json.JSONDecodeError:
                pass

        raise ValueError(f"Failed to parse JSON from NIM response: {raw[:200]}...")

    @staticmethod
    def clamp_score(value: Any, fallback: int = 50) -> int:
        """Convert any value to a clamped integer score 0-100."""
        try:
            n = float(value)
            if not (0 <= n <= 100):
                n = max(0, min(100, n))
            return round(n)
        except (TypeError, ValueError):
            return fallback


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------
_default_client: NIMClient | None = None


def get_nim_client() -> NIMClient:
    """Return a module-level singleton NIMClient."""
    global _default_client
    if _default_client is None:
        _default_client = NIMClient()
    return _default_client
