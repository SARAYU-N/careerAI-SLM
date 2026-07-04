import os
import json
import logging
from pathlib import Path
from abc import ABC, abstractmethod
from typing import List, Dict, Optional, Any, Tuple, Union
from dataclasses import dataclass, asdict, field
from datetime import datetime, timedelta
import hashlib
import numpy as np
from enum import Enum, IntEnum
import time

# File Parsing
import fitz  # PyMuPDF
from docx import Document
from pptx import Presentation

# Core AI and Text Processing
from google.genai import types as genai_types
from app.services.ai_gateway import ai_gateway
from thefuzz import process as fuzzy_process
from thefuzz import fuzz

logger = logging.getLogger(__name__)

# ==============================================================================
# Enums and Data Models
# ==============================================================================

class DifficultyLevel(IntEnum):
    BEGINNER = 1
    INTERMEDIATE = 2
    ADVANCED = 3
    EXPERT = 4

class QuestionType(Enum):
    MCQ = "multiple_choice"
    SAQ = "short_answer"
    ESSAY = "essay"
    TRUE_FALSE = "true_false"
    FILL_BLANK = "fill_in_blank"
    CODE = "code"
    CODE_DEBUG = "code_debug"
    CODING = "coding"

class LearningObjective(IntEnum):
    REMEMBER = 1
    UNDERSTAND = 2
    APPLY = 3
    ANALYZE = 4
    EVALUATE = 5
    CREATE = 6

class AssessmentMode(Enum):
    PRACTICE = "practice"
    QUIZ = "quiz"
    EXAM = "exam"
    ADAPTIVE = "adaptive"

@dataclass
class LearnerProfile:
    """Comprehensive learner profile with performance analytics."""
    learner_id: str
    knowledge_areas: Dict[str, float] = field(default_factory=dict)  # topic -> mastery level
    difficulty_preferences: Dict[DifficultyLevel, float] = field(default_factory=dict)
    learning_pace: float = 1.0  # questions per minute
    strengths: List[str] = field(default_factory=list)
    weaknesses: List[str] = field(default_factory=list)
    total_questions_attempted: int = 0
    average_score: float = 0.0
    streak_count: int = 0
    last_assessment_date: Optional[datetime] = None
    preferred_question_types: List[QuestionType] = field(default_factory=list)

@dataclass
class AdvancedAssessmentConfig:
    """Enhanced configuration with adaptive learning features."""
    # Basic Question Counts
    mcq_count: int = 10
    saq_count: int = 3
    essay_count: int = 1
    true_false_count: int = 5
    fill_blank_count: int = 2
    
    # Adaptive Features
    enable_adaptive_difficulty: bool = True
    enable_adaptive_questioning: bool = True
    enable_real_time_feedback: bool = True
    enable_learning_analytics: bool = True
    
    # Difficulty Distribution
    difficulty_distribution: Dict[DifficultyLevel, float] = field(default_factory=lambda: {
        DifficultyLevel.BEGINNER: 0.3,
        DifficultyLevel.INTERMEDIATE: 0.4,
        DifficultyLevel.ADVANCED: 0.25,
        DifficultyLevel.EXPERT: 0.05
    })
    
    # Learning Objectives
    bloom_taxonomy_distribution: Dict[LearningObjective, float] = field(default_factory=lambda: {
        LearningObjective.REMEMBER: 0.2,
        LearningObjective.UNDERSTAND: 0.3,
        LearningObjective.APPLY: 0.25,
        LearningObjective.ANALYZE: 0.15,
        LearningObjective.EVALUATE: 0.05,
        LearningObjective.CREATE: 0.05
    })
    
    # Scoring and Penalties
    mcq_base_points: float = 1.0
    saq_base_points: float = 2.0
    essay_base_points: float = 5.0
    hint_penalty_multiplier: float = 0.7
    time_bonus_multiplier: float = 1.2
    
    # Assessment Parameters
    time_limit_minutes: int = 45
    passing_score: float = 70.0
    max_attempts: int = 3
    randomize_questions: bool = True
    show_progress: bool = True
    
    # Advanced Features
    enable_plagiarism_detection: bool = True
    enable_proctoring_simulation: bool = True
    enable_collaborative_filtering: bool = True

@dataclass
class Question:
    """Enhanced question model with advanced metadata."""
    question_id: str
    question_text: str
    question_type: QuestionType
    correct_answer: str
    options: Optional[List[str]] = None
    hint: Optional[str] = None
    explanation: str = ""
    difficulty_level: DifficultyLevel = DifficultyLevel.INTERMEDIATE
    learning_objective: LearningObjective = LearningObjective.UNDERSTAND
    knowledge_area: str = ""
    estimated_time_seconds: int = 60
    source_location: Dict[str, Any] = field(default_factory=dict)
    source_quote: str = ""
    tags: List[str] = field(default_factory=list)
    created_timestamp: datetime = field(default_factory=datetime.now)
    
    # Analytics
    times_asked: int = 0
    correct_attempts: int = 0
    average_time_taken: float = 0.0
    discrimination_index: float = 0.0 

# ==============================================================================
# Database Manager
# ==============================================================================

class DatabaseManager:
    """
    Manages learner profiles, assessment sessions, and question bank — backed by MongoDB.
    Uses PyMongo (sync) so it is callable from both async routes and sync grading engine.
    db_path parameter kept for backward compatibility but is ignored.
    Collections: assessment_learner_profiles, adaptive_assessment_sessions, assessment_question_bank
    """

    def __init__(self, db_path: str = ""):
        from pymongo import MongoClient
        _url  = os.getenv("MONGODB_URL",     "mongodb://localhost:27017")
        _name = os.getenv("MONGODB_DB_NAME", "ai_career_platform")
        self._client = MongoClient(_url, serverSelectionTimeoutMS=5000)
        self._db     = self._client[_name]
        self._ensure_indexes()

    def _ensure_indexes(self):
        try:
            self._db.assessment_learner_profiles.create_index("learner_id", unique=True)
            self._db.adaptive_assessment_sessions.create_index("session_id", unique=True)
            self._db.adaptive_assessment_sessions.create_index("learner_id")
            self._db.adaptive_assessment_sessions.create_index("completed_at")
            self._db.assessment_question_bank.create_index("question_id", unique=True)
            self._db.assessment_question_bank.create_index("status")
            self._db.assessment_question_bank.create_index("created_by_learner_id")
        except Exception:
            pass

    # ── Learner Profiles ──────────────────────────────────────────────────────

    def save_learner_profile(self, profile: LearnerProfile) -> None:
        doc = {
            "learner_id":                profile.learner_id,
            "knowledge_areas":           profile.knowledge_areas,
            "difficulty_preferences":    {str(k.value): v for k, v in profile.difficulty_preferences.items()},
            "learning_pace":             profile.learning_pace,
            "strengths":                 profile.strengths,
            "weaknesses":                profile.weaknesses,
            "total_questions_attempted": profile.total_questions_attempted,
            "average_score":             profile.average_score,
            "streak_count":              profile.streak_count,
            "last_assessment_date":      (
                profile.last_assessment_date.isoformat()
                if profile.last_assessment_date else None
            ),
            "preferred_question_types":  [qt.value for qt in profile.preferred_question_types],
            "updated_at":                datetime.utcnow(),
        }
        self._db.assessment_learner_profiles.update_one(
            {"learner_id": profile.learner_id},
            {"$set": doc, "$setOnInsert": {"created_at": datetime.utcnow()}},
            upsert=True,
        )

    def load_learner_profile(self, learner_id: str) -> Optional[LearnerProfile]:
        doc = self._db.assessment_learner_profiles.find_one({"learner_id": learner_id})
        if not doc:
            return None
        try:
            diff_prefs = {
                DifficultyLevel(int(k)): v
                for k, v in (doc.get("difficulty_preferences") or {}).items()
            }
        except Exception:
            diff_prefs = {}
        try:
            pref_types = [QuestionType(qt) for qt in (doc.get("preferred_question_types") or [])]
        except Exception:
            pref_types = []
        last_date = None
        if doc.get("last_assessment_date"):
            try:
                last_date = datetime.fromisoformat(doc["last_assessment_date"])
            except Exception:
                pass
        return LearnerProfile(
            learner_id=doc["learner_id"],
            knowledge_areas=doc.get("knowledge_areas") or {},
            difficulty_preferences=diff_prefs,
            learning_pace=doc.get("learning_pace", 1.0),
            strengths=doc.get("strengths") or [],
            weaknesses=doc.get("weaknesses") or [],
            total_questions_attempted=doc.get("total_questions_attempted", 0),
            average_score=doc.get("average_score", 0.0),
            streak_count=doc.get("streak_count", 0),
            last_assessment_date=last_date,
            preferred_question_types=pref_types,
        )

    # ── Completed Assessment Sessions ─────────────────────────────────────────

    def save_session(
        self,
        session_id: str,
        learner_id: str,
        document_name: str,
        questions: list,
        answers: dict,
        overall_score: float,
        time_taken: int,
        hints_used: int,
        assessment_mode: str,
    ) -> None:
        """Persist a completed adaptive assessment session to MongoDB."""
        self._db.adaptive_assessment_sessions.update_one(
            {"session_id": session_id},
            {"$set": {
                "session_id":      session_id,
                "learner_id":      learner_id,
                "document_name":   document_name,
                "questions_data":  questions,
                "answers_data":    answers,
                "overall_score":   overall_score,
                "time_taken":      time_taken,
                "hints_used":      hints_used,
                "assessment_mode": assessment_mode,
                "completed_at":    datetime.utcnow(),
            }, "$setOnInsert": {"created_at": datetime.utcnow()}},
            upsert=True,
        )

    def purge_old_sessions(self, older_than_days: int = 30) -> int:
        cutoff = datetime.utcnow() - timedelta(days=older_than_days)
        result = self._db.adaptive_assessment_sessions.delete_many(
            {"completed_at": {"$lt": cutoff}}
        )
        return result.deleted_count

    def export_learner_data(self, learner_id: str) -> Dict[str, Any]:
        profile_doc = self._db.assessment_learner_profiles.find_one(
            {"learner_id": learner_id}, {"_id": 0}
        )
        sessions = list(
            self._db.adaptive_assessment_sessions.find(
                {"learner_id": learner_id}, {"_id": 0}
            ).sort("completed_at", -1)
        )
        return {"learner_id": learner_id, "profile": profile_doc, "sessions": sessions, "performance": []}

    def delete_learner_data(self, learner_id: str) -> None:
        self._db.assessment_learner_profiles.delete_one({"learner_id": learner_id})
        self._db.adaptive_assessment_sessions.delete_many({"learner_id": learner_id})

    # ── Question Bank ─────────────────────────────────────────────────────────

    def save_question_drafts(
        self,
        questions: List[Dict[str, Any]],
        document_name: str,
        created_by_learner_id: str,
        status: str = "draft",
    ) -> None:
        now = datetime.utcnow()
        for q in questions:
            question_id = q.get("question_id")
            if not question_id:
                continue
            self._db.assessment_question_bank.update_one(
                {"question_id": question_id},
                {
                    "$set": {
                        "question_id":           question_id,
                        "status":                status,
                        "document_name":         document_name,
                        "created_by_learner_id": created_by_learner_id,
                        "question_data":         q,
                        "reviewed_at":           None,
                        "reviewer_note":         "",
                    },
                    "$setOnInsert": {"created_at": now},
                },
                upsert=True,
            )

    def list_questions_by_status(self, status: str = "draft", limit: int = 100) -> List[Dict[str, Any]]:
        cursor = (
            self._db.assessment_question_bank
            .find({"status": status}, {"_id": 0})
            .sort("created_at", -1)
            .limit(limit)
        )
        out = []
        for doc in cursor:
            out.append({
                "question_id":           doc.get("question_id"),
                "status":                doc.get("status"),
                "document_name":         doc.get("document_name"),
                "created_by_learner_id": doc.get("created_by_learner_id"),
                "question_data":         doc.get("question_data", {}),
                "created_at":            doc.get("created_at"),
                "reviewed_at":           doc.get("reviewed_at"),
                "reviewer_note":         doc.get("reviewer_note"),
            })
        return out

    def get_question_from_bank(self, question_id: str) -> Optional[Dict[str, Any]]:
        doc = self._db.assessment_question_bank.find_one(
            {"question_id": question_id}, {"_id": 0}
        )
        if not doc:
            return None
        return {
            "question_id":           doc.get("question_id"),
            "status":                doc.get("status"),
            "document_name":         doc.get("document_name"),
            "created_by_learner_id": doc.get("created_by_learner_id"),
            "question_data":         doc.get("question_data", {}),
            "created_at":            doc.get("created_at"),
            "reviewed_at":           doc.get("reviewed_at"),
            "reviewer_note":         doc.get("reviewer_note"),
        }

    def set_question_status(self, question_id: str, status: str, reviewer_note: str = "") -> None:
        self._db.assessment_question_bank.update_one(
            {"question_id": question_id},
            {"$set": {"status": status, "reviewer_note": reviewer_note, "reviewed_at": datetime.utcnow()}},
        )

    def update_question_data(
        self, question_id: str, new_question_data: Dict[str, Any], reviewer_note: str = ""
    ) -> None:
        self._db.assessment_question_bank.update_one(
            {"question_id": question_id},
            {"$set": {"question_data": new_question_data, "reviewer_note": reviewer_note, "reviewed_at": datetime.utcnow()}},
        )

# ==============================================================================
# Question Generator
# ==============================================================================

class AdvancedQuestionGenerator:
    """AI-powered question generator."""
    
    def __init__(self, config: AdvancedAssessmentConfig):
        self.config = config
        # AI calls route through ai_gateway.generate_content_sync() — no local client.
    
    def generate_questions_by_difficulty(self, 
                                       content: str, 
                                       difficulty: DifficultyLevel,
                                       question_type: QuestionType,
                                       count: int,
                                       learning_objective: LearningObjective,
                                       learner_profile: Optional[LearnerProfile] = None) -> List[Question]:
        
        if learner_profile:
            content = self._adapt_content_for_learner(content, learner_profile)
        
        prompt = self._create_advanced_prompt(
            content, difficulty, question_type, count, learning_objective
        )
        
        try:
            result = ai_gateway.generate_content_sync(
                prompt=prompt,
                user_id="system",
                task_type="assessment_question_gen",
                config=genai_types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.7,
                ),
            )
            if result.get("fallback") or result.get("error"):
                logger.error(f"Error generating questions: {result.get('error', 'AI Gateway fallback')}")
                return []
            questions_data = json.loads(result["text"])
            return self._parse_questions_response(questions_data, difficulty, question_type, learning_objective)

        except Exception as e:
            logger.error(f"Error generating questions: {e}")
            return []

    def generate_batched_questions(self, content: str, distribution: Dict[Tuple, int],
                                  profile: Optional[LearnerProfile] = None) -> List[Question]:
        if not distribution:
            return []

        if profile:
            content = self._adapt_content_for_learner(content, profile)

        prompt = self._create_batched_prompt(content, distribution)

        try:
            result = ai_gateway.generate_content_sync(
                prompt=prompt,
                user_id="system",
                task_type="assessment_question_gen",
                config=genai_types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.7,
                ),
            )
            if result.get("fallback") or result.get("error"):
                logger.error(f"Error in batched generation: {result.get('error', 'AI Gateway fallback')}")
                return []
            data = json.loads(result["text"])
            all_questions = []
            
            for q_data in data.get("questions", []):
                # Try to map back to enums
                try:
                    q_type = QuestionType(q_data.get("question_type", "multiple_choice"))
                    difficulty = DifficultyLevel[q_data.get("difficulty_level", "intermediate").upper()]
                    objective = LearningObjective[q_data.get("learning_objective", "understand").upper()]
                except (ValueError, KeyError):
                    q_type = QuestionType.MCQ
                    difficulty = DifficultyLevel.INTERMEDIATE
                    objective = LearningObjective.UNDERSTAND

                question = Question(
                    question_id=hashlib.md5(f"{q_data.get('question_text', '')}{time.time()}".encode()).hexdigest()[:8],
                    question_text=q_data.get("question_text", ""),
                    question_type=q_type,
                    correct_answer=q_data.get("correct_answer", ""),
                    options=q_data.get("options"),
                    hint=q_data.get("hint"),
                    explanation=q_data.get("explanation", ""),
                    difficulty_level=difficulty,
                    learning_objective=objective,
                    knowledge_area=q_data.get("knowledge_area", "General"),
                    estimated_time_seconds=q_data.get("estimated_time_seconds", 60),
                    source_location=q_data.get("source_location", {}) or {},
                    source_quote=q_data.get("source_quote", "") or "",
                    tags=q_data.get("tags", [])
                )
                if self._validate_question(question):
                    all_questions.append(question)
            return all_questions

        except Exception as e:
            logger.error(f"Error in batched generation: {e}")
            return []

    def _create_batched_prompt(self, content: str, distribution: Dict[Tuple, int]) -> str:
        dist_desc = []
        total_count = 0
        for (diff, q_type, obj), count in distribution.items():
            dist_desc.append(f"- {count}x {q_type.value} ({diff.name.lower()} level, objective: {obj.name.lower()})")
            total_count += count

        return f"""
        Generate a set of high-quality assessment questions based on the following content.
        
        TOTAL QUESTIONS TO GENERATE: {total_count}
        DISTRIBUTION:
        {chr(10).join(dist_desc)}

        RESPONSE FORMAT:
        {{
          "questions": [
            {{
              "question_text": "The question text",
              "question_type": "multiple_choice|short_answer|essay|true_false",
              "difficulty_level": "beginner|intermediate|advanced|expert",
              "learning_objective": "remember|understand|apply|analyze|evaluate|create",
              "correct_answer": "The correct answer",
              "options": ["option1", "option2", "option3", "option4"],
              "hint": "A helpful hint",
              "explanation": "Detailed explanation",
              "knowledge_area": "Main topic",
              "estimated_time_seconds": 60
            }}
          ]
        }}

        CONTENT:
        {content[:8000]}
        """
    
    def _create_advanced_prompt(self, content: str, difficulty: DifficultyLevel, 
                              question_type: QuestionType, count: int,
                              learning_objective: LearningObjective) -> str:
        
        difficulty_descriptions = {
            DifficultyLevel.BEGINNER: "basic recall and recognition",
            DifficultyLevel.INTERMEDIATE: "application of concepts to familiar situations",
            DifficultyLevel.ADVANCED: "analysis and synthesis of complex information",
            DifficultyLevel.EXPERT: "evaluation and creation of novel solutions"
        }
        
        objective_descriptions = {
            LearningObjective.REMEMBER: "recall facts, terms, and basic concepts",
            LearningObjective.UNDERSTAND: "explain concepts and relationships",
            LearningObjective.APPLY: "use knowledge in new situations",
            LearningObjective.ANALYZE: "break down complex information",
            LearningObjective.EVALUATE: "make judgments and assessments",
            LearningObjective.CREATE: "synthesize and produce new work"
        }
        
        return f"""
        Generate {count} high-quality {question_type.value} questions from the following content.

        REQUIREMENTS:
        - Difficulty Level: {difficulty.name.lower()} ({difficulty_descriptions[difficulty]})
        - Learning Objective: {learning_objective.name.lower()} ({objective_descriptions[learning_objective]})
        
        RESPONSE FORMAT:
        {{
          "questions": [
            {{
              "question_text": "The question text",
              "correct_answer": "The correct answer",
              "options": ["option1", "option2", "option3", "option4"] (for MCQ only),
              "hint": "A helpful hint",
              "explanation": "Detailed explanation",
              "source_location": {{"page": 1, "paragraph": 3}},
              "source_quote": "Quote from content",
              "knowledge_area": "Main topic",
              "estimated_time_seconds": 60,
              "tags": ["tag1"]
            }}
          ]
        }}
        
        CONTENT:
        {content[:8000]}
        """
    
    def _adapt_content_for_learner(self, content: str, profile: LearnerProfile) -> str:
        if profile.weaknesses:
            weak_areas = ", ".join(profile.weaknesses)
            content += f"\n\nFOCUS AREAS FOR THIS LEARNER: {weak_areas}"
        return content
    
    def _parse_questions_response(self, response_data: Dict, difficulty: DifficultyLevel,
                                 question_type: QuestionType, learning_objective: LearningObjective) -> List[Question]:
        questions = []
        for q_data in response_data.get("questions", []):
            question = Question(
                question_id=hashlib.md5(f"{q_data.get('question_text', '')}{time.time()}".encode()).hexdigest()[:8],
                question_text=q_data.get("question_text", ""),
                question_type=question_type,
                correct_answer=q_data.get("correct_answer", ""),
                options=q_data.get("options"),
                hint=q_data.get("hint"),
                explanation=q_data.get("explanation", ""),
                difficulty_level=difficulty,
                learning_objective=learning_objective,
                knowledge_area=q_data.get("knowledge_area", "General"),
                estimated_time_seconds=q_data.get("estimated_time_seconds", 60),
                source_location=q_data.get("source_location", {}) or {},
                source_quote=q_data.get("source_quote", "") or "",
                tags=q_data.get("tags", [])
            )
            if self._validate_question(question):
                questions.append(question)
        return questions
    
    def _validate_question(self, question: Question) -> bool:
        if not question.question_text or not question.correct_answer:
            return False
        if question.question_type == QuestionType.MCQ and (not question.options or len(question.options) < 2):
            return False
        return True

# ==============================================================================
# Adaptive Assessment Engine
# ==============================================================================

class AdaptiveAssessmentEngine:
    """Orchestrates adaptive assessment generation."""
    
    def __init__(self, config: AdvancedAssessmentConfig):
        self.config = config
        self.question_generator = AdvancedQuestionGenerator(config)
        self.db_manager = DatabaseManager()
    
    def create_adaptive_assessment(self, content: str, learner_id: str, 
                                  assessment_mode: AssessmentMode = AssessmentMode.ADAPTIVE) -> Dict[str, Any]:
        
        profile = self.db_manager.load_learner_profile(learner_id) or LearnerProfile(learner_id=learner_id)
        question_distribution = self._calculate_question_distribution(profile)
        
        # Batch generation to avoid rate limits
        all_questions = self.question_generator.generate_batched_questions(
            content, question_distribution, profile
        )
        
        if self.config.enable_adaptive_questioning:
            all_questions = self._apply_adaptive_ordering(all_questions, profile)
        
        if self.config.randomize_questions and len(all_questions) > 1:
            np.random.shuffle(all_questions)
        
        def question_to_dict(q: Question) -> dict:
            data = asdict(q)
            data['difficulty_level'] = q.difficulty_level.name.lower()
            data['learning_objective'] = q.learning_objective.name.lower()
            data['question_type'] = q.question_type.value
            data['created_timestamp'] = q.created_timestamp.isoformat()
            return data

        return {
            "questions": [question_to_dict(q) for q in all_questions],
            "assessment_metadata": {
                "learner_profile": asdict(profile),
                "assessment_mode": assessment_mode.value,
                "total_questions": len(all_questions),
                "estimated_duration_minutes": sum(q.estimated_time_seconds for q in all_questions) / 60,
                "difficulty_distribution": {f"{d.name}-{t.name}-{o.name}": c for (d, t, o), c in question_distribution.items()}
            }
        }
    
    def _calculate_question_distribution(self, profile: LearnerProfile) -> Dict[Tuple, int]:
        distribution = {}
        
        if profile.total_questions_attempted > 10 and profile.average_score < 50:
            difficulty_weights = {DifficultyLevel.BEGINNER: 0.6, DifficultyLevel.INTERMEDIATE: 0.3, 
                                DifficultyLevel.ADVANCED: 0.1, DifficultyLevel.EXPERT: 0.0}
        elif profile.total_questions_attempted > 10 and profile.average_score > 85:
            difficulty_weights = {DifficultyLevel.BEGINNER: 0.1, DifficultyLevel.INTERMEDIATE: 0.2, 
                                DifficultyLevel.ADVANCED: 0.5, DifficultyLevel.EXPERT: 0.2}
        else:
            difficulty_weights = self.config.difficulty_distribution
        
        question_types = [
            (QuestionType.MCQ, self.config.mcq_count),
            (QuestionType.SAQ, self.config.saq_count),
            (QuestionType.ESSAY, self.config.essay_count),
            (QuestionType.TRUE_FALSE, self.config.true_false_count),
            (QuestionType.FILL_BLANK, self.config.fill_blank_count)
        ]
        
        temp_dist = {}
        for q_type, base_count in question_types:
            for difficulty, weight in difficulty_weights.items():
                for objective, obj_weight in self.config.bloom_taxonomy_distribution.items():
                    count = base_count * weight * obj_weight
                    if count > 0:
                        temp_dist[(difficulty, q_type, objective)] = count
        
        for (d, t, o), c in temp_dist.items():
            rounded_count = round(c)
            if rounded_count > 0:
                distribution[(d, t, o)] = rounded_count

        return distribution
    
    def _apply_adaptive_ordering(self, questions: List[Question], profile: LearnerProfile) -> List[Question]:
        if profile.average_score < 60 and profile.total_questions_attempted > 0:
            questions.sort(key=lambda q: (q.difficulty_level, q.estimated_time_seconds))
        else:
            questions.sort(key=lambda q: (q.learning_objective, q.difficulty_level))
        return questions

# ==============================================================================
# Grading Engine
# ==============================================================================

class AdvancedGradingEngine:
    """Grades assessments with analytics."""
    
    def __init__(self, config: AdvancedAssessmentConfig):
        self.config = config
        self.db_manager = DatabaseManager()
    
    def grade_assessment(self, questions: List[Dict], answers: Dict[str, str], 
                    hints_used: List[str], learner_id: str, 
                    assessment_start_time: datetime) -> Dict[str, Any]:
        
        grading_results = []
        total_points = 0
        earned_points = 0
        time_taken = (datetime.now() - assessment_start_time).total_seconds()
        
        profile = self.db_manager.load_learner_profile(learner_id) or LearnerProfile(learner_id=learner_id)
        
        reconstructed_questions = []
        known_fields = set(Question.__dataclass_fields__.keys())
        for q_data in questions:
            try:
                q_type_val = q_data.get('question_type', 'short_answer')
                if isinstance(q_type_val, str):
                    try:
                        q_type = QuestionType(q_type_val)
                    except ValueError:
                        q_type = QuestionType.SAQ
                else:
                    q_type = q_type_val

                diff_val = q_data.get('difficulty_level', 'intermediate')
                if isinstance(diff_val, str):
                    try:
                        difficulty = DifficultyLevel[diff_val.upper()]
                    except KeyError:
                        difficulty = DifficultyLevel.INTERMEDIATE
                else:
                    difficulty = diff_val

                obj_val = q_data.get('learning_objective', 'understand')
                if isinstance(obj_val, str):
                    try:
                        objective = LearningObjective[obj_val.upper()]
                    except KeyError:
                        objective = LearningObjective.UNDERSTAND
                else:
                    objective = obj_val

                clean_data = {k: v for k, v in q_data.items() if k in known_fields}
                clean_data['question_type'] = q_type
                clean_data['difficulty_level'] = difficulty
                clean_data['learning_objective'] = objective
                if 'created_timestamp' in clean_data and isinstance(clean_data['created_timestamp'], str):
                    clean_data['created_timestamp'] = datetime.fromisoformat(clean_data['created_timestamp'])

                reconstructed_questions.append(Question(**clean_data))
            except Exception as e:
                logger.error(f"Error reconstructing question {q_data.get('question_id', '?')}: {e}")
                continue

        for question in reconstructed_questions:
            user_answer = answers.get(question.question_id, "").strip()
            base_points = self._get_base_points(question.question_type)
            total_points += base_points
            
            is_correct, confidence_score = self._grade_question(question, user_answer)
            
            question_points = base_points if is_correct else 0
            if question.question_id in hints_used:
                question_points *= self.config.hint_penalty_multiplier
            
            earned_points += question_points
            
            grading_results.append({
                "question_id": question.question_id,
                "question_text": question.question_text,
                "question_type": question.question_type.value,
                "user_answer": user_answer,
                "correct_answer": question.correct_answer,
                "is_correct": is_correct,
                "confidence_score": confidence_score,
                "points_earned": question_points,
                "base_points": base_points,
                "explanation": question.explanation,
                "hint_used": question.question_id in hints_used,
                "knowledge_area": question.knowledge_area,
                "difficulty_level": question.difficulty_level.name.lower() if hasattr(question.difficulty_level, 'name') else str(question.difficulty_level),
            })

        overall_score = (earned_points / total_points * 100) if total_points > 0 else 0
        
        # Update profile and save session
        self._update_learner_profile(profile, grading_results, overall_score, time_taken)
        
        return {
            "performance_analytics": {
                "overall_score": round(overall_score, 1),
                "points_earned": round(earned_points, 1),
                "total_points": total_points,
                "questions_correct": sum(1 for r in grading_results if r['is_correct']),
                "questions_total": len(grading_results),
                "time_taken_minutes": round(time_taken / 60, 1)
            },
            "learning_analytics": self._generate_learning_analytics(grading_results),
            "adaptive_recommendations": self._generate_recommendations(grading_results, overall_score),
            "detailed_results": grading_results
        }

    def _get_base_points(self, q_type: QuestionType) -> float:
        if q_type == QuestionType.MCQ: return self.config.mcq_base_points
        if q_type == QuestionType.SAQ: return self.config.saq_base_points
        if q_type == QuestionType.ESSAY: return self.config.essay_base_points
        if q_type == QuestionType.CODE_DEBUG: return self.config.saq_base_points
        if q_type == QuestionType.CODING: return self.config.saq_base_points
        return 1.0

    def _grade_question(self, question: Question, user_answer: str) -> Tuple[bool, float]:
        if not user_answer:
            return False, 0.0

        if question.question_type in [QuestionType.MCQ, QuestionType.TRUE_FALSE]:
            is_correct = user_answer.strip().lower() == question.correct_answer.strip().lower()
            return is_correct, 1.0

        user_clean = user_answer.strip().lower()
        correct_clean = question.correct_answer.strip().lower()

        if not correct_clean:
            return False, 0.0

        # 1. Exact match
        if user_clean == correct_clean:
            return True, 1.0

        # 2. Containment: correct answer fully present in user's answer
        if correct_clean in user_clean:
            return True, 0.95

        # 3. Code-aware: normalize whitespace and strip comments/examples
        def normalize_code(s):
            lines = s.splitlines()
            lines = [l.split('#')[0].rstrip() for l in lines]
            lines = [l for l in lines if l.strip() and not l.strip().startswith(('print(', '>>>', '#', '//'))]
            return '\n'.join(l.rstrip() for l in lines).strip()

        if question.question_type in (QuestionType.CODE, QuestionType.CODE_DEBUG, QuestionType.CODING):
            user_norm = normalize_code(user_clean)
            correct_norm = normalize_code(correct_clean)
            if user_norm == correct_norm:
                return True, 1.0
            if correct_norm and correct_norm in user_norm:
                return True, 0.95
            code_sim = fuzz.token_sort_ratio(user_norm, correct_norm) / 100.0
            if code_sim >= 0.65:
                return True, code_sim
            return code_sim >= 0.5, code_sim

        # 4. Token-level containment: check if all key tokens from correct answer appear in user answer
        correct_tokens = set(correct_clean.split())
        user_tokens = set(user_clean.split())
        if correct_tokens and correct_tokens.issubset(user_tokens):
            return True, 0.9

        # 5. Fuzzy similarity fallback
        similarity = fuzz.token_sort_ratio(user_clean, correct_clean) / 100.0
        return similarity >= 0.7, similarity

    def _update_learner_profile(self, profile: LearnerProfile, results: List[Dict], 
                               score: float, time_taken: float):
        profile.total_questions_attempted += len(results)
        profile.average_score = (profile.average_score + score) / 2 if profile.average_score > 0 else score
        profile.last_assessment_date = datetime.now()
        
        if score >= 70:
            profile.streak_count += 1
        else:
            profile.streak_count = 0
            
        # Update knowledge areas
        for r in results:
            area = r['knowledge_area']
            current_mastery = profile.knowledge_areas.get(area, 0.5)
            adjustment = 0.1 if r['is_correct'] else -0.1
            profile.knowledge_areas[area] = max(0, min(1, current_mastery + adjustment))
            
        self.db_manager.save_learner_profile(profile)

    def _generate_learning_analytics(self, results: List[Dict]) -> Dict:
        return {
            "knowledge_area_analysis": self._analyze_knowledge_areas(results),
            "difficulty_breakdown": self._analyze_by_field(results, "difficulty_level"),
            "question_type_breakdown": self._analyze_by_field(results, "question_type"),
        }

    def _analyze_by_field(self, results: List[Dict], field: str) -> Dict:
        buckets = {}
        for r in results:
            key = r.get(field, "unknown")
            if isinstance(key, str):
                key = key.lower()
            if key not in buckets:
                buckets[key] = {"total": 0, "correct": 0}
            buckets[key]["total"] += 1
            if r["is_correct"]:
                buckets[key]["correct"] += 1
        return {
            k: {
                "success_rate": round(v["correct"] / v["total"] * 100),
                "total": v["total"],
                "correct": v["correct"],
            }
            for k, v in buckets.items()
        }

    def _analyze_knowledge_areas(self, results: List[Dict]) -> Dict:
        areas = {}
        for r in results:
            area = r['knowledge_area']
            if area not in areas:
                areas[area] = {"total": 0, "correct": 0}
            areas[area]["total"] += 1
            if r['is_correct']:
                areas[area]["correct"] += 1
                
        analysis = {}
        for area, stats in areas.items():
            analysis[area] = {
                "success_rate": round(stats["correct"] / stats["total"] * 100),
                "total": stats["total"],
                "correct": stats["correct"],
            }
        return analysis

    def _generate_recommendations(self, results: List[Dict], score: float) -> Dict:
        weak_areas = [r['knowledge_area'] for r in results if not r['is_correct']]
        unique_weak_areas = list(set(weak_areas))
        
        return {
            "focus_areas": unique_weak_areas[:3],
            "study_suggestions": [f"Review the fundamentals of {area}" for area in unique_weak_areas[:2]],
            "difficulty_adjustment": "Stay at current level" if 60 <= score <= 85 else ("Increase difficulty" if score > 85 else "Decrease difficulty"),
            "next_assessment_timing": "in 2 days"
        }
