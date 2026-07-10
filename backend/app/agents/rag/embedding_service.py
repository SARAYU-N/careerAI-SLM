"""
Sentence-transformer embedding service using all-MiniLM-L6-v2.
Provides encode() and batch_encode() methods.
"""
import logging
import os
from typing import List

import numpy as np

logger = logging.getLogger(__name__)

EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")
EMBEDDING_DIM = 384  # all-MiniLM-L6-v2 output dimension


class EmbeddingService:
    _instance = None
    _model = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def _load_model(self):
        if self._model is not None:
            return
        try:
            # Resume matching already loads all-MiniLM-L6-v2 as a process-wide
            # singleton — reuse it instead of holding a second ~90MB copy in memory.
            from app.services.resume.matching import _get_model as _get_matching_model, _model_name as _matching_model_name
            if EMBEDDING_MODEL == _matching_model_name:
                logger.info(f"[RAG] Reusing shared embedding model: {EMBEDDING_MODEL}")
                self._model = _get_matching_model()
                return
        except ImportError:
            pass

        try:
            from sentence_transformers import SentenceTransformer
            logger.info(f"[RAG] Loading embedding model: {EMBEDDING_MODEL}")
            self._model = SentenceTransformer(EMBEDDING_MODEL)
            logger.info("[RAG] Embedding model loaded")
        except ImportError:
            logger.error("[RAG] sentence-transformers not installed")
            raise
        except Exception as e:
            logger.error(f"[RAG] Failed to load embedding model: {e}")
            raise

    def encode(self, text: str) -> np.ndarray:
        """Encode a single text string to a normalized embedding vector."""
        self._load_model()
        vec = self._model.encode(text, normalize_embeddings=True)
        return vec.astype(np.float32)

    def batch_encode(self, texts: List[str], batch_size: int = 32) -> np.ndarray:
        """Encode a list of texts. Returns shape (n, EMBEDDING_DIM)."""
        self._load_model()
        if not texts:
            return np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
        vectors = self._model.encode(
            texts,
            batch_size=batch_size,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        return vectors.astype(np.float32)

    @property
    def dimension(self) -> int:
        return EMBEDDING_DIM


# Module-level singleton
_embedding_service: EmbeddingService | None = None


def get_embedding_service() -> EmbeddingService:
    global _embedding_service
    if _embedding_service is None:
        _embedding_service = EmbeddingService()
    return _embedding_service
