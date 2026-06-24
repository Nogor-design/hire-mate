"""Quick test to verify Band chat room creation and @mentions work."""
import requests
import json

BASE = "http://localhost:6000"

print("=== Quick Band Integration Test ===\n")

# Test health
r = requests.get(f"{BASE}/health")
print(f"Health: {r.status_code} OK\n")

# Trigger a small evaluation (this creates a Band chat room + sends @mentions)
payload = {
    "answers": {"q1": "I love AI"},
    "jobTitle": "ML Engineer",
    "studentName": "Band Test User",
    "resumeText": "Jane Smith. Skills: Python, PyTorch. Education: MS CS Stanford. Experience: 3 years at Google AI."
}

print("Sending evaluation (creates Band chat room + @mentions)...")
print("This takes 1-3 minutes for NIM API calls...\n")
r = requests.post(f"{BASE}/evaluate-candidate", json=payload, timeout=300)
print(f"Status: {r.status_code}")
result = r.json()
print(f"Score: {result.get('score')}")
print(f"Recommendation: {result.get('recommendation')}")
print(f"Candidate: {result.get('candidate_name')}")
print(f"\nCheck Band dashboard -> Chats to see the new chat room with agents!")
