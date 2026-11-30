import subprocess
import time
import sys
import urllib.request
import json

def test_endpoints():
    print("Starting uvicorn server on 127.0.0.1:8000...")
    proc = subprocess.Popen(
        [r"backend\.venv\Scripts\python.exe", "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=r"backend",
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    
    try:
        # Wait for server to become responsive
        time.sleep(2.5)
        
        # 1. Test /api/health
        t0 = time.time()
        with urllib.request.urlopen("http://127.0.0.1:8000/api/health", timeout=5) as resp:
            health_data = json.loads(resp.read().decode())
            dur_ms = (time.time() - t0) * 1000
            print(f"[PASS] /api/health returned {resp.status} in {dur_ms:.1f}ms: {health_data}")
        
        # 2. Test fan1 command
        t0 = time.time()
        req = urllib.request.Request(
            "http://127.0.0.1:8000/api/devices/fan1/command",
            data=json.dumps({"state": True, "duration_minutes": 30}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            dur_ms = (time.time() - t0) * 1000
            print(f"[PASS] /api/devices/fan1/command ON returned {resp.status} in {dur_ms:.1f}ms: status={data.get('status')}, confirmed={data.get('confirmed')}")

        # 3. Test light2 command
        t0 = time.time()
        req = urllib.request.Request(
            "http://127.0.0.1:8000/api/devices/light2/command",
            data=json.dumps({"state": True, "duration_minutes": 30}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            dur_ms = (time.time() - t0) * 1000
            print(f"[PASS] /api/devices/light2/command ON returned {resp.status} in {dur_ms:.1f}ms: status={data.get('status')}, confirmed={data.get('confirmed')}")

        # 4. Test fan1 command OFF
        t0 = time.time()
        req = urllib.request.Request(
            "http://127.0.0.1:8000/api/devices/fan1/command",
            data=json.dumps({"state": False, "duration_minutes": 30}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            dur_ms = (time.time() - t0) * 1000
            print(f"[PASS] /api/devices/fan1/command OFF returned {resp.status} in {dur_ms:.1f}ms: status={data.get('status')}, confirmed={data.get('confirmed')}")

        # 5. Test light2 command OFF
        t0 = time.time()
        req = urllib.request.Request(
            "http://127.0.0.1:8000/api/devices/light2/command",
            data=json.dumps({"state": False, "duration_minutes": 30}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            dur_ms = (time.time() - t0) * 1000
            print(f"[PASS] /api/devices/light2/command OFF returned {resp.status} in {dur_ms:.1f}ms: status={data.get('status')}, confirmed={data.get('confirmed')}")

    finally:
        proc.terminate()
        proc.wait(timeout=5)
        print("Uvicorn server cleanly terminated.")

if __name__ == "__main__":
    test_endpoints()

