# CareerAI for CompanyXYZ — Complete Project Guide

> Study guide for demo and interview preparation.
> All function names, file names, routes, and collections in this document are real and verified from the codebase.

---

## Table of Contents

1. [Project Introduction](#1-project-introduction)
2. [Tech Stack](#2-tech-stack)
3. [Architecture Overview](#3-architecture-overview)
4. [Feature: Authentication System](#4-authentication-system)
5. [Feature: Resume Upload System](#5-resume-upload-system)
6. [Feature: Resume Analysis](#6-resume-analysis)
7. [Feature: AI Interview](#7-ai-interview)
8. [Feature: AI Assessment](#8-ai-assessment)
9. [Feature: Learning Paths](#9-learning-paths)
10. [Feature: Personal Roadmaps](#10-personal-roadmaps)
11. [Feature: Notification Center](#11-notification-center)
12. [Feature: Readiness Engine](#12-readiness-engine)
13. [Feature: Analytics Dashboard](#13-analytics-dashboard)
14. [Feature: Admin Dashboard](#14-admin-dashboard)
15. [Feature: Manager Dashboard](#15-manager-dashboard)
16. [Feature: Candidate Dashboard](#16-candidate-dashboard)
17. [Feature: Resume Download](#17-resume-download)
18. [Feature: Assessment Reports](#18-assessment-reports)
19. [Feature: Interview Reports](#19-interview-reports)
20. [Feature: Skill Gap Analysis](#20-skill-gap-analysis)
21. [Feature: Learning Consistency Engine](#21-learning-consistency-engine)
22. [Feature: Workforce Analytics](#22-workforce-analytics)
23. [Feature: Organization Learning Assignments](#23-organization-learning-assignments)
24. [System Design Concepts Used](#24-system-design-concepts-used)
25. [Current Limitations](#25-current-limitations)
26. [Future Scalability](#26-future-scalability)
27. [Future Improvements](#27-future-improvements)

---

## 1. Project Introduction

### Purpose

CareerAI for CompanyXYZ is an enterprise workforce intelligence platform that helps organizations manage employee career readiness, skill development, and project deployment. It combines AI-powered tools — resume analysis, mock interviews, adaptive assessments — with an operational layer for admins and managers to track, assign, and optimize their workforce.

### Business Problem Solved

Organizations lose time and money when:
- Employees are deployed to projects they are not ready for
- Managers have no objective view of team skill gaps
- Training is assigned manually without knowing who needs what
- Interview performance and learning progress live in different disconnected tools

This platform solves all four by bringing every signal — resume score, interview score, exam score, learning progress, roadmap completion — into one composite readiness index. Admins and managers can see at a glance who is ready, who is not, and what action to take.

### Why Organizations Need This

| Problem | How the Platform Addresses It |
|---|---|
| No visibility into employee readiness | 10-component Readiness Index computed per employee |
| Skill gaps discovered too late | Resume analysis vs. JD benchmark on upload |
| Learning assignments are generic | AI recommends courses based on identified skill gaps |
| Interview performance is subjective | AI-graded mock interviews with detailed feedback |
| Admins waste time on manual notifications | Automated notification engine with deduplication |
| Project staffing is guesswork | Fit scoring: skill match + readiness + interview + roadmap |

---

## 2. Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite, React Router v6, Axios, Lucide React, Sonner (toasts) |
| **Backend** | FastAPI (Python), Uvicorn ASGI server |
| **Database** | MongoDB via Motor (async driver) |
| **Primary AI / LLM** | Google Gemini 1.5 Flash (`google.generativeai`) |
| **Secondary AI** | OpenRouter API (Llama 3.1 8B) via HTTP |
| **Semantic Search** | sentence-transformers `all-MiniLM-L6-v2` (local, no API call) |
| **NLP** | spaCy for text preprocessing |
| **Text Matching** | TF-IDF via scikit-learn, thefuzz for fuzzy matching |
| **Skill Taxonomy** | O*NET Skills (custom JSON lookup tables) |
| **PDF Parsing** | pdfplumber (resume), PyMuPDF / fitz (assessment), python-docx |
| **Authentication** | JWT (PyJWT), bcrypt password hashing |
| **Environment Config** | python-dotenv (`.env` file) |
| **Report Generation** | html2canvas + jsPDF (client-side PDF export) |
| **Presentation** | python-pptx (PPTX generation script) |
| **Deployment Ready** | Docker-compatible, uvicorn with CORS configured |

### Key Environment Variables

```
MONGODB_URL          = mongodb://localhost:27017
MONGODB_DB_NAME      = ai_career_platform
JWT_SECRET_KEY       = <your-secret>
JWT_ALGORITHM        = HS256
JWT_EXPIRATION_HOURS = 24
GEMINI_API_KEY       = <your-gemini-key>
OPENROUTER_API_KEY   = <your-openrouter-key>
```

---

## 3. Architecture Overview

### High-Level System Flow

```
Browser (React + Vite)
        │
        │  HTTP requests with Authorization: Bearer <JWT>
        ▼
FastAPI Backend (Uvicorn)
   ├── Routes (12 route files)     ← request parsing, auth checks
   ├── Services (15 service files) ← all business logic
   ├── AI Gateway                  ← Gemini / OpenRouter calls
   └── MongoDB (Motor async)       ← 19 collections
```

### Frontend Flow

1. User visits `/` → `Home.jsx` (public landing)
2. User clicks Login → `LoginPage.jsx` or `AdminLoginPage.jsx`
3. On login success, JWT token + user info stored in `AuthContext`
4. `App.jsx` has three route guards: `CandidateRoute`, `AdminRoute`, `PublicRoute`
5. Admin users are auto-redirected to `/admin`; candidates go to `/dashboard`
6. All API calls use Axios with the JWT token in the `Authorization` header
7. `NotificationBell.jsx` polls `/api/notifications` every 30 seconds

### Backend Flow

1. Request arrives at FastAPI
2. Route handler checks auth via `Depends(get_current_user)` or `Depends(require_admin)`
3. Auth dependency decodes JWT → fetches user from MongoDB → validates `is_active`
4. Route handler calls the relevant Service class (e.g., `AdminService`, `ReadinessEngine`)
5. Service queries MongoDB using Motor (async)
6. Response is serialized (ObjectId → string, datetime → ISO) and returned as JSON

### JWT Auth Flow (Step by Step)

```
1. POST /api/auth/login  { email, password }
2. Backend: verify_password(plain, hashed) using bcrypt
3. Backend: create_access_token(user_id, email, role) → JWT signed with JWT_SECRET_KEY
4. Frontend: stores token in AuthContext (memory) + localStorage
5. Every subsequent request: Authorization: Bearer <token>
6. Backend: decode_access_token(token) → extracts user_id
7. Backend: fetch user from db["users"] by ObjectId(user_id)
8. If user.is_active == False → 403 Forbidden
9. Route handler receives the user dict as current_user
```

### Database Flow

- All MongoDB queries use Motor's async API: `await db["collection"].find_one(...)`, `await db["collection"].insert_one(...)` etc.
- `get_db()` in `database.py` returns the global Motor database instance
- Indexes are created at startup in `connect_db()` for all 19 collections
- ObjectId is used as `_id`; serialized to string before sending to frontend

### Role-Based Access Control

| Role | Access |
|---|---|
| `admin` | All admin routes + all candidate routes |
| `candidate` | Candidate routes only |
| `recruiter` | Same as candidate (via `require_candidate`) |
| `mentor` | Same as candidate (via `require_candidate`) |

Self-registration is permanently disabled. Admin creates all accounts via `POST /api/admin/users`.

---

## 4. Authentication System

### Purpose

Secure login system with JWT tokens and role-based access. No public self-registration — all accounts are created by admin.

### How It Works

1. Admin creates user account via `POST /api/admin/users` (sets email, password, role)
2. User visits `/login` or `/admin/login`, submits credentials
3. Backend verifies password with bcrypt, issues signed JWT (24h expiry)
4. Frontend stores token in `AuthContext` and attaches it to every API request
5. All protected routes check the token on every request via `get_current_user` dependency
6. If token is expired or invalid → 401 Unauthorized
7. If user account is disabled (`is_active: false`) → 403 Forbidden

### Frontend Files

- `frontend/src/pages/auth/LoginPage.jsx` — Candidate login form, calls `POST /api/auth/login`
- `frontend/src/pages/auth/AdminLoginPage.jsx` — Admin login form, same endpoint
- `frontend/src/pages/auth/ProfilePage.jsx` — Change password form, calls `POST /api/auth/change-password`
- `frontend/src/context/AuthContext.jsx` — Stores user, token, login/logout functions; shared across all pages

### Backend Files

- `backend/app/routes/auth.py` — All auth endpoints
- `backend/app/core/security.py` — Password hashing and JWT utilities
- `backend/app/core/database.py` — DB connection and index creation

### Important Functions

- **`login()`**
  File: `backend/app/routes/auth.py`
  Verifies credentials, updates `last_login`, returns JWT token with user info.

- **`get_current_user()`**
  File: `backend/app/routes/auth.py`
  FastAPI dependency used on every protected route. Decodes JWT, fetches user from DB, checks `is_active`.

- **`require_admin`**
  File: `backend/app/routes/auth.py`
  `RoleChecker(["admin"])` instance. Used as `Depends(require_admin)` on all admin routes.

- **`create_access_token(user_id, email, role)`**
  File: `backend/app/core/security.py`
  Creates signed JWT with 24h expiry using PyJWT and `JWT_SECRET_KEY`.

- **`verify_password(password, hashed_password)`**
  File: `backend/app/core/security.py`
  bcrypt comparison. Returns True/False.

- **`hash_password(password)`**
  File: `backend/app/core/security.py`
  bcrypt hash generation with salt. Used on account creation and password reset.

- **`decode_access_token(token)`**
  File: `backend/app/core/security.py`
  Decodes JWT, returns payload dict or None if expired/invalid.

### Database Collections Used

- `users` — stores email (unique index), hashed password, full_name, role, is_active, last_login

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/login` | Authenticate user, return JWT |
| `GET /api/auth/me` | Return current user profile |
| `POST /api/auth/change-password` | Update password |
| `POST /api/auth/logout` | Log action (stateless — client drops token) |

### Interview Explanation

> "Authentication is JWT-based. When a user logs in, the backend verifies their password using bcrypt, then issues a signed JWT that expires in 24 hours. Every API request carries this token in the Authorization header. The `get_current_user` dependency on FastAPI decodes and validates it on every protected route. Self-registration is intentionally disabled — an admin creates all user accounts, which gives the organization full control over who has access. Role-based access works through a `RoleChecker` class that wraps the dependency — `require_admin` blocks non-admin users at the route level before any business logic runs."

Business value: Prevents unauthorized access, ensures only company-registered employees are in the system, and maintains a clear audit trail per user.

---

## 5. Resume Upload System

### Purpose

Allow employees to upload their resume (PDF or DOCX). The uploaded file is stored in MongoDB alongside extracted text and metadata, making it available for analysis, download, and readiness scoring.

### How It Works

1. Candidate navigates to `/resume/upload`
2. Selects PDF or DOCX file via the file upload component
3. Frontend calls `POST /api/candidate/resume/upload` with multipart form data
4. Backend extracts text using `extract_text_from_pdf()` or `extract_text_from_docx()`
5. Resume document is stored in the `resumes` collection with `user_id`, filename, extracted text, and upload timestamp
6. Admin can also access all resumes per user via `GET /api/admin/users/{user_id}/resume`

### Frontend Files

- `frontend/src/pages/resume/Upload.jsx` — File upload page, drag-and-drop + manual select
- `frontend/src/components/resume/FileUpload.jsx` — Reusable upload component

### Backend Files

- `backend/app/routes/candidate.py` — `POST /api/candidate/resume/upload` endpoint
- `backend/app/services/storage_service.py` — Saves resume document to MongoDB
- `backend/app/services/resume/parser.py` — Text extraction from PDF and DOCX

### Important Functions

- **`extract_text_from_pdf(file_path)`**
  File: `backend/app/services/resume/parser.py`
  Uses `pdfplumber` to extract full text from all pages of a PDF resume.

- **`extract_text_from_docx(file_path)`**
  File: `backend/app/services/resume/parser.py`
  Uses `python-docx` to extract paragraph text from a DOCX file.

- **`extract_sections(text)`**
  File: `backend/app/services/resume/parser.py`
  Regex-based section parser. Splits resume text into `skills`, `education`, `experience`, `projects` sections.

- **`extract_resume_data(file_path)`**
  File: `backend/app/services/resume/parser.py`
  Orchestrates full parse: extracts text → sections → skills → O*NET normalization → categorization.

- **`normalize_with_onet(skills)`**
  File: `backend/app/services/resume/parser.py`
  Maps raw skill strings to the O*NET skill taxonomy for consistent naming.

### Database Collections Used

- `resumes` — stores user_id, filename, extracted_text, file_bytes (or path), uploaded_at

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/candidate/resume/upload` | Upload resume file |
| `GET /api/candidate/resume/history` | List all uploaded resumes |
| `GET /api/candidate/resume` | Get latest resume |
| `GET /api/admin/users/{user_id}/resume` | Admin view of user resumes |

### Interview Explanation

> "The resume upload system is the entry point for everything else. When an employee uploads their resume, we extract full text using pdfplumber for PDFs and python-docx for Word files. The text goes through a section parser that splits it into skills, experience, education, and projects. Then skills are normalized against the O*NET taxonomy so that 'JS' and 'JavaScript' both become the same token. This normalized data is what feeds into all downstream systems — resume analysis, readiness scoring, skill gap detection."

Business value: Creates a structured, searchable talent profile from an unstructured document. Eliminates manual HR data entry.

---

## 6. Resume Analysis

### Purpose

Compare a candidate's resume against a job description and produce a quantitative match score, list of missing skills, and classification of skill gaps by severity (critical / moderate / optional).

### How It Works

1. Candidate goes to `/resume/dashboard` or `/resume/upload`
2. Uploads resume + pastes job description text (or uploads JD file)
3. Frontend calls `POST /api/resume/analyze` with both files/text
4. Backend runs a 4-signal scoring pipeline:
   - `skill_overlap_score()` — exact skill intersection / JD skill count
   - `category_overlap_score()` — O*NET category-level overlap
   - `tfidf_similarity()` — TF-IDF cosine similarity (sklearn)
   - `semantic_similarity()` — sentence-transformer embedding cosine similarity
5. `compute_final_score()` combines the four signals (30% skill + 20% category + 20% TF-IDF + 30% semantic)
6. `calculate_weighted_skill_score()` applies O*NET category weights (Programming = 5, Cloud = 5, Web = 4, etc.)
7. `classify_missing_skills()` separates missing skills into critical / moderate / optional
8. `generate_score_breakdown()` and `generate_explanation()` produce human-readable output
9. Results stored in `analysis_results` collection and displayed on dashboard

### Frontend Files

- `frontend/src/pages/resume/Dashboard.jsx` — Displays score, matched/missing skills, breakdown charts
- `frontend/src/pages/resume/Upload.jsx` — Upload form for resume + JD
- `frontend/src/components/resume/ScoreCircle.jsx` — Circular score visualization
- `frontend/src/components/resume/ScoreBreakdown.jsx` — Score component breakdown
- `frontend/src/components/resume/SkillTags.jsx` — Matched/missing skill chips
- `frontend/src/components/resume/GapClassification.jsx` — Critical/moderate/optional skill gap display
- `frontend/src/components/resume/ImpactChart.jsx` — Score impact visualization
- `frontend/src/components/resume/ExplanationCard.jsx` — AI-generated explanation text

### Backend Files

- `backend/app/routes/resume.py` — `POST /api/resume/analyze` endpoint
- `backend/app/services/resume/matching.py` — All 4 scoring algorithms
- `backend/app/services/resume/weighted_scoring.py` — O*NET weighted skill scoring
- `backend/app/services/resume/explainability.py` — Gap classification and explanation generation
- `backend/app/services/resume/parser.py` — Resume and JD text extraction
- `backend/app/services/resume/onet_skills.py` — O*NET skill dictionary
- `backend/app/services/resume/onet_categories.py` — O*NET category mappings

### Important Functions

- **`skill_overlap_score(resume_skills, jd_skills)`**
  File: `backend/app/services/resume/matching.py`
  Exact intersection: `len(resume ∩ jd) / len(jd)`. Returns 0.0–1.0.

- **`category_overlap_score(resume_categories, jd_categories)`**
  File: `backend/app/services/resume/matching.py`
  Measures how many O*NET skill categories from the JD are covered by the resume.

- **`tfidf_similarity(resume_text, jd_text)`**
  File: `backend/app/services/resume/matching.py`
  TF-IDF vectorizer + cosine similarity using scikit-learn.

- **`semantic_similarity(resume_text, jd_text)`**
  File: `backend/app/services/resume/matching.py`
  Encodes both texts with `SentenceTransformer('all-MiniLM-L6-v2')`, returns cosine similarity.

- **`compute_final_score(skill_score, category_score, tfidf_score, semantic_score)`**
  File: `backend/app/services/resume/matching.py`
  Weighted combination: `0.3*skill + 0.2*category + 0.2*tfidf + 0.3*semantic`.

- **`calculate_weighted_skill_score(resume_skills, jd_skills)`**
  File: `backend/app/services/resume/weighted_scoring.py`
  Weights each JD skill by O*NET category importance (Programming/Cloud = 5, Soft Skills = 1). Returns weighted match ratio.

- **`classify_missing_skills(missing_skills)`**
  File: `backend/app/services/resume/explainability.py`
  Checks each missing skill's O*NET category. Returns `{critical_missing, moderate_missing, optional_missing}`.

- **`generate_score_breakdown(skill_score, category_score, tfidf_score, semantic_score)`**
  File: `backend/app/services/resume/explainability.py`
  Returns all four scores as percentages for the UI breakdown display.

- **`generate_explanation(final_score, matched, critical_missing)`**
  File: `backend/app/services/resume/explainability.py`
  Returns a human-readable string: "Strong Match / Moderate Match / Low Match" with context.

### Database Collections Used

- `resumes` — source resume document
- `job_descriptions` — stored JD text
- `analysis_results` — stores all scoring signals, matched skills, missing skills, final score

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/resume/analyze` | Run full analysis pipeline |
| `GET /api/resume/analysis-results` | List all analysis results |
| `GET /api/resume/analysis-results/{analysis_id}` | Get specific result |

### Interview Explanation

> "Resume analysis uses a 4-signal scoring pipeline. The first signal is exact skill overlap — how many of the JD's required skills appear in the resume. The second is category overlap using the O*NET skill taxonomy. The third is TF-IDF cosine similarity on the full text. The fourth is semantic similarity using a sentence-transformer model running locally — no API call needed. The four signals are combined into a final weighted score. Missing skills are then classified as critical, moderate, or optional based on their O*NET category. This gives a candidate actionable feedback — not just a number, but a breakdown of exactly what to learn."

Business value: Replaces subjective HR resume screening with quantitative, reproducible scoring. Ensures every candidate is evaluated against the same benchmark.

---

## 7. AI Interview

### Purpose

Give employees a structured mock interview experience driven by AI. Questions adapt based on the candidate's role or resume, and each answer is evaluated and scored by an AI model.

### How It Works

1. Candidate goes to `/interview`, selects mode:
   - **Role-based**: picks a target job role (e.g., "Backend Developer")
   - **Resume-based**: uploads their resume file
2. Frontend calls `POST /api/interview/start/role` or `POST /api/interview/start/resume`
3. `InterviewerAgent.start_session()` creates a session in MongoDB with a unique `session_id`
4. Agent determines the current interview stage (introduction → resume_discussion → technical → scenario → behavioral → wrap_up) based on question count
5. For each question, `generate_stage_question()` calls the AI Gateway with a prompt that includes: role, resume summary, current stage, recent Q&A history, already-covered topics, candidate confidence level
6. Candidate submits an answer → `POST /api/interview/answer`
7. Answer is evaluated and scored (0–100); confidence level extracted
8. Session continues until `max_questions` reached
9. Candidate clicks End → `POST /api/interview/end` → `InterviewerAgent` generates a `final_report` with per-question scores, average score, strengths, and improvement areas
10. `interview_completed` notification is sent via `NotificationOrchestrator`
11. Report accessible at `/interview/report` and via `GET /api/interview/report/{session_id}`

### Frontend Files

- `frontend/src/pages/interview/InterviewSetup.jsx` — Mode selection (role vs. resume), role input
- `frontend/src/pages/interview/InterviewSession.jsx` — Live session: question display, answer input, progress
- `frontend/src/pages/interview/InterviewReport.jsx` — Final results with per-question breakdown
- `frontend/src/context/InterviewContext.jsx` — Session state shared between setup, session, report pages
- `frontend/src/components/interview/QuestionCard.jsx` — Displays current question
- `frontend/src/components/interview/AnswerInput.jsx` — Text area for candidate's answer
- `frontend/src/components/interview/TranscriptPanel.jsx` — Side panel with Q&A history
- `frontend/src/components/interview/AIAssistantAvatar.jsx` — Animated AI interviewer avatar
- `frontend/src/components/interview/ProgressBar.jsx` — Question progress indicator

### Backend Files

- `backend/app/routes/interview.py` — All interview endpoints
- `backend/app/services/interview/interviewer_agent.py` — Core interview orchestrator
- `backend/app/services/interview/interview_manager.py` — Session management and resume text helpers
- `backend/app/services/interview/question_router.py` — Routes questions to correct topic per stage
- `backend/app/services/interview/topic_tracker.py` — Tracks covered topics to avoid repetition
- `backend/app/services/interview/followup_generator.py` — Generates follow-up questions on low-confidence answers
- `backend/app/services/interview/evaluator.py` — Scores candidate answers (0–100) using AI
- `backend/app/services/interview/state_manager.py` — Manages session state per interview
- `backend/app/services/interview/resume_parser.py` — Extracts text from uploaded resume file
- `backend/app/services/ai_gateway.py` — Unified Gemini / OpenRouter call handler

### Important Functions

- **`start_role_interview(request)`**
  File: `backend/app/routes/interview.py`
  Calls `InterviewerAgent.start_session()` with `interview_type="role"`, returns session object.

- **`start_resume_interview(...)`**
  File: `backend/app/routes/interview.py`
  Extracts text from uploaded resume, builds summary, then calls `InterviewerAgent.start_session()`.

- **`InterviewerAgent.start_session()`**
  File: `backend/app/services/interview/interviewer_agent.py`
  Creates MongoDB session document with `session_id` (UUID), initializes state, generates first question.

- **`InterviewerAgent.get_stage_for_question(questions_asked, max_questions)`**
  File: `backend/app/services/interview/interviewer_agent.py`
  Determines current stage (introduction, resume_discussion, technical, scenario, behavioral, wrap_up) based on progress through max questions.

- **`InterviewerAgent.generate_stage_question(stage, topic, role, resume_summary, ...)`**
  File: `backend/app/services/interview/interviewer_agent.py`
  Builds a prompt with history, answered topics, skill gaps, confidence level. Calls AI Gateway for a single sharp question.

- **`interview_manager._extract_resume_text_from_upload(resume_file, filename)`**
  File: `backend/app/services/interview/interview_manager.py`
  Handles PDF/DOCX text extraction from an uploaded file object.

- **`interview_manager._build_resume_summary(extracted_text)`**
  File: `backend/app/services/interview/interview_manager.py`
  Generates a concise resume summary from extracted text for use in interview prompts.

### Database Collections Used

- `interview_sessions` — session_id (unique), user_id, type, status, transcript (array of Q&A), final_report, created_at

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/interview/start/role` | Start role-based interview |
| `POST /api/interview/start/resume` | Start resume-based interview |
| `POST /api/interview/answer` | Submit answer to current question |
| `POST /api/interview/end` | End session and generate report |
| `GET /api/interview/report/{session_id}` | Fetch interview report |
| `GET /api/interview/sessions` | List user's past sessions |
| `DELETE /api/interview/sessions/{session_id}` | Delete a session |

### Interview Explanation

> "The AI interview works in stages — it starts with an introduction, moves to resume discussion, then technical questions, scenario-based, behavioral, and finally a wrap-up. At each stage, the `InterviewerAgent` builds a prompt that includes the candidate's role, their resume summary, what topics have already been covered, and how confident they seemed on their last answer. This context goes to Gemini, which generates one precise question. When the candidate answers, the evaluator service scores it from 0 to 100. At the end, a final report is generated with per-question scores, an average, strengths, and areas to improve. The whole session is stored in MongoDB so the candidate and admin can review it later."

Business value: Standardizes interview preparation at scale. Every employee gets the same structured interview experience, and their scores feed directly into the readiness index.

---

## 8. AI Assessment

### Purpose

Adaptive exam engine that generates questions from learning material, grades answers using AI, and tracks learner performance over time. Unlike assigned company exams, this is a self-service tool.

### How It Works

1. Candidate visits `/assessment` → selects topic, difficulty, question types, count
2. Frontend calls `POST /api/assessment/generate/adaptive`
3. `AssessmentEngine` generates questions using Gemini 1.5 Flash — supports MCQ, Short Answer, Essay, True/False, Fill-in-the-blank, Code questions
4. Questions are served to the frontend one by one
5. Candidate submits answers → `POST /api/assessment/grade/adaptive`
6. Gemini evaluates each answer and assigns a score per question
7. `LearnerProfile` is updated with new performance data (knowledge areas, strengths, weaknesses, streak count)
8. Results stored in SQLite (assessment engine's local DB) keyed by `learner_id`
9. Results page at `/assessment/results` shows per-question scores and AI feedback

### Frontend Files

- `frontend/src/pages/assessment/AssessmentDashboard.jsx` — Topic and config selection
- `frontend/src/pages/assessment/AssessmentSession.jsx` — Active exam, question by question
- `frontend/src/pages/assessment/AssessmentResults.jsx` — Score breakdown, per-question feedback
- `frontend/src/context/ResultContext.jsx` — Holds assessment results between session and results page

### Backend Files

- `backend/app/routes/assessment.py` — Assessment endpoints
- `backend/app/services/assessment/engine.py` — Full adaptive assessment engine
- `backend/app/services/assessment/report_generator.py` — PDF report generation

### Important Functions

- **`LearnerProfile` (dataclass)**
  File: `backend/app/services/assessment/engine.py`
  Stores learner_id, knowledge_areas (topic → mastery 0–1), strengths, weaknesses, average_score, streak_count, preferred question types.

- **`AdvancedAssessmentConfig` (dataclass)**
  File: `backend/app/services/assessment/engine.py`
  Assessment configuration: mcq_count, saq_count, difficulty level, mode (practice/quiz/exam/adaptive).

- **`DifficultyLevel` (IntEnum)**
  File: `backend/app/services/assessment/engine.py`
  BEGINNER=1, INTERMEDIATE=2, ADVANCED=3, EXPERT=4.

- **`QuestionType` (Enum)**
  File: `backend/app/services/assessment/engine.py`
  MCQ, SAQ, ESSAY, TRUE_FALSE, FILL_BLANK, CODE.

- **`AssessmentMode` (Enum)**
  File: `backend/app/services/assessment/engine.py`
  PRACTICE, QUIZ, EXAM, ADAPTIVE.

### Database Collections Used

- Assessment engine uses **SQLite** locally (not MongoDB) for learner profiles and question bank
- Results are passed back to MongoDB indirectly through `exam_assignments` when used in the company exam flow

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/assessment/generate/adaptive` | Generate a set of adaptive questions |
| `POST /api/assessment/grade/adaptive` | Grade submitted answers |
| `GET /api/assessment/learner/profile/{learner_id}` | Get learner performance profile |
| `POST /api/assessment/export/pdf` | Export assessment results to PDF |

### Interview Explanation

> "The assessment engine is fully AI-driven. Admins or candidates configure what they want — topic, difficulty, question type, count — and Gemini generates fresh questions every time. No static question bank for AI assessments. Answers are also graded by Gemini, which means essay and code answers get intelligent feedback, not just keyword matching. The engine maintains a learner profile per user that tracks mastery per knowledge area and adjusts difficulty adaptively. Results can be exported as PDF reports."

Business value: Eliminates the cost and lag of manual question creation. Every employee gets fresh, calibrated questions relevant to their role.

---

## 9. Learning Paths

### Purpose

Organization-wide learning paths (structured courses with milestones) that admins create and assign to employees. Different from ad-hoc course assignments — these are curated multi-step learning journeys.

### How It Works

1. Admin creates a learning path via `POST /api/admin-learning/learning-paths` — defines title, items (modules), skill tags
2. Admin assigns path to specific users or all candidates via `POST /api/admin-learning/learning-paths/{path_id}/assign`
3. Assignment record created in `path_assignments` collection
4. Candidate sees their paths at `/progress` → calls `GET /api/candidate/learning/paths`
5. Candidate completes individual items → `PATCH /api/candidate/learning/paths/{path_assignment_id}/complete-item`
6. Progress persisted per assignment; completion percentage tracked
7. Manager can view employee path progress via `GET /api/manager/employees/{user_id}/paths`

### Frontend Files

- `frontend/src/pages/candidate/ProgressDashboard.jsx` — Shows all learning paths, progress bars, item checklist
- `frontend/src/pages/admin/ManagerDashboard.jsx` — Admin assigns paths, views org-level completion rates

### Backend Files

- `backend/app/routes/admin_learning.py` — Admin path CRUD and assignment endpoints
- `backend/app/routes/candidate.py` — Candidate path progress endpoints
- `backend/app/routes/manager.py` — Manager path viewing endpoints
- `backend/app/services/learning_service.py` — `LearningService` class with full path management logic

### Important Functions

- **`LearningService.resolve_target_users(mode, department, skill_tags, user_ids)`**
  File: `backend/app/services/learning_service.py`
  Resolves which users to assign to. Modes: `all`, `department`, `skill_gap`, `specific`. For `skill_gap` mode, queries `analysis_results` to find users missing specific skills.

- **`LearningService.assign_course(...)`**
  File: `backend/app/services/learning_service.py`
  Creates `course_assignments` documents for resolved target users. Avoids duplicate assignments (checks for existing pending/in_progress record with same title).

- **`LearningService.get_user_assignments(user_id)`**
  File: `backend/app/services/learning_service.py`
  Returns all course assignments for a user with progress and status.

- **`LearningService.get_ai_recommendations(user_id)`**
  File: `backend/app/services/learning_service.py`
  Looks at user's missing skills from latest `analysis_results`, matches to `_COURSE_CATALOG` by skill tags, returns ranked recommendations.

### Database Collections Used

- `learning_paths` — path title, items array, skill_tags, created_by, is_active
- `path_assignments` — user_id, path_id, status, deadline, completed_items, assigned_at
- `course_assignments` — user_id, title, category, skill_tags, status, deadline, progress, assigned_by, assigned_at

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/admin-learning/learning-paths` | Create new learning path |
| `GET /api/admin-learning/learning-paths` | List all paths |
| `POST /api/admin-learning/learning-paths/{path_id}/assign` | Assign path to users |
| `GET /api/candidate/learning/paths` | Get user's assigned paths |
| `PATCH /api/candidate/learning/paths/{path_assignment_id}/complete-item` | Mark item complete |
| `GET /api/manager/learning-paths` | Manager view of org paths |

### Interview Explanation

> "Learning paths are structured multi-step learning journeys that admins create and assign at scale. The key differentiator is the `skill_gap` assignment mode — instead of manually picking who to assign to, the admin specifies a skill tag like 'kubernetes', and the system automatically finds every employee whose latest resume analysis shows that skill as missing. The assignment is created instantly for all of them. Progress is tracked per item, and managers can monitor completion rates per path across the team."

Business value: Eliminates manual tracking of training completion. Skill-gap-based targeting ensures the right courses go to the right people automatically.

---

## 10. Personal Roadmaps

### Purpose

Individual learning roadmaps tied to a specific goal role. Contains milestones the candidate works through at their own pace. One roadmap per user.

### How It Works

1. Roadmap is either auto-generated from resume analysis results or created manually
2. Stored in `roadmaps` collection (one document per user — `user_id` unique index)
3. Candidate views roadmap at `/dashboard` or `/resume/recommendations`
4. Marks milestones complete → `PATCH /api/candidate/roadmap/progress`
5. When all milestones are complete, `roadmap_completed` notification fires
6. `WorkflowEngine` monitors roadmap stagnation — if no progress for N days, sends `roadmap_stagnation_reminder`
7. Roadmap completion % is one of the 10 components in `ReadinessEngine`

### Frontend Files

- `frontend/src/pages/resume/Recommendations.jsx` — Shows roadmap alongside learning recommendations
- `frontend/src/pages/candidate/CandidateDashboard.jsx` — Shows roadmap progress widget
- `frontend/src/components/resume/RoadmapItem.jsx` — Individual milestone item with checkbox
- `frontend/src/components/resume/RecommendationCard.jsx` — Linked learning resource per skill

### Backend Files

- `backend/app/routes/candidate.py` — Roadmap CRUD endpoints
- `backend/app/services/resume/learning_roadmap.py` — `generate_learning_roadmap()` function
- `backend/app/services/workflow_engine.py` — Stagnation detection

### Important Functions

- **`generate_learning_roadmap(critical_missing, moderate_missing)`**
  File: `backend/app/services/resume/learning_roadmap.py`
  Uses `LEARNING_GUIDE` dictionary (keyed by skill name) to build a structured roadmap with step-by-step instructions and YouTube links for each missing skill.

- **`WorkflowEngine.handle_roadmap_stagnation(user_id)`**
  File: `backend/app/services/workflow_engine.py`
  Checks if `roadmaps.updated_at` is older than a threshold. If so, inserts `roadmap_stagnation_reminder` notification.

### Database Collections Used

- `roadmaps` — user_id (unique), title, milestones array (each with title, status, resources), updated_at

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/candidate/roadmap` | Get user's roadmap |
| `POST /api/candidate/roadmap` | Create/replace roadmap |
| `PATCH /api/candidate/roadmap/progress` | Mark milestone complete |
| `DELETE /api/candidate/roadmap` | Delete roadmap |
| `GET /api/candidate/learning/roadmaps` | Alternative roadmap list endpoint |

### Interview Explanation

> "Each employee has one personal roadmap that is generated from their resume analysis — specifically from the list of missing critical and moderate skills. The `generate_learning_roadmap()` function looks up each missing skill in a curated guide dictionary and produces a 4-step learning plan with YouTube resources. Progress is tracked as the employee completes each milestone. The workflow engine monitors whether the roadmap is being actively worked on — if there has been no update for several days, it automatically sends a stagnation reminder notification."

Business value: Converts abstract skill gaps into concrete, actionable weekly tasks. Employees know exactly what to do next without waiting for a manager review.

---

## 11. Notification Center

### Purpose

Enterprise-grade notification system that delivers timely, deduplicated alerts to employees and admins about exams, readiness changes, learning deadlines, project assignments, and more.

### How It Works

1. Notifications are created in three ways:
   - Automatically by the `WorkflowEngine` (readiness drop, stagnation, project ready)
   - Automatically by `NotificationOrchestrator.run_automated_alerts()` (missing resume, overdue exams, inactive learning)
   - Manually by admin via `POST /api/notifications`
2. Before inserting, `NotificationOrchestrator.send()` checks for a matching `dedup_key` within the deduplication window (critical: 1h, high: 6h, medium: 24h, low: 72h)
3. If a matching recent notification exists, the insert is skipped (returns `False`)
4. Frontend `NotificationBell.jsx` polls `GET /api/notifications` every 30 seconds
5. Unread count shown as a red badge on the bell icon
6. Clicking a notification marks it read and navigates to `action_url`
7. "Mark all read" button calls `PATCH /api/notifications/read-all/mark`

### Notification Types Supported

| Type | Trigger |
|---|---|
| `exam_assigned` | Admin assigns exam to user |
| `exam_reminder` | Admin sends reminder from ManagerExamCreator |
| `assessment_completed` | User submits company exam |
| `roadmap_completed` | All roadmap milestones checked off |
| `roadmap_stagnation_reminder` | No roadmap progress for N days |
| `readiness_warn` | Resume missing or readiness below threshold |
| `readiness_drop_alert` | Readiness drops ≥ 10 points |
| `readiness_improvement` | Readiness improves significantly |
| `project_ready_milestone` | Readiness crosses 61% for first time |
| `project_assigned` | Admin deploys user to project |
| `auto_staffed` | Staffing engine auto-assigns user to project |
| `interview_completed` | User ends an interview session |
| `task_assigned` | Admin assigns a learning task |
| `learning_overdue` | Learning path past deadline |
| `staffing_gap_alert` | Project has unfilled skill requirements |
| `bench_duration_alert` | Employee on bench too long |
| `admin_message` | Manual admin broadcast |

### Frontend Files

- `frontend/src/components/shared/NotificationBell.jsx` — Bell icon with badge, dropdown panel, mark-read actions
- `frontend/src/pages/admin/ManagerExamCreator.jsx` — Has "Send Reminder" button that triggers `exam_reminder` notification

### Backend Files

- `backend/app/routes/notifications.py` — All notification REST endpoints
- `backend/app/services/notification_orchestrator.py` — `NotificationOrchestrator` class (dedup, send, alert helpers, automated sweep)
- `backend/app/services/workflow_engine.py` — Workflow-triggered notifications
- `backend/app/routes/admin.py` — `POST /api/admin/alerts/run` to trigger automated alert pass

### Important Functions

- **`NotificationOrchestrator.send(user_id, notification_type, title, message, category, priority, dedup_key, action_url)`**
  File: `backend/app/services/notification_orchestrator.py`
  Central send function. Checks dedup_key before inserting. Returns True if sent, False if deduplicated.

- **`NotificationOrchestrator.get_user_notifications(user_id, category, unread_only, limit, skip)`**
  File: `backend/app/services/notification_orchestrator.py`
  Paginated fetch sorted by priority then recency. Includes `unread_by_category` aggregate.

- **`NotificationOrchestrator.bulk_mark_read(user_id, notification_ids)`**
  File: `backend/app/services/notification_orchestrator.py`
  Marks all or specific notifications as read.

- **`NotificationOrchestrator.run_automated_alerts()`**
  File: `backend/app/services/notification_orchestrator.py`
  Single-pass automated check: missing resumes, overdue exams, 14-day inactive learners, overdue paths. All deduped.

- **`NotificationOrchestrator.alert_missing_resume(user_id, user_name)`**
  File: `backend/app/services/notification_orchestrator.py`
  Sends `readiness_warn` notification if no resume found. Dedup key: `missing_resume:{user_id}`.

- **`WorkflowEngine.handle_readiness_drop(user_id, prev_score, curr_score)`**
  File: `backend/app/services/workflow_engine.py`
  Fires `readiness_drop_alert` when score drops ≥ 10 points. 3-day dedup window.

- **`WorkflowEngine.handle_project_ready(user_id, score, level)`**
  File: `backend/app/services/workflow_engine.py`
  Fires `project_ready_milestone` once when user crosses 61% readiness. One-time notification.

### Database Collections Used

- `notifications` — user_id, type, category, priority, title, message, read, created_at, action_url, dedup_key, metadata
- `exam_assignments` — queried by `run_automated_alerts()` to find overdue exams
- `course_assignments` — queried to find overdue learning paths and inactive learners
- `resumes` — queried to find users with no resume
- `users` — queried to find inactive candidates (last_login < 14 days)

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/notifications` | Get user's notifications (latest 50) |
| `GET /api/notifications/unread-count` | Count unread |
| `PATCH /api/notifications/{id}/read` | Mark one notification read |
| `PATCH /api/notifications/read-all/mark` | Mark all read |
| `POST /api/notifications` | Create notification (admin only) |
| `DELETE /api/notifications/{id}` | Delete notification |
| `POST /api/admin/alerts/run` | Trigger automated alert sweep |

### Interview Explanation

> "The notification system is centralized through a single `NotificationOrchestrator.send()` function. Every notification in the platform — whether from workflow events, manual admin actions, or automated sweeps — goes through this one function. The key design decision is deduplication: before inserting, we check whether a notification with the same `dedup_key` was sent within the priority's time window. For high-priority alerts that's 6 hours, for medium it's 24 hours. This prevents notification fatigue — an employee won't get the same 'resume missing' alert 10 times a day. The frontend polls every 30 seconds and shows an unread count badge."

Business value: Keeps employees informed without overwhelming them. Automated alerts mean admins don't need to manually chase each employee for overdue tasks.

---

## 12. Readiness Engine

### Purpose

Compute a composite readiness score (0–100%) per employee based on 10 weighted signals. This score determines whether an employee is eligible for project deployment.

### How It Works

1. `ReadinessEngine.compute_user_readiness(user_id)` is called by admin or automatically
2. Runs 2 batches of parallel MongoDB queries (9 collections queried total)
3. Computes 10 component scores:
   - **Resume Quality (15%)** — from latest `analysis_results.final_readiness_score`
   - **ATS Benchmark (10%)** — from `users.resume_scores` (last ATS scan)
   - **Exam Performance (15%)** — average score across completed `exam_assignments`
   - **Interview Performance (20%)** — average `final_report.average_score` across `interview_sessions`
   - **Roadmap Completion (10%)** — % milestones completed in `roadmaps`
   - **Skill Match (10%)** — from latest analysis matched/total skill ratio
   - **Learning Consistency (8%)** — computed separately by `LearningConsistencyEngine`
   - **Recent Activity (5%)** — count of interviews + resumes + exams in last 30 days
   - **Improvement Velocity (4%)** — trend of last N resume scores
   - **Discipline (3%)** — ratio of completed to total assigned exams
4. Missing components default to 0 (no penalty for not having data yet)
5. Composite score = weighted sum of all available components
6. Score mapped to readiness level: Not Ready → Beginner → Developing → Project Ready → High Performer → Critical Resource
7. Result upserted to `readiness_history` collection
8. `WorkflowEngine` called to check for drop / project-ready milestone

### Readiness Levels

| Score Range | Label |
|---|---|
| 90–100 | Critical Resource |
| 76–89 | High Performer |
| 61–75 | Project Ready |
| 41–60 | Developing |
| 21–40 | Beginner |
| 0–20 | Not Ready |

### Frontend Files

- `frontend/src/pages/candidate/CandidateDashboard.jsx` — Shows readiness score with level label and component breakdown
- `frontend/src/pages/admin/AdminUserProfile.jsx` — Admin view of individual readiness with all 10 components
- `frontend/src/pages/admin/AdminDashboard.jsx` — Org-wide readiness distribution

### Backend Files

- `backend/app/services/readiness_engine.py` — `ReadinessEngine` class
- `backend/app/routes/admin.py` — `POST /api/admin/readiness/compute-all` and `GET /api/admin/users/{user_id}/readiness`
- `backend/app/routes/candidate.py` — `GET /api/candidate/deployment-readiness`

### Important Functions

- **`ReadinessEngine.compute_user_readiness(user_id)`**
  File: `backend/app/services/readiness_engine.py`
  Full 10-component computation. Uses `asyncio.gather()` for parallel DB queries. Returns composite_score, readiness_level, components dict, and history.

- **`get_readiness_level(score)`**
  File: `backend/app/services/readiness_engine.py`
  Maps a numeric score to the human-readable level label using `READINESS_LEVELS` thresholds.

### Database Collections Used

- `analysis_results` — resume quality and skill match
- `users` — resume_scores (ATS benchmark data)
- `exam_assignments` — exam performance + discipline
- `interview_sessions` — interview performance
- `roadmaps` — roadmap completion
- `readiness_history` — stores computed scores (upsert by user_id)

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/admin/users/{user_id}/readiness` | Get user readiness |
| `POST /api/admin/users/{user_id}/readiness/compute` | Force recompute for one user |
| `POST /api/admin/readiness/compute-all` | Recompute all candidates |
| `GET /api/candidate/deployment-readiness` | Candidate's own readiness status |

### Interview Explanation

> "The readiness score is the central concept of the entire platform. It's a 10-component weighted index. The biggest weight is interview performance at 20%, then exam performance and resume quality at 15% each. ATS benchmark adds 10%, roadmap completion 10%, skill match 10%. The remaining 22% covers learning consistency, recent activity, improvement velocity, and discipline. Each component is computed independently from real MongoDB data — no hardcoded or mock numbers. When a score drops by 10 points or more, the workflow engine automatically sends a notification. When a score first crosses 61%, the employee gets a 'You're Project Ready' milestone notification."

Business value: Removes guesswork from deployment decisions. Managers can objectively see who is ready for which project without relying on memory or opinion.

---

## 13. Analytics Dashboard

### Purpose

Organization-wide metrics and trends for admins: employee count, average scores, skill heatmaps, readiness distribution, activity timelines, LLM usage stats, and predictive analytics.

### How It Works

1. Admin opens `/admin` or `/admin/analytics`
2. Frontend makes parallel API calls to multiple stats endpoints on page load
3. `AdminService` computes each metric from live MongoDB data
4. Charts, counters, and tables rendered with inline styles (no chart library — pure CSS/HTML elements)

### Frontend Files

- `frontend/src/pages/admin/AdminDashboard.jsx` — Main analytics page with all widgets
- `frontend/src/components/admin/DashboardComponents.jsx` — Reusable stat card, chart, table components

### Backend Files

- `backend/app/routes/admin.py` — All `/api/admin/stats/*` endpoints
- `backend/app/services/admin_service.py` — `AdminService` class with all analytics methods
- `backend/app/services/analytics_service.py` — Extended analytics (skill heatmap, readiness trends)

### Important Functions

- **`AdminService.get_overview_stats()`**
  File: `backend/app/services/admin_service.py`
  Returns: total_employees, total_users, total_resumes, active_users (24h), missing_resume_count, flagged_users, avg_resume_score, avg_interview_score, week-over-week growth %.

- **`AdminService.get_employee_details()`**
  File: `backend/app/services/admin_service.py`
  Per-employee rows: name, email, latest resume score, interview score, readiness level, skill count, roadmap progress.

- **`AdminService.get_activity_timeline(days)`**
  File: `backend/app/services/admin_service.py`
  Aggregates interview sessions + resume uploads + exam submissions per day for a rolling N-day window.

- **`AdminService.get_resume_score_trends(days)`**
  File: `backend/app/services/admin_service.py`
  Score trend over time from `analysis_results` grouped by day.

- **`AdminService._deep_serialize(obj)`**
  File: `backend/app/services/admin_service.py`
  Recursively converts all ObjectId → str and datetime → ISO string before returning responses.

### Database Collections Used

- `users`, `resumes`, `analysis_results`, `interview_sessions`, `exam_assignments`, `company_exams`, `readiness_history`, `course_assignments`, `notifications`, `audit_logs`

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/admin/stats/overview` | Dashboard counters |
| `GET /api/admin/stats/employees` | Employee table data |
| `GET /api/admin/stats/activity` | Activity timeline chart |
| `GET /api/admin/stats/score-trends` | Score trend chart |
| `GET /api/admin/stats/recent-activity` | Activity feed |
| `GET /api/admin/stats/monitoring` | System monitoring stats |
| `GET /api/admin/stats/llm-usage` | LLM call counts and token usage |
| `GET /api/admin/stats/org-intelligence` | Intelligence summary metrics |
| `GET /api/admin/stats/bench-intelligence` | Bench-specific metrics |
| `GET /api/admin/stats/alerts` | Active alerts list |
| `GET /api/admin/stats/predictive` | Predictive analytics |
| `GET /api/admin/stats/workforce-forecast` | Workforce forecast |
| `GET /api/admin/stats/workforce-health` | Workforce health metrics |
| `GET /api/admin-learning/analytics/skill-heatmap` | Skill coverage heatmap |
| `GET /api/admin-learning/analytics/readiness-trends` | Readiness trends over time |

### Interview Explanation

> "The analytics dashboard is a live view of the organization's talent health. Every number comes from live MongoDB aggregation queries — there is no cached or mocked data. When an admin opens the dashboard, the frontend makes about 6–8 parallel API calls. The overview endpoint returns things like how many employees have uploaded a resume, what the average interview score is, and how many users have been active in the last 24 hours. The skill heatmap shows which skills are covered strongly across the org and which are missing — directly useful for deciding which learning paths to create."

Business value: Gives leadership a data-driven view of talent readiness without waiting for quarterly reviews. Enables proactive decisions on hiring, training, and deployment.

---

## 14. Admin Dashboard

### Purpose

Central command center for admins. Combines analytics with action — view all employees, create users, assign exams, trigger notifications, manage projects, audit actions.

### How It Works

- Admin logs in → redirected to `/admin`
- Sidebar navigation in `AdminLayout.jsx` links to each admin sub-page
- Each sub-page is a standalone React component that manages its own API calls
- Admin-only routes are protected by `AdminRoute` component in `App.jsx`
- All backend endpoints under `/api/admin/*` require `Depends(require_admin)`

### Frontend Files

- `frontend/src/pages/admin/AdminDashboard.jsx` — Overview analytics
- `frontend/src/pages/admin/UserManagement.jsx` — Create, list, enable/disable, delete users
- `frontend/src/pages/admin/AdminUserProfile.jsx` — Deep per-user view with all scores and history
- `frontend/src/pages/admin/BenchMonitor.jsx` — Bench employees status tracking
- `frontend/src/pages/admin/ManagerExamCreator.jsx` — Create exams, assign to users, send reminders
- `frontend/src/pages/admin/AdminSkillSearch.jsx` — Search and filter employees by skill
- `frontend/src/pages/admin/AdminAssignedExams.jsx` — View all exam assignments across org
- `frontend/src/pages/admin/JDBenchmarks.jsx` — Create and manage JD benchmarks
- `frontend/src/pages/admin/ProjectOperations.jsx` — Create projects, view fit scores, auto-staff
- `frontend/src/pages/admin/ManagerDashboard.jsx` — Team readiness and learning metrics
- `frontend/src/components/admin/AdminLayout.jsx` — Sidebar + topbar wrapper for all admin pages

### Backend Files

- `backend/app/routes/admin.py` — User management, stats, projects, skills, readiness
- `backend/app/routes/admin_exams.py` — Exam creation, assignment, bench management
- `backend/app/routes/admin_learning.py` — Course assignment, learning paths, consistency
- `backend/app/services/admin_service.py` — Analytics and user management logic
- `backend/app/services/audit_service.py` — Audit log writing
- `backend/app/services/skill_engine.py` — Skill search and org skill profiles

### Important Functions

- **`create_user()` — `POST /api/admin/users`**
  File: `backend/app/routes/admin.py`
  Creates new user with hashed password. Validates role. Writes audit log.

- **`toggle_user_status()` — `PATCH /api/admin/users/{user_id}/status`**
  File: `backend/app/routes/admin.py`
  Sets `is_active` true/false. Disabling blocks login without deleting data.

- **`get_full_user_profile()` — `GET /api/admin/users/{user_id}/profile`**
  File: `backend/app/routes/admin.py`
  Returns user + readiness score + skills + resume scores + interview history + roadmap + course assignments.

### Database Collections Used

- `users`, `audit_logs`, `exam_assignments`, `company_exams`, `course_assignments`, `readiness_history`, `projects`

### APIs Used

All endpoints under `/api/admin/users/*`, `/api/admin/stats/*`, `/api/admin-exams/*`, `/api/admin-learning/*` — see Architecture Overview for full list.

### Interview Explanation

> "The admin dashboard has two jobs: analytics and action. On the analytics side it shows org-wide health metrics. On the action side, an admin can create users, assign exams, create learning paths, manage projects, and send notifications — all from the same interface. Every admin action that mutates data writes an audit log entry so there is a full trail of who did what and when. The route protection is enforced at both frontend (AdminRoute component) and backend (require_admin dependency) — double layer."

---

## 15. Manager Dashboard

### Purpose

A focused view for managers: team readiness overview, learning metrics, intervention alerts, and the ability to assign courses and paths to their team.

### How It Works

1. Manager navigates to `/admin/manager`
2. Fetches team-level aggregated data from `GET /api/manager/dashboard`
3. Can drill into individual employees via `GET /api/manager/employees/{user_id}/insights`
4. Assigns courses using `POST /api/manager/assign-learning`
5. Views intervention alerts (at-risk employees) via `GET /api/manager/intervention-alerts`
6. Sends notifications directly from the dashboard via `POST /api/notifications`

### Frontend Files

- `frontend/src/pages/admin/ManagerDashboard.jsx` — Team readiness table, learning metrics, alerts

### Backend Files

- `backend/app/routes/manager.py` — All `/api/manager/*` endpoints
- `backend/app/services/learning_service.py` — Learning assignments and metrics
- `backend/app/services/readiness_engine.py` — Readiness computation

### Important Functions

- **`get_manager_dashboard()`**
  File: `backend/app/routes/manager.py`
  Aggregates team readiness summary, average scores, learning completion rates.

- **`get_team_readiness()`**
  File: `backend/app/routes/manager.py`
  Returns readiness level distribution for all team members.

- **`get_intervention_alerts()`**
  File: `backend/app/routes/manager.py`
  Returns list of employees flagged for intervention: low readiness, no resume, exam failures, learning inactivity.

### Database Collections Used

- `users`, `readiness_history`, `course_assignments`, `exam_assignments`, `resumes`

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/manager/dashboard` | Manager dashboard data |
| `GET /api/manager/team-readiness` | Team readiness breakdown |
| `GET /api/manager/team-skills` | Team skills matrix |
| `GET /api/manager/intervention-alerts` | At-risk employees |
| `POST /api/manager/assign-learning` | Assign course to employees |
| `GET /api/manager/employees/{user_id}/insights` | Deep employee data |

---

## 16. Candidate Dashboard

### Purpose

The employee's personal home. Shows their readiness score, skills, active learning assignments, roadmap progress, upcoming exams, and recent activity.

### How It Works

1. Candidate logs in → redirected to `/dashboard`
2. `CandidateDashboard.jsx` fetches dashboard data via `GET /api/candidate/dashboard`
3. The response includes: readiness score, active courses, pending exams, roadmap summary, recent interview sessions, skills list
4. Candidate can update skills inline
5. `CareerCopilot` component provides AI-powered career advice via `GET /api/candidate/copilot/chat`

### Frontend Files

- `frontend/src/pages/candidate/CandidateDashboard.jsx` — Main dashboard
- `frontend/src/components/candidate/CandidateSidebar.jsx` — Navigation sidebar
- `frontend/src/components/candidate/CandidateLayout.jsx` — Page wrapper
- `frontend/src/components/candidate/CareerCopilot.jsx` — AI chat widget

### Backend Files

- `backend/app/routes/candidate.py` — `GET /api/candidate/dashboard` and all candidate data endpoints
- `backend/app/services/candidate_service.py` — Dashboard data aggregation and XP reward logic

### Important Functions

- **`get_candidate_dashboard()`**
  File: `backend/app/routes/candidate.py`
  Returns a single aggregated response: user profile + readiness + active learning + pending exams + roadmap + recent interviews.

- **`log_reward(user_id, action)`**
  File: `backend/app/services/candidate_service.py`
  Awards XP points for completing activities (interview, exam, roadmap milestone). Updates `users.xp_points`.

### Database Collections Used

- `users`, `readiness_history`, `course_assignments`, `exam_assignments`, `roadmaps`, `interview_sessions`

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/candidate/dashboard` | Full dashboard data |
| `GET /api/candidate/profile` | User profile |
| `PATCH /api/candidate/profile` | Update profile |
| `POST /api/candidate/skills` | Add skill |
| `DELETE /api/candidate/skills/{skill_name}` | Remove skill |
| `POST /api/candidate/reward` | Log XP reward activity |
| `GET /api/candidate/copilot/chat` | AI copilot message |

---

## 17. Resume Download

### Purpose

Allow candidates and admins to download a user's original uploaded resume file.

### How It Works

1. Resume is stored in MongoDB `resumes` collection (file bytes or file path)
2. Candidate calls `GET /api/candidate/resume/{resume_id}/download`
3. Admin calls `GET /api/admin/users/{user_id}/resume/{resume_id}/download`
4. Backend retrieves document from `resumes` collection, streams file bytes back with correct Content-Disposition header

### Frontend Files

- `frontend/src/pages/candidate/CandidateDashboard.jsx` — Download button on resume history list
- `frontend/src/pages/admin/AdminUserProfile.jsx` — Admin download button in employee profile

### Backend Files

- `backend/app/routes/candidate.py` — `GET /api/candidate/resume/{resume_id}/download`
- `backend/app/routes/admin.py` — `GET /api/admin/users/{user_id}/resume/{resume_id}/download`
- `backend/app/services/storage_service.py` — `StorageService` handles file retrieval

### Database Collections Used

- `resumes` — file content, original filename, content_type

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/candidate/resume/{resume_id}/download` | Candidate downloads their resume |
| `GET /api/admin/users/{user_id}/resume/{resume_id}/download` | Admin downloads employee resume |

---

## 18. Assessment Reports

### Purpose

Generate and export detailed reports for completed assessments showing per-question scores, AI feedback, and overall performance.

### How It Works

1. After completing an assessment session, candidate is redirected to `/assessment/results`
2. `ResultContext` holds the assessment results in memory
3. Candidate can export a PDF report via `POST /api/assessment/export/pdf`
4. Backend `report_generator.py` builds an HTML report and uses html2canvas + jsPDF on the client side for rendering

### Frontend Files

- `frontend/src/pages/assessment/AssessmentResults.jsx` — Results display with per-question breakdown
- `frontend/src/context/ResultContext.jsx` — Holds results between session and results page

### Backend Files

- `backend/app/routes/assessment.py` — `POST /api/assessment/export/pdf`
- `backend/app/services/assessment/report_generator.py` — Report HTML generation

### Database Collections Used

- Assessment engine SQLite (local) — learner profile and question history
- `exam_assignments` — for company exam reports

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/assessment/export/pdf` | Export assessment PDF |
| `GET /api/assessment/learner/profile/{learner_id}` | Learner performance summary |

---

## 19. Interview Reports

### Purpose

Show a detailed post-interview report for each completed session: overall score, per-question breakdown, strengths identified, areas for improvement.

### How It Works

1. After `POST /api/interview/end`, the `InterviewerAgent` generates a `final_report` object
2. `final_report` contains: average_score, per_question array (question, answer, score, feedback), strengths, improvement_areas
3. Stored in `interview_sessions.final_report`
4. Candidate navigated to `/interview/report`
5. `InterviewReport.jsx` reads report from `InterviewContext` or fetches via `GET /api/interview/report/{session_id}`
6. Candidate can export the report as PDF using jsPDF

### Frontend Files

- `frontend/src/pages/interview/InterviewReport.jsx` — Full report rendering
- `frontend/src/context/InterviewContext.jsx` — Session and report state
- `frontend/src/components/interview/Badge.jsx` — Score/level badges

### Backend Files

- `backend/app/routes/interview.py` — `GET /api/interview/report/{session_id}` and `POST /api/interview/end`
- `backend/app/services/interview/interviewer_agent.py` — `final_report` generation logic

### Database Collections Used

- `interview_sessions` — final_report sub-document

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/interview/end` | End session and generate report |
| `GET /api/interview/report/{session_id}` | Fetch report |
| `GET /api/interview/sessions` | List past sessions |

---

## 20. Skill Gap Analysis

### Purpose

Identify exactly which skills an employee is missing relative to a job description or JD benchmark. Classify gaps by severity and visualize them.

### How It Works

1. Triggered automatically after resume analysis
2. `classify_missing_skills(missing_skills)` checks each missing skill's O*NET category
3. Returns three buckets:
   - **Critical** — Programming, Cloud Computing
   - **Moderate** — Web Development, Database, DevOps
   - **Optional** — everything else
4. Admin can view org-wide skill gaps via `GET /api/admin/stats/org-skills`
5. Candidate can compare themselves to a JD Benchmark via `/jd-compare` → `GET /api/candidate/jd-benchmarks/{id}/compare`
6. `SkillEngine` maintains `employee_skill_profiles` with aggregated skills per user

### Frontend Files

- `frontend/src/pages/resume/Dashboard.jsx` — Individual skill gap visualization
- `frontend/src/components/resume/GapClassification.jsx` — Critical/moderate/optional color-coded gap display
- `frontend/src/pages/candidate/JDBenchmarkCompare.jsx` — Compare user profile vs JD benchmark
- `frontend/src/pages/admin/AdminSkillSearch.jsx` — Search employees by skill, view coverage

### Backend Files

- `backend/app/services/resume/explainability.py` — `classify_missing_skills()`
- `backend/app/services/skill_engine.py` — `SkillEngine` for org-level skill profiles
- `backend/app/routes/jd_benchmark.py` — JD benchmark creation and comparison endpoints

### Important Functions

- **`classify_missing_skills(missing_skills)`**
  File: `backend/app/services/resume/explainability.py`
  Classifies each missing skill using `ONET_SKILLS` category lookup. Returns critical/moderate/optional buckets.

- **`SkillEngine` methods**
  File: `backend/app/services/skill_engine.py`
  Maintains `employee_skill_profiles` collection. Used by admin skill search and org-skills stats endpoint.

### Database Collections Used

- `analysis_results` — matched_skills, missing_skills fields
- `employee_skill_profiles` — aggregated user skill profiles (user_id unique)
- `job_benchmarks` — required_skills and nice_to_have_skills per role

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/admin/stats/org-skills` | Org-wide skill coverage |
| `GET /api/admin/skills/search` | Search employees by skill |
| `GET /api/candidate/jd-benchmarks/{id}/compare` | Compare user vs JD benchmark |
| `GET /api/admin/jd-benchmarks/{id}/employee-matches` | All employees vs benchmark |

### Interview Explanation

> "Skill gap analysis happens at two levels. At the individual level, after every resume analysis, missing skills are classified as critical, moderate, or optional based on their O*NET category. This drives the learning recommendations and roadmap generation. At the organization level, the admin can see a skill heatmap showing which skills are well-covered across the org and which are universally missing — that tells them which learning paths to create next. The JD Benchmark feature lets an admin define a job role profile and instantly see which employees match it, ranked by fit score."

---

## 21. Learning Consistency Engine

### Purpose

Track whether employees are engaging with their learning regularly, not just completing assignments at the last minute. Detects consistent learners vs. binge learners vs. inactive ones.

### How It Works

1. `GET /api/admin-learning/users/{user_id}/consistency` computes consistency metrics
2. Looks at `course_assignments` completion timestamps spread over time
3. Calculates: days_active / total_days, average_gap_between_completions, streak length
4. Flags users with long gaps between learning activities
5. `run_automated_alerts()` uses 14-day login inactivity + active assignments as a proxy for inactive learners

### Frontend Files

- `frontend/src/pages/candidate/ProgressDashboard.jsx` — Shows consistency score and streak
- `frontend/src/pages/admin/ManagerDashboard.jsx` — Shows team-level consistency chart

### Backend Files

- `backend/app/routes/admin_learning.py` — `GET /api/admin-learning/users/{user_id}/consistency`
- `backend/app/routes/candidate.py` — `GET /api/candidate/learning/consistency`
- `backend/app/routes/manager.py` — `GET /api/manager/employees/{user_id}/consistency`

### Database Collections Used

- `course_assignments` — completed_at timestamps per assignment
- `users` — last_login

### APIs Used

| Endpoint | Purpose |
|---|---|
| `GET /api/candidate/learning/consistency` | User's own consistency metrics |
| `GET /api/admin-learning/users/{user_id}/consistency` | Admin view of consistency |
| `GET /api/admin-learning/analytics/learning-consistency` | Org-wide consistency analytics |

---

## 22. Workforce Analytics

### Purpose

Provide admins and managers with predictive and operational workforce intelligence: who is bench, who is deployable, staffing gaps per project, skill coverage distribution.

### How It Works

1. `StaffingEngine.get_staffing_recommendations(project_id)` computes fit scores for all employees against a project
2. Fit formula: `skill_match(40%) + readiness(35%) + interview(15%) + roadmap(10%)`
3. `DeploymentEngine.get_recommendations(project_id)` uses simpler formula: `skill_match(50%) + readiness(50%)`
4. Auto-staffing: `POST /api/admin/projects/{project_id}/auto-staff` — selects top N employees by fit score and assigns them
5. Staffing gaps: `GET /api/admin/projects/{project_id}/staffing-gaps` — shows which required skills have no matching employee
6. Workforce forecast: `GET /api/admin/stats/workforce-forecast` — projects upcoming capacity based on bench status and deployment pipeline
7. Bench monitor: `GET /api/admin-exams/bench-employees` — lists employees with `status: bench`

### Frontend Files

- `frontend/src/pages/admin/ProjectOperations.jsx` — Project creation, fit scoring, auto-staffing
- `frontend/src/pages/admin/BenchMonitor.jsx` — Bench employees list with readiness

### Backend Files

- `backend/app/services/staffing_engine.py` — `StaffingEngine` with extended fit scoring
- `backend/app/services/deployment_engine.py` — `DeploymentEngine` with project CRUD and basic fit scoring
- `backend/app/routes/admin.py` — Project and staffing endpoints

### Important Functions

- **`StaffingEngine._compute_fit(skill_match_pct, readiness_score, interview_avg, roadmap_pct)`**
  File: `backend/app/services/staffing_engine.py`
  Core fit formula. Returns fit_score, onboarding_effort, risk_label ("High/Medium/Low"), deployment_confidence.

- **`StaffingEngine.get_staffing_recommendations(project_id)`**
  File: `backend/app/services/staffing_engine.py`
  Runs 4 parallel DB queries (readiness, analysis, interviews, roadmaps), computes fit for each employee, returns ranked list.

- **`DeploymentEngine.create_project(data)`**
  File: `backend/app/services/deployment_engine.py`
  Creates project document with required_skills, readiness_threshold, team_size, urgency.

- **`DeploymentEngine.list_projects()`**
  File: `backend/app/services/deployment_engine.py`
  Lists all projects with assigned employee count.

### Database Collections Used

- `projects` — title, required_skills, readiness_threshold, team_size, status, assigned_employees
- `readiness_history` — per-user readiness for fit computation
- `analysis_results` — skill match for fit computation
- `interview_sessions` — interview avg for fit computation
- `roadmaps` — roadmap % for fit computation
- `talent_match_cache` — pre-computed match results (project_id unique)
- `employee_skill_profiles` — aggregated user skills

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/admin/projects` | Create project |
| `GET /api/admin/projects` | List projects |
| `GET /api/admin/projects/{id}/staffing-recommendations` | Extended fit scores |
| `GET /api/admin/projects/{id}/staffing-gaps` | Unfilled skill gaps |
| `POST /api/admin/projects/{id}/auto-staff` | Auto-assign top candidates |
| `PATCH /api/admin/projects/{id}/status` | Update project status |
| `GET /api/admin/stats/staffing` | Staffing analytics |
| `GET /api/admin/stats/workforce-forecast` | Workforce forecast |

### Interview Explanation

> "Workforce analytics is where HR data becomes operational intelligence. An admin creates a project with required skills, readiness threshold, and team size. The system then ranks every available employee by a composite fit score — 40% skill match, 35% readiness, 15% interview performance, 10% roadmap completion. The auto-staff feature takes the top N candidates by fit score and assigns them in one click. The staffing gaps view shows which required skills have no employee match, helping the admin decide whether to hire or train. The bench monitor tracks employees who are currently unassigned and shows their readiness scores so deployment decisions can be made proactively."

Business value: Turns deployment decisions from ad-hoc guesswork into a data-driven process. Reduces project onboarding risk by ensuring deployed employees meet a minimum readiness threshold.

---

## 23. Organization Learning Assignments

### Purpose

Admins assign specific courses to employees at scale — individually, by department, by skill gap, or to everyone. Track who has completed what.

### How It Works

1. Admin opens a learning management page
2. Calls `POST /api/admin-learning/assign` with: title, category, skill_tags, deadline, and assignment mode (`all`, `department`, `skill_gap`, `specific`)
3. `LearningService.resolve_target_users()` determines which users to assign to based on mode
4. For `skill_gap` mode: queries `analysis_results` to find users where the specified skill tag appears in missing_skills
5. `LearningService.assign_course()` creates `course_assignments` documents for each user (skips duplicates)
6. Notification sent to each assigned user
7. Progress tracked via `PATCH /api/candidate/learning/assignments/{id}/progress`
8. Manager views org completion rates via `GET /api/admin-learning/org-metrics`
9. Stagnant learners (no progress in N days) flagged via `GET /api/admin-learning/stagnant-learners`

### Frontend Files

- `frontend/src/pages/candidate/ProgressDashboard.jsx` — Shows all course assignments with progress
- `frontend/src/pages/admin/ManagerDashboard.jsx` — Assign-learning UI, org metrics view

### Backend Files

- `backend/app/routes/admin_learning.py` — All `/api/admin-learning/*` endpoints
- `backend/app/routes/candidate.py` — Candidate learning assignment endpoints
- `backend/app/services/learning_service.py` — `LearningService` class

### Important Functions

- **`LearningService.resolve_target_users(mode, department, skill_tags, user_ids)`**
  File: `backend/app/services/learning_service.py`
  Mode `skill_gap`: queries analysis_results for missing skills, finds matching users. Mode `department`: filters by department field. Mode `all`: all active candidates.

- **`LearningService.assign_course(...)`**
  File: `backend/app/services/learning_service.py`
  Creates course_assignments records. Checks for duplicate (same title + user + pending/in_progress) before inserting.

- **`LearningService.get_ai_recommendations(user_id)`**
  File: `backend/app/services/learning_service.py`
  Matches user's missing skills from `analysis_results` against `_COURSE_CATALOG` skill tags. Returns ranked list of recommended courses.

### Database Collections Used

- `course_assignments` — user_id, title, category, skill_tags, status, progress, deadline, assigned_by, assigned_at
- `analysis_results` — queried for skill_gap mode targeting
- `users` — queried for all/department modes
- `path_assignments` — for learning path assignments

### APIs Used

| Endpoint | Purpose |
|---|---|
| `POST /api/admin-learning/assign` | Assign courses |
| `GET /api/admin-learning/assignments` | List all assignments |
| `GET /api/admin-learning/users/{user_id}/assignments` | Per-user assignments |
| `GET /api/admin-learning/org-metrics` | Org-level learning metrics |
| `GET /api/admin-learning/stagnant-learners` | Learners with no recent progress |
| `POST /api/admin-learning/send-overdue-reminders` | Trigger overdue notification batch |
| `GET /api/admin-learning/users/{user_id}/recommendations` | AI course recommendations |
| `PATCH /api/candidate/learning/assignments/{id}/progress` | Update progress |

### Interview Explanation

> "The learning assignment system has a feature called skill-gap targeting that's worth highlighting. Instead of manually selecting which employees need a course, the admin specifies a skill tag — say, 'docker'. The system queries the latest resume analysis for every employee and finds the ones where 'docker' appears in the missing skills list. Those specific employees get the Kubernetes & Docker Essentials course assigned automatically. This makes training deployment surgical instead of blanket. The stagnant learners endpoint flags employees who haven't touched their assignments in a set number of days, enabling proactive manager intervention."

---

## 24. System Design Concepts Used

### JWT Authentication (Stateless)
The system is stateless — no server-side sessions. Every request carries the JWT token. The backend decodes and validates it on every request. No session storage needed, scales horizontally.

### Role-Based Access Control (RBAC)
`RoleChecker` is a class that accepts a list of allowed roles and acts as a FastAPI dependency. `require_admin = RoleChecker(["admin"])`. Route-level RBAC — no permission logic inside business services.

### Async APIs
All backend I/O is async (FastAPI + Motor). `asyncio.gather()` used extensively in `ReadinessEngine` and `StaffingEngine` to run multiple MongoDB queries in parallel, reducing response time from N sequential queries to max(N) in parallel.

### Modular Services
Business logic is completely separated from route handlers. Routes parse requests and call services. Services handle data access and computation. This means routes stay thin and services stay testable.

### Centralized Notification Orchestration
All notifications go through `NotificationOrchestrator.send()`. No notification is inserted directly into MongoDB from a service without going through this function. This ensures deduplication, priority, and category are always set correctly.

### Deduplication Pattern
Notifications use a `dedup_key` + time window check before inserting. The window varies by priority (`_DEDUP_TTL_HOURS`). This prevents repeated alerts from spamming users.

### Defensive Rendering
Frontend API calls use `Promise.allSettled()` or try/catch to ensure one failing API call does not crash the entire dashboard. Missing data defaults to 0 or empty arrays, not undefined.

### Optimistic UI Updates
When marking a notification as read, the frontend updates its local state immediately (before the API call completes) to make the UI feel instant. The API call confirms the state later.

### Composite Scoring Pattern
The readiness index uses 10 independently computed components. Each component can be absent (user has no data yet) without breaking the computation. Available components are weighted and summed. This is a resilient additive model.

### O*NET Skill Taxonomy Integration
All skills are normalized against the O*NET taxonomy. This ensures "JS", "JavaScript", and "javascript" all map to the same canonical skill token. Prevents duplicate gap detection and ensures consistent scoring.

---

## 25. Current Limitations

| Area | Limitation |
|---|---|
| **WebSockets** | Notifications use 30-second polling. Not real-time push. |
| **File Storage** | Resumes stored as bytes in MongoDB. No dedicated file storage (S3/GridFS). |
| **LLM Latency** | Gemini API calls are synchronous within the request. Interview question generation adds ~1–2s latency per question. |
| **Assessment SQLite** | Assessment engine uses local SQLite for learner profiles — not shared across multiple server instances. |
| **No Email Notifications** | Notifications are in-app only. No email or SMS delivery. |
| **Single Roadmap** | One roadmap per user enforced by unique index. Cannot have multiple role-specific roadmaps. |
| **No Pagination on Notifications Bell** | Bell dropdown shows last 50 notifications with no load-more. |
| **No Multi-Tenancy** | Single database, single org. No tenant isolation for multi-organization deployment. |
| **No CI/CD Pipeline** | No automated tests or deployment pipeline configured. |
| **Self-Registration Disabled** | Admin must manually create every account. Beneficial for security but requires admin overhead. |
| **Readiness Score Cache** | `readiness_history` is only updated when explicitly triggered. Not automatically recomputed on every exam/interview completion. |

---

## 26. Future Scalability

### Caching
- Add Redis to cache `readiness_history` per user with a 30-minute TTL. Recompute only on activity trigger.
- Cache `talent_match_cache` per project more aggressively (currently populated on request).
- Cache `org-skills` aggregations on a 1-hour schedule.

### Message Queues
- Move all notification sends to a Celery + Redis queue. Current synchronous sends can block exam submission and interview end routes.
- Assessment question generation can be queued asynchronously so the UI shows a loading state instead of waiting.

### WebSockets
- Replace 30-second notification polling with a WebSocket connection. FastAPI supports WebSockets natively. Reduces server load and provides instant notification delivery.

### Horizontal Scaling
- FastAPI + Uvicorn instances can be load-balanced. MongoDB supports replica sets and sharding.
- The only shared state is MongoDB — eliminating the SQLite in `assessment/engine.py` (moving to MongoDB) would make the backend fully stateless and horizontally scalable.

### File Storage
- Move resume files to S3 or MinIO. Store only the file key in MongoDB. Reduces MongoDB document size and enables CDN-level file delivery.

### MongoDB Optimization
- All performance-critical collections already have indexes defined in `connect_db()`.
- For very large orgs (10,000+ employees), add compound indexes on `(user_id, status)` for exam/assignment queries and use MongoDB aggregation pipelines for readiness trend computation instead of application-side processing.

### Cloud Deployment
- Containerize with Docker (backend + frontend separately).
- Backend: FastAPI on Cloud Run (GCP) or ECS (AWS) — auto-scaling.
- Frontend: Vite build deployed to Vercel, Netlify, or S3 + CloudFront.
- MongoDB: MongoDB Atlas (fully managed, auto-scaling).
- Redis: ElastiCache (AWS) or Cloud Memorystore (GCP).

---

## 27. Future Improvements

### Short-Term (Next 3 Months)
- **Email notifications** — Integrate SMTP or SendGrid for email delivery alongside in-app notifications
- **WebSocket notifications** — Replace polling with real-time push
- **Multi-roadmap support** — Allow one roadmap per target role per user
- **Exam timer** — Add countdown timer to company exam sessions
- **Admin bulk actions** — Assign exams/courses to multiple users at once from a checkbox-selected list

### Medium-Term (3–6 Months)
- **Manager role separation** — Separate Manager and Admin login flows, limit managers to their team members only
- **Learning path builder UI** — Drag-and-drop visual builder for learning paths
- **Interview replay** — Allow candidates to replay interview sessions with text-to-speech
- **Resume versioning** — Side-by-side comparison of score improvement across resume versions
- **Skill endorsements** — Managers can endorse employee skills based on observed performance

### Long-Term (6+ Months)
- **Multi-tenancy** — Isolated databases or collection prefixes per organization
- **Mobile application** — React Native app for learning progress tracking on mobile
- **LLM fine-tuning** — Fine-tune an LLM on organization-specific job descriptions and internal skill taxonomy
- **ATS integration** — Pull live job descriptions from Greenhouse, Lever, or Workday
- **Peer reviews** — Collaborative skill assessment where peers rate each other on soft skills
- **Predictive attrition** — Use readiness trends + engagement data to flag employees at risk of leaving

---

*End of Project Guide*

---

**Document Statistics**
- Features documented: 20
- MongoDB collections documented: 19
- Backend API endpoints listed: 100+
- Backend route files: 12
- Backend service files: 15+
- Frontend pages: 30
- Frontend components: 40+
- Real function names documented: 50+
