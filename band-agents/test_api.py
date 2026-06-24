"""Quick test of the HireMate Band Agent API."""
import requests
import json
import sys

BASE_URL = "http://localhost:6000"

def test_health():
    print("=== Testing Health ===")
    r = requests.get(f"{BASE_URL}/health")
    print(f"Status: {r.status_code}")
    print(json.dumps(r.json(), indent=2))
    return r.status_code == 200

def test_evaluate_candidate():
    print("\n=== Testing Candidate Evaluation ===")
    payload = {
        "answers": {"q1": "I am passionate about AI and machine learning"},
        "jobTitle": "AI Engineer",
        "jobDescription": "Build and deploy ML models for production",
        "studentName": "Test Candidate",
        "resumeText": "John Doe - AI Engineer. Skills: Python, TensorFlow, PyTorch, scikit-learn. Education: BS Computer Science from MIT. Experience: 2 years as ML engineer at a startup. Built recommendation systems serving 1M users.",
    }
    print("Sending evaluation request...")
    r = requests.post(f"{BASE_URL}/evaluate-candidate", json=payload, timeout=300)
    print(f"Status: {r.status_code}")
    result = r.json()
    print(json.dumps(result, indent=2, default=str))
    return r.status_code == 200

if __name__ == "__main__":
    print("HireMate Band Agent API Test")
    print("=" * 50)
    
    if not test_health():
        print("Health check failed!")
        sys.exit(1)
    
    test_evaluate_candidate()
    print("\n=== Done ===")
