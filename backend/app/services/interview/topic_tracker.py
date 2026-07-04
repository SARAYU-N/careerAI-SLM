from typing import Dict, Any, List, Optional
import re
import logging
from app.services.ai_gateway import ai_gateway

logger = logging.getLogger(__name__)

class TopicTracker:
    # A dictionary of canonical technology names and their aliases for heuristic extraction
    SKILL_KEYWORDS = {
        "python": "Python",
        "fastapi": "FastAPI",
        "flask": "Flask",
        "django": "Django",
        "javascript": "JavaScript",
        "typescript": "TypeScript",
        "react": "React.js",
        "vue": "Vue.js",
        "angular": "Angular",
        "node": "Node.js",
        "express": "Express.js",
        "mongodb": "MongoDB",
        "postgresql": "PostgreSQL",
        "mysql": "MySQL",
        "sqlite": "SQLite",
        "redis": "Redis",
        "docker": "Docker",
        "kubernetes": "Kubernetes",
        "aws": "AWS",
        "azure": "Azure",
        "gcp": "GCP",
        "git": "Git",
        "github": "GitHub",
        "html": "HTML",
        "css": "CSS",
        "tailwind": "Tailwind CSS",
        "bootstrap": "Bootstrap",
        "jwt": "JWT Authentication",
        "oauth": "OAuth",
        "graphql": "GraphQL",
        "rest": "REST API",
        "api": "API Design",
        "grpc": "gRPC",
        "microservices": "Microservices",
        "ci/cd": "CI/CD",
        "pytest": "PyTest",
        "sql": "SQL",
        "nosql": "NoSQL"
    }

    CONFIDENCE_UNSURE_KEYWORDS = {
        "maybe", "probably", "i think", "i believe", "not sure", "not key", "dont know", "don't know",
        "guess", "kind of", "sort of", "perhaps", "might", "potentially", "haven't", "have not"
    }

    @classmethod
    def heuristic_extract(cls, answer: str) -> Dict[str, Any]:
        """Fallback heuristic analysis of candidate's answer."""
        lowered = answer.lower()
        
        # Extract skills
        extracted_skills = []
        for kw, canonical in cls.SKILL_KEYWORDS.items():
            if re.search(r'\b' + re.escape(kw) + r'\b', lowered):
                if canonical not in extracted_skills:
                    extracted_skills.append(canonical)
                    
        # Estimate confidence
        words = lowered.split()
        word_count = len(words)
        
        unsure_count = sum(1 for kw in cls.CONFIDENCE_UNSURE_KEYWORDS if kw in lowered)
        
        if word_count < 5:
            confidence = "very_low"
        elif unsure_count >= 2 or (word_count < 15 and unsure_count >= 1):
            confidence = "low"
        elif word_count >= 30 and unsure_count == 0:
            confidence = "high"
        else:
            confidence = "medium"
            
        # Basic sentiment indicator
        sentiment = "neutral"
        positive_words = {"great", "good", "solved", "optimized", "managed", "built", "implemented", "scaled"}
        negative_words = {"bad", "failed", "slow", "hard", "difficult", "struggled", "error"}
        
        pos_count = sum(1 for w in words if w in positive_words)
        neg_count = sum(1 for w in words if w in negative_words)
        
        if pos_count > neg_count:
            sentiment = "positive"
        elif neg_count > pos_count:
            sentiment = "negative"
            
        return {
            "skills": extracted_skills,
            "confidence": confidence,
            "sentiment": sentiment,
            "extracted_topics": extracted_skills[:2] or ["general experience"]
        }

    @classmethod
    async def analyze_response(cls, answer: str, current_question: str, user_id: str) -> Dict[str, Any]:
        """Analyze the candidate's answer using AI Gateway (falling back to heuristics)."""
        if not answer.strip():
            return cls.heuristic_extract("")

        prompt = f"""
Analyze the following interview response. Extract mentioned technical skills/concepts, candidate confidence, and sentiment.

Question:
{current_question}

Candidate's Answer:
{answer}

Respond ONLY with a JSON object in this exact format:
{{
  "skills": ["Skill1", "Skill2"],
  "confidence": "high|medium|low|very_low",
  "sentiment": "positive|neutral|negative",
  "extracted_topics": ["Topic1", "Topic2"]
}}
"""
        try:
            res = await ai_gateway.generate_content(
                prompt=prompt,
                user_id=user_id,
                task_type="interview_analysis",
                use_cache=False
            )
            
            text = res.get("text", "").strip()
            start = text.find("{")
            end = text.rfind("}")
            if start != -1 and end != -1:
                import json
                parsed = json.loads(text[start:end+1])
                return {
                    "skills": parsed.get("skills", []),
                    "confidence": parsed.get("confidence", "medium"),
                    "sentiment": parsed.get("sentiment", "neutral"),
                    "extracted_topics": parsed.get("extracted_topics", [])
                }
            else:
                raise ValueError("JSON braces not found")
        except Exception as e:
            logger.warning(f"Failed to analyze response using AI Gateway: {e}. Falling back to heuristics.")
            return cls.heuristic_extract(answer)
