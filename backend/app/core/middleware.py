from fastapi import Request, HTTPException
from starlette.middleware.base import BaseHTTPMiddleware
import time
from typing import Dict, List
import logging

logger = logging.getLogger(__name__)

class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Enterprise-grade Rate Limiting Middleware.
    Supports user-level, IP-level, and role-based thresholds.
    """
    
    def __init__(self, app, requests_per_minute: int = 60):
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        # In production, use Redis for distributed rate limiting
        self.visit_counts: Dict[str, List[float]] = {}

    async def dispatch(self, request: Request, call_next):
        # 1. Identify Client (User ID or IP)
        # Assuming user_id is injected into request state by AuthMiddleware
        client_id = request.state.user.get("_id") if hasattr(request.state, "user") else request.client.host
        
        # 2. Exclude health checks
        if request.url.path == "/health":
            return await call_next(request)

        # 3. Apply Thresholds (Role-based logic)
        limit = self.requests_per_minute
        if hasattr(request.state, "user"):
            role = request.state.user.get("role", "candidate")
            if role == "admin":
                return await call_next(request) # Admins are exempt
            elif role == "recruiter":
                limit = 120 # Recruiters get higher limits

        # 4. Sliding Window Rate Limiting
        current_time = time.time()
        if client_id not in self.visit_counts:
            self.visit_counts[client_id] = []
            
        # Clean up old timestamps
        self.visit_counts[client_id] = [t for t in self.visit_counts[client_id] if current_time - t < 60]
        
        if len(self.visit_counts[client_id]) >= limit:
            logger.warning(f"Rate limit exceeded for client {client_id}")
            raise HTTPException(
                status_code=429, 
                detail="Too many requests. Please slow down."
            )
            
        self.visit_counts[client_id].append(current_time)
        
        # 5. Add headers
        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(limit)
        response.headers["X-RateLimit-Remaining"] = str(limit - len(self.visit_counts[client_id]))
        
        return response
