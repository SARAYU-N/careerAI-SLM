"""
Deterministic roadmap template library for the Resume Analysis subsystem.

Structure
─────────
PROGRESSION_OVERRIDES  (jd_skill, resume_skill) → shorter bridge path
SKILL_ROADMAPS         skill → full beginner-to-proficient path

get_roadmap_template(skill, resume_skills)
  • Checks PROGRESSION_OVERRIDES first (candidate already has a related skill)
  • Falls back to SKILL_ROADMAPS for a complete path
  • Returns None when the skill is not covered (Qwen handles those)

Extending
─────────
Add a new entry to SKILL_ROADMAPS or PROGRESSION_OVERRIDES.
No other code changes are needed — the hybrid engine picks it up automatically.
"""

import logging
from typing import Optional

logger = logging.getLogger(__name__)

# ─── Progression overrides ────────────────────────────────────────────────────
# Key = (jd_skill, existing_resume_skill)
# If the candidate has 'resume_skill', they do NOT need the full roadmap for
# 'jd_skill' — use this shorter, context-aware bridge path instead.

PROGRESSION_OVERRIDES: dict = {

    # ── JavaScript → TypeScript ───────────────────────────────────────────
    ("TypeScript", "JavaScript"): {
        "steps": [
            "Add type annotations to an existing JS file: primitives, arrays, objects",
            "Learn interfaces and type aliases (vs 'any')",
            "Understand generics and utility types (Partial, Pick, Omit, Record)",
            "Configure tsconfig.json for strict mode",
            "Migrate one JS module to TS; run tsc and fix all errors",
            "Write typed React components or Node.js handlers",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "High",
        "note": (
            "You already know JavaScript — TypeScript adds a static type layer on top. "
            "Skip JS fundamentals entirely; focus on the type system, interfaces, "
            "and tsconfig setup."
        ),
    },

    # ── SQL / PostgreSQL → MySQL ──────────────────────────────────────────
    ("MySQL", "PostgreSQL"): {
        "steps": [
            "Install MySQL and MySQL Workbench",
            "Map PostgreSQL syntax to MySQL: SERIAL→AUTO_INCREMENT, ILIKE→LIKE, etc.",
            "Understand InnoDB (default) vs MyISAM storage engine trade-offs",
            "Practice user management and GRANT/REVOKE",
            "Run your existing PostgreSQL queries in MySQL; fix compatibility issues",
        ],
        "estimated_time": "3-5 days",
        "career_impact": "Moderate",
        "note": (
            "You know PostgreSQL — MySQL shares ~90 % of SQL syntax. "
            "Focus on syntax differences (AUTO_INCREMENT, LIMIT, data types) "
            "and MySQL-specific tooling."
        ),
    },
    ("MySQL", "SQL"): {
        "steps": [
            "Install MySQL and MySQL Workbench",
            "Learn MySQL-specific extensions: AUTO_INCREMENT, ENUM, SET, JSON column",
            "Understand InnoDB storage engine and transaction support",
            "Practice CRUD, JOINs, and aggregations in MySQL",
            "Learn MySQL user management and basic security",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "High",
        "note": (
            "Your SQL knowledge transfers directly to MySQL. "
            "MySQL is the world's most popular open-source database. "
            "Focus on MySQL-specific features and tooling rather than SQL basics."
        ),
    },
    ("MySQL", "Database Management Systems"): {
        "steps": [
            "Install MySQL and connect via MySQL Workbench",
            "Write SELECT, INSERT, UPDATE, DELETE queries",
            "Design a normalized schema (3NF) and implement it in MySQL",
            "Learn indexes, foreign keys, and transactions",
            "Practice JOINs and aggregation with GROUP BY / HAVING",
        ],
        "estimated_time": "2 weeks",
        "career_impact": "High",
        "note": (
            "Your DBMS fundamentals (normalization, transactions, indexing) "
            "map directly to MySQL. Focus on hands-on SQL practice and "
            "MySQL-specific syntax."
        ),
    },

    # ── PostgreSQL → MySQL (reversed — candidate knows MySQL, JD wants Postgres) ─
    ("PostgreSQL", "MySQL"): {
        "steps": [
            "Install PostgreSQL and psql CLI (or pgAdmin)",
            "Map MySQL syntax: AUTO_INCREMENT→SERIAL/IDENTITY, LIMIT→LIMIT, etc.",
            "Learn PostgreSQL-specific features: JSONB, arrays, CTEs, window functions",
            "Understand VACUUM, EXPLAIN ANALYZE for query optimization",
            "Use SQLAlchemy or psycopg2 with Python (if applicable)",
        ],
        "estimated_time": "3-5 days",
        "career_impact": "High",
        "note": (
            "You know MySQL — PostgreSQL is very similar. "
            "Focus on PostgreSQL-specific features (JSONB, CTEs, window functions) "
            "and tooling differences."
        ),
    },

    # ── Jenkins / GitHub Actions → CI/CD ─────────────────────────────────
    ("CI/CD", "Jenkins"): {
        "steps": [
            "Map your Jenkins pipeline stages to the generic CI/CD vocabulary "
            "(source → build → test → deploy)",
            "Explore GitHub Actions syntax: workflow, job, step, action",
            "Write a .github/workflows/ci.yml replicating your Jenkins pipeline",
            "Learn secrets management and environment protection rules",
            "Practice rolling deployments and rollback strategies",
        ],
        "estimated_time": "3-5 days",
        "career_impact": "High",
        "note": (
            "Your Jenkins experience IS CI/CD experience. "
            "The concept is already understood — you only need to learn "
            "the vocabulary and practise with GitHub Actions as a modern alternative."
        ),
    },
    ("CI/CD", "GitHub Actions"): {
        "steps": [
            "Review CI/CD principles: trigger → build → test → deploy",
            "Add caching to your existing GitHub Actions workflows",
            "Learn multi-environment deployments (staging → prod)",
            "Implement approval gates and environment protection rules",
            "Integrate a container build step using Docker",
        ],
        "estimated_time": "3-5 days",
        "career_impact": "High",
        "note": (
            "You already use GitHub Actions — this is CI/CD in practice. "
            "Focus on deployment patterns, multi-environment strategies, and rollbacks."
        ),
    },

    # ── OS / Networks → Linux ─────────────────────────────────────────────
    ("Linux", "Operating Systems"): {
        "steps": [
            "Learn Linux directory structure: /, /etc, /var, /home, /proc, /tmp",
            "Master core commands: ls, find, grep, chmod, chown, ps, top, kill",
            "Write a simple bash script with variables, loops, and conditionals",
            "Understand systemd services: start, stop, enable, journalctl",
            "Practice SSH, scp/rsync for remote server access",
            "Learn package management: apt (Debian/Ubuntu) or yum/dnf (RHEL/CentOS)",
        ],
        "estimated_time": "2 weeks",
        "career_impact": "High",
        "note": (
            "Your OS fundamentals (processes, memory management, file systems, scheduling) "
            "are exactly what Linux puts into practice. "
            "Focus on the command-line interface and bash scripting — "
            "the theory you already know."
        ),
    },
    ("Linux", "Computer Networks"): {
        "steps": [
            "Learn Linux networking commands: ip, ifconfig, netstat, ss, ping, traceroute",
            "Understand Linux file system and basic navigation",
            "Core commands: ls, find, grep, chmod, ps, top",
            "Learn firewall basics with ufw or iptables",
            "Practice SSH and basic server administration",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "note": (
            "Your networking knowledge (TCP/IP, DNS, HTTP) is essential for Linux "
            "administration. Focus on how Linux exposes network configuration "
            "and how to diagnose network issues from the command line."
        ),
    },

    # ── Cloud context → Docker ────────────────────────────────────────────
    ("Docker", "Amazon Web Services"): {
        "steps": [
            "Understand containers vs VMs (more efficient than EC2 instances for many use-cases)",
            "Write a Dockerfile for an application you currently deploy to EC2",
            "Learn build, run, exec, ps, logs, stop, rm commands",
            "Use Docker Compose for local multi-service development",
            "Push images to Amazon ECR (natural fit with your AWS knowledge)",
            "Run containers on ECS or as EC2 user-data (connect back to AWS)",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "note": (
            "Your AWS EC2 background gives you the deployment mindset — "
            "Docker is a more portable, reproducible alternative to raw VMs. "
            "Leverage your ECR + ECS knowledge as the deployment target."
        ),
    },
    ("Docker", "AWS EC2"): {
        "steps": [
            "Understand containers vs VMs (more efficient than EC2 for many use-cases)",
            "Write a Dockerfile for an application you currently deploy to EC2",
            "Learn Docker commands: build, run, exec, ps, logs, stop, rm",
            "Use Docker Compose for multi-container local development",
            "Push an image to Docker Hub or Amazon ECR",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "note": (
            "Your EC2 experience gives you the deployment context. "
            "Docker containers run on EC2 and are more portable. "
            "Focus on Dockerfile authoring and Docker Compose."
        ),
    },

    # ── Docker → Kubernetes ───────────────────────────────────────────────
    ("Kubernetes", "Docker"): {
        "steps": [
            "Understand Kubernetes architecture: control plane, nodes, pods, services",
            "Install minikube or kind for local practice",
            "Write Kubernetes manifests: Deployment, Service, ConfigMap, Secret",
            "Learn kubectl commands: apply, get, describe, logs, exec",
            "Understand Services (ClusterIP, NodePort, LoadBalancer)",
            "Practice rolling updates and rollbacks with kubectl",
            "Learn Helm for chart-based package management",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "note": (
            "You know Docker — Kubernetes orchestrates Docker containers at scale. "
            "Your Docker concepts (images, containers, port mapping, volumes) are "
            "the building blocks. Focus on declarative YAML manifests and the control loop."
        ),
    },

    # ── JavaScript → Frontend frameworks ─────────────────────────────────
    ("React.js", "JavaScript"): {
        "steps": [
            "Understand React's component model: functional components only (hooks era)",
            "Learn useState and useEffect for state and side effects",
            "Learn JSX syntax and how it compiles to JS",
            "Build a simple CRUD app with props, lifting state, and form handling",
            "Add React Router for multi-page navigation",
            "Intro to global state: Context API or Zustand/Redux Toolkit",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "note": (
            "You know JavaScript — React is a JavaScript library, not a separate language. "
            "Closures, array methods (map, filter, reduce), and async/await are used daily. "
            "Focus on the component model and hooks; your JS foundation is solid."
        ),
    },
    ("Angular.js", "JavaScript"): {
        "steps": [
            "Install Angular CLI and generate your first project",
            "Understand TypeScript fundamentals (Angular uses TS by default)",
            "Learn Angular components, modules, and dependency injection",
            "Build a feature with services, HTTP client, and RxJS observables",
            "Learn Angular routing and guards",
            "Add reactive forms with validation",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "note": (
            "You know JavaScript — Angular requires TypeScript (add 1-2 weeks if TS is new). "
            "Angular has a steeper learning curve than React but your JS fundamentals help. "
            "Focus on dependency injection and RxJS observables — the core Angular patterns."
        ),
    },
    ("Vue.js", "JavaScript"): {
        "steps": [
            "Learn Vue 3 Composition API: ref, reactive, computed, watch",
            "Understand single-file components (.vue) structure",
            "Build a small app with Vue Router and Pinia state management",
            "Learn template directives: v-if, v-for, v-model, v-bind, v-on",
            "Integrate with a REST API using fetch or axios",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "Moderate",
        "note": (
            "You know JavaScript — Vue is often described as the most approachable JS framework. "
            "Your JS skills transfer directly. Vue 3 Composition API is very similar to React hooks."
        ),
    },

    # ── React → Next.js ───────────────────────────────────────────────────
    ("Next.js", "React.js"): {
        "steps": [
            "Understand SSR vs SSG vs ISR and when to use each",
            "Convert a React SPA to Next.js: file-based routing",
            "Use getStaticProps / getServerSideProps / app router fetching",
            "Learn Next.js API routes for simple backend endpoints",
            "Deploy to Vercel (one command)",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "High",
        "note": (
            "You know React — Next.js adds server rendering and file-based routing on top. "
            "Your React knowledge is fully reused. Focus on data fetching patterns and routing."
        ),
    },

    # ── JavaScript → Node.js ──────────────────────────────────────────────
    ("Node.js", "JavaScript"): {
        "steps": [
            "Understand Node.js event loop and non-blocking I/O",
            "Learn built-in modules: fs, path, http, events, stream",
            "Build a simple HTTP server (no framework) to understand the primitive",
            "Learn npm and package.json: scripts, semver, devDependencies",
            "Build a REST API with Express.js",
            "Learn async patterns: callbacks → Promises → async/await in Node",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "note": (
            "You know JavaScript — Node runs JS on the server. "
            "Your JS skills apply directly. Focus on server-specific concepts: "
            "HTTP, streams, file I/O, and the event loop model."
        ),
    },

    # ── Python → web frameworks ───────────────────────────────────────────
    ("FastAPI", "Python"): {
        "steps": [
            "Scaffold a FastAPI project; understand path operations and decorators",
            "Define Pydantic models for request bodies and response schemas",
            "Learn path/query parameters, headers, and form data",
            "Add dependency injection: shared DB sessions, auth middleware",
            "Write async endpoints with async/await",
            "Add JWT auth with python-jose; test with Swagger UI auto-docs",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "High",
        "note": (
            "You know Python — FastAPI is a modern Python web framework. "
            "Your Python skills (type hints, async/await) are used heavily. "
            "Focus on Pydantic models, dependency injection, and OpenAPI documentation."
        ),
    },
    ("FastAPI", "RESTful APIs"): {
        "steps": [
            "Install FastAPI and Uvicorn; run a Hello World endpoint",
            "Understand path operations (@app.get, @app.post, @app.put, @app.delete)",
            "Add Pydantic models for request/response validation",
            "Learn query params, path params, headers, and request bodies",
            "Add async database access with SQLAlchemy 2 or databases library",
            "Secure endpoints with OAuth2/JWT",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "note": (
            "You know REST API design principles — FastAPI implements them cleanly in Python. "
            "Focus on Pydantic models (the key FastAPI concept) and async patterns."
        ),
    },
    ("Django", "Python"): {
        "steps": [
            "Learn Django project structure: settings, urls, apps, models, views",
            "Build a CRUD application with Django ORM (models, migrations)",
            "Add Django Admin for instant back-office UI",
            "Install Django REST Framework; build an API with ModelSerializer",
            "Add token or JWT authentication",
            "Deploy with Gunicorn + Nginx (or Railway/Render for quick demos)",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "note": (
            "You know Python — Django is the most full-featured Python web framework. "
            "Focus on the ORM (most distinctive part) and Django REST Framework for APIs."
        ),
    },
    ("Flask", "Python"): {
        "steps": [
            "Build a minimal Flask app: routes, templates, request/response",
            "Learn Blueprints for modular app structure",
            "Add SQLAlchemy for database access",
            "Build a JSON REST API with Flask; add Marshmallow for serialization",
            "Add authentication with Flask-Login or JWT",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "Moderate",
        "note": (
            "You know Python — Flask is a micro-framework, minimal learning overhead. "
            "Focus on routing, request handling, and SQLAlchemy integration."
        ),
    },

    # ── Java → Spring Boot ────────────────────────────────────────────────
    ("Spring Boot", "Java"): {
        "steps": [
            "Use Spring Initializr to scaffold a project (Web, JPA, Security starters)",
            "Build a REST controller with @RestController and @RequestMapping",
            "Add Spring Data JPA: @Entity, @Repository, CrudRepository",
            "Implement Spring Security with JWT authentication",
            "Write unit tests with JUnit 5 + Mockito and integration tests with @SpringBootTest",
            "Package with Maven/Gradle; containerise with a Dockerfile",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "note": (
            "You know Java — Spring Boot is the dominant Java backend framework. "
            "Annotations (@Autowired, @Service, @Repository), generics, and OOP patterns "
            "you already know are used heavily. Focus on Spring's dependency injection model."
        ),
    },

    # ── Node.js → Express ─────────────────────────────────────────────────
    ("Express.js", "Node.js"): {
        "steps": [
            "Install Express; understand middleware and the request pipeline",
            "Define routes: router.get, router.post, router.put, router.delete",
            "Add middleware: body-parser, cors, morgan, helmet",
            "Add error handling middleware",
            "Integrate Mongoose (MongoDB) or Sequelize (SQL) as ORM",
            "Add JWT authentication middleware",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "Moderate",
        "note": (
            "You know Node.js — Express is a thin routing/middleware layer on top. "
            "Your Node.js HTTP and async knowledge applies directly."
        ),
    },

    # ── Relational DB → MongoDB ───────────────────────────────────────────
    ("MongoDB", "PostgreSQL"): {
        "steps": [
            "Understand document model vs relational model and when to use each",
            "Learn BSON types and the MongoDB shell (mongosh)",
            "Write CRUD operations: insertOne, find, updateOne, deleteOne",
            "Design documents: embedding vs referencing (vs foreign keys in SQL)",
            "Learn indexing strategy in MongoDB",
            "Use Mongoose ODM (Node.js) or Motor (Python) — analogous to your ORM",
            "Learn the aggregation pipeline for complex queries (vs SQL GROUP BY/JOIN)",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "note": (
            "You know relational databases — MongoDB is the most popular NoSQL alternative. "
            "The main conceptual shift is schema flexibility and embedding vs referencing. "
            "Your SQL JOIN instincts help you understand when NOT to embed."
        ),
    },
    ("MongoDB", "MySQL"): {
        "steps": [
            "Understand document model vs relational model",
            "Learn MongoDB CRUD: insertOne, find, updateOne, deleteOne",
            "Design document schemas: embedding vs referencing",
            "Learn indexing and the aggregation pipeline",
            "Integrate with Node.js via Mongoose or Python via Motor/pymongo",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "note": (
            "You know MySQL — MongoDB's document model is a different paradigm. "
            "Focus on schema design (the biggest mindset shift) and the aggregation pipeline "
            "(MongoDB's version of GROUP BY + JOIN)."
        ),
    },
    ("MongoDB", "SQL"): {
        "steps": [
            "Understand document model: collections, documents, BSON types",
            "Write CRUD operations: insertOne, find, updateOne, deleteOne",
            "Learn document schema design: embedding vs referencing",
            "Learn indexing (similar concept to SQL indexes)",
            "Use the aggregation pipeline for complex queries",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "note": (
            "Your SQL concepts (CRUD, indexing, schemas) transfer — the paradigm just changes. "
            "The aggregation pipeline replaces JOINs and GROUP BY."
        ),
    },

    # ── GitHub Actions → Jenkins (reversed) ──────────────────────────────
    ("Jenkins", "GitHub Actions"): {
        "steps": [
            "Install Jenkins (Docker image is easiest) and run a Hello World job",
            "Learn Declarative Pipeline syntax: pipeline, stages, steps",
            "Map GitHub Actions concepts: workflow→pipeline, job→stage, step→step",
            "Add plugins: Git, Docker, credentials manager",
            "Connect Jenkins to your Git repo with a webhook",
        ],
        "estimated_time": "1 week",
        "career_impact": "Moderate",
        "note": (
            "You know GitHub Actions — Jenkins is an older on-prem CI server. "
            "The concepts are identical; focus on Jenkinsfile syntax and plugin management."
        ),
    },
}


# ─── Full base roadmaps ───────────────────────────────────────────────────────
# Used when no progression override applies.

SKILL_ROADMAPS: dict = {

    # ── Programming Languages ─────────────────────────────────────────────
    "Python": {
        "recommendation": "Build real projects — a REST API, a data pipeline, or a CLI tool — to strengthen Python fundamentals and ecosystem knowledge.",
        "roadmap_steps": [
            "Master Python syntax: variables, data types, control flow, functions",
            "Learn OOP in Python: classes, inheritance, magic methods",
            "Understand key built-ins: list comprehensions, generators, context managers",
            "Explore the standard library: os, sys, json, datetime, pathlib",
            "Build a project: REST API (FastAPI/Django) or data pipeline",
            "Learn virtual environments, pip, and dependency management",
        ],
        "estimated_time": "6-8 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },
    "JavaScript": {
        "recommendation": "Build interactive web applications and small Node.js servers to solidify JavaScript fundamentals across browser and server environments.",
        "roadmap_steps": [
            "Learn ES6+ syntax: let/const, arrow functions, destructuring, spread/rest",
            "Understand the event loop, call stack, and asynchronous patterns",
            "Master Promises and async/await",
            "Learn DOM manipulation and browser events",
            "Build a small full-stack app with fetch API + a Node backend",
            "Learn npm ecosystem and module system (ESM vs CJS)",
        ],
        "estimated_time": "6-8 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },
    "TypeScript": {
        "recommendation": "Add TypeScript to an existing JavaScript project to learn the type system in a real codebase context.",
        "roadmap_steps": [
            "Understand why TypeScript: catching errors at compile time vs runtime",
            "Learn type annotations: primitives, arrays, objects, union types, tuples",
            "Learn interfaces and type aliases",
            "Understand generics: generic functions, interfaces, and constraints",
            "Learn utility types: Partial, Required, Pick, Omit, Record, Readonly",
            "Configure tsconfig.json: strict mode, target, module resolution",
            "Migrate a JavaScript project to TypeScript incrementally",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Java": {
        "recommendation": "Build a REST API with Spring Boot, connecting it to a database, to learn enterprise-grade Java in context.",
        "roadmap_steps": [
            "Master Java fundamentals: OOP, interfaces, generics, exception handling",
            "Learn the Java Collections Framework: List, Map, Set, Queue",
            "Understand concurrency: threads, synchronized, CompletableFuture",
            "Learn build tools: Maven or Gradle",
            "Build a Spring Boot REST API with Spring Data JPA",
            "Write unit tests with JUnit 5 and Mockito",
        ],
        "estimated_time": "8-10 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "C++": {
        "recommendation": "Build performance-critical projects — a game, a network tool, or competitive programming solutions — to master C++ idioms.",
        "roadmap_steps": [
            "Master C++ syntax: pointers, references, RAII, const correctness",
            "Learn the STL: vector, map, unordered_map, algorithm, iterator",
            "Understand memory management: new/delete, smart pointers (unique_ptr, shared_ptr)",
            "Learn templates and generic programming",
            "Study concurrency: threads, mutex, condition_variable",
            "Practice with competitive programming problems to sharpen algorithms",
        ],
        "estimated_time": "10-12 weeks",
        "career_impact": "High",
        "difficulty": "Advanced",
    },
    "Go": {
        "recommendation": "Build a CLI tool or microservice in Go to learn its concurrency model and standard library in practice.",
        "roadmap_steps": [
            "Learn Go syntax: types, structs, interfaces, pointers, error handling",
            "Understand goroutines and channels (Go's concurrency model)",
            "Learn the standard library: net/http, encoding/json, io, os, context",
            "Build a REST API with Go's net/http or Gin framework",
            "Learn Go modules and dependency management",
            "Write table-driven tests with the testing package",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    # ── Web / API Frameworks ──────────────────────────────────────────────
    "React.js": {
        "recommendation": "Build a full CRUD application with React, integrating a REST API, to learn components, state, and side-effect patterns.",
        "roadmap_steps": [
            "Understand the component model: functional components + hooks",
            "Learn useState, useEffect, useRef, useCallback, useMemo",
            "Learn JSX, conditional rendering, and list rendering",
            "Handle forms, controlled inputs, and validation",
            "Add React Router for client-side navigation",
            "Fetch data with useEffect + fetch/axios; handle loading and error states",
            "Manage global state with Context API or Zustand",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Next.js": {
        "recommendation": "Migrate a React SPA to Next.js to learn server rendering, file-based routing, and full-stack deployment patterns.",
        "roadmap_steps": [
            "Understand SSR, SSG, and ISR — when to use each",
            "Learn Next.js file-based routing: pages/ and app/ router",
            "Use data fetching: getStaticProps, getServerSideProps, or fetch in server components",
            "Build API routes for simple backend needs",
            "Add authentication with NextAuth.js",
            "Deploy to Vercel; understand build output and edge functions",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Angular.js": {
        "recommendation": "Build a feature-complete CRUD application with Angular to learn its component architecture, DI system, and reactive patterns.",
        "roadmap_steps": [
            "Learn TypeScript fundamentals (Angular requires TS)",
            "Generate a project with Angular CLI; understand the module system",
            "Learn components, templates, data binding, and directives",
            "Learn services and dependency injection",
            "Handle HTTP requests with HttpClient and RxJS Observables",
            "Add routing with Angular Router and route guards",
            "Build reactive forms with validation",
        ],
        "estimated_time": "5-7 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Node.js": {
        "recommendation": "Build a REST API with Node.js and Express to learn server-side JavaScript, async I/O, and the npm ecosystem.",
        "roadmap_steps": [
            "Understand Node.js architecture: event loop, non-blocking I/O, libuv",
            "Learn built-in modules: fs, path, http, events, stream, child_process",
            "Build a raw HTTP server without frameworks first",
            "Learn npm: package.json, scripts, semver, devDependencies",
            "Build a REST API with Express.js and middleware",
            "Connect to a database (PostgreSQL via pg, or MongoDB via Mongoose)",
        ],
        "estimated_time": "3-5 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "FastAPI": {
        "recommendation": "Build a production-ready REST API with FastAPI, adding authentication and a database, to see the full framework in action.",
        "roadmap_steps": [
            "Scaffold a FastAPI project; understand ASGI, Uvicorn, and app structure",
            "Define Pydantic models for request and response schemas",
            "Learn path, query, and body parameters; automatic validation and docs",
            "Add dependency injection: database sessions, authentication checks",
            "Write async endpoints with async/await",
            "Add JWT authentication with python-jose",
            "Test with pytest + httpx (TestClient)",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Django": {
        "recommendation": "Build a full-stack web application with Django including admin, authentication, and REST API to understand the batteries-included framework.",
        "roadmap_steps": [
            "Learn Django project structure: settings, urls, apps, models, views, templates",
            "Build a CRUD app with Django ORM and database migrations",
            "Use the Django Admin for automatic back-office UI",
            "Install Django REST Framework; serializers, ViewSets, and routers",
            "Add authentication: session, token, or JWT (djangorestframework-simplejwt)",
            "Write tests with Django TestCase and DRF APITestCase",
            "Deploy with Gunicorn + Nginx on a Linux server",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Flask": {
        "recommendation": "Build a minimal REST API with Flask and add database integration to learn the micro-framework approach.",
        "roadmap_steps": [
            "Build a minimal Flask app: routes, request, response, templates",
            "Learn Blueprints for modular app structure",
            "Add SQLAlchemy for ORM-based database access",
            "Build a JSON REST API with Marshmallow for serialization",
            "Add authentication with Flask-Login or JWT (flask-jwt-extended)",
            "Deploy with Gunicorn",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "Moderate",
        "difficulty": "Beginner",
    },
    "Spring Boot": {
        "recommendation": "Build a secure REST API with Spring Boot, Spring Data JPA, and Spring Security to cover the full Java backend stack.",
        "roadmap_steps": [
            "Use Spring Initializr; understand auto-configuration and starters",
            "Build a REST controller: @RestController, @GetMapping, @PostMapping",
            "Add Spring Data JPA: @Entity, @Repository, query methods",
            "Implement Spring Security with JWT authentication",
            "Write tests: JUnit 5, Mockito, @SpringBootTest, @WebMvcTest",
            "Package to a Docker image; deploy to cloud or on-prem",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Express.js": {
        "recommendation": "Build a REST API with Express.js, adding middleware for authentication and connecting to a database.",
        "roadmap_steps": [
            "Install Express; understand middleware, req, res, next",
            "Define routers and route handlers",
            "Add essential middleware: cors, helmet, morgan, express-validator",
            "Connect to a database: Mongoose (MongoDB) or Sequelize (SQL)",
            "Add JWT authentication middleware",
            "Handle errors with centralized error handler",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "Moderate",
        "difficulty": "Beginner",
    },
    "NestJS": {
        "recommendation": "Build a modular REST API with NestJS to learn its Angular-inspired architecture for Node.js backends.",
        "roadmap_steps": [
            "Generate a NestJS project with Nest CLI",
            "Understand modules, controllers, services, and providers",
            "Add TypeORM or Prisma for database access",
            "Implement guards for authentication (Passport + JWT)",
            "Learn pipes for validation and interceptors for transformation",
            "Write unit tests with Jest and e2e tests with Supertest",
        ],
        "estimated_time": "4-5 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    # ── Databases ─────────────────────────────────────────────────────────
    "PostgreSQL": {
        "recommendation": "Design a normalized database schema, implement it in PostgreSQL, and query it with JOINs, window functions, and indexes.",
        "roadmap_steps": [
            "Install PostgreSQL and psql CLI; understand databases, schemas, tables",
            "Write core SQL: SELECT, INSERT, UPDATE, DELETE, JOINs",
            "Design normalized schemas (3NF); use foreign keys and constraints",
            "Learn indexing: B-tree, partial, composite indexes; use EXPLAIN ANALYZE",
            "Learn advanced features: CTEs, window functions, JSONB, arrays",
            "Use SQLAlchemy (Python) or pg (Node.js) as the driver/ORM",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "MySQL": {
        "recommendation": "Build a CRUD application backed by MySQL, learning schema design, indexing, and query optimization.",
        "roadmap_steps": [
            "Install MySQL and MySQL Workbench; understand databases and tables",
            "Write core SQL: SELECT, INSERT, UPDATE, DELETE",
            "Design normalized schemas; use InnoDB foreign keys",
            "Learn MySQL-specific features: AUTO_INCREMENT, ENUM, JSON columns",
            "Learn indexing: understand EXPLAIN output; add composite indexes",
            "Connect with Python (PyMySQL/SQLAlchemy) or Node.js (mysql2)",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "MongoDB": {
        "recommendation": "Build a document-based application with MongoDB, learning schema design, querying, and aggregation.",
        "roadmap_steps": [
            "Understand document model vs relational: collections, documents, BSON",
            "Write CRUD operations: insertOne, find, updateOne, deleteOne, findOneAndUpdate",
            "Design schemas: embedding vs referencing; understand trade-offs",
            "Learn indexing: single field, compound, text, geospatial",
            "Learn the aggregation pipeline: $match, $group, $project, $lookup, $unwind",
            "Use Mongoose ODM (Node.js) or Motor (Python async) for integration",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Redis": {
        "recommendation": "Add Redis caching and session storage to an existing application to learn its data structures in production context.",
        "roadmap_steps": [
            "Understand Redis as an in-memory data structure store; persistence options",
            "Learn core data types: String, List, Hash, Set, Sorted Set, Stream",
            "Use Redis for caching: SET with TTL, cache-aside pattern",
            "Learn Redis pub/sub for real-time messaging",
            "Use redis-py (Python) or ioredis (Node.js) with connection pooling",
            "Understand Redis eviction policies and memory limits",
        ],
        "estimated_time": "2 weeks",
        "career_impact": "Moderate",
        "difficulty": "Intermediate",
    },
    "SQL": {
        "recommendation": "Practice SQL by designing a normalized schema and writing complex queries with JOINs, aggregations, and window functions.",
        "roadmap_steps": [
            "Learn core SQL: SELECT, WHERE, ORDER BY, LIMIT, GROUP BY, HAVING",
            "Master JOINs: INNER, LEFT, RIGHT, FULL OUTER, SELF JOIN",
            "Learn subqueries: correlated and non-correlated",
            "Understand aggregations: COUNT, SUM, AVG, MIN, MAX",
            "Learn window functions: ROW_NUMBER, RANK, LAG, LEAD, PARTITION BY",
            "Design normalized schemas: 1NF, 2NF, 3NF with foreign key constraints",
            "Understand indexes and EXPLAIN query plans",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },

    # ── DevOps / Infra ────────────────────────────────────────────────────
    "Docker": {
        "recommendation": "Containerize an existing application, push it to a registry, and orchestrate it with Docker Compose to understand the full Docker workflow.",
        "roadmap_steps": [
            "Understand containerization: images, containers, layers, volumes, networks",
            "Write a Dockerfile: FROM, RUN, COPY, EXPOSE, ENTRYPOINT, CMD",
            "Learn core CLI: build, run, exec, ps, logs, stop, rm, rmi",
            "Use .dockerignore to keep images small",
            "Compose multi-service apps with Docker Compose (app + db + cache)",
            "Push to Docker Hub or a private registry (ECR, GCR, ACR)",
            "Run containers in production: restart policies, health checks",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Kubernetes": {
        "recommendation": "Deploy a multi-service application to Kubernetes using minikube, writing manifests for deployments, services, and config maps.",
        "roadmap_steps": [
            "Understand Kubernetes architecture: control plane, nodes, pods, etcd",
            "Set up local cluster: minikube or kind",
            "Write manifests: Deployment, Service (ClusterIP/NodePort/LB), ConfigMap, Secret",
            "Master kubectl: apply, get, describe, logs, exec, port-forward, rollout",
            "Understand replica sets, rolling updates, and rollbacks",
            "Add Horizontal Pod Autoscaler for scaling",
            "Learn Helm: install charts, write your own chart",
        ],
        "estimated_time": "5-7 weeks",
        "career_impact": "High",
        "difficulty": "Advanced",
    },
    "CI/CD": {
        "recommendation": "Set up a complete pipeline (lint → test → build → deploy) using GitHub Actions or Jenkins for an existing project.",
        "roadmap_steps": [
            "Understand CI/CD principles: fail fast, automate everything, deploy often",
            "Learn pipeline anatomy: source trigger → build → test → artifact → deploy",
            "Write a GitHub Actions workflow: triggers, jobs, steps, runners",
            "Add secrets management and environment variables",
            "Implement Docker image build and push in the pipeline",
            "Set up staging and production deployment with approvals",
            "Learn rollback strategies and blue-green deployments",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Jenkins": {
        "recommendation": "Set up Jenkins locally, create a Declarative Pipeline for a project, and integrate it with a Git repository.",
        "roadmap_steps": [
            "Install Jenkins (Docker image: jenkins/jenkins:lts)",
            "Understand Declarative Pipeline: pipeline, stages, steps, post",
            "Connect Jenkins to a Git repository with a webhook",
            "Add build, test, and deploy stages",
            "Manage plugins: Git, Docker Pipeline, Credentials Binding",
            "Use the Blue Ocean UI for visual pipeline management",
            "Parameterize builds; implement approval gates for production",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "Moderate",
        "difficulty": "Intermediate",
    },
    "GitHub Actions": {
        "recommendation": "Create CI/CD workflows for an existing project using GitHub Actions, covering build, test, and deployment stages.",
        "roadmap_steps": [
            "Understand workflow triggers: push, pull_request, schedule, workflow_dispatch",
            "Write a basic CI workflow: checkout → setup → install → test",
            "Learn jobs, steps, and reusable actions from the marketplace",
            "Add secrets and environment variables via GitHub Secrets",
            "Build and push a Docker image in the pipeline",
            "Add deployment to staging and production with environment protection",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },
    "Git": {
        "recommendation": "Use Git daily for a real project — branching, merging, rebasing, and collaborating via pull requests.",
        "roadmap_steps": [
            "Learn core commands: init, clone, add, commit, push, pull, fetch",
            "Understand branching: create, switch, merge, and delete branches",
            "Learn rebase vs merge trade-offs; use interactive rebase to clean history",
            "Resolve merge conflicts confidently",
            "Learn Git Flow or trunk-based development branching strategies",
            "Use pull requests / code reviews on GitHub or GitLab",
        ],
        "estimated_time": "2 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },
    "Linux": {
        "recommendation": "Administer a Linux VPS — deploy an application, configure services, and manage security — to learn Linux in production context.",
        "roadmap_steps": [
            "Learn the Linux directory structure: /, /etc, /var, /home, /proc, /tmp",
            "Master essential commands: ls, find, grep, awk, sed, chmod, chown, ps, top, kill",
            "Write bash scripts: variables, conditionals, loops, functions",
            "Manage services with systemd: start, stop, enable, disable, journalctl",
            "Manage users, groups, file permissions, and SSH keys",
            "Install and configure Nginx or Apache as a reverse proxy",
            "Learn package management: apt (Debian/Ubuntu) or dnf (RHEL/Fedora)",
        ],
        "estimated_time": "4-5 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Shell Scripting": {
        "recommendation": "Automate repetitive server tasks with bash scripts, learning conditionals, loops, file processing, and cron scheduling.",
        "roadmap_steps": [
            "Learn shebang, variables, and basic I/O (echo, read, printf)",
            "Understand conditionals: if/elif/else, test expressions, [[...]]",
            "Learn loops: for, while, until, and loop control (break, continue)",
            "Handle arguments: $1, $@, $#, getopts",
            "Learn string processing: grep, sed, awk, cut, tr",
            "Handle exit codes and error checking (set -e, set -u, trap)",
            "Schedule with cron; create reusable function libraries",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    # ── Cloud Platforms ───────────────────────────────────────────────────
    "Amazon Web Services": {
        "recommendation": "Deploy a full-stack application on AWS using EC2, S3, RDS, and IAM to understand cloud infrastructure fundamentals.",
        "roadmap_steps": [
            "Understand the AWS global infrastructure: regions, AZs, edge locations",
            "Learn IAM: users, groups, roles, policies, least-privilege principle",
            "Deploy a server on EC2; configure security groups and key pairs",
            "Store static assets on S3; understand bucket policies and lifecycle rules",
            "Launch a managed database on RDS (PostgreSQL or MySQL)",
            "Use VPC: subnets, route tables, NAT gateway, security groups",
            "Study for AWS Cloud Practitioner or Solutions Architect Associate",
        ],
        "estimated_time": "6-8 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "AWS EC2": {
        "recommendation": "Launch EC2 instances, configure security groups and IAM roles, and deploy an application to understand AWS compute fundamentals.",
        "roadmap_steps": [
            "Launch an EC2 instance (t3.micro free tier); connect via SSH",
            "Understand instance types, AMIs, and key pairs",
            "Configure security groups: inbound/outbound rules",
            "Attach an IAM role for service-to-service permissions",
            "Use EC2 user data to bootstrap your application on launch",
            "Set up an Application Load Balancer in front of multiple instances",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Microsoft Azure": {
        "recommendation": "Deploy a web application on Azure App Service and a database on Azure SQL to learn the Azure platform.",
        "roadmap_steps": [
            "Understand Azure global infrastructure and resource groups",
            "Learn Azure IAM: subscriptions, management groups, RBAC roles",
            "Deploy a web app with Azure App Service",
            "Use Azure SQL Database or Cosmos DB",
            "Learn Azure Storage: Blob, Queue, Table",
            "Set up Azure DevOps for CI/CD",
            "Study for AZ-900 Azure Fundamentals",
        ],
        "estimated_time": "5-7 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Google Cloud Platform": {
        "recommendation": "Deploy a backend service on Cloud Run and use Firestore/Cloud SQL to learn GCP's serverless and managed services.",
        "roadmap_steps": [
            "Understand GCP projects, billing, and IAM",
            "Deploy a containerized service with Cloud Run (serverless)",
            "Use Cloud Storage for object storage",
            "Add Firestore or Cloud SQL as a managed database",
            "Learn Cloud Build for CI/CD",
            "Study for Google Cloud Associate Cloud Engineer",
        ],
        "estimated_time": "5-7 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    # ── CS Fundamentals ───────────────────────────────────────────────────
    "System Design": {
        "recommendation": "Study system design principles by designing real systems (URL shortener, Twitter feed, ride-sharing) and reading large-scale architecture case studies.",
        "roadmap_steps": [
            "Learn horizontal vs vertical scaling; understand load balancers",
            "Study database choices: SQL vs NoSQL, sharding, replication",
            "Learn caching strategies: cache-aside, write-through, CDN",
            "Understand message queues (Kafka, RabbitMQ) for async processing",
            "Design APIs: REST vs GraphQL, rate limiting, pagination",
            "Study CAP theorem, consistency models, and distributed transactions",
            "Practice 3 classic designs: URL shortener, chat system, Netflix-like streaming",
        ],
        "estimated_time": "6-8 weeks",
        "career_impact": "High",
        "difficulty": "Advanced",
    },
    "Data Structures and Algorithms": {
        "recommendation": "Practice DSA problems daily on LeetCode, focusing on the patterns that appear most in technical interviews.",
        "roadmap_steps": [
            "Review core data structures: arrays, linked lists, stacks, queues, hash maps, trees",
            "Learn sorting algorithms: merge sort, quick sort, heap sort — understand time/space complexity",
            "Master tree algorithms: BFS, DFS, binary search trees, balanced trees",
            "Learn graph algorithms: BFS, DFS, Dijkstra, topological sort, union-find",
            "Practice dynamic programming: memoization vs tabulation, common patterns",
            "Solve 100+ LeetCode problems (Easy: 50, Medium: 40, Hard: 10)",
        ],
        "estimated_time": "8-12 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Object-Oriented Programming": {
        "recommendation": "Refactor an existing project using SOLID principles and design patterns to apply OOP in a real codebase.",
        "roadmap_steps": [
            "Master the four pillars: encapsulation, abstraction, inheritance, polymorphism",
            "Learn SOLID principles with code examples in your preferred language",
            "Study key design patterns: Singleton, Factory, Strategy, Observer, Decorator",
            "Understand composition vs inheritance; prefer composition",
            "Refactor a procedural codebase to OOP step-by-step",
            "Practice with design exercises: design a parking lot, library system, etc.",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Database Management Systems": {
        "recommendation": "Design a fully normalized database for a real application, then optimize it with indexes and query analysis.",
        "roadmap_steps": [
            "Study relational model: tables, keys, constraints, referential integrity",
            "Master normalization: 1NF → 2NF → 3NF → BCNF",
            "Write complex SQL: multi-table JOINs, subqueries, aggregations",
            "Understand transactions: ACID properties, isolation levels",
            "Learn indexing: B-tree structure, covering indexes, EXPLAIN plans",
            "Study NoSQL models: document, key-value, column-family, graph",
        ],
        "estimated_time": "4-5 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
    "Computer Networks": {
        "recommendation": "Build a simple TCP client-server application and configure a Linux server's networking to understand networking from code to infrastructure.",
        "roadmap_steps": [
            "Understand the OSI model and TCP/IP stack layers",
            "Learn IP addressing, subnetting, and CIDR notation",
            "Understand TCP vs UDP: connection establishment, reliability, use-cases",
            "Learn DNS resolution, HTTP/HTTPS, TLS handshake",
            "Study load balancing, reverse proxies, and CDN concepts",
            "Practice with Wireshark to see packets in real time",
            "Configure Linux networking: ip, iptables, ss, netstat",
        ],
        "estimated_time": "4-5 weeks",
        "career_impact": "Moderate",
        "difficulty": "Intermediate",
    },
    "Operating Systems": {
        "recommendation": "Study OS concepts through a combination of theory and hands-on Linux administration.",
        "roadmap_steps": [
            "Learn process management: creation, scheduling algorithms, context switching",
            "Understand memory management: virtual memory, paging, segmentation",
            "Study file systems: inodes, directories, mount points",
            "Learn IPC: pipes, shared memory, message queues, semaphores",
            "Understand synchronization: mutex, semaphore, deadlock, starvation",
            "Apply knowledge in Linux: ps, top, /proc, strace, lsof",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "Moderate",
        "difficulty": "Intermediate",
    },

    # ── Machine Learning ──────────────────────────────────────────────────
    "Machine Learning": {
        "recommendation": "Build end-to-end ML projects (regression, classification, NLP) using scikit-learn and Kaggle datasets to learn ML in practice.",
        "roadmap_steps": [
            "Learn linear and logistic regression from scratch (math + code)",
            "Understand bias-variance trade-off, overfitting, regularization",
            "Master scikit-learn: preprocessing, pipelines, cross-validation",
            "Study tree-based models: decision trees, random forests, gradient boosting (XGBoost)",
            "Learn unsupervised learning: k-means, PCA, DBSCAN",
            "Build and deploy an end-to-end ML project with a REST API",
        ],
        "estimated_time": "8-12 weeks",
        "career_impact": "High",
        "difficulty": "Advanced",
    },
    "TensorFlow": {
        "recommendation": "Build and train neural networks with TensorFlow/Keras for image and text tasks to learn deep learning in practice.",
        "roadmap_steps": [
            "Understand tensors, computational graphs, and eager execution",
            "Build models with Keras Sequential and Functional API",
            "Train on MNIST, CIFAR-10: understand layers, activation, loss, optimizer",
            "Learn CNNs for image classification; use transfer learning (ResNet, EfficientNet)",
            "Learn RNNs/LSTMs for sequence data; intro to Transformers",
            "Export and serve models with TensorFlow Serving or TFLite",
        ],
        "estimated_time": "8-10 weeks",
        "career_impact": "High",
        "difficulty": "Advanced",
    },
    "RESTful APIs": {
        "recommendation": "Design and build a RESTful API from scratch, applying REST constraints and best practices throughout.",
        "roadmap_steps": [
            "Understand REST constraints: stateless, resource-based URLs, uniform interface",
            "Design resource hierarchy: /users/{id}/orders/{oid}",
            "Implement CRUD with correct HTTP methods and status codes",
            "Add authentication: API key, Bearer token, OAuth2",
            "Implement pagination, filtering, and sorting",
            "Version your API: URI versioning vs Accept header",
            "Document with OpenAPI/Swagger",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    # ── Data Science Tools ────────────────────────────────────────────────
    "Streamlit": {
        "recommendation": "Build interactive dashboards and ML demos with Streamlit to learn rapid Python data application development.",
        "roadmap_steps": [
            "Understand Streamlit's reactive execution model",
            "Build UI components: st.text, st.dataframe, st.chart, st.map, st.selectbox",
            "Add interactivity: st.button, st.slider, st.file_uploader",
            "Display data from pandas DataFrames and plotly charts",
            "Build an ML model demo: upload data → train → show predictions",
            "Deploy on Streamlit Community Cloud or as a Docker container",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "Moderate",
        "difficulty": "Beginner",
    },
    "Jupyter Notebook": {
        "recommendation": "Use Jupyter as your primary environment for exploratory data analysis, combining code, visualizations, and documentation.",
        "roadmap_steps": [
            "Install JupyterLab via pip or conda; understand cells and kernel",
            "Write executable, documented notebooks: markdown + code cells",
            "Use pandas for data loading, cleaning, and analysis",
            "Visualize data with matplotlib, seaborn, and plotly",
            "Learn Jupyter widgets (ipywidgets) for interactive exploration",
            "Convert notebooks to reports with nbconvert",
        ],
        "estimated_time": "1 week",
        "career_impact": "Moderate",
        "difficulty": "Beginner",
    },

    # ── Tools ─────────────────────────────────────────────────────────────
    "Swagger": {
        "recommendation": "Add OpenAPI/Swagger documentation to an existing REST API and learn to use it for interactive testing.",
        "roadmap_steps": [
            "Understand OpenAPI 3.0 specification structure",
            "Annotate an existing API to generate docs (FastAPI auto-generates; Express uses swagger-jsdoc)",
            "Learn Swagger UI for interactive testing",
            "Document request/response schemas, auth, and error codes",
            "Use Swagger Codegen to generate client SDKs",
        ],
        "estimated_time": "1 week",
        "career_impact": "Moderate",
        "difficulty": "Beginner",
    },
    "Postman": {
        "recommendation": "Use Postman to test an existing API, build a collection, and set up automated tests for all endpoints.",
        "roadmap_steps": [
            "Send HTTP requests: GET, POST, PUT, DELETE with headers and body",
            "Organize requests into Collections and Environments",
            "Write pre-request scripts and test scripts in JavaScript",
            "Use environment variables for base URLs and auth tokens",
            "Run collection tests with Newman CLI in CI/CD",
        ],
        "estimated_time": "3-5 days",
        "career_impact": "Moderate",
        "difficulty": "Beginner",
    },

    # ── Business & Domain Skills ──────────────────────────────────────────

    "CRM": {
        "recommendation": (
            "Learn CRM principles and hands-on tool experience. "
            "Start with Salesforce Trailhead or HubSpot Academy for free certifications."
        ),
        "roadmap_steps": [
            "Understand CRM fundamentals: lead management, pipeline stages, contact lifecycle",
            "Complete Salesforce Trailhead Beginner trails or HubSpot CRM certification",
            "Practice creating custom objects, reports, and dashboards in a CRM sandbox",
            "Learn data import/export, deduplication, and integration patterns (API, Zapier)",
            "Build a mini CRM workflow: lead capture → nurturing → conversion tracking",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },

    "Financial Analysis": {
        "recommendation": (
            "Build financial analysis skills through Excel modeling and real-world case studies. "
            "Focus on financial statements, ratio analysis, and forecasting."
        ),
        "roadmap_steps": [
            "Learn to read financial statements: income statement, balance sheet, cash flow",
            "Master key financial ratios: liquidity, profitability, leverage, efficiency",
            "Build financial models in Excel: DCF, comparable company analysis, LBO basics",
            "Practice with real company 10-K filings and create valuation summaries",
            "Learn data visualization for finance using Python (pandas, matplotlib) or Power BI",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Agile Methodology": {
        "recommendation": (
            "Learn Agile and Scrum frameworks through hands-on practice. "
            "Consider a PSM I or CSM certification for formal recognition."
        ),
        "roadmap_steps": [
            "Study the Agile Manifesto and Scrum Guide fundamentals",
            "Learn sprint planning, daily standups, retrospectives, and backlog grooming",
            "Practice using Jira or Azure DevOps for sprint management and user stories",
            "Understand Kanban boards, velocity tracking, and burndown charts",
            "Participate in or simulate a full Scrum sprint cycle end-to-end",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },

    "Project Management": {
        "recommendation": (
            "Build project management skills with both waterfall and Agile approaches. "
            "Tools like Jira, Asana, or MS Project are essential."
        ),
        "roadmap_steps": [
            "Learn project lifecycle: initiation, planning, execution, monitoring, closure",
            "Master work breakdown structures (WBS), Gantt charts, and critical path analysis",
            "Practice with project management tools: Jira, Asana, or Microsoft Project",
            "Study risk management, stakeholder communication, and change management",
            "Lead or shadow a small project through its full lifecycle",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Communication Skills": {
        "recommendation": (
            "Strengthen professional communication for technical and business audiences. "
            "Focus on written reports, presentations, and stakeholder updates."
        ),
        "roadmap_steps": [
            "Practice writing clear technical documentation and status reports",
            "Learn presentation skills: structure, storytelling, and slide design principles",
            "Practice active listening and stakeholder requirement gathering",
            "Write and deliver a 5-minute technical demo or project update presentation",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },

    "Data Visualization": {
        "recommendation": (
            "Learn to create compelling data visualizations that drive decisions. "
            "Start with Tableau Public or Power BI Desktop (free)."
        ),
        "roadmap_steps": [
            "Study data visualization principles: chart selection, color theory, Tufte's rules",
            "Learn Tableau or Power BI: connect data sources, build dashboards",
            "Practice with Python visualization libraries: matplotlib, seaborn, plotly",
            "Build an interactive dashboard with real-world data (sales, HR, or finance)",
            "Present insights from your dashboard to a non-technical audience",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Power BI": {
        "recommendation": (
            "Learn Power BI for business intelligence and reporting. "
            "Microsoft offers free learning paths and Power BI Desktop is free."
        ),
        "roadmap_steps": [
            "Install Power BI Desktop and connect to sample data sources (Excel, CSV, SQL)",
            "Learn DAX basics: calculated columns, measures, CALCULATE, FILTER, ALL",
            "Build interactive reports with slicers, drill-through, and bookmarks",
            "Create a data model with relationships, star schema, and row-level security",
            "Publish reports to Power BI Service and set up scheduled refresh",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Tableau": {
        "recommendation": (
            "Master Tableau for data analysis and visualization. "
            "Tableau Public is free and great for building a portfolio."
        ),
        "roadmap_steps": [
            "Install Tableau Public and connect to sample datasets",
            "Learn chart types: bar, line, scatter, maps, treemaps, and when to use each",
            "Build calculated fields, parameters, and table calculations",
            "Create interactive dashboards with filters, actions, and tooltips",
            "Publish 2-3 dashboards to Tableau Public as portfolio pieces",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Technical Writing": {
        "recommendation": (
            "Develop technical writing skills for API docs, user guides, and internal documentation. "
            "Practice with open-source projects that need documentation contributions."
        ),
        "roadmap_steps": [
            "Study technical writing fundamentals: clarity, structure, audience awareness",
            "Learn documentation tools: Markdown, Sphinx, MkDocs, or Confluence",
            "Write API documentation for a REST API (endpoints, examples, error codes)",
            "Create a user guide or README for an existing project",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "Medium",
        "difficulty": "Beginner",
    },

    "Salesforce": {
        "recommendation": (
            "Start with Salesforce Trailhead for free guided learning. "
            "Focus on Admin fundamentals first, then move to development."
        ),
        "roadmap_steps": [
            "Complete Salesforce Trailhead: Platform Basics and Data Modeling trails",
            "Learn declarative customization: objects, fields, page layouts, validation rules",
            "Build reports, dashboards, and list views for common business scenarios",
            "Learn process automation: Flows, Process Builder, and approval processes",
            "Practice in a Salesforce Developer Edition org with real business scenarios",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Anaplan": {
        "recommendation": (
            "Learn Anaplan for enterprise planning and modeling. "
            "Anaplan offers free learning paths through their community platform."
        ),
        "roadmap_steps": [
            "Complete Anaplan Learning: Model Builder Level 1 certification path",
            "Understand Anaplan architecture: workspaces, models, modules, lists, line items",
            "Build a basic planning model: revenue forecast or headcount plan",
            "Learn formulas, dashboards, and user experience (UX) design in Anaplan",
            "Practice multi-dimensional modeling with time, versions, and scenarios",
        ],
        "estimated_time": "4-6 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Prompt Engineering": {
        "recommendation": (
            "Learn prompt engineering for effective AI/LLM interaction. "
            "Essential skill for any role working with AI tools."
        ),
        "roadmap_steps": [
            "Understand LLM basics: tokens, context windows, temperature, and model capabilities",
            "Learn prompting techniques: zero-shot, few-shot, chain-of-thought, role-based",
            "Practice structured output: JSON mode, function calling, and schema enforcement",
            "Build practical prompts for code generation, analysis, and content creation",
        ],
        "estimated_time": "1-2 weeks",
        "career_impact": "High",
        "difficulty": "Beginner",
    },

    "GraphQL": {
        "recommendation": (
            "Learn GraphQL as an alternative to REST for API design. "
            "Start with the official GraphQL tutorials and Apollo documentation."
        ),
        "roadmap_steps": [
            "Understand GraphQL concepts: queries, mutations, subscriptions, schema definition",
            "Set up a GraphQL server with Apollo Server or graphql-yoga (Node.js)",
            "Learn resolvers, data sources, and N+1 query optimization with DataLoader",
            "Build a React frontend with Apollo Client: queries, mutations, and caching",
            "Implement authentication, pagination, and error handling in GraphQL",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Terraform": {
        "recommendation": (
            "Learn Terraform for Infrastructure as Code (IaC). "
            "Start with AWS or GCP free tier for hands-on practice."
        ),
        "roadmap_steps": [
            "Install Terraform and learn HCL syntax: providers, resources, variables, outputs",
            "Deploy basic infrastructure: VPC, EC2/VM, S3/GCS using Terraform",
            "Learn state management: remote backends, state locking, terraform import",
            "Use modules for reusable infrastructure patterns",
            "Set up CI/CD for Terraform: plan/apply in GitHub Actions or GitLab CI",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Vue.js": {
        "recommendation": (
            "Learn Vue.js for reactive frontend development. "
            "Vue's gentle learning curve makes it fast to pick up with JavaScript experience."
        ),
        "roadmap_steps": [
            "Learn Vue 3 basics: Composition API, reactivity, templates, and components",
            "Build components with props, events, slots, and provide/inject",
            "Learn Vue Router for SPA navigation and Pinia for state management",
            "Build a complete CRUD application with API integration",
            "Add TypeScript support and learn Vue DevTools for debugging",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "Svelte": {
        "recommendation": (
            "Learn Svelte for modern, compile-time reactive frontend development. "
            "Svelte's simplicity makes it fast to learn for JavaScript developers."
        ),
        "roadmap_steps": [
            "Complete the official Svelte tutorial: reactivity, components, stores",
            "Build reusable components with props, events, and slots",
            "Learn SvelteKit for full-stack apps: routing, server-side rendering, API routes",
            "Build a complete project with form handling and API integration",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "Medium",
        "difficulty": "Intermediate",
    },

    "Elasticsearch": {
        "recommendation": (
            "Learn Elasticsearch for full-text search and analytics. "
            "Start with a local Docker setup and sample datasets."
        ),
        "roadmap_steps": [
            "Install Elasticsearch locally (Docker) and explore the REST API",
            "Learn indexing, mapping, and document CRUD operations",
            "Master query DSL: full-text search, filters, aggregations, and scoring",
            "Integrate Elasticsearch with a Python or Node.js application",
            "Learn Kibana for visualization and monitoring of Elasticsearch data",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },

    "RabbitMQ": {
        "recommendation": (
            "Learn RabbitMQ for message-driven architectures. "
            "Start with Docker and the RabbitMQ management UI."
        ),
        "roadmap_steps": [
            "Install RabbitMQ (Docker) and explore the management UI",
            "Learn messaging concepts: exchanges, queues, bindings, routing keys",
            "Implement publish/subscribe and work queue patterns in Python or Node.js",
            "Handle message acknowledgment, dead-letter queues, and retry patterns",
        ],
        "estimated_time": "2-3 weeks",
        "career_impact": "Medium",
        "difficulty": "Intermediate",
    },

    "Apache Kafka": {
        "recommendation": (
            "Learn Kafka for high-throughput event streaming. "
            "Essential for real-time data pipelines and microservices."
        ),
        "roadmap_steps": [
            "Set up a local Kafka cluster with Docker and understand topics, partitions, offsets",
            "Write producers and consumers in Python (confluent-kafka) or Java",
            "Learn consumer groups, exactly-once semantics, and schema registry (Avro)",
            "Build a real-time streaming pipeline: source → Kafka → processing → sink",
            "Explore Kafka Connect and Kafka Streams for ETL and stream processing",
        ],
        "estimated_time": "3-4 weeks",
        "career_impact": "High",
        "difficulty": "Intermediate",
    },
}


# ─── Public API ───────────────────────────────────────────────────────────────

def get_roadmap_template(skill: str, resume_skills: list) -> Optional[dict]:
    """
    Return a deterministic roadmap plan for a missing skill.

    If the candidate has a related skill (in PROGRESSION_OVERRIDES), returns
    a shorter bridge path. Otherwise returns the full base roadmap.
    Returns None when the skill is not covered by either dict.
    """
    resume_set = set(resume_skills)

    # ── Try progression override ──────────────────────────────────────────
    for r_skill in resume_set:
        key = (skill, r_skill)
        if key in PROGRESSION_OVERRIDES:
            prog = PROGRESSION_OVERRIDES[key]
            logger.info(
                "[ROADMAP_PROGRESSION] jd_skill=%s existing=%s path=progression",
                skill, r_skill,
            )
            return {
                "skill":            skill,
                "recommendation":   prog["note"],
                "roadmap_steps":    prog["steps"],
                "estimated_time":   prog["estimated_time"],
                "career_impact":    prog["career_impact"],
                "progression_from": r_skill,
                "is_progression":   True,
            }

    # ── Fall back to full base roadmap ────────────────────────────────────
    base = SKILL_ROADMAPS.get(skill)
    if base:
        logger.info(
            "[ROADMAP_TEMPLATE] skill=%s path=full_roadmap difficulty=%s",
            skill, base.get("difficulty", "Intermediate"),
        )
        return {
            "skill":            skill,
            "recommendation":   base["recommendation"],
            "roadmap_steps":    base["roadmap_steps"],
            "estimated_time":   base["estimated_time"],
            "career_impact":    base["career_impact"],
            "difficulty":       base.get("difficulty", "Intermediate"),
            "progression_from": None,
            "is_progression":   False,
        }

    logger.debug("[ROADMAP_TEMPLATE] skill=%s path=not_found (Qwen will handle)", skill)
    return None
