import os
import time
from typing import Dict, List, Optional

from fastapi import Request, HTTPException
from starlette.middleware.base import BaseHTTPMiddleware
import logging

logger = logging.getLogger(__name__)


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Sliding-window rate limiting middleware, user-level, IP-level, and role-based.

    Backed by Redis (REDIS_URL) when available so limits are enforced correctly
    across multiple uvicorn workers/containers. Falls back to an in-process
    counter for local dev without Redis — that fallback is per-worker only and
    should not be relied on in a multi-worker deployment.
    """

    def __init__(self, app, requests_per_minute: int = 60):
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        self.visit_counts: Dict[str, List[float]] = {}
        self._redis = None
        redis_url = os.getenv("REDIS_URL")
        if redis_url:
            try:
                import redis.asyncio as redis_asyncio
                self._redis = redis_asyncio.from_url(redis_url, decode_responses=True)
                logger.info("[RATE_LIMIT] Using Redis-backed rate limiting.")
            except ImportError:
                logger.warning("[RATE_LIMIT] REDIS_URL set but redis package not installed — falling back to in-memory (per-worker) limiting.")
        else:
            logger.warning("[RATE_LIMIT] REDIS_URL not set — using in-memory (per-worker) limiting, not safe across multiple workers.")

    async def _check_and_increment_redis(self, client_id: str, limit: int, window: int = 60) -> Optional[int]:
        """Returns remaining requests, or None if the request should be rejected."""
        key = f"ratelimit:{client_id}"
        count = await self._redis.incr(key)
        if count == 1:
            await self._redis.expire(key, window)
        if count > limit:
            return None
        return limit - count

    def _check_and_increment_memory(self, client_id: str, limit: int, window: int = 60) -> Optional[int]:
        current_time = time.time()
        bucket = self.visit_counts.setdefault(client_id, [])
        bucket[:] = [t for t in bucket if current_time - t < window]
        if len(bucket) >= limit:
            return None
        bucket.append(current_time)
        return limit - len(bucket)

    async def dispatch(self, request: Request, call_next):
        if request.url.path == "/health":
            return await call_next(request)

        client_id = request.state.user.get("_id") if hasattr(request.state, "user") else request.client.host

        limit = self.requests_per_minute
        if hasattr(request.state, "user"):
            role = request.state.user.get("role", "candidate")
            if role == "admin":
                return await call_next(request)
            elif role == "recruiter":
                limit = 120

        if self._redis is not None:
            remaining = await self._check_and_increment_redis(str(client_id), limit)
        else:
            remaining = self._check_and_increment_memory(str(client_id), limit)

        if remaining is None:
            logger.warning(f"Rate limit exceeded for client {client_id}")
            raise HTTPException(status_code=429, detail="Too many requests. Please slow down.")

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(limit)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response
