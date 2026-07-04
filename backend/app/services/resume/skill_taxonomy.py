"""
Canonical skill taxonomy: groups ONET skills into broader families/domains
so the matching engine can award partial credit instead of pure binary matching.

Extend this file to add new families — the smart_match() engine picks them up
automatically via the pre-built reverse index (FAMILY_INDEX).

Credit tiers used by smart_match():
  Exact match          →  1.00
  Same family / group  →  0.90
  Same category        →  0.60  (whitelisted categories only)
  Semantic similarity  →  sim * SEMANTIC_CREDIT_SCALE  (configurable)
"""

from collections import defaultdict

# ─── Skill Family Definitions ────────────────────────────────────────────────
# Each key is a human-readable family name.
# "skills"  →  canonical ONET names that belong to this family
# "domain"  →  broader domain label used for UI grouping

SKILL_FAMILIES: dict = {

    # ── Backend / API Development ─────────────────────────────────────────
    "REST API Development": {
        "skills": [
            "FastAPI", "RESTful APIs", "Flask", "Django",
            "Spring Boot", "Express.js", "NestJS", "Fastify",
            "Node.js", "ASP.NET", "Pydantic", "GraphQL",
        ],
        "domain": "Backend Development",
    },
    "Backend Development": {
        "skills": [
            "FastAPI", "Django", "Flask", "Spring Boot",
            "Express.js", "NestJS", "Node.js", "RESTful APIs",
            "Pydantic", "Celery", "GraphQL", "Socket.io",
            "Apollo Server",
        ],
        "domain": "Backend Development",
    },
    "Microservices Architecture": {
        "skills": [
            "Docker", "Kubernetes", "RESTful APIs", "GraphQL",
            "FastAPI", "Spring Boot", "NestJS", "Celery",
        ],
        "domain": "Backend Development",
    },

    # ── Version Control ───────────────────────────────────────────────────
    "Version Control": {
        "skills": [
            "Git", "GitHub Actions",
        ],
        "domain": "DevOps",
    },

    # ── CI/CD ─────────────────────────────────────────────────────────────
    "CI/CD": {
        "skills": [
            "Jenkins", "CI/CD", "GitHub Actions",
        ],
        "domain": "DevOps",
    },

    # ── Containerization ──────────────────────────────────────────────────
    "Containerization": {
        "skills": [
            "Docker", "Kubernetes",
        ],
        "domain": "Cloud Computing",
    },

    # ── Cloud Infrastructure ──────────────────────────────────────────────
    "Cloud Infrastructure": {
        "skills": [
            "Amazon Web Services", "Microsoft Azure", "Google Cloud Platform",
            "AWS EC2", "AWS S3", "AWS Lambda",
            "Docker", "Kubernetes",
            "Vercel", "Netlify", "Heroku", "DigitalOcean",
        ],
        "domain": "Cloud Computing",
    },

    # ── Relational Databases ──────────────────────────────────────────────
    "Relational Databases": {
        "skills": [
            "PostgreSQL", "MySQL", "SQLite", "Oracle Database",
            "Microsoft SQL Server", "SQL", "Database Management Systems",
            "MariaDB", "Sequelize", "Prisma", "TypeORM",
        ],
        "domain": "Database",
    },

    # ── NoSQL Databases ───────────────────────────────────────────────────
    "NoSQL Databases": {
        "skills": [
            "MongoDB", "Redis", "Cassandra", "DynamoDB",
            "Elasticsearch", "Mongoose", "Firebase", "Supabase",
        ],
        "domain": "Database",
    },

    # ── Database Fundamentals ─────────────────────────────────────────────
    "Database Fundamentals": {
        "skills": [
            "SQL", "Database Management Systems", "PostgreSQL",
            "MySQL", "MongoDB",
        ],
        "domain": "Database",
    },

    # ── JavaScript / TypeScript Ecosystem ────────────────────────────────
    "JavaScript Ecosystem": {
        "skills": [
            "JavaScript", "TypeScript", "React.js", "Node.js",
            "Angular.js", "Vue.js", "Express.js", "Next.js",
            "Redux", "NestJS", "Socket.io",
        ],
        "domain": "Web Development",
    },

    # ── Frontend Development ──────────────────────────────────────────────
    "Frontend Development": {
        "skills": [
            "React.js", "Angular.js", "Vue.js", "JavaScript",
            "TypeScript", "HTML", "CSS", "Next.js", "Redux",
            "Material UI", "Tailwind CSS", "Bootstrap",
            "Chakra UI", "Ant Design", "Shadcn/ui",
        ],
        "domain": "Web Development",
    },

    # ── Linux / Systems Administration ───────────────────────────────────
    "Linux Fundamentals": {
        "skills": [
            "Linux", "Shell Scripting", "Operating Systems",
        ],
        "domain": "DevOps",
    },

    # ── Networking ────────────────────────────────────────────────────────
    "Networking Fundamentals": {
        "skills": [
            "Computer Networks", "TCP/IP", "Linux",
        ],
        "domain": "Networking",
    },

    # ── Machine Learning Engineering ──────────────────────────────────────
    "Machine Learning Engineering": {
        "skills": [
            "Machine Learning", "TensorFlow", "PyTorch",
            "Scikit-learn", "Keras", "Hugging Face",
            "XGBoost", "OpenCV", "Natural Language Processing",
        ],
        "domain": "Machine Learning",
    },

    # ── Data Science ──────────────────────────────────────────────────────
    "Data Science": {
        "skills": [
            "Machine Learning", "Pandas", "NumPy", "Matplotlib",
            "Scikit-learn", "Jupyter Notebook", "Streamlit",
            "Seaborn", "Apache Spark", "Tableau", "Power BI",
        ],
        "domain": "Data Science",
    },

    # ── API Tooling ───────────────────────────────────────────────────────
    "API Tooling": {
        "skills": [
            "Postman", "Swagger", "GraphQL", "RESTful APIs",
        ],
        "domain": "Tools",
    },

    # ── Testing ───────────────────────────────────────────────────────────
    "Testing Frameworks": {
        "skills": [
            "Jest", "Mocha", "Cypress", "Playwright", "Selenium",
        ],
        "domain": "Testing",
    },

    # ── Software Engineering Fundamentals ─────────────────────────────────
    "Software Engineering Fundamentals": {
        "skills": [
            "Data Structures and Algorithms", "Object-Oriented Programming",
            "System Design", "Database Management Systems",
        ],
        "domain": "Programming",
    },

    # ── Generative AI / LLM ───────────────────────────────────────────────
    "Generative AI": {
        "skills": [
            "Generative AI", "Natural Language Processing", "Hugging Face",
            "TensorFlow", "PyTorch",
        ],
        "domain": "Machine Learning",
    },

    # ── Core Programming Languages ────────────────────────────────────────
    # Languages claimed on their own (not via a framework) — without this
    # family, a bare "Python" claim gets families=[] and is silently excluded
    # from code/debug question clustering.
    "Programming Languages": {
        "skills": [
            "Python", "Java", "C", "C++", "C#", "Go", "Rust",
            "Ruby", "PHP", "Kotlin", "Swift", "Scala", "R",
            "JavaScript", "TypeScript",
        ],
        "domain": "Programming",
    },
}


# ─── Pre-built reverse index ──────────────────────────────────────────────────

def _build_family_index() -> dict:
    """Returns {canonical_skill: frozenset_of_families}."""
    idx: dict = defaultdict(set)
    for family, data in SKILL_FAMILIES.items():
        for skill in data["skills"]:
            idx[skill].add(family)
    return {skill: frozenset(fams) for skill, fams in idx.items()}


FAMILY_INDEX: dict = _build_family_index()


def get_families(skill: str) -> frozenset:
    """Return the frozenset of family names a canonical ONET skill belongs to."""
    return FAMILY_INDEX.get(skill, frozenset())


_KEY_FAMILY_INDEX: dict = {}


def get_families_by_key(skill: str) -> frozenset:
    """Like get_families() but matches on the normalized skill_key, so lookups
    survive casing/format differences (e.g. 'python' vs 'Python')."""
    if not _KEY_FAMILY_INDEX:
        _KEY_FAMILY_INDEX.update({skill_key(s): fams for s, fams in FAMILY_INDEX.items()})
    return _KEY_FAMILY_INDEX.get(skill_key(skill), frozenset())


# ─── Skill Validation helpers (Claim → Tested → Verified pipeline) ────────────

def skill_key(skill: str) -> str:
    """Canonical lowercase key for a skill string, used to index skill_status."""
    return skill.lower().replace("(", "").replace(")", "").strip()


def group_claimed_skills_by_family(skill_status: dict) -> dict:
    """Group a user's 'claimed' skills into SKILL_FAMILIES clusters, so one exam
    can validate a whole cluster instead of a single skill at a time.
    Returns {family_name: [display_name, ...]}; skills with no known family
    are bucketed under 'Other'."""
    groups: dict = defaultdict(list)
    for entry in (skill_status or {}).values():
        if entry.get("status") != "claimed":
            continue
        display = entry.get("display_name", "")
        families = entry.get("families") or []
        if families:
            for fam in families:
                groups[fam].append(display)
        else:
            groups["Other"].append(display)
    return dict(groups)


CODE_ELIGIBLE_DOMAINS: frozenset = frozenset({
    "Backend Development", "Web Development", "Database", "Cloud Computing",
    "DevOps", "Machine Learning", "Data Science", "Testing", "Networking",
    "Programming",
})


def cluster_codeable_skills(skill_status: dict) -> list:
    """Group a user's unverified (claimed or previously-failed 'assessed'),
    code-eligible skills into family clusters so a single code/coding question
    can validate several related skills at once (e.g. claimed HTML + CSS +
    JavaScript → one combined 'Frontend Development' cluster). Skills with no
    known family, or whose families are all non-technical (e.g. soft skills),
    are excluded — they're validated by MCQ only.
    Returns clusters as lists of display names, largest first."""
    codeable: dict = {}  # skill_key -> display_name
    key_to_families: dict = {}
    for entry in (skill_status or {}).values():
        if entry.get("status") not in ("claimed", "assessed"):
            continue
        display = entry.get("display_name", "")
        if not display:
            continue
        # Entries stamped before a taxonomy addition may carry stale empty
        # families — re-derive from the current taxonomy as a fallback.
        families = entry.get("families") or sorted(get_families_by_key(display))
        domains = {SKILL_FAMILIES[f]["domain"] for f in families if f in SKILL_FAMILIES}
        if not domains & CODE_ELIGIBLE_DOMAINS:
            continue
        key = skill_key(display)
        codeable[key] = display
        key_to_families[key] = families

    unassigned = set(codeable.keys())
    clusters: list = []
    while unassigned:
        best_family, best_members = None, []
        for fam, data in SKILL_FAMILIES.items():
            fam_keys = {skill_key(s) for s in data["skills"]}
            members = [k for k in unassigned if k in fam_keys]
            if len(members) > len(best_members):
                best_family, best_members = fam, members
        if not best_family or not best_members:
            break
        clusters.append([codeable[k] for k in best_members])
        unassigned -= set(best_members)

    for k in unassigned:
        clusters.append([codeable[k]])

    clusters.sort(key=len, reverse=True)
    return clusters


def resolve_skill_targets(topic: str, technology: str = None) -> list:
    """Map an exam's topic/technology to canonical skill keys for skill_status
    updates. If a value matches a known skill family name, targets every skill
    in that family (cluster validation); otherwise treats it as a single skill
    name directly."""
    targets: set = set()
    for candidate in (topic, technology):
        if not candidate:
            continue
        candidate = candidate.strip()
        family = next((f for f in SKILL_FAMILIES if f.lower() == candidate.lower()), None)
        if family:
            targets.update(skill_key(s) for s in SKILL_FAMILIES[family]["skills"])
        else:
            targets.add(skill_key(candidate))
    return sorted(targets)


# ─── Category whitelist ───────────────────────────────────────────────────────
# Only allow category-level partial credit for categories that are specific enough
# to be meaningful. "Programming" is too broad (Python ≠ TypeScript).

CATEGORY_MATCH_WHITELIST: frozenset = frozenset({
    "Database",
    "Cloud Computing",
    "Machine Learning",
    "Data Science",
    "Testing",
    "Security",
    "Cybersecurity",
    "Mobile Development",
    "DevOps",           # covered families filter out broad DevOps false-positives
    "Web Development",  # family matching already handles JS ↔ TypeScript; this is a fallback
})

# ─── Credit constants (importable so the route can surface them) ──────────────

EXACT_CREDIT: float         = 1.00
FAMILY_CREDIT: float        = 0.90
CATEGORY_CREDIT: float      = 0.60
SEMANTIC_CREDIT_SCALE: float = 0.75   # credit = similarity * this
SEMANTIC_THRESHOLD: float    = 0.65   # minimum similarity to count
