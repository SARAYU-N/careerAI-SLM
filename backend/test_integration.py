import json
import urllib.request
import urllib.error

BASE_URL = "http://127.0.0.1:8000"

def print_section(title):
    print("\n" + "="*50)
    print(f" {title} ")
    print("="*50)

def make_request(url, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
        
    req_data = json.dumps(data).encode("utf-8") if data else None
    req = urllib.request.Request(url, data=req_data, headers=headers, method=method)
    
    try:
        with urllib.request.urlopen(req) as response:
            res_body = response.read().decode("utf-8")
            return response.status, json.loads(res_body)
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8")
        try:
            return e.code, json.loads(err_body)
        except:
            return e.code, err_body
    except Exception as e:
        return 0, str(e)

def main():
    print("[RUN] Running Combined End-to-End Integration Verification...")
    
    # 1. Check Health Endpoint
    print_section("1. Testing Backend Health Endpoint")
    status, body = make_request(f"{BASE_URL}/health")
    print(f"HTTP Status: {status}")
    print(json.dumps(body, indent=2))
    
    if status != 200:
        print("[FAIL] Backend health check failed. Exiting.")
        return

    # 2. Authenticate against MongoDB (Login)
    print_section("2. Authenticating User (Querying MongoDB)")
    login_credentials = {
        "email": "Thota.maintainer@example.com",
        "password": "password123"
    }
    status, body = make_request(f"{BASE_URL}/api/auth/login", method="POST", data=login_credentials)
    print(f"HTTP Status: {status}")
    print(json.dumps(body, indent=2))
    
    if status != 200:
        print("[FAIL] Login failed. Exiting.")
        return
        
    token = body.get("access_token")
    user_id = body.get("user_id")
    print(f"[OK] Successfully logged in! Token extracted: {token[:20]}...")

    # 3. Query Authenticated Notifications Endpoint
    print_section("3. Fetching User Notifications (Authenticated)")
    status, body = make_request(f"{BASE_URL}/api/notifications", token=token)
    print(f"HTTP Status: {status}")
    print(json.dumps(body, indent=2))

    # 4. Query Assessment Learner Profile Endpoint
    print_section("4. Fetching Learner Profile (MongoDB + SQLite)")
    status, body = make_request(f"{BASE_URL}/api/assessment/learner/profile/{user_id}", token=token)
    print(f"HTTP Status: {status}")
    print(json.dumps(body, indent=2))

    print_section("[SUCCESS] Combined System Integration Test Completed!")

if __name__ == "__main__":
    main()
