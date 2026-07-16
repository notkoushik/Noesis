import os
import sys
from typing import Optional, List, Dict, Any
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

# Ensure the root directory and scripts directory are in the Python system path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "scripts"))

# Load environment variables
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

from app.database import connect_db, disconnect_db

# Try loading langchain chroma for index endpoint
try:
    from langchain_chroma import Chroma
    from langchain_huggingface import HuggingFaceEmbeddings
    HAS_CHROMA = True
except ImportError:
    HAS_CHROMA = False

from scripts.ingest import run_state_graph
from scripts.retrieve import search_vector_ids, get_embeddings
from scripts.evaluate import evaluate_attempt

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Connect to Prisma client
    await connect_db()
    print("Connected to PostgreSQL database via Prisma client.")
    yield
    # Shutdown: Disconnect Prisma client
    await disconnect_db()
    print("Disconnected database.")

app = FastAPI(
    title="Ross Notes Unified Python Backend",
    description="FastAPI backend migrating user auth, SM-2 spacing, recall logs, and vector indexing into a single Python server.",
    lifespan=lifespan
)

# Custom dynamic CORS middleware to support VPN/network IP connection origins with credentials
class DynamicCORSMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        origin = request.headers.get("origin")
        if request.method == "OPTIONS":
            response = Response(content="OK", media_type="text/plain", status_code=200)
        else:
            response = await call_next(request)
            
        if origin:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Access-Control-Allow-Credentials"] = "true"
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS, PATCH, HEAD"
            response.headers["Access-Control-Allow-Headers"] = request.headers.get("Access-Control-Request-Headers", "*")
            response.headers["Access-Control-Expose-Headers"] = "*"
        return response

app.add_middleware(DynamicCORSMiddleware)

# Import and include routers
from app.routes import auth, books, concepts, notes, ai, assignments

app.include_router(auth.router)
app.include_router(books.router)
app.include_router(concepts.router)
app.include_router(notes.router)
app.include_router(ai.router)
app.include_router(assignments.router)

# --- Legacy/Coprocessor Request Models ---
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

# --- Legacy/Coprocessor Endpoints ---

@app.post("/ingest")
async def coprocessor_ingest(req: IngestRequest):
    """Segment and ingest chapter notes using native LangGraph StateGraph pipeline."""
    try:
        result = run_state_graph(req.text, req.book_id, req.chapter_num, thread_id=req.thread_id)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/retrieve")
async def coprocessor_retrieve(req: RetrieveRequest):
    """Retrieve matching chunk IDs via Vector Store or local BM25 ranking."""
    try:
        results = search_vector_ids(req.query, req.book_id, req.chapter_num, req.candidates)
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/index")
async def coprocessor_index(req: IndexRequest):
    """Save new chunks dynamically to ChromaDB vector store."""
    if not HAS_CHROMA:
        raise HTTPException(status_code=500, detail="Chroma DB packages not installed on Coprocessor.")
    try:
        base_dir = os.path.dirname(os.path.abspath(__file__))
        persist_directory = os.path.join(base_dir, "scripts", "chroma_db")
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
async def coprocessor_evaluate(req: EvaluateRequest):
    """Grade semantic recall of a concept card using LLM-as-a-Judge pattern."""
    try:
        result = evaluate_attempt(req.concept_title, req.reference_answer, req.user_answer, req.prerequisites)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def coprocessor_health():
    """Health check endpoint to ensure server is online."""
    return {"status": "ok", "message": "Unified Python FastAPI server is healthy."}

@app.get("/")
async def root():
    return {"message": "Ross Notes API Server running on FastAPI"}

if __name__ == "__main__":
    import uvicorn
    # Start on port 5000 directly to replace server.js!
    uvicorn.run("server:app", host="0.0.0.0", port=5000, reload=True)
