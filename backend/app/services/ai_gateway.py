"""
ai_gateway.py — Centralized AI Orchestration Layer.

Routing (simplified):
  1. All tasks → OllamaProvider (qwen3:8b local)
  2. If Ollama fails → Gemini cloud fallback (unless task is local-only)

Handles: provider abstraction, token tracking, caching, and observability.
All AI calls — sync and async — must flow through this class.
"""

import os
import uuid
import time
import hashlib
import logging
from typing import Any, Dict, Optional
from google import genai
from app.core.database import get_db
from datetime import datetime

logger = logging.getLogger(__name__)

_LOCAL_ONLY_TASKS: frozenset = frozenset({
    "resume_learning_plan",
    "resume_analysis",
    "resume_skill_gap",
})

# Synchronous, user-facing generation tasks where a candidate is actively
# waiting on the response: route straight to Gemini instead of sitting out an
# Ollama timeout first (Ollama stays as the fallback if Gemini fails).
_CLOUD_FIRST_TASKS: frozenset = frozenset({
    "skill_mcq_gen",
    "code_debug_gen",
    "coding_question_gen",
})

# Substrings that mark a Gemini error as transient and worth one retry.
_TRANSIENT_GEMINI_ERRORS = ("503", "500", "429", "unavailable", "overloaded", "deadline", "timeout", "resource_exhausted")

# Shorter Ollama timeout (seconds) for lightweight tasks — fail fast, fallback to Gemini
_TASK_TIMEOUT: Dict[str, int] = {
    "jd_skill_extraction": 60,
    "resume_skill_extraction": 45,
    "interview_followup": 60,
    "interview_question": 90,
}

_FEATURE_MAP = {
    "jd_skill_extraction": "skill_extraction",
    "resume_skill_extraction": "skill_extraction",
    "benchmark": "jd_benchmark",
    "resume_learning_plan": "learning_plans",
    "assessment_question_gen": "assessment_generation",
    "interview_question_generation": "interview_question_generation",
    "interview_question": "interview_question",
    "interview_followup": "interview_followup",
    "interview_analysis": "interview_analysis",
    "interview_evaluation": "interview_evaluation",
    "INTERVIEW_EVAL": "interview_evaluation",
}


class AIGateway:
    """
    Centralized AI Orchestration Layer.
    Two-tier routing: OllamaProvider (local) → Gemini (cloud fallback).
    """

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(AIGateway, cls).__new__(cls)
            cls._instance._setup()
        return cls._instance

    def _setup(self):
        self.gemini_api_key = os.getenv("GEMINI_API_KEY")
        self.gemini_model = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")
        if self.gemini_api_key:
            try:
                self.gemini_client = genai.Client(api_key=self.gemini_api_key)
                logger.info("AI Gateway: Gemini client initialized.")
            except Exception as e:
                self.gemini_client = None
                logger.error("AI Gateway: Failed to initialize Gemini client: %s", e)
        else:
            self.gemini_client = None
            logger.warning("AI Gateway: GEMINI_API_KEY not found — cloud fallback disabled.")

    @staticmethod
    def _prompt_hash(prompt: str) -> str:
        return hashlib.sha256(prompt.encode("utf-8")).hexdigest()

    # ------------------------------------------------------------------
    # Async path
    # ------------------------------------------------------------------

    async def generate_content(
        self,
        prompt: str,
        user_id: str,
        task_type: str,
        use_cache: bool = True,
    ) -> Dict[str, Any]:
        db = get_db()
        ts = datetime.utcnow()
        prompt_hash = self._prompt_hash(prompt)
        request_id = str(uuid.uuid4())[:8]
        feature_name = _FEATURE_MAP.get(task_type, task_type)

        from app.services.ai.qwen_provider import ollama_provider
        model = ollama_provider.model

        logger.info(
            "[AI_ROUTER] task=%s | feature=%s | model=%s | req=%s",
            task_type, feature_name, model, request_id,
        )

        # 1. Cache check
        if use_cache:
            cached = await db.ai_cache.find_one({
                "prompt_hash": prompt_hash,
                "model": model,
            })
            if cached and (ts - cached["timestamp"]).total_seconds() < 3600:
                logger.info("AI_CALL | cache=hit | task=%s | user=%s", task_type, user_id)
                return cached["response"]

        start_time = time.time()

        # 2. Try Ollama (local)
        result = await self._call_ollama_async(ollama_provider, prompt, task_type, request_id)

        if result and not result.get("fallback"):
            latency = int((time.time() - start_time) * 1000)
            result["usage"]["latency_ms"] = latency

            logger.info(
                "AI_CALL | provider=ollama | task=%s | user=%s | tokens=%d | latency_ms=%d",
                task_type, user_id, result["usage"].get("tokens", 0), latency,
            )

            await db.llm_usage.insert_one({
                "user_id": user_id, "task_type": task_type,
                "tokens": result["usage"].get("tokens", 0),
                "latency_ms": latency, "timestamp": ts, "cost_estimate": 0.0,
            })
            if use_cache:
                await db.ai_cache.update_one(
                    {"prompt_hash": prompt_hash, "model": model},
                    {"$set": {"response": result, "timestamp": ts, "user_id": user_id}},
                    upsert=True,
                )
            return result

        # 3. Block cloud fallback for local-only tasks
        if task_type in _LOCAL_ONLY_TASKS:
            logger.warning("AI_CALL | task=%s | local_only=True | fallback_blocked", task_type)
            return {"error": "local_only: cloud fallback blocked", "fallback": True}

        # 4. Gemini fallback
        logger.warning("[AI_FALLBACK] ollama→gemini | task=%s | req=%s", task_type, request_id)
        return await self._call_gemini_async(prompt, task_type, user_id, ts, start_time, prompt_hash, use_cache, request_id)

    async def _call_ollama_async(self, provider, prompt, task_type, request_id):
        try:
            import asyncio
            is_avail = await asyncio.to_thread(provider.is_available)
            if not is_avail:
                logger.warning("[OLLAMA] unavailable | task=%s | req=%s", task_type, request_id)
                return None
            task_timeout = _TASK_TIMEOUT.get(task_type)
            saved_timeout = None
            if task_timeout and task_timeout != provider.timeout:
                saved_timeout = provider.timeout
                provider.timeout = task_timeout
            try:
                result = await asyncio.to_thread(provider.generate_text, prompt=prompt)
            finally:
                if saved_timeout is not None:
                    provider.timeout = saved_timeout
            if result.get("fallback") or result.get("error"):
                logger.warning("[OLLAMA] generation_error | task=%s | error=%s", task_type, result.get("error"))
                return None
            return result
        except Exception as e:
            logger.warning("[OLLAMA] exception | task=%s | error=%s", task_type, e)
            return None

    async def _call_gemini_async(self, prompt, task_type, user_id, ts, start_time, prompt_hash, use_cache, request_id):
        try:
            if not self.gemini_client:
                raise ValueError("Gemini client not configured")

            response = await self.gemini_client.aio.models.generate_content(
                model=self.gemini_model, contents=prompt,
            )
            text = response.text
            tokens = len(prompt + text) // 4
            latency = int((time.time() - start_time) * 1000)

            result = {
                "text": text, "provider": "gemini",
                "model": self.gemini_model,
                "usage": {"tokens": tokens, "latency_ms": latency},
            }

            logger.info(
                "AI_CALL | provider=gemini | task=%s | user=%s | tokens=%d | latency_ms=%d",
                task_type, user_id, tokens, latency,
            )

            db = get_db()
            await db.llm_usage.insert_one({
                "user_id": user_id, "task_type": task_type,
                "tokens": tokens, "latency_ms": latency,
                "timestamp": ts, "cost_estimate": (tokens / 1000) * 0.00035,
            })
            if use_cache:
                await db.ai_cache.update_one(
                    {"prompt_hash": prompt_hash, "model": self.gemini_model},
                    {"$set": {"response": result, "timestamp": ts, "user_id": user_id}},
                    upsert=True,
                )
            return result

        except Exception as e:
            latency = int((time.time() - start_time) * 1000)
            logger.error(
                "AI_CALL | provider=gemini | task=%s | error=%s | latency_ms=%d",
                task_type, type(e).__name__, latency,
            )
            return {"error": str(e), "fallback": True}

    # ------------------------------------------------------------------
    # Sync path
    # ------------------------------------------------------------------

    def generate_content_sync(
        self,
        prompt: str,
        user_id: str,
        task_type: str,
        config: Optional[Any] = None,
    ) -> Dict[str, Any]:
        ts = datetime.utcnow()
        start_time = time.time()
        request_id = str(uuid.uuid4())[:8]
        feature_name = _FEATURE_MAP.get(task_type, task_type)

        from app.services.ai.qwen_provider import ollama_provider
        model = ollama_provider.model

        logger.info(
            "[AI_ROUTER] task=%s | feature=%s | model=%s | req=%s",
            task_type, feature_name, model, request_id,
        )

        # 1. Cloud-first tasks: candidate is waiting synchronously — try Gemini
        #    immediately rather than waiting out an Ollama timeout per call.
        cloud_first = task_type in _CLOUD_FIRST_TASKS and self.gemini_client is not None
        if cloud_first:
            result = self._call_gemini_sync(prompt, config, task_type, user_id, ts, start_time, request_id)
            if not result.get("fallback"):
                return result
            logger.warning("[AI_FALLBACK] gemini→ollama | task=%s | req=%s", task_type, request_id)

        # 2. Try Ollama (local)
        result = self._call_ollama_sync(ollama_provider, prompt, config, task_type, request_id)

        if result and not result.get("fallback"):
            latency = int((time.time() - start_time) * 1000)
            logger.info(
                "AI_CALL | provider=ollama | task=%s | user=%s | tokens=%d | latency_ms=%d",
                task_type, user_id, result.get("usage", {}).get("tokens", 0), latency,
            )
            return result

        if cloud_first:
            # Gemini already failed above — nothing left to fall back to.
            return {"error": "all providers failed", "fallback": True}

        # 3. Block cloud fallback for local-only tasks
        if task_type in _LOCAL_ONLY_TASKS:
            logger.warning("AI_CALL | task=%s | local_only=True | fallback_blocked", task_type)
            return {"error": "local_only: cloud fallback blocked", "fallback": True}

        # 4. Gemini fallback
        logger.warning("[AI_FALLBACK] ollama→gemini | task=%s | req=%s", task_type, request_id)
        return self._call_gemini_sync(prompt, config, task_type, user_id, ts, start_time, request_id)

    def _call_ollama_sync(self, provider, prompt, config, task_type, request_id):
        try:
            if not provider.is_available():
                logger.warning("[OLLAMA] unavailable | task=%s | req=%s", task_type, request_id)
                return None
            task_timeout = _TASK_TIMEOUT.get(task_type)
            saved_timeout = None
            if task_timeout and task_timeout != provider.timeout:
                saved_timeout = provider.timeout
                provider.timeout = task_timeout
            try:
                temp = getattr(config, "temperature", 0.7) if config else 0.7
                max_tok = getattr(config, "max_output_tokens", 4096) if config else 4096
                resp_fmt = None
                if config and getattr(config, "response_mime_type", None) == "application/json":
                    resp_fmt = "json"
                result = provider.generate_text(
                    prompt=prompt, temperature=temp,
                    max_tokens=max_tok, response_format=resp_fmt,
                )
            finally:
                if saved_timeout is not None:
                    provider.timeout = saved_timeout
            if result.get("fallback") or result.get("error"):
                logger.warning("[OLLAMA] generation_error | task=%s | error=%s", task_type, result.get("error"))
                return None
            tokens = result.get("usage", {}).get("tokens", 0)
            if tokens < 50:
                logger.warning("[OLLAMA] response_too_short | task=%s | tokens=%d | falling_back", task_type, tokens)
                return None
            return result
        except Exception as e:
            logger.warning("[OLLAMA] exception | task=%s | error=%s", task_type, e)
            return None

    def _call_gemini_sync(self, prompt, config, task_type, user_id, ts, start_time, request_id):
        if not self.gemini_client:
            logger.warning("AI_CALL | gemini_not_configured | task=%s", task_type)
            return {"error": "Gemini client not configured", "fallback": True}

        last_error = None
        for attempt in (1, 2):
            try:
                kwargs: Dict[str, Any] = {"model": self.gemini_model, "contents": prompt}
                if config is not None:
                    kwargs["config"] = config

                response = self.gemini_client.models.generate_content(**kwargs)
                text = response.text
                tokens = len(prompt + text) // 4
                latency = int((time.time() - start_time) * 1000)

                logger.info(
                    "AI_CALL | provider=gemini | task=%s | user=%s | tokens=%d | latency_ms=%d",
                    task_type, user_id, tokens, latency,
                )
                return {
                    "text": text, "provider": "gemini",
                    "model": self.gemini_model,
                    "usage": {"tokens": tokens, "latency_ms": latency},
                }
            except Exception as e:
                last_error = e
                latency = int((time.time() - start_time) * 1000)
                transient = any(m in str(e).lower() for m in _TRANSIENT_GEMINI_ERRORS)
                logger.error(
                    "AI_CALL | provider=gemini | task=%s | attempt=%d | error=%s | transient=%s | latency_ms=%d",
                    task_type, attempt, type(e).__name__, transient, latency,
                )
                if not transient or attempt == 2:
                    break
                time.sleep(2)
        return {"error": str(last_error), "fallback": True}


ai_gateway = AIGateway()
