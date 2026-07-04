"""
File-backed NumPy vector store.
Stores embeddings as .npy arrays and metadata as JSON.
Supports add, search, delete, and persist operations.
"""
import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np

from .embedding_service import get_embedding_service

logger = logging.getLogger(__name__)

STORE_DIR = Path(os.getenv("RAG_STORE_DIR", "data/rag"))


class VectorStore:
    def __init__(self, namespace: str = "default"):
        self.namespace = namespace
        self._store_dir = STORE_DIR / namespace
        self._store_dir.mkdir(parents=True, exist_ok=True)

        self._vectors_path = self._store_dir / "vectors.npy"
        self._meta_path = self._store_dir / "metadata.json"

        self._vectors: np.ndarray = np.zeros((0, 384), dtype=np.float32)
        self._metadata: List[Dict[str, Any]] = []
        self._load()

    # ── persistence ────────────────────────────────────────────────────

    def _load(self) -> None:
        if self._vectors_path.exists() and self._meta_path.exists():
            try:
                self._vectors = np.load(str(self._vectors_path))
                with open(self._meta_path, "r", encoding="utf-8") as f:
                    self._metadata = json.load(f)
                logger.info(f"[RAG:{self.namespace}] Loaded {len(self._metadata)} documents")
            except Exception as e:
                logger.warning(f"[RAG:{self.namespace}] Load failed, starting fresh: {e}")
                self._vectors = np.zeros((0, 384), dtype=np.float32)
                self._metadata = []

    def save(self) -> None:
        try:
            np.save(str(self._vectors_path), self._vectors)
            with open(self._meta_path, "w", encoding="utf-8") as f:
                json.dump(self._metadata, f, default=str, ensure_ascii=False)
            logger.info(f"[RAG:{self.namespace}] Saved {len(self._metadata)} documents")
        except Exception as e:
            logger.error(f"[RAG:{self.namespace}] Save failed: {e}")

    # ── indexing ───────────────────────────────────────────────────────

    def add_documents(self, documents: List[Dict[str, Any]]) -> int:
        """
        Add documents to the store.
        Each document must have a 'text' key (used for embedding)
        and optionally 'id', 'source', and arbitrary metadata.
        Returns count of newly added documents.
        """
        if not documents:
            return 0

        svc = get_embedding_service()
        texts = [d["text"] for d in documents]
        new_vectors = svc.batch_encode(texts)

        self._vectors = np.vstack([self._vectors, new_vectors]) if len(self._vectors) else new_vectors
        self._metadata.extend(documents)
        self.save()
        return len(documents)

    def clear(self) -> None:
        self._vectors = np.zeros((0, 384), dtype=np.float32)
        self._metadata = []
        self.save()

    # ── retrieval ──────────────────────────────────────────────────────

    def search(
        self,
        query: str,
        top_k: int = 5,
        min_score: float = 0.3,
        source_filter: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Semantic search — returns top_k most similar documents."""
        if len(self._metadata) == 0:
            return []

        svc = get_embedding_service()
        query_vec = svc.encode(query).reshape(1, -1)

        # Cosine similarity (vectors are normalized, so dot product == cosine sim)
        scores = (self._vectors @ query_vec.T).flatten()

        if source_filter:
            mask = np.array(
                [1.0 if d.get("source") == source_filter else 0.0 for d in self._metadata]
            )
            scores = scores * mask

        top_indices = np.argsort(scores)[::-1][:top_k]

        results = []
        for idx in top_indices:
            score = float(scores[idx])
            if score < min_score:
                continue
            doc = dict(self._metadata[idx])
            doc["_score"] = round(score, 4)
            results.append(doc)

        return results

    @property
    def size(self) -> int:
        return len(self._metadata)


# ── Namespace registry ─────────────────────────────────────────────────────────

_stores: Dict[str, VectorStore] = {}


def get_store(namespace: str = "default") -> VectorStore:
    if namespace not in _stores:
        _stores[namespace] = VectorStore(namespace)
    return _stores[namespace]
