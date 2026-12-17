# CareerAI — AI-Powered Career Development Platform

An AI-powered workforce intelligence and career development platform that helps organizations evaluate employee readiness, identify skill gaps, conduct AI-driven interviews, and build personalized learning paths.

CareerAI brings resume analysis, skill assessment, interview preparation, learning progress, and workforce analytics together in one platform.

## Overview

Organizations often struggle to identify employee skill gaps, evaluate role readiness, and assign relevant training. CareerAI addresses these challenges through an integrated platform that combines AI-powered evaluation with centralized workforce management.

The platform provides separate experiences for administrators, managers, and candidates, with role-based access control and a centralized dashboard.

## Key Features

### 1. AI-Powered Resume Analysis
- Upload resumes in PDF and DOCX formats.
- Extract structured information and technical skills.
- Compare resumes against job descriptions.
- Generate resume match scores.
- Identify matched and missing skills.
- Classify skill gaps by priority.

### 2. AI Mock Interviews
- Conduct role-based and resume-based interviews.
- Generate contextual interview questions.
- Evaluate submitted answers.
- Provide scores and performance feedback.
- Generate interview reports highlighting strengths and improvement areas.

### 3. AI-Based Assessments
- Generate skill-based assessments.
- Evaluate candidate performance.
- Track assessment scores and progress.
- Use assessment results as part of overall readiness evaluation.

### 4. Personalized Learning Paths
- Identify skills that need improvement.
- Recommend learning paths based on skill gaps.
- Track learning progress and consistency.
- Help candidates work toward role-specific readiness.

### 5. Workforce Readiness Engine
- Evaluate employee readiness using multiple performance indicators.
- Combine resume, interview, assessment, and learning signals.
- Identify employees who need additional training.
- Support data-driven workforce deployment decisions.

### 6. Role-Based Dashboards
- **Admin:** Manage users, monitor workforce analytics, and oversee platform activity.
- **Manager:** View team performance, monitor readiness, and manage learning assignments.
- **Candidate:** Access resume analysis, interviews, assessments, learning paths, and personal progress.

### 7. Notifications and Analytics
- Centralized notification system.
- Learning and performance tracking.
- Workforce analytics dashboards.
- Progress monitoring across different platform modules.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, Vite, React Router |
| Backend | Python, FastAPI, Uvicorn |
| Database | MongoDB, Motor |
| Primary AI | Google Gemini API |
| Secondary AI | OpenRouter API |
| Semantic Search | Sentence Transformers (`all-MiniLM-L6-v2`) |
| NLP | spaCy, scikit-learn |
| Text Matching | TF-IDF, cosine similarity, fuzzy matching |
| Authentication | JWT, bcrypt |
| Resume Processing | pdfplumber, PyMuPDF, python-docx |
| API Communication | Axios, REST APIs |
| Reporting | jsPDF, html2canvas |
| Deployment Support | Docker |

## System Architecture

```text
             ┌──────────────────────────┐
             │       React Frontend     │
             │                          │
             │  Admin | Manager | User  │
             └────────────┬─────────────┘
                          │
                     REST APIs
                          │
             ┌────────────▼─────────────┐
             │      Fast
