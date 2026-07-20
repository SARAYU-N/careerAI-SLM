import os

from celery import Celery

# Minimal Celery app for the optional async profile
# (docker-compose --profile async up). No tasks are registered yet — decorate
# functions with @celery_app.task as async features are built out.
celery_app = Celery(
    "career_platform",
    broker=os.getenv("CELERY_BROKER_URL", os.getenv("REDIS_URL", "redis://redis:6379/0")),
    backend=os.getenv("CELERY_RESULT_BACKEND", os.getenv("REDIS_URL", "redis://redis:6379/0")),
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
)
