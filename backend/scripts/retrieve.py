import os
import sys
import json
import re
from functools import lru_cache
from typing import List, Dict, Any, Optional

try:
    from rank_bm25 import BM25Okapi
    HAS_BM25 = True
except ImportError:
    HAS_BM25 = False

try:
    from langchain_chroma import Chroma
    from langchain_huggingface import HuggingFaceEmbeddings
    HAS_CHROMA = True
except ImportError:
    HAS_CHROMA = False

EMBEDDING_MODEL_NAME = os.environ.get(
    "EMBEDDING_MODEL_NAME", "sentence-transformers/all-MiniLM-L6-v2"
)

def get_embedding_device():
    """Use CUDA when the installed PyTorch build supports it; otherwise CPU."""
    requested = os.environ.get("EMBEDDING_DEVICE", "auto").lower()
    if requested in {"cpu", "cuda"}:
        return requested
    try:
        import torch
        return "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:
        return "cpu"

@lru_cache(maxsize=1)
def get_embeddings():
    """Load the embedding model once per coprocessor process."""
    if not HAS_CHROMA:
        return None
    model_kwargs = {}
    hf_token = os.environ.get("HF_TOKEN")
    if hf_token:
        model_kwargs["token"] = hf_token
    device = get_embedding_device()
    model_kwargs["device"] = device
    print(f"Loading embedding model once: {EMBEDDING_MODEL_NAME} on {device}", file=sys.stderr)
    return HuggingFaceEmbeddings(
        model_name=EMBEDDING_MODEL_NAME,
        model_kwargs=model_kwargs
    )

@lru_cache(maxsize=1)
def get_vector_store():
    """Reuse the Chroma connection instead of reopening it for every query."""
    if not HAS_CHROMA:
        return None
    base_dir = os.path.dirname(os.path.abspath(__file__))
    persist_directory = os.path.join(base_dir, "chroma_db")
    if not os.path.exists(persist_directory):
        return None
    return Chroma(
        persist_directory=persist_directory,
        embedding_function=get_embeddings()
    )

def tokenize(text: str) -> List[str]:
    """Tokenize text into lowercase words for keyword matching."""
    text = text.lower()
    return re.findall(r'\w+', text)

def search_bm25_candidates(query_str: str, candidates: List[Dict[str, Any]]) -> List[str]:
    """Ranks candidates locally using BM25Okapi and returns their string IDs."""
    if not candidates:
        return []

    if not HAS_BM25:
        # Fallback to simple substring match ranker if package is missing
        print("⚠️ rank_bm25 not installed, falling back to substring overlap...", file=sys.stderr)
        query_tokens = set(tokenize(query_str))
        scored = []
        for c in candidates:
            content_tokens = set(tokenize(c.get("content", "")))
            intersection = query_tokens.intersection(content_tokens)
            score = len(intersection)
            scored.append((score, c["id"]))
        scored.sort(key=lambda x: x[0], reverse=True)
        return [item[1] for item in scored[:3]]

    corpus_tokens = [tokenize(c.get("content", "")) for c in candidates]
    bm25 = BM25Okapi(corpus_tokens)
    query_tokens = tokenize(query_str)
    scores = bm25.get_scores(query_tokens)

    scored_candidates = []
    for idx, score in enumerate(scores):
        scored_candidates.append((score, candidates[idx]["id"]))

    scored_candidates.sort(key=lambda x: x[0], reverse=True)
    return [item[1] for item in scored_candidates[:3]]

def search_vector_ids(query_str: str, book_id: str, chapter_num: Optional[int] = None, candidates: List[Dict[str, Any]] = None) -> List[str]:
    """Retrieves matched chunk IDs using true Semantic Vector Search via ChromaDB."""
    base_dir = os.path.dirname(os.path.abspath(__file__))
    persist_directory = os.path.join(base_dir, "chroma_db")

    if not HAS_CHROMA or not os.path.exists(persist_directory):
        print("ChromaDB not initialized, falling back to local BM25 candidates...", file=sys.stderr)
        return search_bm25_candidates(query_str, candidates or [])

    try:
        vector_store = get_vector_store()
        if vector_store is None:
            return search_bm25_candidates(query_str, candidates or [])

        if chapter_num and chapter_num > 0:
            filter_dict = {
                "$and": [
                    {"book_id": book_id},
                    {"chapter_num": chapter_num}
                ]
            }
        else:
            filter_dict = {"book_id": book_id}

        results = vector_store.similarity_search(
            query_str,
            k=4,
            filter=filter_dict
        )

        if not results:
            print("Vector search returned zero results, checking candidates fallback...", file=sys.stderr)
            return search_bm25_candidates(query_str, candidates or [])

        chunk_ids = [doc.metadata.get("id") for doc in results if doc.metadata and doc.metadata.get("id")]
        return chunk_ids
    except Exception as e:
        print(f"Error during Vector Search: {e}", file=sys.stderr)
        return search_bm25_candidates(query_str, candidates or [])

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: python retrieve.py <query> <book_id> [chapter_num]"}))
        sys.exit(1)

    query = sys.argv[1]
    book_id = sys.argv[2]
    chapter_num = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] else None

    # CLI test run assumes no candidates
    results = search_vector_ids(query, book_id, chapter_num, [])
    print(json.dumps(results))
