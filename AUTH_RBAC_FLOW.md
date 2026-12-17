# Authentication + RBAC Flow — AI Career Platform

> **Scope:** This document covers only the authentication and role-based access control (RBAC) flow.  
> **Stack:** FastAPI + Motor (async MongoDB) backend · React + Axios frontend  
> **Files referenced:** Real project files with exact paths and line numbers.

---

## Table of Contents

1. [Login Frontend Flow](#1-login-frontend-flow)
2. [React Components Involved](#2-react-components-involved)
3. [API Calls Made](#3-api-calls-made)
4. [Backend Routes Handling Login](#4-backend-routes-handling-login)
5. [JWT Token Generation](#5-jwt-token-generation)
6. [Token Validation](#6-token-validation)
7. [Protected Routes](#7-protected-routes)
8. [Role-Based Access Control](#8-role-based-access-control)
9. [Dashboard Separation by Role](#9-dashboard-separation-by-role)
10. [Logout Flow](#10-logout-flow)
11. [MongoDB Collections Involved](#11-mongodb-collections-involved)
12. [Error Handling Flow](#12-error-handling-flow)
13. [Security Protections Implemented](#13-security-protections-implemented)
14. [Why This Architecture Was Chosen](#14-why-this-architecture-was-chosen)
15. [System Design Concepts](#15-system-design-concepts)
16. [Scalability Considerations](#16-scalability-considerations)
17. [Common Interview Questions](#17-common-interview-questions)
18. [Weaknesses and Improvements](#18-weaknesses-and-improvements)

---

## 1. Login Frontend Flow

There are **two separate login pages** for two distinct user types:

- `frontend/src/pages/auth/LoginPage.jsx` — for candidates / employees
- `frontend/src/pages/auth/AdminLoginPage.jsx` — for administrators only

Both share the same form structure (email + password) but enforce different access rules after login.

### Candidate Login Flow

```
User fills email + password
  → form calls handleSubmit()
  → calls login(email, password) from AuthContext
  → on success, reads role from localStorage
  → if role === 'admin'  → navigate('/admin')
  → else                 → navigate('/dashboard')
```

### Admin Login Flow

The admin portal has an **extra role enforcement step** after login succeeds:

```
User fills email + password
  → handleSubmit()
  → calls login(email, password) from AuthContext
  → on success, reads stored user from localStorage
  → if role !== 'admin'
      → calls logout() immediately
      → shows error: "This portal is for administrators only."
  → if role === 'admin'
      → navigate('/admin')
```

This means even if a candidate discovers `/admin/login`, they are actively ejected after login and their session is immediately cleared.

---

## 2. React Components Involved

```
App.jsx
├── AuthProvider              (wraps the entire app)
│   ├── PublicRoute           (redirects authenticated users away from /login)
│   ├── CandidateRoute        (guards all candidate pages)
│   ├── AdminRoute            (guards all /admin/* pages)
│   ├── LoginPage             (candidate login form)
│   ├── AdminLoginPage        (admin login form — separate UI)
│   ├── Layout.jsx            (candidate shell: sidebar + topbar)
│   └── AdminLayout.jsx       (admin shell: dark navy sidebar + breadcrumbs)
```

### Route Guard Components (`App.jsx`)

| Component | Guard Logic |
|---|---|
| `PublicRoute` | If already logged in → redirect to `/admin` or `/dashboard` based on role |
| `CandidateRoute` | Must be authenticated AND `role !== 'admin'` |
| `AdminRoute` | Must be authenticated AND `role === 'admin'` |

All three guards call `useAuth()` which is sourced from `AuthContext.jsx`.

The `loading` flag is checked before any redirect decision:

```jsx
const CandidateRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <Spinner />;                          // wait for localStorage read
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role === "admin") return <Navigate to="/admin" replace />;
  return children;
};
```

Without `if (loading) return <Spinner />`, users would see a flash redirect to `/login` every time the page loads, before localStorage has been read.

---

## 3. API Calls Made

| Action | Method | Endpoint |
|---|---|---|
| Login | `POST` | `/api/auth/login` |
| Register (permanently disabled) | `POST` | `/api/auth/register` |
| Get current user profile | `GET` | `/api/auth/me` |
| Change password | `POST` | `/api/auth/change-password` |
| Logout | `POST` | `/api/auth/logout` |

### Global Token Injection

After login, `AuthContext.jsx` sets the token as a global axios default:

```javascript
axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
```

This means **every axios call in the entire project** automatically sends the token. No page has to manually pass the header.

---

## 4. Backend Routes Handling Login

**File:** `backend/app/routes/auth.py` — registered at prefix `/api/auth`

### Login Handler (line 102)

```python
@router.post("/login", response_model=TokenResponse)
async def login(request: LoginRequest):
    db = get_db()

    # Step 1: Find user by email
    user = await db["users"].find_one({"email": request.email})

    # Step 2: Verify password (bcrypt comparison)
    if not user or not verify_password(request.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    # Step 3: Check account is active
    if not user.get("is_active", True):
        raise HTTPException(status_code=403, detail="User account is disabled")

    # Step 4: Record the login timestamp
    await db["users"].update_one(
        {"_id": user["_id"]},
        {"$set": {"last_login": datetime.utcnow()}}
    )

    # Step 5: Generate and return JWT
    access_token = create_access_token(user_id, user["email"], role)
    return TokenResponse(access_token=access_token, ...)
```

### Self-Registration Block (line 91)

```python
@router.post("/register")
async def register(_: RegisterRequest):
    raise HTTPException(
        status_code=403,
        detail="Self-registration is disabled. Contact your administrator."
    )
```

Registration is permanently hard-blocked. Only admin-created accounts can log in. The 6 valid accounts in this system are pre-seeded by the administrator.

---

## 5. JWT Token Generation

**File:** `backend/app/core/security.py`

```python
JWT_SECRET           = os.getenv("JWT_SECRET_KEY")
JWT_ALGORITHM        = os.getenv("JWT_ALGORITHM", "HS256")
JWT_EXPIRATION_HOURS = int(os.getenv("JWT_EXPIRATION_HOURS", "24"))

# Hard startup check — server refuses to start with a weak/default secret
if not JWT_SECRET or JWT_SECRET == "your-secret-key":
    raise ValueError("JWT_SECRET_KEY must be set in environment.")

def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "user_id":    user_id,   # MongoDB _id as string
        "email":      email,
        "role":       role,      # "admin" | "candidate" | "recruiter" | "mentor"
        "token_type": "access",
        "exp": datetime.utcnow() + timedelta(hours=JWT_EXPIRATION_HOURS),  # expiry claim
        "iat": datetime.utcnow()   # issued-at (for audit trail)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
```

### JWT Payload Breakdown

| Claim | Value | Purpose |
|---|---|---|
| `user_id` | MongoDB `_id` as string | Used to look up the user on every request |
| `email` | User's email | Logging and display |
| `role` | `admin` / `candidate` / `recruiter` / `mentor` | Fast role checks |
| `token_type` | `"access"` | Distinguishes access from refresh tokens (if added later) |
| `exp` | `now + 24h` | Verified automatically by `jwt.decode` |
| `iat` | `now` | Audit / debugging |

### Security on Startup

The server **raises a hard `ValueError` and refuses to start** if:
- `JWT_SECRET_KEY` is not set in the environment, or
- It is still set to the placeholder value `"your-secret-key"`

This prevents running the server with an insecure or leaked secret by accident.

---

## 6. Token Validation

**File:** `backend/app/routes/auth.py` — `get_current_user` dependency (lines 29–67)

Every protected API route plugs in this dependency via FastAPI's `Depends()` system.

```python
async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)  # HTTPBearer
):
    token = credentials.credentials        # FastAPI strips "Bearer " prefix automatically

    payload = decode_access_token(token)   # from security.py

    # Check 1: Token is valid and not expired
    if not payload or "user_id" not in payload:
        raise HTTPException(401, "Invalid or expired token")

    # Check 2: User actually exists in the database
    user = await db["users"].find_one({"_id": ObjectId(payload["user_id"])})
    if not user:
        raise HTTPException(401, "User not found")

    # Check 3: Account has not been deactivated since token was issued
    if not user.get("is_active", True):
        raise HTTPException(403, "User account is disabled")

    return user  # returns full MongoDB document to the route handler
```

`decode_access_token` in `security.py`:

```python
def decode_access_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        return None    # token has passed its exp claim
    except jwt.InvalidTokenError:
        return None    # tampered, malformed, or wrong signature
```

### Key Design Decision: Live DB Lookup on Every Request

Even though the JWT already contains `user_id` and `role`, the backend still does a **MongoDB query on every request**. This is intentional:

- If an admin **deactivates a user**, that user's token immediately stops working — no waiting for expiry
- If a user is **deleted**, their token is rejected on the next request
- The `role` in the DB is authoritative — the DB is the single source of truth

The cost is one extra DB query per request. At scale this would be mitigated with Redis caching.

---

## 7. Protected Routes

### Backend Protection

FastAPI's `Depends()` system chains security checks automatically:

```python
# This route requires authentication — FastAPI calls get_current_user first
@router.get("/api/candidate/data")
async def get_data(current_user: dict = Depends(get_current_user)):
    # Only reaches here if the user is valid and active
    ...
```

If `get_current_user` raises an exception, the handler never runs.

### Frontend Protection

Three route guard components in `App.jsx`:

```jsx
// Candidate pages — must be logged in, must not be admin
<Route path="/dashboard" element={
  <CandidateRoute>
    <CandidateDashboard />
  </CandidateRoute>
} />

// Admin pages — must be logged in AND role === 'admin'
<Route path="/admin" element={
  <AdminRoute>
    <AdminDashboard />
  </AdminRoute>
} />

// Public pages — redirect away if already logged in
<Route path="/login" element={
  <PublicRoute>
    <LoginPage />
  </PublicRoute>
} />
```

> **Important:** Frontend route guards are a UX layer, not a security layer. The real security is the backend's `Depends(get_current_user)` and `Depends(require_admin)`. A user can bypass frontend guards by typing a URL directly, but every API call they make will be rejected with 401/403.

---

## 8. Role-Based Access Control

### Backend: `RoleChecker` Class (`auth.py` lines 70–86)

```python
class RoleChecker:
    def __init__(self, allowed_roles: list):
        self.allowed_roles = allowed_roles

    def __call__(self, user: dict = Depends(get_current_user)):
        if user.get("role") not in self.allowed_roles:
            raise HTTPException(
                status_code=403,
                detail=f"Role '{user.get('role')}' does not have enough permissions."
            )
        return user

# Pre-built role guards used throughout all route files:
require_admin     = RoleChecker(["admin"])
require_recruiter = RoleChecker(["admin", "recruiter"])
require_mentor    = RoleChecker(["admin", "mentor"])
require_candidate = RoleChecker(["admin", "candidate", "recruiter", "mentor"])
```

Usage in route files:

```python
# Only admins can call this
@router.get("/admin/users")
async def list_users(current_user = Depends(require_admin)):
    ...

# Candidates, recruiters, mentors, and admins can call this
@router.get("/candidate/dashboard")
async def candidate_dashboard(current_user = Depends(require_candidate)):
    ...
```

### Role Hierarchy

```
admin
  └── can do everything, including all candidate-level actions

candidate / recruiter / mentor
  └── can only access their designated routes
  └── cannot reach any /admin/* endpoint
```

Note: `require_candidate` includes `"admin"` in the allowed list, so admins can view candidate-level data without a second account.

### Frontend: Role-Based Navigation

```jsx
// AdminRoute — hard wall around all admin pages
const AdminRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;
  if (user?.role !== "admin") return <Navigate to="/dashboard" replace />;
  return children;
};

// CandidateRoute — admin users are pushed back to their dashboard
const CandidateRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role === "admin") return <Navigate to="/admin" replace />;
  return children;
};
```

---

## 9. Dashboard Separation by Role

### Routing Split (`App.jsx`)

```jsx
// Admin routes — each page renders AdminLayout internally
<Route path="/admin"           element={<AdminRoute><AdminDashboard /></AdminRoute>} />
<Route path="/admin/users"     element={<AdminRoute><UserManagement /></AdminRoute>} />
<Route path="/admin/users/:id" element={<AdminRoute><AdminUserProfile /></AdminRoute>} />
<Route path="/admin/bench"     element={<AdminRoute><BenchMonitor /></AdminRoute>} />

// Candidate routes — all wrapped in the shared Layout shell
<Route path="/dashboard"       element={<CandidateRoute><CandidateDashboard /></CandidateRoute>} />
<Route path="/resume/upload"   element={<CandidateRoute><Upload /></CandidateRoute>} />
<Route path="/interview"       element={<CandidateRoute><InterviewSetup /></CandidateRoute>} />
```

### Visual Shell Comparison

| | Candidate | Admin |
|---|---|---|
| Layout file | `Layout.jsx` (shared) | `AdminLayout.jsx` (internal to each page) |
| Sidebar colour | CSS design tokens — light/dark themes | Always dark navy `#0F172A`, theme-independent |
| Navigation items | Resume, Interview, Assessment, Exams, Progress | Dashboard, Analytics, Users, Bench, Exams, Benchmarks, Projects |
| Top bar | Page title + search + notifications + theme toggle | Breadcrumbs + "Admin Mode" badge + notifications + theme toggle |
| Avatar link | Links to `/profile` | Shows admin initials, logout button inline |

### Post-Login Redirect Logic

```javascript
// LoginPage.jsx — after successful login
navigate(storedUser?.role === 'admin' ? '/admin' : '/dashboard');

// AdminLoginPage.jsx — rejects non-admins even after API login succeeds
if (stored?.role !== 'admin') {
  await logout();
  setError('This portal is for administrators only.');
}
```

Cross-access is blocked in both directions:
- An **admin** visiting `/dashboard` is redirected to `/admin` by `CandidateRoute`
- A **candidate** visiting `/admin/users` is redirected to `/dashboard` by `AdminRoute`

---

## 10. Logout Flow

### Frontend (`AuthContext.jsx` lines 96–119)

```javascript
const logout = async () => {
  try {
    // Step 1: Notify the server (best-effort — failure does not block logout)
    await axios.post('/api/auth/logout', {}, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
  } catch (err) {
    console.error('Logout error:', err);   // logged but not surfaced to user
  } finally {
    // Step 2: Always clear local state regardless of server response
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    delete axios.defaults.headers.common['Authorization'];  // stop all future requests from sending token
    setToken(null);
    setUser(null);
    // All route guards now see isAuthenticated === false → redirect to /login
  }
};
```

The `finally` block guarantees logout happens even if the server call fails (e.g., network error, server down).

### Backend (`auth.py` line 195)

```python
@router.post("/logout")
async def logout(current_user: dict = Depends(get_current_user)):
    logger.info(f"User logged out: {current_user['email']}")
    return {"message": "Logged out successfully"}
```

The backend logout is **stateless** — it validates the token, logs the event, and returns. There is no server-side token blacklist. The real logout security depends on the frontend deleting the token.

> **Known trade-off:** If a token is compromised, the attacker can use it until the 24-hour expiry. Server-side revocation would require a Redis blacklist (see [Weaknesses](#18-weaknesses-and-improvements)).

---

## 11. MongoDB Collections Involved

**File:** `backend/app/core/database.py`

### Primary Auth Collections

| Collection | Auth Role |
|---|---|
| `users` | Primary store — email, bcrypt hash, role, is_active, last_login |
| `audit_logs` | Admin action log — admin_id, action, severity, timestamp |
| `notifications` | Per-user notifications — scoped by user_id, read status |

### `users` Collection — Indexes Created at Startup

```python
await users_collection.create_index("email", unique=True)           # login lookup — O(log n)
await users_collection.create_index("role")                          # role-based filtering
await users_collection.create_index("is_active")                     # active user queries
await users_collection.create_index([("role", 1), ("is_active", 1)]) # compound — admin user lists
await users_collection.create_index([("role", 1), ("status", 1)])    # bench monitoring
```

### Example User Document

```json
{
  "_id": "ObjectId(6657abc...)",
  "email": "maintainer@example.com",
  "password": "$2b$12$aBcDeFgH...",    // bcrypt hash — never stored as plaintext
  "full_name": "Sarayu Thota",
  "role": "candidate",
  "is_active": true,
  "is_verified": false,
  "created_at": "2024-01-01T10:00:00Z",
  "updated_at": "2024-01-01T10:00:00Z",
  "last_login": "2026-05-24T09:30:00Z"
}
```

---

## 12. Error Handling Flow

### Backend → HTTP Status → Frontend

| Scenario | Backend Response | Frontend Action |
|---|---|---|
| Wrong password | `401 "Invalid email or password"` | Red alert box in LoginPage |
| Account disabled | `403 "User account is disabled"` | Red alert box in LoginPage |
| Expired JWT | `decode_access_token` returns `None` → `401` | API call fails; user stays on page |
| Role too low | `403 "Role 'candidate' does not have enough permissions"` | Page-level API call fails |
| Self-registration attempt | `403 "Self-registration is disabled"` | Error shown in form |
| Missing / malformed token | HTTPBearer raises `403 "Not authenticated"` | API call fails |
| Deleted user token | `401 "User not found"` | API call fails |

### Frontend Error Pattern (`AuthContext.jsx`)

```javascript
try {
  const response = await axios.post('/api/auth/login', { email, password });
  // ... handle success
} catch (err) {
  const message = err.response?.data?.detail || 'Login failed';
  setError(message);
  return { success: false, error: message };
}
```

The `?.detail` path matches the FastAPI `HTTPException(detail="...")` format exactly.

### Admin Portal Extra Rejection Layer (`AdminLoginPage.jsx`)

```javascript
if (result.success) {
  const stored = JSON.parse(localStorage.getItem('user'));
  if (stored?.role !== 'admin') {
    await logout();   // eject from auth state immediately
    setError('This portal is for administrators only. Please use the employee login.');
    return;
  }
  navigate('/admin');
}
```

This is a second defensive layer on top of the API. A non-admin who successfully authenticates is immediately ejected.

---

## 13. Security Protections Implemented

| Protection | File | Implementation |
|---|---|---|
| Password hashing with bcrypt | `security.py` | `bcrypt.gensalt()` + `bcrypt.hashpw()` — unique salt per password |
| JWT tamper detection | `security.py` | `jwt.InvalidTokenError` catches modified signatures |
| JWT expiry enforcement | `security.py` | `jwt.ExpiredSignatureError` — `exp` claim verified on decode |
| Hard startup check for weak JWT secret | `security.py` line 14 | `raise ValueError(...)` prevents running with default/empty secret |
| Live DB lookup on every request | `auth.py` `get_current_user` | Catches deactivated accounts even with a valid token |
| Account suspension enforcement | `auth.py` line 61 | `is_active` checked on every authenticated request |
| Self-registration permanently blocked | `auth.py` `/register` | Returns `403` unconditionally — no conditions, no bypass |
| Role verification at the backend | `auth.py` `RoleChecker` | Every admin route independently verifies role server-side |
| CORS lockdown | `main.py` | Whitelist of only local dev origins; no wildcard `*` |
| Rate limiting (sliding window) | `middleware.py` | Per-client; admins exempt; recruiters get higher limit |
| Last login tracking | `auth.py` login route | `last_login` updated in MongoDB on every successful login |
| Admin portal role enforcement | `AdminLoginPage.jsx` | Logs out non-admin users who log in through admin portal |
| Token cleared on logout | `AuthContext.jsx` `finally` block | Removes from localStorage AND clears axios default header |
| Token not stored in cookies | `AuthContext.jsx` | Stored in localStorage — no CSRF risk (but see XSS note below) |

---

## 14. Why This Architecture Was Chosen

### Stateless JWT Over Server Sessions

The backend is a FastAPI REST API designed to be horizontally scalable. Sessions would require every server instance to share a session store (e.g., Redis). JWTs are self-contained — any instance can verify a token using only the shared secret. This removes a critical stateful dependency.

### Single Token Type (No Refresh Tokens)

This is a deliberate simplicity trade-off for an internal enterprise platform. Users log in once per day. The 24-hour expiry is long enough to not be disruptive, and the user base is small and controlled (6 pre-seeded accounts). Refresh token rotation adds significant implementation complexity for marginal benefit at this scale.

### Role Stored in JWT + Re-Verified from DB

The JWT payload contains `role` for fast decision-making without a DB hit. However, `get_current_user` still performs a live MongoDB lookup on every request. This combination provides both speed (no extra DB call to get the role) and correctness (deactivated accounts are caught immediately rather than waiting for token expiry).

### Two Separate Login UIs

Separating `/login` and `/admin/login` creates a clear visual and logical boundary. It prevents accidental cross-role login confusion and provides an additional frontend enforcement layer. Unauthorized access attempts at the admin portal are logged.

### React Context for Auth State

`AuthContext` provides a single source of truth for `user`, `token`, and `isAuthenticated`. All components consume it via `useAuth()` — no component reads directly from localStorage. This makes testing easier and prevents state fragmentation.

---

## 15. System Design Concepts

### Authentication vs Authorization

| | Definition | Where it happens |
|---|---|---|
| **Authentication** | "Who are you?" — verify identity | JWT signature + DB lookup in `get_current_user` |
| **Authorization** | "What can you do?" — verify permissions | `RoleChecker` + frontend route guards |

### Bearer Token Pattern

The client stores the token and sends it with every request. The server is completely stateless about sessions — no server memory of who is logged in. Identity is reconstructed from the token on every request.

### FastAPI Dependency Injection

```python
# Chains: HTTPBearer → decode token → lookup DB → check is_active → check role
require_admin = RoleChecker(["admin"])   # this IS Depends(get_current_user) + role check

@router.get("/admin/data")
async def data(user = Depends(require_admin)):
    ...
```

Each layer is independently testable. Adding a new role is one line: `require_hr = RoleChecker(["admin", "hr"])`.

### RBAC vs ACL

| | RBAC (this project) | ACL |
|---|---|---|
| Permissions assigned to | Roles | Individual users per resource |
| Granularity | Coarse (role-level) | Fine (per user, per resource) |
| Complexity | Simple | Complex |
| Best for | Enterprise SaaS with defined job roles | Fine-grained multi-tenant systems |

### React Context Pattern

`AuthContext` acts as a Flux-style store for auth state. Components subscribe via `useAuth()`. State updates (login, logout) trigger re-renders across all subscribed components, including route guards.

---

## 16. Scalability Considerations

### What Scales Well

- **Stateless JWTs** — Any number of backend instances can validate tokens independently without shared state
- **MongoDB email index** — Login lookup is O(log n) regardless of user count
- **Global axios header** — Token injection is centralized; no per-component auth boilerplate
- **Role in JWT** — Roles can be checked without a DB call if the live-verification requirement is relaxed

### What Breaks at Scale

| Issue | Current Implementation | Production Fix |
|---|---|---|
| In-memory rate limiter | `Dict` per process — bypassed with multiple workers | Replace with Redis sliding window (`redis-py`) |
| DB lookup per request | One MongoDB query per API call | Cache user in Redis with 30–60s TTL; invalidate on deactivation |
| No token revocation | Compromised tokens valid until 24h expiry | Redis token blacklist + short (15min) access token + refresh token rotation |
| No distributed session awareness | No way to force all sessions for a user to end | Session registry in Redis, keyed by user_id |

---

## 17. Common Interview Questions

### Q: Why use JWT instead of sessions?

Sessions require a shared store (Redis, DB) that every server instance must read from — a stateful dependency that complicates horizontal scaling. JWTs are self-contained; any server instance can verify them with just the shared secret. The trade-off is that JWTs cannot be revoked server-side without additional infrastructure.

### Q: What's in the JWT payload and why?

`user_id`, `email`, `role`, `token_type`, `exp`, `iat`. The `user_id` enables a DB lookup for fresh user data. `role` enables quick permission checks. `exp` sets the session lifetime. `iat` provides an audit timestamp.

### Q: Why does `get_current_user` do a DB lookup if the role is already in the token?

To catch account deactivation in real time. If an admin disables a user's account, the JWT remains cryptographically valid until expiry. The DB lookup reveals `is_active: false` on the very next request and rejects the user — no waiting for the token to expire.

### Q: How does RBAC differ from ACL, and why is RBAC used here?

ACL assigns permissions per-user per-resource (very granular). RBAC assigns permissions to roles; users inherit permissions from their role. RBAC is simpler to manage for an enterprise SaaS where users have defined job roles (admin, candidate, recruiter). ACL would be appropriate for multi-tenant systems where each user needs fine-grained per-resource control.

### Q: What is FastAPI's `Depends()` and why use it for auth?

`Depends()` is FastAPI's dependency injection system. It chains function calls before a route handler executes. `require_admin = RoleChecker(["admin"])` is shorthand for "run `get_current_user` first, then check the role." If any dependency raises an exception, the handler never runs. This keeps auth logic centralized and composable.

### Q: How do you protect routes on the frontend, and is that sufficient?

Route guard components (`CandidateRoute`, `AdminRoute`) read auth state from `AuthContext` and return `<Navigate>` if access is denied. This is a UX layer — it prevents rendering unauthorized pages. It is **not** sufficient as a security control. A user can bypass frontend guards by typing a URL directly. Real security is the backend's `Depends(require_admin)` which independently verifies every API call.

### Q: What happens if someone edits their role in localStorage?

The frontend reads `user.role` from localStorage for routing decisions. If tampered, the frontend might redirect them to `/admin`. But every API call they make hits the backend's `RoleChecker`, which verifies the role from the **JWT payload** (cryptographically signed — cannot be tampered) and from the **live DB lookup**. Every admin-level API call returns 403.

### Q: How is bcrypt better than MD5 or SHA-256 for passwords?

MD5 and SHA-256 are fast hashing algorithms — an attacker can compute billions of hashes per second on modern hardware (rainbow table / brute force attacks). bcrypt is intentionally slow (configurable work factor) and includes a salt automatically. Even with a GPU, attacking a bcrypt hash is orders of magnitude slower. This project uses `bcrypt.gensalt()` which auto-generates a unique salt per password.

### Q: What is the "loading" state in AuthContext and why is it needed?

`AuthContext` reads the stored token from `localStorage` in a `useEffect` — which runs after the first render. On that first render, `isAuthenticated` is `false` even if a valid token exists. Without a `loading` flag, route guards would see `isAuthenticated === false` and immediately redirect to `/login`, causing a flash. The `loading` flag delays the redirect decision until localStorage has been read.

---

## 18. Weaknesses and Improvements

| Weakness | Impact | Recommended Fix |
|---|---|---|
| No refresh tokens | Users must re-login after 24h; no silent session renewal | Implement refresh token (7-day TTL) + short-lived access token (15min) with rotation |
| No server-side token revocation | Compromised token remains valid until expiry | Redis token blacklist; check on every `decode_access_token` call |
| In-memory rate limiter | Per-process; bypassed entirely with multiple workers | Replace `Dict` with Redis using `INCR` + `EXPIRE` commands |
| DB lookup on every request | Performance bottleneck under high load | Cache user document in Redis (30–60s TTL); invalidate on `is_active` change |
| Token in localStorage | Vulnerable to XSS — any injected script can read it | Store in `httpOnly` cookie (XSS-proof) + implement CSRF token if using cookies |
| No login attempt logging | Cannot detect brute force from audit logs | Log failed attempts to `audit_logs` with email + IP + timestamp |
| No multi-factor authentication | Account takeover with credentials alone | Add TOTP (Google Authenticator) for admin accounts at minimum |
| bcrypt work factor not configurable per env | Same cost in dev (slow) and prod | Read work factor from env var; lower in test, higher in prod |
| CORS allows all localhost ports | Too permissive for staging/production environments | Use strict per-environment origin list via env var |
| Role string stored as plain text in MongoDB | No enumeration safety | Use a Python `Enum` and validate at the Pydantic model layer (partially done in `auth_schemas.py`) |

---

*Document generated from the actual source files of the AI Career Platform project.*  
*Real file paths, real function names, real line numbers — not synthetic examples.*
