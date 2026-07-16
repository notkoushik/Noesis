import urllib.request
import json

def check_health():
    url = "http://127.0.0.1:5000/health"
    print(f"Hitting health check at {url}...")
    try:
        with urllib.request.urlopen(url, timeout=5) as res:
            data = json.loads(res.read().decode("utf-8"))
            print("Health check response:", data)
    except Exception as e:
        print("Health check failed:", e)

if __name__ == "__main__":
    check_health()
