import os
import sys
from typing import Optional, List, Dict, Any
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))

# Try loading langchain chroma for index endpoint
try:
    from langchain_chroma import Chroma
    from langchain_huggingface import HuggingFaceEmbeddings
    HAS_CHROMA = True
except ImportError:
    HAS_CHROMA = False

# Import our helper modules directly
from ingest import run_state_graph
from retrieve import search_vector_ids, get_embeddings, get_embedding_device
from evaluate import evaluate_attempt

app = FastAPI(
  title="Ross Notes AI Coprocessor",
  description="Persistent asynchronous Python coprocessor for text segmenting, vector indexing, and recall evaluation."
)

# --- Pydantic Request Models ---
class IngestRequest(BaseModel):
    text: str
    book_id: str
    chapter_num: int
    thread_id: Optional[str] = None

class RetrieveRequest(BaseModel):
    query: str
    book_id: str
    chapter_num: Optional[int] = None
    candidates: Optional[List[Dict[str, Any]]] = None

class EvaluateRequest(BaseModel):
    concept_title: str
    reference_answer: str
    user_answer: str
    prerequisites: Optional[List[Dict[str, Any]]] = None

class IndexRequest(BaseModel):
    chunks: List[Dict[str, Any]]

# --- Endpoints ---
@app.post("/ingest")
async def ingest_chapter(req: IngestRequest):
    """Segment and ingest chapter notes using native LangGraph StateGraph pipeline."""
    try:
        result = run_state_graph(req.text, req.book_id, req.chapter_num, thread_id=req.thread_id)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/retrieve")
async def retrieve_chunks(req: RetrieveRequest):
    """Retrieve matching chunk IDs via Vector Store or local BM25 ranking."""
    try:
        results = search_vector_ids(req.query, req.book_id, req.chapter_num, req.candidates)
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/index")
async def index_chunks(req: IndexRequest):
    """Save new chunks dynamically to ChromaDB vector store."""
    if not HAS_CHROMA:
        raise HTTPException(status_code=500, detail="Chroma DB packages not installed on Coprocessor.")
    try:
        base_dir = os.path.dirname(os.path.abspath(__file__))
        persist_directory = os.path.join(base_dir, "chroma_db")
        embeddings = get_embeddings()
        if embeddings is None:
            raise RuntimeError("Embedding dependencies are not available.")
        vector_store = Chroma(
            persist_directory=persist_directory,
            embedding_function=embeddings
        )
        texts = [c["content"] for c in req.chunks]
        metadatas = [{
            "id": c["id"],
            "book_id": c["book_id"],
            "chapter_num": c["chapter_num"],
            "chunk_type": c.get("chunk_type", "concept"),
            "tags_str": ", ".join(c.get("tags", []))
        } for c in req.chunks]
        ids = [c["id"] for c in req.chunks]
        
        vector_store.add_texts(texts=texts, metadatas=metadatas, ids=ids)
        return {"success": True, "count": len(req.chunks)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/evaluate")
async def evaluate_recall(req: EvaluateRequest):
    """Grade semantic recall of a concept card using LLM-as-a-Judge pattern."""
    try:
        result = evaluate_attempt(req.concept_title, req.reference_answer, req.user_answer, req.prerequisites)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def health_check():
    """Health check endpoint to ensure coprocessor is online."""
    return {
        "status": "ok",
        "message": "FastAPI AI Coprocessor is running persistently.",
        "llm_mode": os.environ.get("LLM_MODE", "cloud"),
        "local_llm_model": os.environ.get("LOCAL_LLM_MODEL", "local-qwen"),
        "embedding_model": os.environ.get(
            "EMBEDDING_MODEL_NAME", "sentence-transformers/all-MiniLM-L6-v2"
        ),
        "embedding_device": get_embedding_device(),
        "hf_authenticated": bool(os.environ.get("HF_TOKEN")),
        "embedding_cache_ready": os.path.exists(
            os.environ.get("HF_HOME", os.path.expanduser("~/.cache/huggingface"))
        )
    }

if __name__ == "__main__":
    import uvicorn
    # Get port from environment or default to 8000
    port = int(os.environ.get("COPROCESSOR_PORT", 8000))
    uvicorn.run(app, host="127.0.0.1", port=port)
