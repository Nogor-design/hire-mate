#!/usr/bin/env python3
"""
HireMate Band Agents — Entry Point

Starts both:
1. The Band agent orchestrator (connects agents to Band platform)
2. The Flask HTTP API server (bridge for the Express.js backend)
"""

import logging
import os
import sys
import threading

# Ensure project root is importable
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dotenv import load_dotenv

load_dotenv()

# ---------------------------------------------------------------------------
# Logging setup
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("hiremate")


def start_band_orchestrator():
    """Initialize and connect the Band orchestrator (non-blocking)."""
    try:
        from orchestrator import get_orchestrator

        orchestrator = get_orchestrator()
        logger.info(
            "Band orchestrator ready (band_connected=%s)",
            orchestrator._band_connected,
        )
    except Exception as e:
        logger.error("Failed to start Band orchestrator: %s", e)
        logger.info("Flask API will still run – agents work in direct/local mode")


def start_flask_server():
    """Start the Flask HTTP API server."""
    from api_server import start_server

    host = os.getenv("FLASK_HOST", "0.0.0.0")
    port = int(os.getenv("PORT", os.getenv("FLASK_PORT", "6000")))
    debug = os.getenv("FLASK_DEBUG", "false").lower() == "true"

    logger.info("Starting Flask API on %s:%d (debug=%s)", host, port, debug)
    start_server(host=host, port=port, debug=debug)


def main():
    """Main entry point."""
    logger.info("=" * 60)
    logger.info("  HireMate Band Agent Service")
    logger.info("  NVIDIA NIM Model: %s", os.getenv("NVIDIA_MODEL", "nvidia/nemotron-3-ultra-550b-a55b"))
    logger.info("  Flask API Port: %s", os.getenv("FLASK_PORT", "6000"))
    logger.info("=" * 60)

    # Step 1: Initialize Band orchestrator in background thread
    band_thread = threading.Thread(
        target=start_band_orchestrator,
        name="band-orchestrator",
        daemon=True,
    )
    band_thread.start()

    # Step 2: Start Flask API server (blocks main thread)
    start_flask_server()


if __name__ == "__main__":
    main()
