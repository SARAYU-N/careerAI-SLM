# CareerAI-SLM — System Architecture Document

**Prepared:** 2026-05-30  
**Purpose:** Pre-migration architecture baseline before SLM integration  
**Source Project:** AI-CAREER-PLATFORM-main → careerAI-SLM  
**Status:** Analysis only. No code was modified.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Purpose of CareerAI](#2-purpose-of-careerai)
3. [Business Problem Solved](#3-business-problem-solved)
4. [High-Level Architecture](#4-high-level-architecture)
5. [Feature Inventory](#5-feature-inventory)
6. [Route Inventory](#6-route-inventory)
7. [Service Inventory](#7-service-inventory)
8. [Database Inventory](#8-database-inventory)
9. [Data Flows](#9-data-flows)
10. [AI Flow Mapping](#10-ai-flow-mapping)
11. [Gemini Dependency Audit](#11-gemini-dependency-audit)
12. [SLM Migration Candidates](#12-slm-migration-candidates)
13. [Componentization Plan](#13-componentization-plan)
14. [Technical Debt Findings](#14-technical-debt-findings)
15. [Recommended Migration Roadmap](#15-recommended-migration-roadmap)

---

## 1. Project Overview

| Property | Value |
|---|---|
| **Project Name** | CareerAI-SLM |
| **Backend Framework** | FastAPI (Python 3.x) |
| **Frontend Framework** | React 18 + Vite |
| **Primary Database** | MongoDB Atlas (`ai_career_platform`) |
| **Secondary Database** | SQLite (Assessment module only) |
| **AI Provider** | Google Gemini 1.5 Flash (primary) |
| **AI Fallback** | OpenRouter (meta-llama/llama-3.1-8b-instruct:free) |
| **Authentication** | JWT (HS256) with bcrypt password hashing |
| **Task Queue** | Celery (configured, partially used) |
| **Frontend Port** | 5173 (Vite dev server) |
| **Backend Port** | 8000 (Uvicorn) |

### Directory Layout

```
careerAI-SLM/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI entry point
│   │   ├── core/
│   │   │   ├── database.py          # MongoDB connection + index creation
│   │   │   ├── security.py          # JWT + bcrypt
│   │   │   ├── session_store.py     # Interview session storage
│   │   │   ├── middleware.py        # CORS, error handling
│   │   │   ├── celery_app.py        # Celery config
│   │   │   └── events.py            # Event emission
│   │   ├── models/
│   │   │   ├── auth_schemas.py      # Auth Pydantic models
│   │   │   ├── schemas.py           # Interview + Resume Pydantic models
│   │   │   └── enterprise_schemas.py # Learning + Deployment models
│   │   ├── routes/
│   │   │   ├── auth.py              # /api/auth
│   │   │   ├── interview.py         # /api/interview
│   │   │   ├── resume.py            # /api/resume
│   │   │   ├── assessment.py        # /api/assessment
│   │   │   ├── admin.py             # /api/admin
│   │   │   ├── admin_learning.py    # /api/admin-learning
│   │   │   ├── admin_exams.py       # /api/admin-exams
│   │   │   ├── candidate.py         # /api/candidate
│   │   │   ├── manager.py           # /api/manager
│   │   │   ├── jd_benchmark.py      # /api/admin/jd-benchmarks + /api/candidate/jd-benchmarks
│   │   │   └── notifications.py     # /api/notifications
│   │   ├── services/
│   │   │   ├── ai_gateway.py        # Centralized AI orchestration (Singleton)
│   │   │   ├── interview/           # Interview sub-services
│   │   │   ├── resume/              # Resume sub-services
│   │   │   ├── assessment/          # Assessment sub-services
│   │   │   ├── readiness_engine.py  # Career readiness computation
│   │   │   ├── learning_service.py  # Learning assignment management
│   │   │   ├── analytics_service.py # AI usage analytics
│   │   │   ├── notification_orchestrator.py
│   │   │   ├── admin_service.py
│   │   │   ├── candidate_service.py
│   │   │   ├── skill_engine.py
│   │   │   ├── storage_service.py
│   │   │   ├── vector_service.py
│   │   │   ├── timeline_service.py
│   │   │   ├── audit_service.py
│   │   │   ├── workflow_engine.py
│   │   │   ├── staffing_engine.py
│   │   │   ├── deployment_engine.py
│   │   │   └── system_health_service.py
│   │   └── tasks/                   # Celery background tasks
│   ├── requirements.txt
│   ├── .env
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── main.jsx                 # React DOM entry
│   │   ├── App.jsx                  # Root component + routing
│   │   ├── components/              # Reusable UI components
│   │   ├── pages/                   # Page-level components
│   │   └── context/                 # React context (Auth, Interview, Result, Theme)
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.js
└── docs/
    └── SYSTEM_ARCHITECTURE.md       # This file
```

---

## 2. Purpose of CareerAI

CareerAI is an **Explainable AI-Based Career Readiness Platform** that combines resume analysis, AI-driven interviews, adaptive assessments, and personalized learning paths into a single platform. The system is designed for enterprise use, supporting three roles:

- **Admin** — manages users, skills, projects, benchmarks, exams, and reads org-wide analytics
- **Manager** — monitors team readiness, assigns learning paths, and views employee insights
- **Candidate/Employee** — uploads resumes, takes interviews and assessments, follows learning roadmaps

---

## 3. Business Problem Solved

| Problem | Solution |
|---|---|
| Manual resume screening is inconsistent | AI-powered skill extraction and JD matching with explainable scores |
| Interview quality varies by interviewer | Standardized AI-driven technical interview with rubric-based scoring |
| No objective measure of employee readiness | Composite Readiness Index from 10 weighted signals |
| Learning is not personalized | AI-generated skill gap roadmaps and adaptive assessments |
| Managers lack visibility into team readiness | Manager dashboard with team-wide readiness, skill gaps, and alerts |
| Assessment creation is slow | AI generates questions from uploaded documents (PDF/DOCX/PPTX) |

---

## 4. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (React + Vite)                   │
│  Auth  │  Resume  │  Interview  │  Assessment  │  Dashboards │
└─────────────────────────┬───────────────────────────────────┘
                          │ HTTP/REST (Axios)
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                    BACKEND (FastAPI)                          │
│                                                              │
│  ┌──────────┐ ┌──────────┐ ┌────────────┐ ┌─────────────┐  │
│  │  Routes   │ │ Services │ │  AI Layer  │ │    Core     │  │
│  │  (11)    │ │  (25+)   │ │            │ │  database   │  │
│  │          │ │          │ │ AI Gateway │ │  security   │  │
│  │ auth     │ │interview │ │ (Singleton)│ │  session    │  │
│  │ resume   │ │ resume   │ │     │      │ │  middleware │  │
│  │ assess   │ │ assess   │ │     ▼      │ └─────────────┘  │
│  │ admin    │ │ readiness│ │  Gemini    │                   │
│  │ candidate│ │ learning │ │  1.5 Flash │                   │
│  │ manager  │ │ analytics│ │     │      │                   │
│  │ notif    │ │ notif    │ │  OpenRouter│                   │
│  │ jd_bench │ │ staffing │ │  (fallback)│                   │
│  └──────────┘ └──────────┘ └────────────┘                   │
└─────────────────────────┬───────────────────────────────────┘
                          │
             ┌────────────┴────────────┐
             ▼                         ▼
┌────────────────────┐     ┌──────────────────────┐
│   MongoDB Atlas    │     │   SQLite (local)      │
│ ai_career_platform │     │ assessment_analytics  │
│                    │     │ .db                   │
│  users             │     │                       │
│  resumes           │     │  learner_profiles     │
│  job_descriptions  │     │  assessment_sessions  │
│  analysis_results  │     │  question_performance │
│  interview_sessions│     │  question_bank        │
│  learning_paths    │     └──────────────────────┘
│  course_assignments│
│  notifications     │
│  job_benchmarks    │
│  ai_cache          │
│  llm_usage         │
│  readiness_history │
│  assessments       │
│  audit_logs        │
└────────────────────┘
```

---

## 5. Feature Inventory

### Feature 1: Resume Analysis

| Property | Value |
|---|---|
| **Purpose** | Parse resume, extract skills, match against a Job Description, produce explainable gap analysis |
| **Frontend Pages** | `Home.jsx`, `Upload.jsx`, `Dashboard.jsx`, `Recommendations.jsx`, `Simulation.jsx` |
| **Backend Route** | `routes/resume.py` — `/api/resume/analyze`, `/api/resume/upload` |
| **Backend Services** | `resume/parser.py`, `resume/matching.py`, `resume/weighted_scoring.py`, `resume/explainability.py`, `resume/recommendations.py`, `resume/gemini_service.py`, `resume/learning_roadmap.py`, `resume/simulation_engine.py` |
| **Collections** | `resumes`, `job_descriptions`, `analysis_results` |
| **External Dependencies** | Google Gemini (learning plan generation), YouTube Data API (resource fetch), pdfplumber, python-docx, spaCy, scikit-learn, sentence-transformers |
| **AI Used?** | **Yes** — Gemini for learning plan generation; algorithmic (TF-IDF + semantic similarity) for skill matching/scoring |

---

### Feature 2: AI Interview

| Property | Value |
|---|---|
| **Purpose** | Conduct adaptive technical interviews, evaluate answers in real-time, generate final report |
| **Frontend Pages** | `InterviewSetup.jsx`, `InterviewSession.jsx`, `InterviewReport.jsx` |
| **Backend Route** | `routes/interview.py` — `/api/interview/start/role`, `/api/interview/start/resume`, `/api/interview/answer`, `/api/interview/end`, `/api/interview/report/{id}` |
| **Backend Services** | `interview/interviewer_agent.py`, `interview/llm_service.py` (GeminiService), `interview/evaluation_llm_service.py` (GeminiEvaluationService), `interview/question_generator.py`, `interview/question_llm_service.py` (OpenRouter fallback), `interview/interview_manager.py`, `interview/evaluator.py`, `interview/state_manager.py`, `interview/topic_tracker.py`, `interview/question_router.py`, `interview/followup_generator.py`, `interview/resume_parser.py` |
| **Collections** | `interview_sessions` |
| **External Dependencies** | Google Gemini (question gen + answer eval), OpenRouter (question gen fallback) |
| **AI Used?** | **Yes — Core dependency.** Gemini handles both question generation and answer evaluation. |

---

### Feature 3: AI Assessment

| Property | Value |
|---|---|
| **Purpose** | Generate adaptive multi-type assessments from uploaded documents; grade and track learner performance |
| **Frontend Pages** | `AssessmentDashboard.jsx`, `AssessmentSession.jsx`, `AssessmentResults.jsx` |
| **Backend Route** | `routes/assessment.py` — `/api/assessment/generate/adaptive`, `/api/assessment/grade/adaptive`, `/api/assessment/export/pdf` |
| **Backend Services** | `assessment/engine.py` (AdaptiveAssessmentEngine, AdvancedQuestionGenerator, AdvancedGradingEngine), `assessment/report_generator.py` |
| **Collections** | `assessments`; SQLite: `learner_profiles`, `assessment_sessions`, `question_performance`, `question_bank` |
| **External Dependencies** | Google Gemini (question generation), PyMuPDF (fitz), python-docx, python-pptx, thefuzz |
| **AI Used?** | **Yes** — Gemini generates all questions from document content. Grading is algorithmic (exact match + fuzzy similarity). |

---

### Feature 4: Learning Paths

| Property | Value |
|---|---|
| **Purpose** | Assign, track, and complete learning paths and courses |
| **Frontend Pages** | `CandidateDashboard.jsx` (learning section), `ProgressDashboard.jsx` |
| **Backend Route** | `routes/admin_learning.py` — `/api/admin-learning/assign`, `/api/admin-learning/learning-paths`, `routes/candidate.py` — `/api/candidate/learning/*` |
| **Backend Services** | `learning_service.py`, `notification_orchestrator.py` |
| **Collections** | `learning_paths`, `course_assignments`, `path_assignments` |
| **External Dependencies** | YouTube Data API (resource fetching in resume/youtube_service.py) |
| **AI Used?** | **Indirectly** — AI-generated roadmap steps come from resume analysis; assignment management itself is non-AI |

---

### Feature 5: Notifications

| Property | Value |
|---|---|
| **Purpose** | Deliver and track in-app notifications for assignments, alerts, and events |
| **Frontend Pages** | `NotificationBell.jsx` (all pages) |
| **Backend Route** | `routes/notifications.py` — `/api/notifications` |
| **Backend Services** | `notification_orchestrator.py` |
| **Collections** | `notifications` |
| **External Dependencies** | None |
| **AI Used?** | **No** |

---

### Feature 6: Readiness Engine

| Property | Value |
|---|---|
| **Purpose** | Compute a 10-component weighted composite readiness index per employee |
| **Frontend Pages** | `CandidateDashboard.jsx`, `AdminDashboard.jsx`, `ManagerDashboard.jsx` |
| **Backend Route** | `routes/admin.py` — `/api/admin/readiness/compute`, `/api/admin/readiness/compute-all` |
| **Backend Services** | `readiness_engine.py` (ReadinessEngine) |
| **Collections** | `analysis_results`, `interview_sessions`, `exam_assignments`, `resumes`, `roadmaps`, `readiness_history` |
| **External Dependencies** | None |
| **AI Used?** | **No** — Pure algorithmic computation using MongoDB data. 10 components: resume quality (15%), ATS benchmark (10%), exam performance (15%), interview performance (20%), roadmap completion (10%), skill match (10%), learning consistency (8%), recent activity (5%), improvement velocity (4%), discipline (3%). |

---

### Feature 7: Analytics

| Property | Value |
|---|---|
| **Purpose** | Track LLM token usage, latency, cost estimates; org-wide readiness trends |
| **Frontend Pages** | `AdminDashboard.jsx` (stats section) |
| **Backend Route** | `routes/admin.py` — `/api/admin/stats/llm-usage`, `/api/admin/stats/overview`, `/api/admin/stats/monitoring` |
| **Backend Services** | `analytics_service.py` |
| **Collections** | `llm_usage`, `ai_cache`, `readiness_history` |
| **External Dependencies** | None |
| **AI Used?** | **No** |

---

### Feature 8: Admin Dashboard

| Property | Value |
|---|---|
| **Purpose** | User management, skill search, project/staffing ops, audit logs, benchmark management |
| **Frontend Pages** | `AdminDashboard.jsx`, `UserManagement.jsx`, `AdminSkillSearch.jsx`, `JDBenchmarks.jsx`, `BenchMonitor.jsx`, `ProjectOperations.jsx`, `AdminUserProfile.jsx` |
| **Backend Route** | `routes/admin.py` — 40+ endpoints; `routes/admin_exams.py`; `routes/jd_benchmark.py` |
| **Backend Services** | `admin_service.py`, `skill_engine.py`, `staffing_engine.py`, `deployment_engine.py`, `readiness_engine.py`, `audit_service.py` |
| **Collections** | `users`, `audit_logs`, `job_benchmarks`, `readiness_history` |
| **External Dependencies** | Google Gemini (via AI Gateway for JD skill extraction) |
| **AI Used?** | **Yes** — only for JD benchmark skill extraction |

---

### Feature 9: Manager Dashboard

| Property | Value |
|---|---|
| **Purpose** | View team readiness, skill distribution, assign learning paths, receive alerts |
| **Frontend Pages** | `ManagerDashboard.jsx` |
| **Backend Route** | `routes/manager.py` — `/api/manager/dashboard`, `/api/manager/team-readiness`, `/api/manager/team-skills`, `/api/manager/alerts` |
| **Backend Services** | `readiness_engine.py`, `learning_service.py` |
| **Collections** | `users`, `readiness_history`, `analysis_results`, `interview_sessions`, `exam_assignments` |
| **External Dependencies** | None |
| **AI Used?** | **No** |

---

### Feature 10: Candidate Dashboard

| Property | Value |
|---|---|
| **Purpose** | Employee self-service: resume upload, skills, progress, learning, exams, JD benchmarks, AI Copilot |
| **Frontend Pages** | `CandidateDashboard.jsx`, `ProgressDashboard.jsx`, `ExamHub.jsx`, `JDBenchmarkCompare.jsx` |
| **Backend Route** | `routes/candidate.py` — 30+ endpoints |
| **Backend Services** | `candidate_service.py`, `readiness_engine.py`, `learning_service.py` |
| **Collections** | `users`, `resumes`, `analysis_results`, `course_assignments`, `path_assignments`, `roadmaps` |
| **External Dependencies** | None (Copilot uses AI Gateway) |
| **AI Used?** | **Yes** — Career Copilot chat uses AI Gateway |

---

## 6. Route Inventory

### `/api/auth` — auth.py

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/login` | User login, returns JWT |
| GET | `/api/auth/me` | Get current user profile |
| POST | `/api/auth/change-password` | Change user password |
| POST | `/api/auth/logout` | Logout (client-side JWT invalidation) |

> Note: `/api/auth/register` exists in code but is disabled in production (commented out).

---

### `/api/interview` — interview.py

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/interview/start/role` | Start interview for a specific role |
| POST | `/api/interview/start/resume` | Start interview from uploaded resume |
| POST | `/api/interview/answer` | Submit answer, receive evaluation + next question |
| POST | `/api/interview/end` | End interview, generate final report |
| GET | `/api/interview/report/{session_id}` | Retrieve interview report |
| GET | `/api/interview/sessions` | List user's interview sessions |
| GET | `/api/interview/sessions/{session_id}/mongodb` | Raw session data |
| DELETE | `/api/interview/sessions/{session_id}` | Delete session |

---

### `/api/resume` — resume.py

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/resume/analyze` | Analyze resume against JD, return match scores |
| POST | `/api/resume/upload` | Upload resume file (PDF/DOCX) |
| GET | `/api/resume/resumes` | List user's resumes |
| GET | `/api/resume/jds` | List user's job descriptions |
| GET | `/api/resume/analysis-results` | List analysis results |
| GET | `/api/resume/resumes/{id}` | Get specific resume |
| GET | `/api/resume/jds/{id}` | Get specific JD |
| GET | `/api/resume/analysis-results/{id}` | Get specific analysis |
| DELETE | `/api/resume/resumes/{id}` | Delete resume |
| DELETE | `/api/resume/analysis-results/{id}` | Delete analysis result |

---

### `/api/assessment` — assessment.py

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/assessment/health` | Assessment service health check |
| GET | `/api/assessment/learner/profile/{id}` | Get learner profile (from SQLite) |
| POST | `/api/assessment/generate/adaptive` | Generate adaptive assessment from document |
| POST | `/api/assessment/grade/adaptive` | Grade submitted assessment |
| POST | `/api/assessment/export/pdf` | Export assessment results as PDF |

---

### `/api/admin` — admin.py (40+ endpoints)

| Group | Key Paths |
|---|---|
| **Stats** | `/stats/overview`, `/stats/employees`, `/stats/activity`, `/stats/score-trends`, `/stats/monitoring`, `/stats/llm-usage` |
| **Users** | `GET /users`, `GET /users/{id}/profile`, `PATCH /users/{id}/reset-password`, `DELETE /users/{id}/delete` |
| **Skills** | `GET /skills/search`, `GET /skills/all` |
| **Readiness** | `POST /readiness/compute`, `POST /readiness/compute-all` |
| **Staffing** | `GET /projects`, `POST /projects/{id}/staffing-*` |
| **Audit** | `GET /audit-logs` |

---

### `/api/admin-learning` — admin_learning.py

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/admin-learning/assign` | Assign learning path to user |
| GET | `/api/admin-learning/assignments` | List all assignments |
| GET | `/api/admin-learning/org-metrics` | Org-wide learning metrics |
| CRUD | `/api/admin-learning/learning-paths` | Manage learning path catalog |
| GET | `/api/admin-learning/interventions` | At-risk learner interventions |
| GET | `/api/admin-learning/stagnant-learners` | Learners with no progress |

---

### `/api/admin-exams` — admin_exams.py

| Group | Key Paths |
|---|---|
| **Exam Management** | CRUD `/api/admin-exams/exams` |
| **Assignments** | CRUD `/api/admin-exams/assigned-exams` |
| **Bench** | `GET /api/admin-exams/bench-employees` |

---

### `/api/candidate` — candidate.py (30+ endpoints)

| Group | Key Paths |
|---|---|
| **Skills** | CRUD `/api/candidate/skills` |
| **Profile** | `GET/POST /api/candidate/profile`, `GET /api/candidate/dashboard` |
| **Resume** | `POST /api/candidate/resume/upload`, `GET /api/candidate/resume/history` |
| **Learning** | `GET /api/candidate/learning/assignments`, `GET /api/candidate/learning/paths` |
| **Roadmap** | CRUD `/api/candidate/roadmap` |
| **Copilot** | `POST /api/candidate/copilot/chat` |

---

### `/api/manager` — manager.py

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/manager/dashboard` | Manager dashboard data |
| GET | `/api/manager/team-readiness` | Team readiness scores |
| GET | `/api/manager/team-skills` | Team skill distribution |
| GET | `/api/manager/alerts` | Team alerts and risks |
| GET | `/api/manager/employees/{id}/insights` | Employee detail |
| GET | `/api/manager/employees/{id}/resume` | Employee latest resume |
| GET | `/api/manager/employees/{id}/learning` | Employee learning status |
| GET/POST | `/api/manager/learning-paths` | Assign learning paths |

---

### `/api/notifications` — notifications.py

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/notifications` | List user notifications |
| GET | `/api/notifications/unread-count` | Count unread |
| PATCH | `/api/notifications/{id}/read` | Mark one as read |
| POST | `/api/notifications/read-all/mark` | Mark all as read |
| DELETE | `/api/notifications/{id}` | Delete notification |

---

### JD Benchmarks — jd_benchmark.py

| Method | Path | Role |
|---|---|---|
| GET | `/api/admin/jd-benchmarks` | Admin: list all benchmarks |
| POST | `/api/admin/jd-benchmarks` | Admin: create benchmark (triggers AI skill extraction) |
| DELETE | `/api/admin/jd-benchmarks/{id}` | Admin: delete benchmark |
| GET | `/api/candidate/jd-benchmarks` | Candidate: list benchmarks (no description) |
| GET | `/api/candidate/jd-benchmarks/{id}/compare` | Candidate: compare resume vs benchmark |

---

## 7. Service Inventory

### Interview Services (`backend/app/services/interview/`)

| Service | Purpose | Has AI? |
|---|---|---|
| `llm_service.py` (GeminiService) | Answer evaluation + question generation | **Yes — Gemini** |
| `evaluation_llm_service.py` (GeminiEvaluationService) | Secondary rubric-based answer evaluation | **Yes — Gemini** |
| `question_llm_service.py` (OpenRouterQuestionService) | Question generation fallback | **Yes — OpenRouter** |
| `interviewer_agent.py` (InterviewerAgent) | Orchestrates interview stages, manages memory and flow | Routes to AI services |
| `interview_manager.py` | Session lifecycle management | No |
| `evaluator.py` | Evaluation pipeline coordinator | No (calls LLM services) |
| `question_generator.py` | Question generation strategy router | No (calls LLM services) |
| `question_router.py` | Routes questions by interview stage | No |
| `state_manager.py` | Tracks conversation history and interview state | No |
| `topic_tracker.py` | Tracks covered/uncovered topics | No |
| `followup_generator.py` | Generates follow-up question context | No |
| `resume_parser.py` | Extracts resume text for interview context | No |

---

### Resume Services (`backend/app/services/resume/`)

| Service | Purpose | Has AI? |
|---|---|---|
| `gemini_service.py` | Generate learning plans for missing skills | **Yes — Gemini (+ OpenRouter fallback)** |
| `parser.py` | Extract structured data from PDF/DOCX resumes | No (pdfplumber, docx) |
| `matching.py` | Skill overlap, category overlap, TF-IDF, semantic similarity | No (scikit-learn, sentence-transformers) |
| `weighted_scoring.py` | Final composite match score | No |
| `recommendations.py` | Career improvement suggestions | No |
| `learning_roadmap.py` | Build personalized roadmap from skill gaps | No (calls gemini_service) |
| `explainability.py` | Human-readable score explanations | No |
| `evaluation.py` | Resume quality evaluation | No |
| `simulation_engine.py` | Simulate score improvement scenarios | No |
| `youtube_service.py` | Fetch YouTube learning videos | No (YouTube Data API) |
| `resource_service.py` | Manage learning resources | No |
| `onet_skills.py` | O*NET skill taxonomy reference | No (data file) |
| `onet_categories.py` | Skill category mapping | No (data file) |
| `config.py` | API key + model configuration for resume module | No |
| `utils.py` | Helper utilities | No |

---

### Assessment Services (`backend/app/services/assessment/`)

| Service | Purpose | Has AI? |
|---|---|---|
| `engine.py` (AdvancedQuestionGenerator) | Generate MCQ/SAQ/Essay/T-F/Fill-blank questions from document content | **Yes — Gemini** |
| `engine.py` (AdaptiveAssessmentEngine) | Orchestrates adaptive question distribution based on learner profile | Routes to generator |
| `engine.py` (AdvancedGradingEngine) | Grade assessments (exact match + fuzzy string similarity) | No |
| `engine.py` (DatabaseManager) | Manages SQLite learner profiles and question bank | No |
| `report_generator.py` | Generate PDF assessment reports | No |

---

### Core Services (`backend/app/services/`)

| Service | Purpose | Has AI? |
|---|---|---|
| `ai_gateway.py` (AIGateway, Singleton) | Centralized AI: provider abstraction, token tracking, MongoDB cache, usage logging | **Yes — Gemini** |
| `readiness_engine.py` (ReadinessEngine) | 10-component composite readiness index computation | **No** |
| `learning_service.py` | Learning path and course assignment CRUD | No |
| `analytics_service.py` | LLM usage stats and org analytics | No |
| `notification_orchestrator.py` | Create and deliver notifications | No |
| `admin_service.py` | Admin operations (stats, user management) | No |
| `candidate_service.py` | Candidate profile and dashboard data | No |
| `skill_engine.py` | Skill search, taxonomy management | No |
| `storage_service.py` | File storage for resumes, JDs, interview sessions | No |
| `vector_service.py` | Vector/embedding operations | No |
| `timeline_service.py` | User activity timeline | No |
| `audit_service.py` | Audit log writes and reads | No |
| `workflow_engine.py` | Business workflow orchestration | No |
| `staffing_engine.py` | Project staffing recommendations | No |
| `deployment_engine.py` | Deployment readiness gates | No |
| `system_health_service.py` | System health monitoring | No |

---

## 8. Database Inventory

### MongoDB Collections (`ai_career_platform`)

---

#### `users`
| Property | Value |
|---|---|
| **Purpose** | All user accounts (candidates, managers, admins) |
| **Key Fields** | `_id`, `email` (unique), `password_hash`, `full_name`, `role` (candidate/manager/admin), `skills[]`, `is_active`, `created_at` |
| **Created By** | `auth.py` /register |
| **Read By** | auth, admin, manager, candidate, readiness_engine |
| **Updated By** | auth (password change), admin (user management), candidate (profile) |
| **Relationships** | Referenced by nearly all other collections via `user_id` |
| **Indexes** | Unique on `email` |

---

#### `resumes`
| Property | Value |
|---|---|
| **Purpose** | Uploaded resume files and extracted data |
| **Key Fields** | `_id`, `user_id`, `original_filename`, `extracted_text`, `extracted_data{}`, `skills[]`, `categories{}`, `uploaded_at` |
| **Created By** | `resume.py` /upload, `candidate.py` /resume/upload |
| **Read By** | resume analysis, interview manager, readiness_engine, manager dashboard |
| **Updated By** | resume re-upload |
| **Relationships** | `user_id` → `users._id` |
| **Indexes** | `user_id`, `uploaded_at`, compound `(user_id, uploaded_at)` |

---

#### `job_descriptions`
| Property | Value |
|---|---|
| **Purpose** | Job description text uploaded for resume matching |
| **Key Fields** | `_id`, `user_id`, `title`, `company`, `description_text`, `skills[]`, `categories{}`, `created_at` |
| **Created By** | `resume.py` /analyze (inline JD input) |
| **Read By** | resume analysis |
| **Updated By** | Never updated |
| **Relationships** | `user_id` → `users._id` |
| **Indexes** | `user_id`, `created_at`, compound `(user_id, created_at)` |

---

#### `analysis_results`
| Property | Value |
|---|---|
| **Purpose** | Resume vs JD match results |
| **Key Fields** | `_id`, `user_id`, `resume_id`, `jd_id`, `final_score`, `final_readiness_score`, `matched_skills[]`, `missing_skills[]`, `recommendations{}`, `analyzed_at` |
| **Created By** | `resume.py` /analyze |
| **Read By** | candidate dashboard, readiness_engine, JD benchmark compare, manager dashboard |
| **Updated By** | Never updated |
| **Relationships** | `user_id` → `users`, `resume_id` → `resumes`, `jd_id` → `job_descriptions` |
| **Indexes** | `user_id`, `resume_id`, `jd_id`, `analyzed_at` |

---

#### `interview_sessions`
| Property | Value |
|---|---|
| **Purpose** | Full interview session records: state, transcript, final report |
| **Key Fields** | `_id`, `session_id` (unique UUID), `user_id`, `interview_type`, `role`, `current_question`, `transcript[]`, `final_report{}`, `status` (active/completed/abandoned), `created_at` |
| **Created By** | `interview.py` /start |
| **Read By** | interview report, readiness_engine, analytics, manager dashboard |
| **Updated By** | interview.py /answer (each question), /end (final report) |
| **Relationships** | `user_id` → `users._id` |
| **Indexes** | Unique on `session_id`, `user_id`, `status`, `created_at` |

---

#### `learning_paths`
| Property | Value |
|---|---|
| **Purpose** | Learning path catalog created by admins |
| **Key Fields** | `_id`, `title`, `description`, `items[]`, `created_by`, `is_active`, `created_at` |
| **Created By** | `admin_learning.py` |
| **Read By** | admin, manager, candidate |
| **Updated By** | admin |
| **Relationships** | `created_by` → `users._id` |
| **Indexes** | `created_by`, `is_active` (sparse) |

---

#### `course_assignments`
| Property | Value |
|---|---|
| **Purpose** | Individual course assignments to employees |
| **Key Fields** | `_id`, `user_id`, `assigned_by`, `title`, `status` (pending/in_progress/completed), `deadline`, `score`, `submitted_at`, `assigned_at` |
| **Created By** | `admin_learning.py` /assign |
| **Read By** | candidate, manager, readiness_engine |
| **Updated By** | candidate (status/score updates) |
| **Relationships** | `user_id` → `users`, `assigned_by` → `users` |
| **Indexes** | `user_id`, `assigned_by`, `status`, `deadline`, compound `(user_id, assigned_at)` |

---

#### `path_assignments`
| Property | Value |
|---|---|
| **Purpose** | Learning path assignments (path-level, not course-level) |
| **Key Fields** | `_id`, `user_id`, `path_id`, `status`, `progress_percentage` |
| **Created By** | `admin_learning.py` /assign |
| **Read By** | candidate, admin |
| **Updated By** | candidate (progress) |
| **Relationships** | `user_id` → `users`, `path_id` → `learning_paths` |
| **Indexes** | `user_id`, `path_id`, `status` |

---

#### `notifications`
| Property | Value |
|---|---|
| **Purpose** | In-app notifications |
| **Key Fields** | `_id`, `user_id`, `title`, `message`, `is_read`, `created_at` |
| **Created By** | `notification_orchestrator.py` |
| **Read By** | `notifications.py` route |
| **Updated By** | notifications.py /read endpoints |
| **Relationships** | `user_id` → `users._id` |

---

#### `job_benchmarks`
| Property | Value |
|---|---|
| **Purpose** | Admin-defined benchmark job descriptions for candidate comparison |
| **Key Fields** | `_id`, `role`, `description`, `required_skills[]`, `nice_to_have_skills[]`, `experience_years`, `uploaded_by`, `created_at` |
| **Created By** | `jd_benchmark.py` POST (admin) — AI extracts skills from description |
| **Read By** | admin, candidate comparison |
| **Updated By** | Never updated |
| **Relationships** | `uploaded_by` → `users._id` |

---

#### `ai_cache`
| Property | Value |
|---|---|
| **Purpose** | MongoDB-based LLM response cache (1-hour TTL) |
| **Key Fields** | `prompt_hash` (Python hash), `response{}`, `timestamp`, `user_id` |
| **Created By** | `ai_gateway.py` on every cache miss |
| **Read By** | `ai_gateway.py` on every AI call |
| **Updated By** | `ai_gateway.py` (upsert) |
| **Relationships** | `user_id` → `users._id` |

---

#### `llm_usage`
| Property | Value |
|---|---|
| **Purpose** | Track every AI API call: tokens, latency, cost estimate |
| **Key Fields** | `_id`, `user_id`, `task_type`, `tokens`, `latency_ms`, `timestamp`, `cost_estimate` |
| **Created By** | `ai_gateway.py` after each successful AI call |
| **Read By** | `analytics_service.py`, admin stats |
| **Updated By** | Never |
| **Relationships** | `user_id` → `users._id` |

---

#### `readiness_history`
| Property | Value |
|---|---|
| **Purpose** | Persisted readiness scores per user with rolling 30-point history |
| **Key Fields** | `user_id`, `current_score`, `current_level`, `components{}`, `computed_at`, `history[]` (last 30 entries) |
| **Created By** | `readiness_engine.py` compute |
| **Read By** | admin, manager, candidate dashboards |
| **Updated By** | readiness_engine (upsert on each compute, 1-hour cache) |
| **Relationships** | `user_id` → `users._id` |

---

#### `audit_logs`
| Property | Value |
|---|---|
| **Purpose** | Immutable audit trail of admin and system actions |
| **Key Fields** | `_id`, `user_id`, `action`, `timestamp`, `details{}` |
| **Created By** | `audit_service.py` |
| **Read By** | admin audit log view |
| **Updated By** | Never |
| **Relationships** | `user_id` → `users._id` |

---

### SQLite Database (`assessment_analytics.db`)

> **Location:** Backend root directory — NOT in MongoDB. This is the assessment module's own embedded database.

| Table | Purpose |
|---|---|
| `learner_profiles` | Learner performance history, knowledge areas, difficulty preferences, streaks |
| `assessment_sessions` | Completed assessment sessions with scores and answers |
| `question_performance` | Per-question performance analytics |
| `question_bank` | AI-generated questions with draft/approved/rejected status |

---

## 9. Data Flows

### 9.1 Resume Upload and Analysis

```
User (uploads PDF/DOCX + pastes JD text)
        │
        ▼
POST /api/resume/analyze
        │
        ▼
resume/parser.py
  extract_text_from_pdf() or extract_text_from_docx()
  extract_sections() → skills, experience, education
        │
        ▼
resume/matching.py
  skill_overlap_score()    → exact skill matches
  tfidf_similarity()       → text-based similarity
  semantic_similarity()    → sentence-transformer embeddings
        │
        ▼
resume/weighted_scoring.py
  calculate_weighted_skill_score() → final_score (0-100)
        │
        ▼
resume/explainability.py
  classify_missing_skills()  → categorize gaps
  generate_score_breakdown() → component scores
  generate_explanation()     → human-readable narrative
        │
        ▼
resume/gemini_service.py (AI CALL)
  generate_learning_plan_batch(missing_skills)
  → Gemini generates roadmap steps for each missing skill
        │
        ▼
DB: INSERT analysis_results
DB: INSERT/UPDATE resumes
        │
        ▼
Frontend: Dashboard.jsx, Recommendations.jsx
  Display: match score, matched skills, missing skills,
           gap classification, learning roadmap
```

---

### 9.2 AI Interview Flow

```
User selects role OR uploads resume for interview
        │
        ▼
POST /api/interview/start/role (or /start/resume)
  interview_manager.py → create session
  state_manager.py → initialize stage: "intro"
  DB: INSERT interview_sessions (status: active)
        │
        ▼
For each question-answer cycle:

        ▼
POST /api/interview/answer  {session_id, answer}
        │
        ├─► evaluator.py → evaluation_llm_service.py (AI CALL)
        │     GeminiEvaluationService.evaluate_answer()
        │     → Gemini scores: correctness, completeness,
        │       technical_depth, clarity (0-3 each), feedback
        │     → Fallback: llm_service.py GeminiService
        │
        ├─► topic_tracker.py → mark topic as covered
        │
        ├─► state_manager.py → advance stage if needed
        │
        ├─► question_router.py → determine next stage
        │
        └─► llm_service.py (AI CALL)
              GeminiService.generate_question()
              → Gemini generates next question based on:
                stage, role, resume, covered topics,
                previous Q&A context
              → Fallback: OpenRouter (question_llm_service.py)
              → Final fallback: hardcoded stage questions
        │
        ▼
DB: UPDATE interview_sessions
  transcript.push({question, answer, evaluation})
        │
        ▼
When all stages complete:

        ▼
POST /api/interview/end
  interviewer_agent.py → compile final_report
  {overall_score, per-stage scores, strengths, weaknesses,
   topic coverage, recommendation}
  DB: UPDATE interview_sessions (status: completed, final_report)
        │
        ▼
GET /api/interview/report/{session_id}
Frontend: InterviewReport.jsx
```

---

### 9.3 AI Assessment Flow

```
Admin uploads document (PDF/DOCX/PPTX) with topic content
        │
        ▼
POST /api/assessment/generate/adaptive  {document, learner_id}
        │
        ▼
assessment/engine.py → AdaptiveAssessmentEngine
  1. Load LearnerProfile from SQLite
     (or create new profile)
  2. _calculate_question_distribution()
     → Adapts difficulty weights based on learner's
       past average score:
       - score < 50%: 60% beginner, 30% intermediate
       - score > 85%: 50% advanced, 20% expert
       - default: config distribution
  3. AdvancedQuestionGenerator.generate_batched_questions()
     → Builds prompt with distribution spec
     → GEMINI API CALL → returns JSON array of questions
       (MCQ, SAQ, Essay, True/False, Fill-blank)
     → Questions stored in SQLite question_bank (draft status)
        │
        ▼
Frontend: AssessmentSession.jsx
  Candidate answers questions
        │
        ▼
POST /api/assessment/grade/adaptive  {questions, answers}
        │
        ▼
AdvancedGradingEngine.grade_assessment()
  MCQ/True-False: exact string match
  SAQ/Essay/Fill-blank: thefuzz token_sort_ratio >= 0.70
  → NO AI CALL — purely algorithmic grading
        │
        ▼
SQLite: UPDATE learner_profiles (performance history)
SQLite: INSERT assessment_sessions
        │
        ▼
Frontend: AssessmentResults.jsx → performance analytics,
          knowledge area breakdown, adaptive recommendations
```

---

### 9.4 Learning Path Assignment Flow

```
Admin creates learning path
        │
        ▼
POST /api/admin-learning/learning-paths
  DB: INSERT learning_paths
        │
Manager assigns path to employee
        │
        ▼
POST /api/admin-learning/assign  {user_id, path_id}
        │
        ▼
learning_service.py → assign path
  DB: INSERT path_assignments {user_id, path_id, status: pending}
        │
notification_orchestrator.py
  DB: INSERT notifications {user_id, "New learning path assigned"}
        │
        ▼
Employee receives notification
  GET /api/notifications → NotificationBell.jsx
        │
Employee starts learning
  GET /api/candidate/learning/paths
  PATCH progress updates → DB: UPDATE path_assignments
        │
        ▼
readiness_engine.py (on next compute)
  roadmap_completion component updated from path progress
  DB: UPSERT readiness_history
```

---

## 10. AI Flow Mapping

```
┌─────────────────────────────────────────────────────────────┐
│                    AI CALL MAP                               │
│                                                              │
│  Feature             Service                 AI Provider     │
│  ──────────────────  ──────────────────────  ─────────────  │
│                                                              │
│  Resume Learning     resume/gemini_service   Gemini 1.5 Flash│
│  Plans               generate_learning_      (+ OpenRouter   │
│                      plan_batch()            fallback)       │
│                      SDK: google.generativeai               │
│                      [OLD SDK — GenerativeModel]            │
│                                                              │
│  Interview Answer    interview/evaluation_   Gemini 1.5 Flash│
│  Evaluation          llm_service             (no fallback)  │
│                      GeminiEvaluationService                │
│                      SDK: google.genai [NEW SDK]            │
│                                                              │
│  Interview Answer    interview/llm_service   Gemini 1.5 Flash│
│  Evaluation (2nd)    GeminiService           (fallback only)│
│  [DUPLICATE]         evaluate_answer()                      │
│                      SDK: google.genai [NEW SDK]            │
│                                                              │
│  Interview Question  interview/llm_service   Gemini 1.5 Flash│
│  Generation          GeminiService           OpenRouter     │
│                      generate_question()     (fallback)     │
│                      SDK: google.genai [NEW SDK]            │
│                                                              │
│  Assessment          assessment/engine       Gemini 1.5 Flash│
│  Question Generation AdvancedQuestionGen     (no fallback)  │
│                      generate_batched_       [OLD SDK]      │
│                      questions()                            │
│                                                              │
│  JD Benchmark        routes/jd_benchmark     Gemini 1.5 Flash│
│  Skill Extraction    _extract_skills()       via AI Gateway │
│                      → ai_gateway.py                        │
│                                                              │
│  Career Copilot      candidate.py /copilot   Gemini via     │
│                      → ai_gateway.py         AI Gateway     │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### AI Gateway Architecture

```python
# ai_gateway.py — Singleton Pattern
class AIGateway:
    def generate_content(prompt, user_id, task_type, use_cache=True):
        # 1. Check MongoDB ai_cache (hash-based, 1-hour TTL)
        # 2. Call Gemini via genai.Client (NEW SDK)
        # 3. Insert into llm_usage (tokens, latency, cost)
        # 4. Store in ai_cache (upsert)
        # Returns: {text, provider, model, usage: {tokens, latency_ms}}
```

---

## 11. Gemini Dependency Audit

### Complete AI Call Inventory

| # | File | Function | Purpose | Input | Output | SDK | Risk if Removed |
|---|---|---|---|---|---|---|---|
| 1 | `services/resume/gemini_service.py` | `generate_learning_plan_batch()` | Generate learning roadmap for missing skills | `List[str]` (skill names) | `List[{skill, recommendation, roadmap_steps, estimated_time, career_impact}]` | `google.generativeai` (OLD) | Static fallback exists. **Medium** — learning plans degrade to generic |
| 2 | `services/interview/evaluation_llm_service.py` | `GeminiEvaluationService.evaluate_answer()` | Rubric-based interview answer scoring | question, answer, interview_type, stage, role, resume_summary | `{correctness, completeness, technical_depth, clarity, total_score, feedback, strengths, weaknesses}` | `google.genai` (NEW) | Returns `None` on failure → falls back to #3. **High** — quality degrades |
| 3 | `services/interview/llm_service.py` | `GeminiService.evaluate_answer()` | Primary interview answer scoring | question, answer, interview_type, context, role, stage | Same schema as #2 | `google.genai` (NEW) | Hardcoded fallback scores. **High** — all evaluation becomes dummy |
| 4 | `services/interview/llm_service.py` | `GeminiService.generate_question()` | Generate next interview question | stage, role, resume, previous Q&A, topics_covered | `{question, question_type, target_topic, reason}` | `google.genai` (NEW) | Hardcoded fallback questions per stage. **High** — interview quality degrades severely |
| 5 | `services/assessment/engine.py` | `AdvancedQuestionGenerator.generate_batched_questions()` | Generate assessment questions from document content | document text (up to 8000 chars), distribution spec | `List[Question]` (MCQ, SAQ, Essay, T/F, Fill-blank) | `google.generativeai` (OLD) | Returns empty list — assessment generation fails completely. **Critical** |
| 6 | `services/assessment/engine.py` | `AdvancedQuestionGenerator.generate_questions_by_difficulty()` | Generate single-type questions at one difficulty | content, difficulty, question_type, count, learning_objective | `List[Question]` | `google.generativeai` (OLD) | Returns empty list. **Critical** |
| 7 | `routes/jd_benchmark.py` | `_extract_skills()` | Extract required/nice-to-have skills from JD text | JD text, role name | `{required_skills[], nice_to_have_skills[], experience_years}` | via `ai_gateway.py` → `google.genai` (NEW) | Returns empty skill lists. **Medium** — benchmark still created, skills just empty |
| 8 | `services/ai_gateway.py` | `AIGateway.generate_content()` | Central AI dispatch (used by copilot + JD benchmark) | prompt, user_id, task_type | `{text, provider, model, usage}` | `google.genai` (NEW) | Returns error dict. **Medium** — copilot fails gracefully |

---

### SDK Version Fragmentation

> **Critical observation:** Two different Gemini SDKs are used in the same project.

| SDK | Import | Used In | Notes |
|---|---|---|---|
| **OLD** (`google-generativeai`) | `import google.generativeai as genai` | `resume/gemini_service.py`, `assessment/engine.py` | Uses `genai.GenerativeModel()`, `genai.configure()`. Being deprecated by Google. |
| **NEW** (`google-genai`) | `from google import genai` | `interview/llm_service.py`, `interview/evaluation_llm_service.py`, `ai_gateway.py` | Uses `genai.Client()`, async `client.aio.models.generate_content()`. Current recommended SDK. |

Both SDKs are installed simultaneously via `requirements.txt`. This is a fragmentation risk.

---

### Fallback Chain

```
AI Call
    │
    ├─► Gemini 1.5 Flash (PRIMARY)
    │       │ success → return result
    │       │ failure (quota/network/timeout) ↓
    │
    ├─► OpenRouter (SECONDARY — only interview questions + resume learning plans)
    │   model: meta-llama/llama-3.1-8b-instruct:free
    │       │ success → return result
    │       │ failure ↓
    │
    └─► Static Fallback (TERTIARY)
        Resume learning plans: generic "Learn X basics → Build project → Advanced X"
        Interview questions:   hardcoded stage-specific question strings
        Interview evaluation:  fixed scores {correctness:1, completeness:1, ...total:5}
        Assessment questions:  EMPTY LIST (no fallback — assessment breaks)
        JD skill extraction:   empty skill arrays (benchmark created with no skills)
```

---

## 12. SLM Migration Candidates

### Classification Framework

| Group | Criteria |
|---|---|
| **A — Migrate First** | Structured JSON output, predictable schema, domain-specific but not creatively open-ended, no nuanced judgment required |
| **B — Migrate Later** | Requires moderate reasoning, context-dependent, benefits from larger model but could work with fine-tuned SLM |
| **C — Keep on LLM** | Requires open-ended qualitative judgment, feedback quality is user-visible, errors are highly consequential |

---

### Group A — Migrate to SLM Immediately

#### A1: Resume Learning Plan Generation
- **File:** `services/resume/gemini_service.py:generate_learning_plan_batch()`
- **Prompt Type:** "Given skill names, return structured JSON learning plan"
- **Output Schema:** Fixed — `{skill, recommendation, roadmap_steps[], estimated_time, career_impact}`
- **Why SLM is fine:** The output is a structured template. A well-instructed SLM can fill in roadmap steps for known tech skills. The task is knowledge retrieval, not reasoning.
- **Risk:** Low — static fallback already exists; users rarely notice generic learning plans
- **Migration Approach:** Replace `genai.GenerativeModel(GEMINI_MODEL)` with SLM endpoint. Same prompt structure works.

#### A2: JD Benchmark Skill Extraction
- **File:** `routes/jd_benchmark.py:_extract_skills()` via `ai_gateway.py`
- **Prompt Type:** "Extract skill lists from job description text, return JSON"
- **Output Schema:** Fixed — `{required_skills[], nice_to_have_skills[], experience_years}`
- **Why SLM is fine:** Skill extraction from job descriptions is well-defined NLP. A small model fine-tuned on JDs can handle this reliably.
- **Risk:** Low — failed extraction just creates empty skill lists (benchmark still functions)
- **Migration Approach:** Replace AI Gateway Gemini call with SLM call for `task_type="jd_skill_extraction"`.

#### A3: Assessment Question Generation
- **File:** `services/assessment/engine.py:AdvancedQuestionGenerator`
- **Prompt Type:** "Given document content + distribution spec, generate N questions of type X at difficulty Y"
- **Output Schema:** Fixed JSON — `{questions: [{question_text, question_type, correct_answer, options[], hint, explanation, knowledge_area, estimated_time_seconds}]}`
- **Why SLM is fine:** The document content is always provided in-context. Questions are generated from the material, not from the model's parametric knowledge. A quantized SLM with a long context window can handle this.
- **Risk:** Medium — assessment breaks if SLM returns malformed JSON. Need rigorous output validation.
- **Migration Approach:** Replace `genai.GenerativeModel` with SLM. Use `response_mime_type="application/json"` equivalent or robust JSON extraction.

---

### Group B — Migrate Later (After SLM Validation)

#### B1: Interview Question Generation
- **File:** `services/interview/llm_service.py:GeminiService.generate_question()`
- **Prompt Type:** "Generate the next interview question given stage, role, resume, and conversation history"
- **Why B (not A):** Requires contextual awareness of conversation history. The model must not repeat topics, must adapt to the candidate's resume, and must escalate difficulty appropriately. A poorly tuned SLM will generate generic or repetitive questions.
- **Risk:** Medium-High — interview quality is user-visible. Bad questions destroy user trust.
- **Migration Path:** Fine-tune SLM on interview question datasets per role before migrating.

---

### Group C — Keep on LLM

#### C1: Interview Answer Evaluation
- **Files:** `services/interview/evaluation_llm_service.py:GeminiEvaluationService.evaluate_answer()` and `services/interview/llm_service.py:GeminiService.evaluate_answer()`
- **Why C:** Evaluating the correctness and technical depth of a developer's free-text answer requires:
  - Technical knowledge of the subject matter
  - Ability to reason about partial credit
  - Ability to detect whether an answer is superficially correct but technically wrong
  - Ability to provide specific, actionable feedback text
- **User Visibility:** Score and feedback are shown directly to the candidate in the interview report. A bad evaluation damages platform credibility.
- **Risk if Migrated Early:** High — incorrect scores and vague feedback will be surfaced directly to users
- **Migration Path:** Would require a technically fine-tuned, domain-specific evaluation model. Validate against a golden evaluation dataset before switching.

---

### Summary Table

| Feature | Current AI | Group | Migration Target |
|---|---|---|---|
| Resume Learning Plans | Gemini 1.5 Flash | **A** | SLM — any instruction-following 7B+ model |
| JD Skill Extraction | Gemini via AI Gateway | **A** | SLM — JSON-structured extraction task |
| Assessment Question Generation | Gemini 1.5 Flash (OLD SDK) | **A** | SLM — document-grounded generation |
| Interview Question Generation | Gemini 1.5 Flash (NEW SDK) | **B** | SLM after fine-tuning / validation |
| Interview Answer Evaluation | Gemini 1.5 Flash (×2 duplicates) | **C** | Keep on Gemini / GPT-4 class |
| Career Copilot Chat | Gemini via AI Gateway | **B** | SLM after testing |

---

## 13. Componentization Plan

Below are the self-contained business components, each with its complete surface area.

---

### Component 1: Auth Component

| Layer | Files |
|---|---|
| **Routes** | `routes/auth.py` |
| **Core** | `core/security.py` (JWT, bcrypt) |
| **Models** | `models/auth_schemas.py` |
| **Frontend Pages** | `LoginPage.jsx`, `RegisterPage.jsx`, `AdminLoginPage.jsx`, `ProfilePage.jsx` |
| **Frontend Context** | `AuthContext.jsx` |
| **Frontend Components** | `RoleProtectedRoute.jsx` |
| **Collections** | `users` |
| **Dependencies** | PyJWT, bcrypt, email-validator |

---

### Component 2: Resume Component

| Layer | Files |
|---|---|
| **Routes** | `routes/resume.py` |
| **Services** | `services/resume/` (all 15 files) |
| **Models** | `models/schemas.py` (resume-related) |
| **Frontend Pages** | `Home.jsx`, `Upload.jsx`, `Dashboard.jsx`, `Recommendations.jsx`, `Simulation.jsx` |
| **Frontend Components** | `FileUpload.jsx`, `ScoreCircle.jsx`, `ScoreBreakdown.jsx`, `SkillTags.jsx`, `RecommendationCard.jsx`, `GapClassification.jsx`, `RoadmapItem.jsx`, `ExplanationCard.jsx`, `ImpactChart.jsx` |
| **Collections** | `resumes`, `job_descriptions`, `analysis_results` |
| **AI Dependencies** | `gemini_service.py` → Gemini (learning plans) — **Group A SLM candidate** |
| **External** | pdfplumber, python-docx, spaCy, scikit-learn, sentence-transformers, YouTube Data API |

---

### Component 3: Interview Component

| Layer | Files |
|---|---|
| **Routes** | `routes/interview.py` |
| **Services** | `services/interview/` (all 12 files) |
| **Models** | `models/schemas.py` (interview-related) |
| **Core** | `core/session_store.py` |
| **Frontend Pages** | `InterviewSetup.jsx`, `InterviewSession.jsx`, `InterviewReport.jsx` |
| **Frontend Components** | `AnswerInput.jsx`, `ChatBubble.jsx`, `InterviewHeader.jsx`, `QuestionCard.jsx`, `TranscriptPanel.jsx`, `AIAssistantAvatar.jsx` |
| **Frontend Context** | `InterviewContext.jsx` |
| **Collections** | `interview_sessions` |
| **AI Dependencies** | `llm_service.py` (Q gen + eval), `evaluation_llm_service.py` (eval), `question_llm_service.py` (OpenRouter fallback) — Groups B and C |

---

### Component 4: Assessment Component

| Layer | Files |
|---|---|
| **Routes** | `routes/assessment.py` |
| **Services** | `services/assessment/engine.py`, `services/assessment/report_generator.py` |
| **Models** | `models/schemas.py` (assessment-related) |
| **Frontend Pages** | `AssessmentDashboard.jsx`, `AssessmentSession.jsx`, `AssessmentResults.jsx` |
| **Collections** | `assessments` (MongoDB), `learner_profiles`, `assessment_sessions`, `question_bank` (SQLite) |
| **AI Dependencies** | `engine.py` → Gemini question generation — **Group A SLM candidate** |
| **External** | PyMuPDF (fitz), python-docx, python-pptx, thefuzz, numpy |

---

### Component 5: Learning Component

| Layer | Files |
|---|---|
| **Routes** | `routes/admin_learning.py`, `routes/candidate.py` (learning sub-routes) |
| **Services** | `services/learning_service.py` |
| **Models** | `models/enterprise_schemas.py` |
| **Frontend Pages** | `CandidateDashboard.jsx` (learning section), `ProgressDashboard.jsx` |
| **Collections** | `learning_paths`, `course_assignments`, `path_assignments` |
| **AI Dependencies** | None — AI-generated roadmap steps come from Resume Component |

---

### Component 6: Notification Component

| Layer | Files |
|---|---|
| **Routes** | `routes/notifications.py` |
| **Services** | `services/notification_orchestrator.py` |
| **Frontend Components** | `NotificationBell.jsx` |
| **Collections** | `notifications` |
| **AI Dependencies** | None |

---

### Component 7: Readiness Component

| Layer | Files |
|---|---|
| **Routes** | `routes/admin.py` (/readiness/*) |
| **Services** | `services/readiness_engine.py` |
| **Collections** | `readiness_history`, reads from: `analysis_results`, `interview_sessions`, `exam_assignments`, `resumes`, `roadmaps` |
| **AI Dependencies** | **None** — pure mathematical computation |
| **Note** | This component consumes outputs from Resume, Interview, Assessment, and Learning components but has no AI of its own. Fully SLM-ready already. |

---

### Component 8: Analytics Component

| Layer | Files |
|---|---|
| **Routes** | `routes/admin.py` (/stats/*) |
| **Services** | `services/analytics_service.py` |
| **Collections** | `llm_usage`, `ai_cache`, `readiness_history` |
| **AI Dependencies** | None |

---

### Component 9: Admin Dashboard Component

| Layer | Files |
|---|---|
| **Routes** | `routes/admin.py`, `routes/admin_exams.py`, `routes/jd_benchmark.py` (admin side) |
| **Services** | `services/admin_service.py`, `services/staffing_engine.py`, `services/deployment_engine.py`, `services/audit_service.py`, `services/skill_engine.py` |
| **Frontend Pages** | `AdminDashboard.jsx`, `UserManagement.jsx`, `AdminSkillSearch.jsx`, `JDBenchmarks.jsx`, `BenchMonitor.jsx`, `ProjectOperations.jsx`, `AdminUserProfile.jsx`, `ManagerExamCreator.jsx`, `AdminAssignedExams.jsx` |
| **Collections** | `users`, `audit_logs`, `job_benchmarks`, `readiness_history` |
| **AI Dependencies** | `jd_benchmark.py → ai_gateway.py` — **Group A SLM candidate** |

---

### Component 10: Manager Dashboard Component

| Layer | Files |
|---|---|
| **Routes** | `routes/manager.py` |
| **Services** | `services/readiness_engine.py`, `services/learning_service.py` |
| **Frontend Pages** | `ManagerDashboard.jsx` |
| **Collections** | Reads: `users`, `readiness_history`, `analysis_results`, `interview_sessions`, `exam_assignments` |
| **AI Dependencies** | None |

---

## 14. Technical Debt Findings

### TD-1: Duplicate Gemini Evaluation Services
**Severity:** High  
**Files:** `services/interview/llm_service.py` (GeminiService) and `services/interview/evaluation_llm_service.py` (GeminiEvaluationService)  
**Problem:** Two nearly identical classes with the same prompt, same output schema, same scoring logic (0-3 per criterion, total 0-12). Both are maintained separately. `evaluation_llm_service.py` is the primary; `llm_service.py` is the fallback. This means two files to update on every prompt change.  
**Migration Risk:** If you migrate one to SLM and not the other, evaluation behavior becomes inconsistent.  

---

### TD-2: Two Incompatible Gemini SDK Versions
**Severity:** High  
**Problem:**
- `resume/gemini_service.py` and `assessment/engine.py` use `import google.generativeai as genai` (old SDK, `GenerativeModel()` pattern)
- `interview/llm_service.py`, `interview/evaluation_llm_service.py`, and `ai_gateway.py` use `from google import genai` (new SDK, `genai.Client()` pattern)

**Both SDKs are installed** via `requirements.txt`. Google's old SDK is being deprecated. Any SLM integration must decide which SDK pattern to standardize on.  

---

### TD-3: Non-Deterministic Cache Key
**Severity:** Medium  
**File:** `services/ai_gateway.py:38`  
**Code:** `cached = await db.ai_cache.find_one({"prompt_hash": hash(prompt)})`  
**Problem:** Python's built-in `hash()` produces different values across processes and Python restarts (hash randomization is enabled by default since Python 3.3). This means cache keys computed in one process will never match keys from another. The cache effectively never hits in multi-worker deployments.  
**Migration Risk:** After SLM integration, if you want to cache SLM responses, this bug must be fixed first (use `hashlib.sha256(prompt.encode()).hexdigest()` instead).  

---

### TD-4: SQLite as Secondary Database
**Severity:** Medium  
**File:** `services/assessment/engine.py` (DatabaseManager)  
**Problem:** Assessment learner profiles and question bank live in a local SQLite file (`assessment_analytics.db`). This data is:
- Not backed up with MongoDB
- Not accessible across multiple backend instances (breaks horizontal scaling)
- Completely separate from the user's MongoDB record
- Located in the backend root directory (not inside `app/`)

**Migration Risk:** When migrating Assessment to SLM, the question bank (SQLite `question_bank` table) stores draft/approved questions. This state will be lost or inaccessible if the backend is restarted or scaled.  

---

### TD-5: Hardcoded CORS Origins
**Severity:** Low  
**File:** `app/main.py:33-43`  
**Problem:** CORS origins are hardcoded as a list of localhost ports. Production deployment will require manual code modification. No CORS_ORIGINS environment variable.  

---

### TD-6: Hardcoded Cost Model and Token Estimation
**Severity:** Low  
**File:** `services/ai_gateway.py:93`  
**Code:** `"cost_estimate": (tokens / 1000) * 0.00035`  
**Also:** `tokens = len(prompt + text) // 4` (character-count approximation, not actual tokenization)  
**Problem:** The cost rate is hardcoded for Gemini 1.5 Flash pricing and will be wrong for an SLM. Token counting via `len/4` is inaccurate (actual tokens depend on tokenizer). Analytics cost figures are unreliable.  

---

### TD-7: Missing Input Validation on Assessment Document Size
**Severity:** Medium  
**File:** `services/assessment/engine.py:587`  
**Code:** `{content[:8000]}` (prompt truncates silently at 8000 chars)  
**Problem:** Large documents are silently truncated in the prompt. Users uploading long PDFs will get questions that cover only the first portion of the document with no warning. No validation at the route layer either.  

---

### TD-8: Direct LLM Calls Bypassing AI Gateway
**Severity:** Medium  
**Problem:** Three services call Gemini/LLM directly without going through `ai_gateway.py`:
- `resume/gemini_service.py` (direct `genai.GenerativeModel.generate_content()`)
- `interview/llm_service.py` (direct `client.models.generate_content()`)
- `interview/evaluation_llm_service.py` (direct `client.models.generate_content()`)
- `assessment/engine.py` (direct `self.model.generate_content()`)

Only `jd_benchmark.py` and the copilot route use the AI Gateway. This means:
- Token tracking and cost logging is only captured for JD benchmark and copilot calls
- Caching is only applied to those same calls
- Interview and assessment AI calls are not tracked in `llm_usage`

**Migration Risk:** When replacing Gemini with SLM, you need to update 4 direct call sites independently. No single swap point.  

---

### TD-9: AssessmentEngine Requires GEMINI_API_KEY at Init Time
**Severity:** Medium  
**File:** `services/assessment/engine.py:458-463`  
**Code:** `if not self.api_key: raise ValueError("GEMINI_API_KEY environment variable not set.")`  
**Problem:** If `GEMINI_API_KEY` is not set, the entire `AdvancedQuestionGenerator` object raises during construction — not just on actual use. This means if you set up the SLM to replace Gemini but forget to keep the env var, the assessment module will crash at startup even if the SLM path doesn't need it.  

---

### TD-10: Assessment Grading Uses Fuzzy Match for Open-Ended Questions
**Severity:** Low (but relevant to SLM)  
**File:** `services/assessment/engine.py:879`  
**Code:** `similarity = fuzz.token_sort_ratio(user_answer.lower(), question.correct_answer.lower()) / 100.0; return similarity >= 0.7, similarity`  
**Problem:** Short-answer, essay, and fill-in-the-blank questions are graded by string similarity, not semantic understanding. A correct answer phrased differently will fail (e.g., "JavaScript" vs "JS"). An SLM-based grader would be far more accurate for open-ended responses. This is the strongest argument for using SLM in the grading pipeline (not just generation).  

---

## 15. Recommended Migration Roadmap

### Phase 0 — Pre-Migration Fixes (Before any SLM work)

> Fix the technical debt that will cause problems during migration.

| Task | File | Priority |
|---|---|---|
| Standardize on the new Gemini SDK (`google.genai`) in all files | `resume/gemini_service.py`, `assessment/engine.py` | High |
| Route all direct Gemini calls through `ai_gateway.py` | `resume/gemini_service.py`, `interview/llm_service.py`, `evaluation_llm_service.py`, `assessment/engine.py` | High |
| Fix cache key from `hash()` to `hashlib.sha256()` | `ai_gateway.py` | Medium |
| Merge the two duplicate evaluation service classes | `llm_service.py`, `evaluation_llm_service.py` | High |
| Move assessment learner data from SQLite to MongoDB | `assessment/engine.py` (DatabaseManager) | Medium |
| Add `CORS_ORIGINS` env var | `main.py` | Low |

---

### Phase 1 — Group A: Migrate Structured Tasks to SLM

> Lowest risk. Structured JSON output. Fallbacks exist.

| Task | Current File | What to Change |
|---|---|---|
| SLM: Learning plan generation | `resume/gemini_service.py` | Replace Gemini call with SLM endpoint in `generate_learning_plan_batch()` |
| SLM: JD skill extraction | `routes/jd_benchmark.py` via `ai_gateway.py` | Add SLM provider option in AI Gateway for `task_type="jd_skill_extraction"` |
| SLM: Assessment question generation | `assessment/engine.py` | Replace Gemini call in `AdvancedQuestionGenerator` with SLM |

**Success Criteria:** Generated JSON is valid, passes schema validation, application flows work end-to-end.

---

### Phase 2 — Group B: Migrate Context-Dependent Tasks After Validation

> Requires SLM prompt tuning and A/B testing.

| Task | Current File | Prerequisite |
|---|---|---|
| SLM: Interview question generation | `interview/llm_service.py:generate_question()` | Validate SLM output on 50+ real interview transcripts |
| SLM: Career copilot responses | `candidate.py → ai_gateway.py` | Evaluate response quality vs Gemini baseline |

---

### Phase 3 — Group C: Evaluate Keeping or Upgrading Evaluation

> These stay on a capable LLM unless a domain-fine-tuned SLM is validated.

| Task | Decision Point |
|---|---|
| Interview answer evaluation | Keep on Gemini / GPT-4 class OR fine-tune a technical interviewer SLM with golden evaluation dataset |
| Assessment open-ended grading | Consider SLM-based semantic grading to replace the fuzzy string match (TD-10) — this is the highest-value improvement |

---

### Migration Risk Summary

| Risk | Description | Mitigation |
|---|---|---|
| **SDK fragmentation** | Two Gemini SDK versions in same codebase | Standardize on `google.genai` before migration |
| **No centralized AI layer** | Direct calls bypass AI Gateway | Route all calls through Gateway before Phase 1 |
| **Broken cache** | Python `hash()` non-deterministic | Fix to `hashlib.sha256` before adding SLM |
| **Assessment SQLite** | Data not durable across restarts | Migrate to MongoDB before Phase 1 |
| **Duplicate evaluators** | Inconsistent behavior risk during migration | Merge into one service before Phase 2 |
| **Hard Gemini key dependency** | Assessment crashes without `GEMINI_API_KEY` even with SLM | Refactor init to lazy/optional key check |
| **Token tracking gap** | Direct callers not logged | Will break analytics accuracy for SLM cost tracking |
| **Grading quality** | Fuzzy grading gives wrong scores on correct answers | Flag as known gap; address in Phase 3 |

---

*End of SYSTEM_ARCHITECTURE.md*
