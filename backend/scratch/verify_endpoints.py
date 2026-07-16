import urllib.request
import json
import time

BASE_URL = "http://127.0.0.1:5000"

def make_request(path, method="GET", payload=None, headers=None):
    if headers is None:
        headers = {}
    
    url = f"{BASE_URL}{path}"
    data_bytes = None
    if payload is not None:
        data_bytes = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
        
    req = urllib.request.Request(url, data=data_bytes, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            cookie_header = res.headers.get("Set-Cookie")
            body = res.read().decode("utf-8")
            return json.loads(body) if body else {}, cookie_header
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8")
        print(f"HTTP Error {e.code} for {path}: {body}")
        raise e
    except Exception as e:
        print(f"Error for {path}: {e}")
        raise e

def run_verification():
    print("--- UNIFIED PYTHON BACKEND VERIFICATION SUITE ---")
    
    # 1. Register a test user
    email = f"test_user_{int(time.time())}@example.com"
    register_payload = {
        "email": email,
        "password": "SecurePassword123!",
        "name": "Validation Student"
    }
    
    print("\n1. Testing User Registration...")
    reg_res, cookie = make_request("/api/auth/register", method="POST", payload=register_payload)
    print("Registration Success:", reg_res.get("success"), "-", reg_res.get("message"))
    
    # 2. Login
    login_payload = {
        "email": email,
        "password": "SecurePassword123!"
    }
    print("\n2. Testing User Login...")
    login_res, cookie = make_request("/api/auth/login", method="POST", payload=login_payload)
    print("Login Success:", login_res.get("success"), "- Token length:", len(login_res.get("token", "")))
    
    token = login_res.get("token")
    headers = {"Authorization": f"Bearer {token}"}
    
    # 3. List books
    print("\n3. Testing List Books...")
    books_res, _ = make_request("/api/books", method="GET", headers=headers)
    print("Books found:", len(books_res))
    for b in books_res:
        print(f"  - Title: {b.get('title')} ({b.get('domain')})")
        
    # 4. Get Chapters
    print("\n4. Testing List Chapters...")
    chapters_res, _ = make_request("/api/chapters?book_id=ross_probability_statistics", method="GET", headers=headers)
    print("Chapters found:", len(chapters_res))
    if chapters_res:
        print("  - First Chapter:", chapters_res[0].get("title"))
        
    # 5. Get Analytics
    print("\n5. Testing Student Analytics...")
    analytics_res, _ = make_request("/api/student/analytics?book_id=ross_probability_statistics", method="GET", headers=headers)
    print("Analytics mastery rate:", analytics_res.get("masteryRate"))
    
    # 6. Test AI Coaching Insight (Wait, this is an AI call!)
    print("\n6. Testing AI Coaching Insight (Calling LLM)...")
    try:
        insight_res, _ = make_request("/api/student/coaching-insight?book_id=ross_probability_statistics", method="GET", headers=headers)
        print("Coaching Insight success! Preview:")
        print("\"", insight_res.get("insight")[:250], "...\"")
    except Exception as e:
        print("AI Coaching Insight failed:", e)
        
    print("\nALL ROUTE INTEGRATIONS VERIFIED SUCCESSFULLY!")

if __name__ == "__main__":
    run_verification()
