# CompanyXYZ — Academy LMS | Complete Demo Presentation Guide

> **Tool Name:** CompanyXYZ - Academy LMS
> **Purpose:** This document is your complete preparation kit — script, flow, questions, answers, and strategy for presenting the platform to leadership.
> **Golden Rule:** Everything is working. Do NOT change any code.

---

## TABLE OF CONTENTS

1. [How to Present — Flow & Order](#1-how-to-present--flow--order)
2. [Presentation Script (Flexible for Any Time)](#2-presentation-script)
3. [Platform Overview & Structure](#3-platform-overview--structure)
4. [Tech Stack — Why Each Choice](#4-tech-stack--why-each-choice)
5. [Features — How Each Is Implemented](#5-features--how-each-is-implemented)
6. [Cost Breakdown](#6-cost-breakdown)
7. [How It Helps the Academy](#7-how-it-helps-the-academy)
8. [Benefits When It Comes Into Use](#8-benefits-when-it-comes-into-use)
9. [Future Scope](#9-future-scope)
10. [QUESTIONS — Technical](#10-questions--technical)
11. [QUESTIONS — Non-Technical](#11-questions--non-technical)
12. [QUESTIONS — "What If" Scenarios](#12-questions--what-if-scenarios)
13. [QUESTIONS — "Why This?" Justification](#13-questions--why-this-justification)
14. [QUESTIONS — Simple but Tricky](#14-questions--simple-but-tricky)
15. [QUESTIONS — React-Specific](#15-questions--react-specific)
16. [QUESTIONS — FastAPI / Backend-Specific](#16-questions--fastapi--backend-specific)
17. [QUESTIONS — Frontend-Backend Communication](#17-questions--frontend-backend-communication)
18. [Things You Might Forget to Mention](#18-things-you-might-forget-to-mention)

---

## 1. HOW TO PRESENT — FLOW & ORDER

### Recommended Order: Admin → Employee → Manager → AI Agent

**Why this order?**
- Admin creates everything (users, sessions, exams, certifications) — show the foundation first.
- Employee consumes what admin created — shows the actual usage and value.
- Manager monitors and oversees — shows the reporting and analytics layer.
- AI Agent is the wow factor — end on a high note.

### Flexible Structure (Adapt to Any Time Limit)

**If you get 5 minutes:**
1. Admin: Create a session → Start attendance (1 min)
2. Employee: Mark attendance with code → View dashboard (1 min)
3. Resume upload + analysis (1 min)
4. Mock interview — show 1-2 questions (1 min)
5. AI Agent — ask one question (1 min)

**If you get 15 minutes:**
1. Admin Login → Dashboard overview (2 min)
2. User Management — create an employee (1 min)
3. Academy — create session, start code-based attendance (2 min)
4. Certifications — create a certification request (1 min)
5. Switch to Employee — mark attendance, view sessions (2 min)
6. Resume upload + AI analysis + skill gaps (2 min)
7. Mock Interview — 2-3 questions with live AI (2 min)
8. Manager Dashboard — team view, readiness scores (1 min)
9. AI Agent — "Show me my team's average score" (2 min)

**If you get 30+ minutes:**
- Cover everything above + Exam creation, Skill search, Department management, Project readiness, Learning assignments, Progress dashboard, Simulation engine, JD benchmark, Attendance directory, and deeper Q&A.

### Opening Line (Use This Exact Line)

> "This is **CompanyXYZ - Academy LMS**, an AI-powered Learning Management System we built to automate how the academy tracks training, evaluates interns and employees, and measures their readiness — all in one platform. Let me walk you through it."

---

## 2. PRESENTATION SCRIPT

### Act 1: Admin Panel (Foundation)

**[Login as Admin]**

> "I'll start with the admin view because this is where everything is configured."

**[Show Admin Dashboard]**

> "This is the admin dashboard. It shows the overall health of the academy — total users, total sessions conducted, average readiness scores, and recent activity. All these numbers are computed in real-time from the database."

**[User Management]**

> "Here, the admin creates and manages all user accounts. We deliberately disabled self-registration — only admins can create accounts to prevent unauthorized access. Each user gets a role — employee, manager, or admin — and the system enforces what each role can see and do."

**[Academy Sessions — THE KEY FEATURE]**

> "This is the Academy Sessions feature — one of the core additions. The admin creates a training session with details like title, type (physical or online), department, date, time, and duration. Once created, the admin can start a code-based attendance system."

> "When attendance starts, the system generates a **6-character rotating code** that changes every 60 seconds. Employees must enter this live code to mark their attendance. This prevents proxy attendance — you can't share the code because it expires before someone else can use it."

> "For online sessions conducted on Microsoft Teams, the admin can also upload the Teams attendance Excel export, and the system automatically matches the names with registered users."

**[Attendance Directory]**

> "This is the Attendance Directory — a consolidated view of all attendance records across all sessions. Admin can filter by date, department, session, and see who attended what."

**[Certifications]**

> "Certifications module lets the admin create certification requests — for example, 'Complete AWS Cloud Practitioner by July 15.' These are targeted to specific departments. Employees see the request, upload their certificate, and admin verifies it. Everything is tracked with deadlines."

**[Exams]**

> "Admin can create exams from uploaded documents — PDF, DOCX, or PPTX. The AI generates questions from the content. These can be assigned to specific employees or departments with deadlines."

---

### Act 2: Employee View (The User Experience)

**[Login as Employee]**

> "Now let me switch to the employee view to show what they experience."

**[Employee Dashboard]**

> "This is the employee's personal dashboard — it shows their readiness score, upcoming sessions, pending exams, and recent activity."

**[Sessions — Mark Attendance]**

> "Here the employee sees active sessions. They enter the 6-character code displayed in the classroom or shared screen, and their attendance is marked with a timestamp. If the code is wrong or expired, it gets rejected."

**[Resume Upload + AI Analysis]**

> "The employee uploads their resume, and within seconds, our AI analyzes it. The system extracts skills, matches them against a taxonomy, and scores the resume. It identifies skill gaps categorized as Critical, Moderate, or Optional, and generates a personalized learning roadmap — all using local AI models, so the resume data never leaves our server."

**[Mock Interview]**

> "This is our AI-powered mock interview. It follows a 6-stage adaptive flow — Introduction, Resume Discussion, Technical, Scenario, Behavioral, and Wrap-up. The AI generates questions locally using Gemma model, evaluates answers using Gemini cloud, and adjusts difficulty based on the candidate's responses. Each answer gets scored on 4 dimensions — Correctness, Completeness, Depth, and Clarity."

**[Progress & Certifications]**

> "Employees can track their learning progress, view their certification status, and see their readiness score evolve over time."

---

### Act 3: Manager View (Oversight)

**[Login as Manager]**

> "Managers see only their direct reports' data — not other teams. This is enforced by our role-based access control."

**[Manager Dashboard]**

> "The manager dashboard shows team readiness distribution, skill heatmaps, alerts for at-risk members, and performance insights. Managers can drill down into any team member's profile."

**[AI Assistant]**

> "Managers have access to an AI assistant that can answer questions like 'Who on my team has the lowest readiness score?' or 'Show me the skill gaps in my team.' It uses live data through tool calls — it never makes up information."

---

### Act 4: AI Agent (The Wow Factor)

> "The AI Agent is our most advanced feature. It's an HR Copilot built on a ReAct architecture — Think, Act, Observe. It has 18 tools to query live data. Admin gets full access, managers see only their team, employees see only their own data. It streams responses in real-time and requires confirmation for any destructive action like creating or deleting users."

---

### Closing Line

> "That's **CompanyXYZ - Academy LMS** — it automates training management, provides AI-driven evaluation, ensures accountability with code-based attendance, and gives leadership real-time visibility into workforce readiness. The entire system runs with 80% local AI, keeping costs low and data private."

---

## 3. PLATFORM OVERVIEW & STRUCTURE

### System Architecture

```
┌────────────────────────────────────────────────────────────┐
│                  FRONTEND (React 18 + Vite)                │
│   Admin Dashboard │ Employee Portal │ Manager Dashboard    │
│                    Axios + JWT Token                       │
└──────────────────────────┬─────────────────────────────────┘
                           │ REST API (JSON)
┌──────────────────────────▼─────────────────────────────────┐
│                 BACKEND (FastAPI + Uvicorn)                 │
│  18 Route Modules │ 20+ Services │ AI Gateway │ Agent      │
│                                                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ Auth + RBAC  │  │   Business   │  │   AI Gateway     │  │
│  │ JWT + bcrypt │  │   Logic      │  │ Qwen (local)     │  │
│  └──────────────┘  └──────────────┘  │ Gemma (local)    │  │
│                                      │ Gemini (cloud)   │  │
│                                      └──────────────────┘  │
│                                                            │
│  ┌─────────────────────────────────────────────────────┐   │
│  │           MongoDB (Motor Async Driver)               │   │
│  │           19+ Collections                            │   │
│  └─────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────┘
```

### Folder Structure (Backend)

```
backend/app/
├── main.py               ← FastAPI entry point, registers all 18 routers
├── core/
│   ├── database.py       ← MongoDB connection using Motor (async)
│   ├── security.py       ← JWT creation, verification, bcrypt hashing
│   └── middleware.py      ← CORS configuration
├── routes/               ← 18 route files (HTTP layer only)
│   ├── auth.py           ← Login, logout, /me, role checkers
│   ├── academy.py        ← Sessions, attendance, code rotation
│   ├── admin_certifications.py ← Certification CRUD
│   ├── admin.py          ← Dashboard stats, user management
│   ├── admin_exams.py    ← Exam creation and assignment
│   ├── interview.py      ← Mock interview endpoints
│   ├── resume.py         ← Resume upload and analysis
│   ├── manager.py        ← Manager dashboard APIs
│   ├── candidate.py      ← Employee skills and progress
│   ├── agent.py          ← AI Agent chat and streaming
│   └── ... (8 more)
├── models/               ← Pydantic schemas (request/response validation)
│   ├── auth_schemas.py
│   ├── agent_schemas.py
│   └── schemas.py
├── services/             ← 20+ business logic modules
│   ├── readiness_engine.py
│   ├── skill_engine.py
│   ├── ai_gateway.py     ← Central AI routing
│   ├── resume/           ← 8 sub-services for resume processing
│   └── interview/        ← 8 sub-services for interview flow
└── agents/               ← AI Agent framework
    ├── orchestrator.py   ← ReAct loop
    ├── tools/            ← 18 tool implementations
    ├── permissions/      ← Role-based tool access
    └── rag/              ← Vector search for context
```

### Folder Structure (Frontend)

```
frontend/src/
├── App.jsx               ← All routes defined here
├── context/              ← Global state (React Context API)
│   ├── AuthContext.jsx   ← Login/logout, JWT, user state
│   ├── InterviewContext.jsx
│   ├── ResultContext.jsx
│   ├── AgentContext.jsx
│   └── ThemeContext.jsx
├── pages/
│   ├── admin/            ← 18 admin pages
│   ├── candidate/        ← 8 employee pages
│   ├── interview/        ← 3 interview pages
│   ├── resume/           ← 4 resume pages
│   └── auth/             ← Login, AdminLogin, Profile
├── components/           ← Reusable UI components
│   ├── admin/            ← Admin layout, dashboard cards
│   ├── agent/            ← Chat panel, streaming UI
│   ├── candidate/        ← Employee layout
│   └── shared/           ← Navigation, common elements
├── services/             ← API call functions
│   ├── api.js            ← Generic API wrapper
│   ├── interviewApi.js   ← Interview endpoints (axios)
│   ├── resumeApi.js      ← Resume endpoints (axios)
│   └── agentApi.js       ← Agent SSE streaming (fetch)
└── styles/               ← Tailwind CSS configuration
```

### Roles & Access

| Role | Can See | Can Do |
|------|---------|--------|
| **Admin** | Everything — all dashboards, all users, all data | Create users, sessions, exams, certifications. Full control. |
| **Manager** | Team dashboard, direct reports only | View team readiness, use manager AI assistant |
| **Employee** | Own dashboard, own data only | Upload resume, take interviews, mark attendance, take exams |

---

## 4. TECH STACK — WHY EACH CHOICE

### Frontend

| Technology | Purpose | Why This? |
|------------|---------|-----------|
| **React 18** | UI framework | Component-based, huge ecosystem, reusable across pages. Virtual DOM for performance. |
| **Vite** | Build tool + dev server | 10x faster than Create React App. Hot module replacement. Built-in proxy to backend. |
| **Tailwind CSS** | Styling | Utility-first — no separate CSS files, faster development, consistent design. |
| **Axios** | HTTP client | Interceptors for auto-attaching JWT. Better error handling than fetch. |
| **React Router v7** | Client-side routing | Nested routes, protected routes, URL params for dynamic pages. |
| **Recharts** | Charts/analytics | Lightweight, React-native charting. Used in dashboards for readiness, scores, trends. |
| **Framer Motion** | Animations | Smooth transitions between pages and components. |
| **Lucide React** | Icons | Lightweight, consistent icon set. |
| **jsPDF + html2canvas** | PDF export | Client-side report generation — no server load. |

### Backend

| Technology | Purpose | Why This? |
|------------|---------|-----------|
| **FastAPI** | REST API framework | Async-first (handles concurrent AI calls). Auto-generated API docs at /docs. Pydantic validation built-in. |
| **Uvicorn** | ASGI server | Production-ready async server. Handles concurrent connections efficiently. |
| **MongoDB** | Database | Flexible schema — HR data varies (interview transcripts, resume analyses, attendance records all have different shapes). No migration headaches. |
| **Motor** | Async MongoDB driver | Non-blocking database queries. Critical when running 5-9 parallel queries in readiness engine. |
| **PyJWT** | Authentication | Industry-standard JSON Web Tokens. Stateless — no server-side sessions needed. |
| **bcrypt** | Password hashing | One-way hash with salt. Even if database is compromised, passwords can't be recovered. |
| **Pydantic** | Data validation | Every API request is validated against a schema before processing. Prevents bad data from entering the system. |

### AI / ML

| Technology | Purpose | Why This? |
|------------|---------|-----------|
| **Ollama** | Local LLM server | Run AI models locally. Free. Private. No data leaves the server. |
| **Qwen 2.5 (0.5B-1.5B)** | Skill extraction, learning plans, agent reasoning | Best JSON output quality at small size. Runs on CPU with ~1GB RAM. |
| **Gemma 3 (1B)** | Interview question generation | Natural, conversational phrasing. Good variety. |
| **Gemini Flash** | Answer evaluation | Nuanced scoring requires a larger model. Only ~20% of AI calls use this. |
| **sentence-transformers** | Semantic similarity | 80MB model. Compares meaning of text, not just keywords. Used in resume matching and RAG. |
| **spaCy** | NLP preprocessing | Tokenization, entity recognition for skill extraction. |
| **scikit-learn** | TF-IDF similarity | Text comparison using term frequency. One of the 4 scoring signals. |
| **FAISS** | Vector search | Fast similarity search for RAG. Finds relevant documents for AI agent context. |

---

## 5. FEATURES — HOW EACH IS IMPLEMENTED

### Feature 1: Academy Sessions & Code-Based Attendance

**What:** Admin creates training sessions. Attendance is tracked using a rotating code.

**Implementation:**
1. Admin POSTs to `/api/academy/sessions` with title, type, date, department, venue
2. Data stored in `academy_sessions` MongoDB collection
3. Admin clicks "Start Attendance" → POSTs to `/api/academy/sessions/{id}/start-attendance`
4. Backend generates a **6-character alphanumeric code** using `random.choices()` — excludes confusing characters (O/0, I/1/L)
5. Code **rotates every 60 seconds** — backend stores `current_code` and `code_generated_at`
6. Employee sees active sessions → enters code → POSTs to `/api/academy/employee/mark-attendance`
7. Backend validates: code matches AND not expired AND employee hasn't already marked
8. Attendance record stored in `academy_attendance` collection with timestamp
9. Admin can also upload Teams Excel for online sessions → system parses and matches names

**Key File:** `backend/app/routes/academy.py`

**Pydantic Model:**
```python
class SessionCreate(BaseModel):
    title: str
    description: str = ""
    session_type: str = "physical"    # physical | online
    session_category: str = "training" # training | quick_connect
    department: str = "all"
    duration_minutes: int = 60
    scheduled_date: Optional[str] = None
    scheduled_time: Optional[str] = None
    batch_count: int = 0
    venue: Optional[str] = None
```

---

### Feature 2: Attendance Directory

**What:** Consolidated view of all attendance across all sessions.

**Implementation:**
1. GET `/api/academy/attendance` returns all records
2. Frontend (`AdminAttendanceDirectory.jsx`) uses `useMemo` hooks to compute stats:
   - Total sessions, total present, attendance rate
   - Per-employee attendance summary
   - Per-department breakdown
3. Filterable by date range, department, session
4. Exportable view

---

### Feature 3: Certifications

**What:** Admin requests certifications, employees submit proof, admin verifies.

**Implementation:**
1. Admin creates request: POST `/api/admin-certifications` with course name, platform, deadline, target departments
2. Stored in `certification_requests` collection
3. Employees see active requests on their Certifications page
4. Employee uploads certificate proof
5. Admin verifies → POST `/api/admin-certifications/{id}/verify`
6. Status tracked: pending → submitted → verified/rejected
7. Notifications sent to targeted departments

**Key File:** `backend/app/routes/admin_certifications.py`

---

### Feature 4: AI Resume Analysis

**What:** Upload resume → AI scores it, finds skill gaps, generates learning plan.

**Implementation:**
1. PDF/DOCX extracted using `pdfplumber` / `python-docx`
2. Skills normalized against O*NET taxonomy using fuzzy matching (`thefuzz`)
3. **4-Signal Scoring:**
   - Skill Overlap (30%) — set intersection
   - Category Overlap (20%) — O*NET group matching
   - TF-IDF Similarity (20%) — cosine similarity via scikit-learn
   - Semantic Similarity (30%) — embedding comparison via sentence-transformers
4. Gaps classified: Critical / Moderate / Optional
5. Learning roadmap generated by Qwen 2.5 (local AI)
6. YouTube tutorials fetched for each gap skill

---

### Feature 5: AI Mock Interview (6-Stage Adaptive)

**What:** AI conducts a structured interview that adapts based on answers.

**Implementation:**
1. Session created with unique `session_id` in MongoDB
2. **6 Stages:** Introduction → Resume Discussion → Technical → Scenario → Behavioral → Wrap-up
3. Questions generated by **Gemma 3 (1B, local)** — uses resume summary + covered topics as context
4. Answers evaluated by **Gemini Flash (cloud)** on 4 dimensions:
   - Correctness (0-25), Completeness (0-25), Depth (0-25), Clarity (0-25)
5. Topic tracker prevents repeating questions
6. Follow-up questions adapt to confidence level:
   - Low confidence → simpler follow-up
   - High confidence → harder edge-case question
7. Full transcript stored for review

---

### Feature 6: Readiness Engine (10-Component Score)

**What:** Computes a composite readiness score (0-100) for each employee.

**Implementation:**
- Uses `asyncio.gather()` to query 9 MongoDB collections in parallel
- **10 Weighted Components:** Resume score (15%), ATS benchmark (10%), Exam scores (15%), Interview scores (20%), Roadmap completion (10%), Skill match (10%), Learning consistency (8%), Recent activity (5%), Improvement velocity (4%), Discipline (3%)
- Output: Not Ready → Beginner → Developing → Project Ready → High Performer

---

### Feature 7: AI Agent (HR Copilot)

**What:** Conversational AI that answers questions using real data.

**Implementation:**
1. **ReAct Architecture:** Think → Act (call tool) → Observe → Repeat (max 8 iterations)
2. **18 tools:** get_employee, search_employees, get_interview_results, get_skill_gaps, get_team_summary, etc.
3. **Role-based access:** RoleGuard enforces permissions per role
4. **RAG:** Embeddings + FAISS vector store provide context from company data
5. **Streaming:** SSE (Server-Sent Events) for real-time token-by-token response
6. **Confirmation gate:** Destructive actions need explicit user approval
7. Powered by **Qwen 2.5 (1.5B, local)** — all queries stay on-server

---

### Feature 8: Exams & Assessments

**What:** Admin creates exams from documents, assigns to employees, auto-grades.

**Implementation:**
1. Upload PDF/DOCX/PPTX → content extracted → AI generates questions
2. Assigned to specific users or departments with deadlines
3. Employee takes exam → responses scored
4. Results feed into readiness engine

---

### Feature 9: User Management

**What:** Admin creates, edits, deactivates user accounts.

**Implementation:**
- POST `/api/admin/users` — create with role, department, manager assignment
- No self-registration (security measure)
- Passwords hashed with bcrypt (12-round salt)
- Deactivation (not deletion) — preserves audit trail

---

### Feature 10: Notifications

**What:** In-app notifications with intelligent deduplication.

**Implementation:**
- Types: certification_requested, learning_assigned, exam_due, etc.
- Dedup by priority: Critical (1hr), High (6hr), Medium (24hr), Low (72hr)
- Frontend polls every 30 seconds via bell icon
- Powered by `notification_orchestrator.py`

---

## 6. COST BREAKDOWN

### Development Cost
| Item | Cost |
|------|------|
| Developer time | Internal team effort |
| Open-source tools (React, FastAPI, MongoDB, Ollama) | **$0** |
| Total development licensing | **$0** |

### Running Cost (Monthly)

| Component | Cost | Notes |
|-----------|------|-------|
| Server (8-core, 16GB RAM) | $200-400/mo | Runs everything: backend, frontend, MongoDB, Ollama |
| MongoDB Atlas (if cloud) | $0-57/mo | Free tier for <500MB, M10 for production |
| Gemini API (cloud AI) | ~$50/mo | Only 20% of AI calls use cloud |
| Ollama (local AI) | **$0** | 80% of AI runs locally, completely free |
| Domain + SSL | ~$15/year | One-time setup |
| **Total** | **~$250-500/month** | |

### Comparison with Commercial Tools

| Tool | Annual Cost |
|------|-------------|
| Eightfold AI | $50,000 - $200,000 |
| Phenom | $75,000+ |
| Workday Learning | $30,000+ |
| **CompanyXYZ Academy LMS** | **~$3,000 - $6,000** |

### Cost Per User (at 100 employees)
- **$2.50 - $5.00 per user per month**
- Compare: Commercial LMS tools charge **$8-30 per user per month**

---

## 7. HOW IT HELPS THE ACADEMY

### Current Pain Points → How LMS Solves Them

| Pain Point | Current Method | CompanyXYZ LMS Solution |
|------------|---------------|---------------------|
| Training attendance is unreliable | Paper sign-in or honor system | **Rotating code attendance** — changes every 60 sec, prevents proxy |
| No way to track intern progress | Managers ask individually | **Readiness score** — 10-component real-time score per person |
| Resume quality varies wildly | Manual review | **AI resume analysis** — instant scoring + specific gap identification |
| Interview practice is inconsistent | Depends on who's available | **AI mock interviews** — 24/7, standardized, scored on 4 dimensions |
| Certifications are tracked in spreadsheets | Email + Excel | **Certification module** — submit, verify, track with deadlines |
| Hard to know who's ready for projects | Gut feel | **Readiness engine** — data-driven "deploy or not" decision |
| Training content assessment is manual | Create quizzes by hand | **AI exam generation** — upload document, AI creates questions |
| No single source of truth | Data in 5 different places | **One platform** — everything in one dashboard |

### Specific Academy Benefits

1. **For Interns:** Structured learning path from day 1. Resume analysis shows exactly what to improve. Mock interviews build confidence before real interviews.

2. **For Trainers/Admin:** Create sessions in seconds. Attendance is automatic. Know who's falling behind instantly.

3. **For Managers:** See team readiness at a glance. Identify skill gaps. Make data-driven staffing decisions.

4. **For Leadership:** Real-time metrics on training ROI. Know exactly how many interns are project-ready.

---

## 8. BENEFITS WHEN IT COMES INTO USE

### Day 1 Benefits (Immediate)
- Admin creates all user accounts → everyone has access
- Training sessions can be scheduled and tracked
- Attendance is digital and tamper-proof

### Week 1 Benefits (Short-term)
- All interns have uploaded resumes and know their skill gaps
- First mock interviews completed → baseline scores established
- First certifications assigned → deadlines set

### Month 1 Benefits (Medium-term)
- Readiness scores show who's improving and who's stagnant
- Managers can see team skill heatmaps
- Learning recommendations are being followed
- Attendance patterns reveal engagement levels

### Quarter 1 Benefits (Long-term)
- Data-driven decisions: "Intern X is project-ready based on their 85% readiness score"
- Certification compliance is 100% tracked
- Historical data shows training effectiveness
- AI Agent answers HR questions instantly, reducing admin overhead

### Measurable Outcomes

| Metric | Expected Improvement |
|--------|---------------------|
| Resume screening time | 30 min → 10 seconds (99.5% reduction) |
| Attendance accuracy | ~70% (honor system) → 99% (code-verified) |
| Training tracking effort | 2 hours/week (spreadsheets) → 0 (automated) |
| Time to assess readiness | Days (multiple meetings) → Instant (dashboard) |
| Interview practice availability | Business hours only → 24/7 |
| Certification compliance tracking | Manual (weekly check) → Real-time |

---

## 9. FUTURE SCOPE

### Near-Term (Next Phase)

| Feature | Description |
|---------|-------------|
| **All employees, not just interns** | Expand the portal to include every user in the organization — full-time employees, contractors, new hires |
| **Hybrid sessions** | Support sessions where some participants are online and some are in the physical room — dual attendance tracking (code + Teams) |
| **Session recordings** | Link recorded session videos so absentees can catch up |
| **Email/SMS notifications** | Currently in-app only. Add email and SMS for time-sensitive alerts |
| **WebSocket real-time updates** | Replace 30-second polling with instant push notifications |

### Medium-Term (3-6 Months)

| Feature | Description |
|---------|-------------|
| **Peer review system** | Employees review each other's work. Builds accountability and collaboration |
| **Interview replay** | Review past interview transcripts and re-attempt for improvement tracking |
| **Resume versioning** | Track how a resume improves over time with version comparison |
| **Mobile app** | React Native app for employees to mark attendance and check progress on the go |
| **Manager-created sessions** | Let managers (not just admin) create sessions for their team |

### Long-Term (6-12 Months)

| Feature | Description |
|---------|-------------|
| **Predictive analytics** | ML model to predict which interns are at risk of falling behind |
| **Multi-tenancy** | Support multiple organizations (academies/batches) in one deployment |
| **ATS integration** | Connect with applicant tracking systems (Greenhouse, Lever) |
| **LLM fine-tuning** | Fine-tune Qwen on organization-specific data for better accuracy |
| **Voice interviews** | Voice-to-text interview mode using Whisper |
| **CI/CD pipeline** | Automated testing and deployment via GitHub Actions |
| **Advanced reporting** | Export detailed analytics to PDF/Excel for stakeholder reports |

---

## 10. QUESTIONS — TECHNICAL

### Q1: "What is your tech stack?"
**A:** Frontend is **React 18 with Vite** as build tool and **Tailwind CSS** for styling. Backend is **Python FastAPI** running on Uvicorn ASGI server. Database is **MongoDB** accessed through the Motor async driver. For AI, we use a hybrid approach — **Ollama** runs local models (Qwen 2.5 and Gemma 3) for 80% of tasks, and **Google Gemini Flash** handles the remaining 20% that need larger model capabilities. Authentication uses **JWT with bcrypt** password hashing.

### Q2: "How does the authentication work?"
**A:** User sends email and password to `/api/auth/login`. Backend verifies the password using **bcrypt** (one-way hash comparison — we never store plaintext passwords). If valid, it creates a **JWT token** containing user_id, email, and role, signed with a secret key, with 24-hour expiry. The frontend stores this token in localStorage and attaches it to every API request via an Axios interceptor in the `Authorization: Bearer` header. On each request, the backend decodes the token, checks expiry, fetches the user from MongoDB, verifies they're active, and allows or denies access based on their role.

### Q3: "How does the role-based access control work?"
**A:** We have a `RoleChecker` dependency in FastAPI. Each route declares which roles can access it — for example, `require_admin = RoleChecker(["admin"])`. When a request comes in, the middleware extracts the role from the JWT token and checks it against the allowed roles. If the role doesn't match, it returns a 403 Forbidden. On the frontend, we have `AdminRoute`, `ManagerRoute`, and `CandidateRoute` wrapper components that check the user's role from AuthContext before rendering.

### Q4: "What is Pydantic? Why do you use it?"
**A:** Pydantic is a **data validation library** for Python. Every API request in our system has a Pydantic model that defines exactly what fields are expected, their types, and default values. For example, our `SessionCreate` model says title must be a string, duration_minutes must be an integer defaulting to 60, etc. If someone sends invalid data — like a string where a number is expected — Pydantic automatically rejects it with a clear error message. This prevents bad data from ever reaching our database or business logic. FastAPI integrates with Pydantic natively, so we get **automatic request validation** and **auto-generated API documentation**.

### Q5: "Why MongoDB instead of MySQL/PostgreSQL?"
**A:** HR data is inherently **semi-structured**. An interview transcript has a different shape than an attendance record, which has a different shape than a resume analysis result. With MongoDB, we can store each document in its natural shape without complex JOINs or migration scripts. When we add a new field — like `venue` to sessions — existing records simply don't have that field, and nothing breaks. With a relational database, we'd need to write a migration for every schema change. MongoDB's **Motor async driver** also gives us non-blocking I/O, which is critical when our readiness engine queries 9 collections in parallel.

### Q6: "How do the AI models work? What's Ollama?"
**A:** Ollama is a tool that lets you run AI language models **locally on your machine**. Think of it as a local server (runs on port 11434) that hosts AI models. We have three models: **Qwen 2.5** for structured tasks like skill extraction and learning plans, **Gemma 3** for generating natural interview questions, and **Gemini Flash** (Google's cloud model) for nuanced answer evaluation. Our AI Gateway routes each task to the right model. 80% of tasks go to local models (free, private), 20% go to cloud (better quality for complex evaluation).

### Q7: "How does the resume analysis scoring work?"
**A:** We use a **4-signal weighted scoring pipeline**: (1) Skill Overlap — direct comparison of extracted skills using set intersection (30% weight), (2) Category Overlap — matching skills in the same O*NET category groups (20%), (3) TF-IDF Similarity — cosine similarity of term-frequency vectors using scikit-learn (20%), (4) Semantic Similarity — comparing the meaning of resume text vs JD text using sentence-transformer embeddings (30%). We use 4 signals instead of 1 because no single method is perfect — keyword matching misses synonyms, semantic matching misses specifics — together they're robust.

### Q8: "How does the AI Agent prevent hallucination?"
**A:** The agent uses a **ReAct architecture** — it can only answer using data from 18 registered tools (like `get_employee`, `get_analytics`). It cannot access data outside these tools. If a tool returns empty results, it says "no data found" — it cannot fill in blanks. The system prompt explicitly says "You ONLY answer using data from tool calls. You NEVER make up data." Plus, destructive actions need explicit user confirmation before executing.

### Q9: "How does the code-based attendance work technically?"
**A:** When admin starts attendance, the backend calls `random.choices()` to generate a 6-character code from uppercase letters and digits (excluding confusing characters like O/0, I/1, L). This code and a timestamp are stored in the session document. The code is valid for 60 seconds. When an employee submits a code, the backend checks: (1) does the code match the current active code, (2) is the code not expired, (3) has this employee not already marked attendance for this session. If all pass, an attendance record is created.

### Q10: "How is the frontend state managed?"
**A:** We use **React Context API** — not Redux. We have 5 contexts: AuthContext (user login state, JWT token), InterviewContext (current interview session), ResultContext (analysis results), AgentContext (AI chat state), ThemeContext (dark/light mode). Context is simpler than Redux for our scale — no boilerplate, no reducers, just useState + useContext. Each context wraps the relevant part of the app.

### Q11: "What database collections do you have?"
**A:** 19+ collections: `users`, `interview_sessions`, `resumes`, `analysis_results`, `learning_paths`, `course_assignments`, `assessment_sessions`, `job_descriptions`, `notifications`, `audit_logs`, `academy_sessions`, `academy_attendance`, `certification_requests`, `departments`, `agent_sessions`, `projects`, `readiness_history`, `company_exams`, `exam_assignments`. Each collection has compound indexes for query performance.

### Q12: "How do you handle errors in AI calls?"
**A:** Three-level fallback: (1) Try local model first, (2) If local fails, try Gemini cloud — BUT only for non-sensitive tasks. Resume data NEVER goes to cloud, enforced in code with a `_QWEN_ONLY_TASKS` set. (3) If everything fails, return a structured error or template response. Every AI call is wrapped in try/except. No crash regardless of AI status.

### Q13: "What is Motor? Why not just use PyMongo?"
**A:** Motor is the **async version** of PyMongo. PyMongo blocks the thread while waiting for MongoDB responses. In a FastAPI async application, a blocking database call would freeze all other requests. Motor uses Python's `asyncio` to make database calls non-blocking. This is critical for our readiness engine which runs `asyncio.gather()` to query 9 collections simultaneously — with PyMongo, this would be sequential and 9x slower.

### Q14: "What is the AI Gateway pattern?"
**A:** The AI Gateway (`ai_gateway.py`) is a **centralized router** that decides which AI provider handles each task. Instead of having AI calls scattered across services, every AI request goes through the gateway. It: (1) Maps task types to providers (resume_analysis → Qwen, interview_question → Gemma, answer_evaluation → Gemini), (2) Handles fallbacks if a provider is down, (3) Enforces privacy rules (resume data stays local), (4) Logs every call with provider, latency, token count. If we need to switch providers, we change one file, not twenty.

### Q15: "How is SSE (Server-Sent Events) used?"
**A:** The AI Agent uses SSE for **real-time streaming**. Instead of waiting 5-10 seconds for the full response, the backend sends tokens one by one as the AI generates them. The frontend uses the `fetch` API with `ReadableStream` to read these events in real-time. This gives the user the feeling that the AI is "typing" — much better UX than a loading spinner.

---

## 11. QUESTIONS — NON-TECHNICAL

### Q1: "What is this tool? Explain in simple terms."
**A:** CompanyXYZ Academy LMS is a **web-based platform** that helps the academy manage training, track intern progress, and measure readiness. Think of it as a one-stop dashboard where:
- Admin creates training sessions and the system automatically tracks attendance
- Interns upload their resume and get instant AI-powered feedback on what to improve
- Interns practice interviews with an AI that adapts to their level
- Managers see which team members are ready and which need help
- Everything is tracked and measurable — no more guesswork.

### Q2: "Why do we need this? We already manage things in Excel/email."
**A:** Excel and email work but they don't scale and they're not real-time. With this LMS:
- Attendance is **tamper-proof** (rotating codes vs. paper sign-in)
- Progress is **visible instantly** (vs. waiting for monthly reports)
- Resume feedback is **consistent** (AI scores every resume the same way vs. different reviewers having different standards)
- All data is in **one place** (vs. scattered across emails, sheets, and drives)
- Decisions are **data-driven** (vs. gut feel about who's ready)

### Q3: "How secure is the data?"
**A:** Very. Passwords are hashed with bcrypt — even we can't see them. All API access requires a valid JWT token that expires in 24 hours. Employees can only see their own data. Managers can only see their team. Most AI processing happens locally — 80% of data never leaves our server. Admin actions are audit-logged. Self-registration is disabled — only admin creates accounts.

### Q4: "How long to train someone to use this?"
**A:** For employees: 5 minutes — they just log in, see their dashboard, and follow the UI. For admin: 30 minutes — create sessions, manage users, view reports. The UI is self-explanatory with clear labels and navigation. No technical knowledge needed to use it.

### Q5: "What if an intern doesn't have a laptop during a session?"
**A:** The code can be entered from a phone browser — the employee login page is responsive. Alternatively, admin can manually mark attendance or upload a Teams attendance export after the session.

### Q6: "Can we get reports out of this?"
**A:** Yes. Admin dashboard has real-time stats. Individual profile pages show detailed scores. The system supports PDF export via jsPDF. The attendance directory can be filtered and reviewed for any time period.

### Q7: "Who built this and who maintains it?"
**A:** Built by the development team internally. The modular architecture means any developer familiar with React and Python can extend or maintain it. Adding a new feature follows a clear pattern: add a Pydantic model, a service, a route, and a frontend page.

### Q8: "How is this different from Moodle or Google Classroom?"
**A:** Moodle and Google Classroom are general-purpose LMS tools. CompanyXYZ Academy LMS is built specifically for **workforce readiness**:
- It has **AI-powered resume analysis** — no generic LMS does this
- It has **AI mock interviews** — unique to our platform
- It has a **10-component readiness score** — not just course completion
- It has **code-based attendance** — prevents proxy attendance
- It has an **AI agent** that answers HR/training questions from real data
- It's built for the academy's specific workflow, not a generic school system

### Q9: "What happens to the data if we stop using this?"
**A:** All data is in MongoDB — it can be exported as JSON at any time. Resume files are stored on the server filesystem. Nothing is locked in a proprietary format. We own all the data.

### Q10: "Can multiple admins use it simultaneously?"
**A:** Yes. The backend is async and handles concurrent users. Multiple admins can create sessions, manage users, and view dashboards at the same time. JWT-based auth is stateless — there's no "session lock."

---

## 12. QUESTIONS — "WHAT IF" SCENARIOS

### Q1: "What if the AI gives a wrong score on a resume?"
**A:** The resume score is transparent — we show the exact 4 signals (skill overlap, category match, TF-IDF, semantic similarity) and their individual scores. If something looks wrong, admin can see exactly which signal is off. Also, AI is a decision-support tool, not a decision-maker — the final judgment is always human.

### Q2: "What if Ollama (local AI) crashes?"
**A:** The app continues running. Non-sensitive tasks (like answer evaluation) fall back to Gemini cloud automatically. Sensitive tasks (resume analysis) return a structured error message — they never fall back to cloud. The admin dashboard shows system health including Ollama status. No data is lost.

### Q3: "What if the internet goes down?"
**A:** 80% of AI features still work because they run locally. Resume analysis, interview question generation, learning recommendations, and the AI agent all use local models. Only answer evaluation (Gemini) would be affected, and it queues for retry. The entire platform (frontend, backend, database) runs on local/intranet, so it works without internet if accessing locally.

### Q4: "What if 200 people try to mark attendance at the same time?"
**A:** MongoDB and FastAPI handle concurrent requests well. Each attendance marking is an independent database write — they don't conflict. FastAPI's async architecture means requests don't block each other. We've designed the code validation to be atomic — even with 200 simultaneous submissions, each gets a consistent result.

### Q5: "What if someone shares the attendance code on WhatsApp?"
**A:** The code changes every 60 seconds. By the time someone types it in a message and sends it, the code is likely expired. Also, the code only works for registered, logged-in users — an outsider can't use it.

### Q6: "What if we want to change the AI model later?"
**A:** The AI Gateway is provider-agnostic. To switch models: for local models, run `ollama pull <new-model>` and change one environment variable. For cloud models, add a new provider class and update the gateway config. No business logic changes needed.

### Q7: "What if an employee is in two departments?"
**A:** Currently, each user belongs to one department. For dual-department scenarios, the admin can create sessions targeted to "all" departments, or the employee can be assigned to the primary department and manually added to other department's sessions.

### Q8: "What if the database gets corrupted?"
**A:** MongoDB supports replica sets for high availability. In production, we'd run a replica set with automated backups. For the current setup, regular `mongodump` backups are recommended. The flexible schema also means a partial corruption doesn't bring down the entire system.

### Q9: "What if we need to support 10,000 users?"
**A:** The architecture scales: (1) FastAPI can run multiple replicas behind a load balancer, (2) MongoDB supports horizontal sharding, (3) Ollama can run on a dedicated GPU node, (4) Celery workers handle background tasks. Current Docker Compose already defines multi-tier worker pools.

### Q10: "What if an employee marks attendance and the system says the code is wrong?"
**A:** The frontend shows a clear error message. The most likely cause is the code expired during typing. The employee should wait for the next code refresh (60 seconds) and try the new code. Admin can also see the current active code and read it aloud if needed.

### Q11: "What if we want to add a new feature?"
**A:** The modular architecture makes this clean: (1) Create a Pydantic model for request/response, (2) Create a service file with business logic, (3) Create a route file with API endpoints, (4) Register the router in `main.py` (one line), (5) Create a React page, (6) Add the route in `App.jsx`. No existing code needs to change.

### Q12: "What if the Gemini API key expires or has quota issues?"
**A:** The fallback chain handles this. If Gemini returns an error, the system logs it and returns an error to the user for that specific task (answer evaluation). All other features continue working since they use local models. Admin can see API status in system health.

---

## 13. QUESTIONS — "WHY THIS?" JUSTIFICATION

### Q1: "Why React and not Angular or Vue?"
**A:** React has the **largest ecosystem** — more libraries, more community support, more hiring availability. It uses a **component-based architecture** which lets us reuse UI elements across admin, manager, and employee views. React's **virtual DOM** gives great performance. Also, React has **React Native** for future mobile app development — same skills, different platform.

### Q2: "Why FastAPI and not Django or Flask or Node.js?"
**A:** FastAPI is **async-first** — critical for our use case where we make parallel database queries and AI calls. Django is synchronous by default. Flask is synchronous and lacks built-in validation. Node.js could work but Python has better AI/ML libraries (scikit-learn, spaCy, sentence-transformers). FastAPI also auto-generates **Swagger API documentation** at `/docs` — saves time for frontend-backend collaboration.

### Q3: "Why Vite and not Create React App?"
**A:** Create React App is deprecated by the React team. Vite is **10x faster** in development — instant hot module replacement, sub-second build times. It also has a built-in proxy feature that routes `/api` calls to our backend, solving CORS issues in development.

### Q4: "Why Tailwind CSS and not Bootstrap or plain CSS?"
**A:** Tailwind is **utility-first** — you write styles directly in the component, no switching between files. It's faster to develop with, produces consistent designs, and the production build removes unused styles (smaller bundle). Bootstrap looks "generic" — Tailwind lets us create a custom look.

### Q5: "Why JWT and not sessions?"
**A:** JWT is **stateless** — the server doesn't need to store session data. This means: (1) easier to scale (any server can verify the token), (2) no session storage to manage, (3) no "session expired" issues with server restarts. The token contains everything needed (user_id, role, expiry).

### Q6: "Why MongoDB and not PostgreSQL?"
**A:** (Covered in Technical Q5) — Short version: HR data is semi-structured, MongoDB's flexible schema avoids migration headaches, and Motor gives us async queries critical for parallel operations.

### Q7: "Why local AI models? Why not just use GPT-4?"
**A:** Three reasons: **Privacy** — resume data contains PII (names, addresses, work history) and should not be sent to external APIs. **Cost** — GPT-4 at scale would cost $1500+/month just for resume analysis. **Availability** — local models work even if internet is down. We use cloud AI (Gemini) only for tasks that truly need a larger model (answer evaluation), and even then, no PII is sent.

### Q8: "Why not use Redux for state management?"
**A:** Redux adds significant boilerplate — actions, reducers, store configuration. For our app with 5 state concerns (auth, interview, results, agent, theme), React Context API is simpler, faster to develop, and easier to maintain. Redux would be justified at 50+ global states, not 5.

### Q9: "Why Axios instead of fetch?"
**A:** Axios has **interceptors** — we attach the JWT token to every request automatically without repeating code. It also has better error handling (catch block gets meaningful errors), timeout configuration, and request/response transformation. The only exception is the AI Agent, which uses fetch for SSE streaming (Axios doesn't support streams well).

### Q10: "Why bcrypt for passwords?"
**A:** bcrypt is the **industry standard** for password hashing. It includes a random salt (prevents rainbow table attacks), is intentionally slow (prevents brute-force — each hash takes ~100ms), and the cost factor is configurable (we use 12 rounds). Alternatives like MD5 or SHA256 are fast but that makes them vulnerable to brute-force attacks.

---

## 14. QUESTIONS — SIMPLE BUT TRICKY

These seem easy but can confuse you if you're not prepared:

### Q1: "What port does the backend run on?"
**A:** **8000**. The frontend dev server runs on **5173** and proxies API calls to 8000. MongoDB runs on **27017**. Ollama runs on **11434**.

### Q2: "What HTTP method do you use for login?"
**A:** **POST** — because we're sending credentials in the request body. Never GET for login because query parameters would expose the password in server logs and browser history.

### Q3: "What's the difference between authentication and authorization?"
**A:** **Authentication** is verifying WHO you are (login with email/password → get JWT token). **Authorization** is verifying WHAT you can do (RoleChecker checks if your role is "admin" before allowing access to admin routes).

### Q4: "What status code does the API return on success?"
**A:** **200** for successful reads/updates. **201** for successful creation. **401** for unauthorized (bad/missing token). **403** for forbidden (wrong role). **404** for not found. **422** for validation error (Pydantic rejected the input).

### Q5: "What is CORS?"
**A:** Cross-Origin Resource Sharing. It's a browser security feature that prevents a webpage at `localhost:5173` from making API calls to `localhost:8000` unless the backend explicitly allows it. We configure CORS middleware in FastAPI to allow requests from our frontend origin.

### Q6: "What is an API endpoint?"
**A:** It's a specific URL path + HTTP method that the backend responds to. For example, `POST /api/auth/login` is an endpoint for logging in. `GET /api/academy/sessions` is an endpoint for listing training sessions. Our system has 100+ endpoints across 18 route files.

### Q7: "What is async/await?"
**A:** It's a way to write **non-blocking code**. When our code says `await db.users.find_one()`, it sends the database query but doesn't freeze the server waiting for the result — it can handle other requests in the meantime. When the database responds, it picks up where it left off. This is why FastAPI can handle many users simultaneously without slowing down.

### Q8: "What is a REST API?"
**A:** REST (Representational State Transfer) is a design pattern for web APIs. It means: (1) Resources are identified by URLs (`/api/users`, `/api/sessions`), (2) HTTP methods indicate actions (GET = read, POST = create, PUT = update, DELETE = remove), (3) Communication is stateless (each request contains all needed information via JWT). Our entire backend follows REST conventions.

### Q9: "What is middleware?"
**A:** Code that runs **between** receiving a request and processing it. In our case, CORS middleware checks if the request is from an allowed origin. Auth middleware extracts and validates the JWT token. Think of middleware as security guards at the door — they check credentials before letting you into the building.

### Q10: "What does 'deployment' mean?"
**A:** Moving the application from a developer's laptop to a server that's accessible to users. We have Docker Compose ready for deployment — one command (`docker-compose up`) starts the entire stack: backend, database, Redis, and worker processes.

### Q11: "What is localStorage?"
**A:** Browser-based storage. We store the JWT token here so the user stays logged in even after closing and reopening the browser. It persists until explicitly cleared (on logout, we call `localStorage.removeItem('access_token')`).

### Q12: "What is an environment variable?"
**A:** Configuration values stored outside the code. Things like database URL, API keys, JWT secret are stored in a `.env` file. This way, the same code works in development and production — only the .env file changes. Sensitive values (API keys) never go into the codebase.

### Q13: "What is the virtual DOM?"
**A:** React's performance optimization. Instead of updating the real browser DOM directly (which is slow), React creates a lightweight copy (virtual DOM) in memory, compares it to the previous version, and only updates the real DOM where things actually changed. This is why React apps feel fast.

### Q14: "What's the difference between frontend and backend?"
**A:** **Frontend** (React) — what the user sees and interacts with in the browser. Handles the UI, navigation, and sending API requests. **Backend** (FastAPI) — the server that processes requests, runs business logic, talks to the database, and runs AI models. They communicate over HTTP (REST API).

---

## 15. QUESTIONS — REACT-SPECIFIC

### Q1: "What React hooks have you used?"
**A:** We use these hooks extensively:

| Hook | Where Used | Purpose |
|------|-----------|---------|
| **useState** | Every page/component | Manage local state (form inputs, loading flags, data) |
| **useEffect** | Every page | Side effects — fetch data on mount, cleanup on unmount |
| **useContext** | Throughout app | Access global state from AuthContext, ThemeContext, etc. |
| **useRef** | AdminAttendanceDirectory, AgentChat | Reference DOM elements without re-rendering (scroll to bottom, focus input) |
| **useCallback** | InterviewContext, AgentContext | Memoize functions to prevent unnecessary re-renders |
| **useMemo** | AdminAttendanceDirectory, AdminAssignedExams, AdminCertifications | Memoize computed values (filtered lists, statistics) so they don't recalculate on every render |
| **useNavigate** | Auth pages, dashboards | Programmatic navigation (redirect after login, after creating a session) |
| **useParams** | Profile pages, session pages | Extract URL parameters (userId, sessionId from the URL) |
| **useLocation** | Navigation components | Read current URL path for active tab highlighting |

### Q2: "What is useEffect used for?"
**A:** `useEffect` runs code **after the component renders**. We use it for: (1) Fetching data from the API when a page loads (empty dependency array `[]` = run once on mount), (2) Re-fetching when a filter changes (dependency array with the filter variable), (3) Setting up intervals (like polling for notifications every 30 seconds), (4) Cleanup (returning a function from useEffect to clear intervals on unmount).

### Q3: "What is useContext?"
**A:** `useContext` lets any component **read shared state** without passing props through every level. For example, any component can call `useContext(AuthContext)` to get the current user, their role, and the login/logout functions — without the parent having to pass these as props. We have 5 contexts: Auth, Interview, Result, Agent, Theme.

### Q4: "What is useMemo and when do you use it?"
**A:** `useMemo` **caches a computed value** so it doesn't recalculate on every render. We use it heavily in AdminAttendanceDirectory — computing attendance statistics (total present, rates, per-department breakdown) from raw data. Without useMemo, these calculations would run on every keypress in a filter box. With useMemo, they only recalculate when the actual data or filter changes.

### Q5: "What is useCallback?"
**A:** `useCallback` **memoizes a function** so it keeps the same reference between renders. This is important when passing functions as props to child components — without useCallback, the child would re-render every time because it thinks it got a "new" function. We use it in InterviewContext for functions like `addTranscriptItem` and `setCurrentSession`.

### Q6: "What is the Context API?"
**A:** React's built-in way to share state across components without prop drilling. We create a context (`createContext`), wrap the app in a Provider that holds the state, and any child component can access that state via `useContext()`. It's like a global variable but React-managed and reactive — when the context value changes, all consumers re-render.

### Q7: "How do you handle routing?"
**A:** We use **React Router v7**. All routes are defined in `App.jsx`. We have three types of route guards:
- `PublicRoute` — accessible to anyone (login pages)
- `AdminRoute` — only users with role "admin"
- `ManagerRoute` — only users with role "admin" or "manager"
- `CandidateRoute` — any authenticated user

If a user tries to access a route they don't have permission for, they're redirected to their appropriate dashboard.

### Q8: "What is prop drilling and how do you avoid it?"
**A:** Prop drilling is when you pass data through many intermediate components just to get it to a deeply nested child. We avoid it using **Context API** — the auth state, for example, is available to any component anywhere in the tree via `useContext(AuthContext)`, without passing it through every parent.

### Q9: "What is JSX?"
**A:** JSX is a syntax extension that lets you write HTML-like code inside JavaScript. `<button onClick={handleClick}>Save</button>` looks like HTML but it's actually JavaScript that React compiles into `React.createElement()` calls. It makes the code more readable — you can see the UI structure directly in the component.

### Q10: "What is the virtual DOM in React?"
**A:** React maintains a lightweight JavaScript copy of the DOM. When state changes, React creates a new virtual DOM, **diffs** it against the previous one, and applies only the minimal set of changes to the real DOM. This "reconciliation" process is what makes React fast — instead of replacing entire sections of the page, it only updates what actually changed.

---

## 16. QUESTIONS — FASTAPI / BACKEND-SPECIFIC

### Q1: "What is FastAPI?"
**A:** FastAPI is a modern Python web framework for building REST APIs. "Fast" refers to two things: (1) **Fast performance** — it's built on Starlette and Uvicorn, making it one of the fastest Python frameworks, (2) **Fast development** — it auto-validates requests using Pydantic, auto-generates API docs at `/docs`, and supports async/await natively.

### Q2: "What is a Pydantic model / schema file?"
**A:** Pydantic models define the **shape and types** of data. For example:
```python
class SessionCreate(BaseModel):
    title: str                    # required string
    duration_minutes: int = 60    # integer, defaults to 60
    session_type: str = "physical" # string, defaults to "physical"
```
When an API request comes in, FastAPI automatically validates it against this model. If `title` is missing or `duration_minutes` is a string, the request is rejected with a 422 error. This is our **first line of defense** against bad data.

### Q3: "What is Uvicorn?"
**A:** Uvicorn is an **ASGI server** — it's the process that actually listens on port 8000 and receives HTTP requests. FastAPI defines the routes and logic, but Uvicorn is what runs the app and handles networking. Think of Uvicorn as the waiter and FastAPI as the chef — the waiter takes orders and delivers food, the chef prepares it.

### Q4: "What is ASGI vs WSGI?"
**A:** WSGI (Web Server Gateway Interface) handles one request at a time per worker — Django and Flask use this. ASGI (Asynchronous Server Gateway Interface) handles multiple requests concurrently in a single worker — FastAPI uses this. For our app, where we make parallel AI calls and database queries, ASGI is essential.

### Q5: "How do you connect to the database?"
**A:** We use Motor, the async MongoDB driver. In `database.py`, we create a Motor client pointing to `mongodb://localhost:27017` and select our database. This connection is shared across the app. Each route function gets a database reference through FastAPI's dependency injection: `db = Depends(get_db)`.

### Q6: "What is dependency injection in FastAPI?"
**A:** FastAPI can automatically provide values to your route functions. For example, `get_current_user` is a dependency — when a route says `user = Depends(get_current_user)`, FastAPI automatically: (1) Reads the Authorization header, (2) Decodes the JWT, (3) Fetches the user from MongoDB, (4) Passes the user object to the function. If any step fails, it returns an error before the function even runs.

### Q7: "What are route files?"
**A:** Route files define the **API endpoints**. Each file handles one domain: `auth.py` handles login/logout, `academy.py` handles sessions/attendance, `resume.py` handles resume upload/analysis. Each file creates an `APIRouter` with a prefix (like `/api/academy`) and defines the HTTP handlers. All routers are registered in `main.py` with `app.include_router()`.

### Q8: "What are service files?"
**A:** Service files contain **business logic** separated from HTTP handling. Routes handle the HTTP request/response; services do the actual work. For example, `readiness_engine.py` computes the 10-component score — it doesn't know or care about HTTP. This separation makes the code testable (you can test business logic without making HTTP calls) and reusable (multiple routes can call the same service).

### Q9: "How do you handle file uploads?"
**A:** FastAPI accepts file uploads via `UploadFile` type. The file bytes are read from the request, and for resumes, passed to `pdfplumber` (PDF) or `python-docx` (DOCX) for text extraction. For Teams Excel attendance, we use openpyxl to parse the spreadsheet. Files can also be stored on the filesystem for later access.

### Q10: "What is the `async def` in your route functions?"
**A:** `async def` marks a function as a **coroutine** — it can pause and resume without blocking. When we write `result = await db.users.find_one({"email": email})`, the function pauses while MongoDB processes the query, but the server continues handling other requests. When the result comes back, it resumes. This is why FastAPI can handle hundreds of concurrent users efficiently.

---

## 17. QUESTIONS — FRONTEND-BACKEND COMMUNICATION

### Q1: "How do the frontend and backend communicate?"
**A:** They communicate over **HTTP using REST API**. The frontend (React, running in the browser) makes HTTP requests to the backend (FastAPI, running on port 8000). In development, Vite's built-in proxy routes any request starting with `/api` to `http://localhost:8000`. The data format is **JSON** — the frontend sends JSON in request bodies, and the backend responds with JSON.

### Q2: "How is the JWT token attached to requests?"
**A:** We register an **Axios interceptor** at module level in `AuthContext.jsx`. This interceptor runs before EVERY request and does:
```javascript
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers['Authorization'] = `Bearer ${token}`;
  return config;
});
```
This means every API call automatically includes the JWT — no manual header setting needed in any component.

### Q3: "What happens when a user logs in — full flow?"
**A:**
1. User types email + password on login page
2. React calls `POST /api/auth/login` with `{email, password}` via Axios
3. FastAPI receives, validates with Pydantic, checks bcrypt hash
4. If valid: creates JWT token, returns `{access_token, user}`
5. React stores token in `localStorage` and user in `AuthContext` state
6. Axios interceptor now attaches token to all future requests
7. React navigates to dashboard based on role (admin → `/admin`, employee → `/dashboard`)
8. Dashboard page calls `GET /api/admin/stats/overview` (or similar) → backend validates JWT → returns data → React renders it

### Q4: "What is the Vite proxy and why is it needed?"
**A:** In development, the frontend runs on `localhost:5173` and the backend on `localhost:8000`. Browsers block requests between different origins (CORS). Vite's proxy configuration says: "any request to `/api/*` → forward to `http://localhost:8000`." So when React calls `/api/auth/login`, Vite sends it to `http://localhost:8000/api/auth/login`. The browser sees only one origin, so no CORS issue.

### Q5: "What is Axios?"
**A:** Axios is an HTTP client library for JavaScript. We use it instead of the built-in `fetch` API because: (1) **Interceptors** — automatically attach JWT token, (2) **Error handling** — catch block gets structured error objects, (3) **Timeout** — set max wait time for slow requests, (4) **Content-type** — automatically sets JSON headers. It's used for all API calls except SSE streaming (which uses fetch).

### Q6: "How does real-time data work (like the AI Agent chat)?"
**A:** The AI Agent uses **Server-Sent Events (SSE)**. The frontend makes a POST request and keeps the connection open. The backend sends data chunks (tokens) as they're generated by the AI model. The frontend reads these chunks using `ReadableStream` and updates the UI character by character. This is more efficient than WebSockets for our one-directional streaming (server → client).

### Q7: "How does the frontend know which page to show based on role?"
**A:** In `App.jsx`, routes are wrapped in guard components:
- `<AdminRoute>` checks `user.role === "admin"` from AuthContext. If not, redirects to `/`.
- `<ManagerRoute>` checks `role === "admin" || role === "manager"`.
- `<CandidateRoute>` checks that the user is authenticated (any role).
- `<PublicRoute>` redirects authenticated users away from login pages.

These guards read the user's role from `AuthContext`, which loads from the JWT token.

### Q8: "What is the request/response format?"
**A:** All communication uses **JSON**.

Request example (create session):
```json
POST /api/academy/sessions
Headers: { "Authorization": "Bearer eyJ...", "Content-Type": "application/json" }
Body: { "title": "Python Training", "session_type": "physical", "duration_minutes": 90 }
```

Response example:
```json
{
  "id": "665abc123...",
  "title": "Python Training",
  "session_type": "physical",
  "status": "scheduled",
  "created_at": "2026-06-22T10:00:00Z"
}
```

Exception: File uploads use `multipart/form-data` instead of JSON.

---

## 18. THINGS YOU MIGHT FORGET TO MENTION

Don't forget to highlight these during the demo:

1. **Privacy First:** "80% of AI processing happens locally. Resume data never leaves the server. This is not configurable — it's enforced in code."

2. **Rotating Attendance Code:** "The code changes every 60 seconds and excludes confusing characters like O and 0. This prevents proxy attendance."

3. **Pydantic Validation:** "Every API request is validated before processing. If someone sends bad data, it's rejected immediately — bad data can never reach the database."

4. **Auto-Generated API Docs:** "FastAPI generates interactive API documentation at `/docs`. Any developer can test endpoints directly from the browser."

5. **Audit Trail:** "Every admin action is logged — who did what, when, and what changed. This is important for compliance and accountability."

6. **No Self-Registration:** "Only admins create accounts. This is a deliberate security choice — we don't want unauthorized users accessing the system."

7. **The Tool Name:** Always say "**CompanyXYZ - Academy LMS**" — not "CareerAI" or just "the platform."

8. **Dark Mode:** The app supports dark/light theme toggle — show it briefly, it's a nice polish detail.

9. **Responsive Design:** Mention that the UI works on mobile browsers (Tailwind CSS handles responsiveness).

10. **Modular Architecture:** "Each feature is a separate module — a route file, a service file, and a frontend page. Adding a new feature doesn't require changing existing code."

11. **AI Gateway Pattern:** "We don't scatter AI calls across the codebase. One central gateway routes every AI request to the right model. If we want to switch models, we change one file."

12. **Async Everything:** "The backend is fully async — database queries, AI calls, and HTTP handling all run non-blocking. This is why the app feels fast even with AI processing."

13. **Zero Hallucination Agent:** "Our AI agent can only answer using data from tool calls. It cannot make up information. If the data doesn't exist, it says so."

14. **Cost Story:** "A comparable commercial LMS costs $50,000+/year. Ours runs for under $6,000/year. 80% of AI is free (local models)."

---

*Last updated: June 2026*
*Tool: CompanyXYZ - Academy LMS*
