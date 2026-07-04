from typing import List, Dict, Any, Optional
import re
import logging

logger = logging.getLogger(__name__)

class QuestionRouter:
    @staticmethod
    def clean_skill(skill: str) -> str:
        return skill.strip().lower()

    @classmethod
    def get_next_topic(cls,
                       role: Optional[str],
                       resume_summary: Optional[str],
                       extracted_text: Optional[str],
                       previous_answer_skills: List[str],
                       answered_topics: List[str],
                       asked_questions: List[str],
                       missing_skills: Optional[List[str]] = None) -> str:
        """
        Determines the next topic to question the candidate about based on Priority:
        1. Resume Skills (not yet answered)
        2. Target Role / JD (not yet answered)
        3. Previous Answer Skills (not yet answered, follow-up)
        4. Missing skills (not yet answered)
        """
        answered_set = {cls.clean_skill(t) for t in answered_topics}

        # 1. Gather Resume Skills
        resume_text = f"{resume_summary or ''} {extracted_text or ''}".lower()
        from app.services.interview.topic_tracker import TopicTracker
        resume_skills = []
        for kw, canonical in TopicTracker.SKILL_KEYWORDS.items():
            if re.search(r'\b' + re.escape(kw) + r'\b', resume_text):
                resume_skills.append(canonical)

        # Priority 1: Resume Skills (not yet answered)
        for skill in resume_skills:
            if cls.clean_skill(skill) not in answered_set:
                logger.info(f"Router Selected Priority 1 (Resume): {skill}")
                return skill

        # Priority 2: Target Role / JD (not yet answered)
        # We can extract potential technologies from the role string itself
        role_text = (role or "").lower()
        role_skills = []
        for kw, canonical in TopicTracker.SKILL_KEYWORDS.items():
            if re.search(r'\b' + re.escape(kw) + r'\b', role_text):
                role_skills.append(canonical)
        
        for skill in role_skills:
            if cls.clean_skill(skill) not in answered_set:
                logger.info(f"Router Selected Priority 2 (Role): {skill}")
                return skill

        # Priority 3: Previous Answer Skills (not yet answered)
        for skill in previous_answer_skills:
            if cls.clean_skill(skill) not in answered_set:
                logger.info(f"Router Selected Priority 3 (Prev Answer): {skill}")
                return skill

        # Priority 4: Missing Skills (from JD/Role that are NOT in Resume)
        if missing_skills:
            for skill in missing_skills:
                if cls.clean_skill(skill) not in answered_set:
                    logger.info(f"Router Selected Priority 4 (Missing Skill): {skill}")
                    return skill

        # Fallback to general domains based on role if everything is answered
        fallback_topics = ["System Design", "Database Optimization", "Error Handling", "Testing", "Authentication"]
        for topic in fallback_topics:
            if cls.clean_skill(topic) not in answered_set:
                logger.info(f"Router Selected Fallback Topic: {topic}")
                return topic

        return "Software Engineering Best Practices"
