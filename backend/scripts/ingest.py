import os
import sys
import json
import re
import urllib.request
import urllib.error
import hashlib
import uuid
from typing import List, Dict, Any, TypedDict, Optional, Literal
from pydantic import BaseModel, Field
from langgraph.graph import StateGraph, START, END

# Ensure we have access to Gemini API
try:
    import google.generativeai as genai
    HAS_GEMINI_SDK = True
except ImportError:
    HAS_GEMINI_SDK = False

# LangGraph state representation
class IngestionState(TypedDict):
    raw_text: str
    book_id: str
    chapter_num: int
    chunks: List[Dict[str, Any]]
    edges: List[Dict[str, Any]]
    errors: List[str]
    retry_count: int
    success: bool
    payload: Optional[Dict[str, Any]]

# Simple model classes for structured parsing validation
class ChunkModel(BaseModel):
    id: Optional[str] = Field(
        None,
        description="A stable lowercase unique string identifier for this concept node, e.g. 'bayes_theorem' or 'conditional_prob'. Use snake_case."
    )
    chunk_type: Literal['concept', 'formula', 'chapter', 'problem', 'definition', 'theorem', 'example'] = Field(
        ...,
        description="The classification type of this study segment. Must be strictly one of: 'concept', 'formula', 'chapter', 'problem', 'definition', 'theorem', 'example'."
    )
    content: str = Field(
        ...,
        description="The actual text content. All mathematical equations or symbols must be enclosed in LaTeX tags ($ for inline, $$ for block formulas)."
    )
    tags: List[str] = Field(
        ...,
        description="Relevant topic tags or keywords."
    )
    title: str = Field(
        ...,
        description="Descriptive, concise title of the chunk."
    )

class EdgeModel(BaseModel):
    source_id: str = Field(
        ...,
        description="The id or title of the source concept node (the child that has a dependency)."
    )
    target_id: str = Field(
        ...,
        description="The id or title of the target concept node (the parent/prerequisite concept)."
    )
    relation: Literal['depends_on', 'belongs_to', 'uses', 'extends', 'example_of', 'similar_to', 'opposite_of'] = Field(
        'depends_on',
        description="The relationship type between the nodes."
    )

class IngestionOutputModel(BaseModel):
    chunks: List[ChunkModel] = Field(
        ...,
        description="The list of parsed, structured textbook chunks (nodes)."
    )
    edges: List[EdgeModel] = Field(
        default=[],
        description="The list of conceptual dependencies / relationships between these chunks."
    )

GEMINI_INGESTION_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "chunks": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "id": {
                        "type": "STRING",
                        "description": "A stable lowercase unique string identifier for this concept node, e.g. 'bayes_theorem' or 'conditional_prob'. Use snake_case."
                    },
                    "chunk_type": {
                        "type": "STRING",
                        "enum": ["concept", "formula", "chapter", "problem", "definition", "theorem", "example"],
                        "description": "The classification type of this study segment."
                    },
                    "content": {
                        "type": "STRING",
                        "description": "The actual text content. All mathematical equations or symbols must be enclosed in LaTeX tags ($ for inline, $$ for block formulas)."
                    },
                    "tags": {
                        "type": "ARRAY",
                        "items": {
                            "type": "STRING"
                        },
                        "description": "Relevant topic tags or keywords."
                    },
                    "title": {
                        "type": "STRING",
                        "description": "Descriptive, concise title of the chunk."
                    }
                },
                "required": ["chunk_type", "content", "tags", "title"]
            },
            "description": "The list of parsed, structured textbook chunks (nodes)."
        },
        "edges": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "source_id": {
                        "type": "STRING",
                        "description": "The id or title of the source concept node (the child that has a dependency)."
                    },
                    "target_id": {
                        "type": "STRING",
                        "description": "The id or title of the target concept node (the parent/prerequisite concept)."
                    },
                    "relation": {
                        "type": "STRING",
                        "enum": ["depends_on", "belongs_to", "uses", "extends", "example_of", "similar_to", "opposite_of"],
                        "description": "The relationship type between the nodes."
                    }
                },
                "required": ["source_id", "target_id", "relation"]
            },
            "description": "The list of conceptual dependencies / relationships between these chunks."
        }
    },
    "required": ["chunks", "edges"]
}



def call_gemini(prompt: str, response_schema: Any = None) -> str:
    """Helper to call Gemini API with error handling for rate limits."""
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY environment variable not set")
    
    if not HAS_GEMINI_SDK:
        raise ImportError("google-generativeai package is not installed")
        
    genai.configure(api_key=api_key)
    
    # We will use gemini-2.5-flash as the primary reasoning model
    model_name = "gemini-2.5-flash"
    
    generation_config = None
    if response_schema:
        generation_config = genai.GenerationConfig(
            response_mime_type="application/json",
            response_schema=response_schema
        )
        
    model = genai.GenerativeModel(model_name)
    response = model.generate_content(prompt, generation_config=generation_config)
    return response.text.strip()


def call_groq(prompt: str) -> str:
    """Helper to call Groq API as a fallback when Gemini is rate limited or unavailable."""
    api_key = os.environ.get("Groq_API_KEY") or os.environ.get("GROQ_API_KEY")
    if not api_key:
        raise ValueError("Groq API key not set in environment")
        
    url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    
    # Define system instruction for structured JSON format
    data = {
        "model": "llama-3.1-8b-instant",
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are a textbook parsing assistant. Analyze the textbook chapter text and return a JSON list of structured chunks (nodes) and dependencies (edges). "
                    "Format your response as a strict JSON object containing a \"chunks\" list and an \"edges\" list. "
                    "Each chunk must have: \"id\" (stable snake_case identifier), \"chunk_type\" (must be 'concept', 'formula', 'chapter', 'problem', 'definition', 'theorem', or 'example'), \"title\", \"content\", and \"tags\" (list of strings). "
                    "Each edge must have: \"source_id\" (the chunk id or title that depends on another), \"target_id\" (the prerequisite chunk id or title), and \"relation\" (must be 'depends_on', 'belongs_to', 'uses', 'extends', 'example_of', 'similar_to', or 'opposite_of'). "
                    "Keep formulas in LaTeX ($ for inline, $$ for blocks). "
                    "Do NOT wrap the output in markdown code blocks like ```json. Return raw JSON text only."
                )
            },
            {"role": "user", "content": prompt}
        ],
        "temperature": 0.1,
        "response_format": {"type": "json_object"}
    }
    
    req = urllib.request.Request(url, data=json.dumps(data).encode("utf-8"), headers=headers)
    with urllib.request.urlopen(req) as res:
        response_data = json.loads(res.read().decode("utf-8"))
        return response_data["choices"][0]["message"]["content"].strip()


def local_regex_fallback(text: str, book_id: str, chapter_num: int) -> List[Dict[str, Any]]:
    """Local heuristic-based parser that executes when all API attempts fail."""
    print("⚠️ Running local regex fallback parser due to API failures / rate limits...", file=sys.stderr)
    chunks = []
    
    # Split text into paragraphs
    paragraphs = re.split(r'\n\s*\n', text)
    
    for idx, p in enumerate(paragraphs):
        p = p.strip()
        if not p:
            continue
            
        # Determine chunk type based on regex indicators
        chunk_type = "concept"
        title = f"Concept Segment {idx + 1}"
        tags = ["ingestion_fallback", f"chapter_{chapter_num}"]
        
        # Check for formulas
        if "$$" in p or "$" in p or any(sym in p for sym in ["\\sum", "\\int", "\\beta", "\\alpha", "\\mu", "\\sigma", "\\lambda", "="]) and len(p) < 300:
            chunk_type = "formula"
            title = f"Formula Segment {idx + 1}"
            tags.append("math_latX")
            tags.append("formula")
        # Check for problems
        elif any(keyword in p.lower() for keyword in ["problem", "exercise", "question", "prove that", "show that", "calculate"]):
            chunk_type = "problem"
            title = f"Exercise Segment {idx + 1}"
            tags.append("exercise")
            tags.append("problem_set")
        else:
            tags.append("definition")
            tags.append("core_insight")
            
        chunks.append({
            "chunk_type": chunk_type,
            "title": title,
            "content": p,
            "tags": tags
        })
        
    return chunks


def call_local_ollama_chunked(text: str, book_id: str, chapter_num: int) -> Dict[str, Any]:
    """Helper to process text chunk-by-chunk using a local Ollama model to respect VRAM context limits."""
    local_url = os.environ.get("LOCAL_LLM_URL", "http://localhost:11434/api/generate")
    model_name = os.environ.get("LOCAL_LLM_MODEL", "qwen2.5:3b")
    
    # Split text into paragraphs
    paragraphs = re.split(r'\n\s*\n', text)
    text_blocks = []
    current_block = []
    current_len = 0
    
    for p in paragraphs:
        p_len = len(p)
        if current_len + p_len > 6000 and current_block:
            text_blocks.append("\n\n".join(current_block))
            current_block = [p]
            current_len = p_len
        else:
            current_block.append(p)
            current_len += p_len + 2
            
    if current_block:
        text_blocks.append("\n\n".join(current_block))
        
    all_chunks = []
    all_edges = []
    
    print(f"Divided chapter into {len(text_blocks)} blocks for local processing.", file=sys.stderr)
    
    for block_idx, block in enumerate(text_blocks):
        print(f"Processing block {block_idx+1}/{len(text_blocks)} on local model {model_name}...", file=sys.stderr)
        
        prompt = f"""
        Analyze the following textbook chapter text excerpt (Block {block_idx+1}).
        Segment the excerpt into logical study chunks (nodes). Group related mathematical equations, definitions, or problems together.
        
        Classify each chunk into exactly one of these types:
        - 'concept': Conceptual explanation, definition, analogy, or intuitive insight.
        - 'formula': Mathematical equations, proof steps, or derivations.
        - 'definition': Formal mathematical or logical definitions.
        - 'theorem': Stated mathematical theorems.
        - 'example': Solved practice problem demonstrating a concept.
        - 'problem': Practice exercises.
        - 'chapter': The chapter introduction or summaries.
        
        For each chunk:
        - Assign a stable, unique snake_case 'id' (e.g. 'bayes_theorem', 'conditional_prob').
        - Create a descriptive and brief 'title'.
        - Ensure ALL mathematical equations are formatted properly using LaTeX ($ for inline, $$ for block formulas).
        
        Additionally, extract dependencies/relationships between these chunks. Allowed relations: 'depends_on', 'belongs_to', 'uses', 'extends', 'example_of', 'similar_to', 'opposite_of'.
        
        Text excerpt to segment:
        ---
        {block}
        ---
        
        You MUST output response strictly as a JSON object matching this schema:
        {{
          "chunks": [
            {{
              "id": "conditional_prob",
              "chunk_type": "definition",
              "title": "Conditional Probability",
              "content": "Conditional probability is...",
              "tags": ["math_latX", "definition"]
            }}
          ],
          "edges": [
            {{
              "source_id": "bayes_theorem",
              "target_id": "conditional_prob",
              "relation": "depends_on"
            }}
          ]
        }}
        """
        
        data = {
            "model": model_name,
            "prompt": prompt,
            "format": "json",
            "stream": False,
            "options": {
                "num_ctx": 4096,
                "temperature": 0.1
            }
        }
        
        req = urllib.request.Request(
            local_url, 
            data=json.dumps(data).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                response_data = json.loads(res.read().decode("utf-8"))
                response_text = response_data.get("response", "").strip()
                parsed = json.loads(response_text)
                
                chunks = parsed.get("chunks", [])
                edges = parsed.get("edges", [])
                
                # Append a block-specific suffix to IDs to avoid collisions between blocks
                for c in chunks:
                    c_id = c.get("id")
                    if c_id:
                        c["id"] = f"{c_id}_b{block_idx}"
                    else:
                        c["id"] = f"card_b{block_idx}_{len(all_chunks)}"
                        
                for e in edges:
                    src = e.get("source_id")
                    tgt = e.get("target_id")
                    if src:
                        e["source_id"] = f"{src}_b{block_idx}"
                    if tgt:
                        e["target_id"] = f"{tgt}_b{block_idx}"
                        
                all_chunks.extend(chunks)
                all_edges.extend(edges)
        except Exception as block_err:
            print(f"Failed to process block {block_idx+1} on local LLM: {block_err}", file=sys.stderr)
            raise block_err
            
    return {
        "chunks": all_chunks,
        "edges": all_edges
    }


# ================= LangGraph Node Functions =================

def preprocess_node(state: IngestionState) -> IngestionState:
    """Preprocess text, normalize spaces, and initialize state properties."""
    print("Node: preprocessing textbook content...", file=sys.stderr)
    text = state["raw_text"]
    text = re.sub(r'\r\n', '\n', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    
    state["raw_text"] = text
    state["chunks"] = []
    state["errors"] = []
    state["retry_count"] = 0
    state["success"] = False
    return state


def agentic_splitter_node(state: IngestionState) -> IngestionState:
    """Invokes LLM (Gemini or Groq fallback) to split textbook chapter agentically."""
    print(f"Node: agentic_splitter (Attempt {state['retry_count'] + 1})...", file=sys.stderr)
    text = state["raw_text"]
    ch_num = state["chapter_num"]
    
    # Check if local mode is enabled
    mode = os.environ.get("LLM_MODE", "cloud").lower()
    if mode == "local":
        print("Using local LLM mode for ingestion...", file=sys.stderr)
        try:
            result = call_local_ollama_chunked(text, state["book_id"], ch_num)
            state["chunks"] = result.get("chunks", [])
            state["edges"] = result.get("edges", [])
            print(f"Successfully split into {len(state['chunks'])} chunks using local Ollama.", file=sys.stderr)
            return state
        except Exception as err:
            print(f"Local Ollama ingestion failed: {err}. Falling back to cloud...", file=sys.stderr)
    
    prompt = f"""
    Analyze the following textbook chapter text for Chapter {ch_num}.
    Segment the text into logical study chunks (nodes). Group related mathematical equations, definitions, or problems together.
    
    Classify each chunk into exactly one of these types:
    - 'concept': Conceptual explanation, definition, analogy, or intuitive insight.
    - 'formula': Mathematical equations, proof steps, or derivations.
    - 'definition': Formal mathematical or logical definitions.
    - 'theorem': Stated mathematical theorems.
    - 'example': Solved practice problem demonstrating a concept.
    - 'problem': Practice exercises.
    - 'chapter': The chapter introduction or summaries.
    
    For each chunk:
    - Assign a stable, unique snake_case 'id' (e.g. 'bayes_theorem', 'conditional_prob').
    - Create a descriptive and brief 'title'.
    - Ensure ALL mathematical equations are formatted properly using LaTeX ($ for inline, $$ for block formulas).
    
    Additionally, extract dependencies/relationships between these chunks. For example:
    - If a theorem depends on a definition, add a 'depends_on' relation from the theorem (source_id) to the definition (target_id).
    - If a formula uses a concept, add a 'uses' relation from the formula (source_id) to the concept (target_id).
    - Allowed relations: 'depends_on', 'belongs_to', 'uses', 'extends', 'example_of', 'similar_to', 'opposite_of'.
    
    Chapter Text to segment:
    ---
    {text}
    ---
    
    Output JSON format:
    {{
      "chunks": [
        {{
          "id": "conditional_prob",
          "chunk_type": "definition",
          "title": "Conditional Probability",
          "content": "Conditional probability is...",
          "tags": ["math_latX", "definition", "chapter_{ch_num}"]
        }},
        {{
          "id": "bayes_theorem",
          "chunk_type": "theorem",
          "title": "Bayes' Theorem",
          "content": "P(A|B) = \\\\frac{{P(B|A)P(A)}}{{P(B)}}",
          "tags": ["math_latX", "theorem", "chapter_{ch_num}"]
        }}
      ],
      "edges": [
        {{
          "source_id": "bayes_theorem",
          "target_id": "conditional_prob",
          "relation": "depends_on"
        }}
      ]
    }}
    """
    
    try:
        # Attempt primary API: Gemini
        print("Calling Gemini API...", file=sys.stderr)
        response_text = call_gemini(prompt, response_schema=GEMINI_INGESTION_SCHEMA)
        parsed = json.loads(response_text)
        state["chunks"] = parsed.get("chunks", [])
        state["edges"] = parsed.get("edges", [])
        print(f"Successfully split into {len(state['chunks'])} chunks using Gemini.", file=sys.stderr)
    except Exception as gemini_err:
        print(f"Gemini API failure: {gemini_err}. Trying Groq fallback...", file=sys.stderr)
        try:
            # Fallback API: Groq
            response_text = call_groq(prompt)
            # Strip markdown formatting just in case
            if response_text.startswith("```"):
                response_text = re.sub(r"^```(?:json)?\s*", "", response_text)
                response_text = re.sub(r"\s*```$", "", response_text)
            parsed = json.loads(response_text)
            state["chunks"] = parsed.get("chunks", [])
            state["edges"] = parsed.get("edges", [])
            print(f"Successfully split into {len(state['chunks'])} chunks using Groq.", file=sys.stderr)
        except Exception as groq_err:
            print(f"Groq API failure: {groq_err}.", file=sys.stderr)
            state["errors"].append("Both Gemini and Groq APIs failed to process content.")
            
    return state


def validation_node(state: IngestionState) -> IngestionState:
    """Validates schema conformance and LaTeX compliance."""
    print("Node: validating structured ingestion chunks...", file=sys.stderr)
    errors = []
    
    if not state["chunks"]:
        errors.append("No chunks were generated by the AI splitter.")
        state["errors"] = errors
        return state
        
    valid_types = ["concept", "formula", "chapter", "problem", "definition", "theorem", "example"]
    valid_relations = ["depends_on", "belongs_to", "uses", "extends", "example_of", "similar_to", "opposite_of"]

    for idx, c in enumerate(state["chunks"]):
        # Check required fields
        if not c.get("chunk_type") or c["chunk_type"] not in valid_types:
            errors.append(f"Chunk {idx} is missing a valid chunk_type (Allowed: {valid_types}).")
        if not c.get("content") or not c["content"].strip():
            errors.append(f"Chunk {idx} has empty content.")
            
        # Basic LaTeX validation for formulas
        if c.get("chunk_type") in ["formula", "theorem"]:
            content = c.get("content", "")
            # Simple check: if it looks like math but has no $ tags, flag it
            if any(sym in content for sym in ["\\frac", "\\sum", "\\int", "\\mu", "\\sigma", "\\lambda"]) and "$" not in content:
                errors.append(f"Formula/Theorem chunk '{c.get('title')}' contains LaTeX math syntax but is missing $ or $$ brackets.")
                
    edges_list = state.get("edges", [])
    for idx, e in enumerate(edges_list):
        if not e.get("source_id"):
            errors.append(f"Edge {idx} is missing source_id.")
        if not e.get("target_id"):
            errors.append(f"Edge {idx} is missing target_id.")
        if e.get("relation") not in valid_relations:
            errors.append(f"Edge {idx} relation '{e.get('relation')}' is invalid. Allowed: {valid_relations}.")

    state["errors"] = errors
    if not errors:
        state["success"] = True
    return state


def self_corrector_node(state: IngestionState) -> IngestionState:
    """Attempts to correct the errors by feeding them back to Gemini/Groq."""
    state["retry_count"] += 1
    print(f"Node: self_corrector (Attempt {state['retry_count']})...", file=sys.stderr)
    
    # Format correction prompt
    errors_str = "\n".join(state["errors"])
    current_json = json.dumps({"chunks": state["chunks"], "edges": state.get("edges", [])}, indent=2)
    
    prompt = f"""
    You are a textbook parsing corrector. The previous attempt to segment and structure the chapter notes failed with the following errors:
    
    {errors_str}
    
    Here is the invalid output that needs correction:
    {current_json}
    
    Please correct the errors:
    1. Ensure all equations use valid LaTeX syntax enclosed in $ (inline) or $$ (block).
    2. Maintain strict JSON schema containing "chunks" and "edges" lists.
    3. Ensure chunk_type is strictly one of: 'concept', 'formula', 'chapter', 'problem', 'definition', 'theorem', 'example'.
    4. Ensure edges use valid source_id, target_id, and relation ('depends_on', 'belongs_to', 'uses', 'extends', 'example_of', 'similar_to', 'opposite_of').
    
    Return the corrected JSON matching the schema. Do NOT wrap in markdown code blocks.
    """
    
    try:
        print("Calling Gemini API for self-correction...", file=sys.stderr)
        response_text = call_gemini(prompt, response_schema=GEMINI_INGESTION_SCHEMA)
        parsed = json.loads(response_text)
        state["chunks"] = parsed.get("chunks", [])
        state["edges"] = parsed.get("edges", [])
        state["errors"] = []
    except Exception as e:
        print(f"Self-correction API error: {e}. Attempting fallback correction via Groq...", file=sys.stderr)
        try:
            response_text = call_groq(prompt)
            if response_text.startswith("```"):
                response_text = re.sub(r"^```(?:json)?\s*", "", response_text)
                response_text = re.sub(r"\s*```$", "", response_text)
            parsed = json.loads(response_text)
            state["chunks"] = parsed.get("chunks", [])
            state["edges"] = parsed.get("edges", [])
            state["errors"] = []
        except Exception as groq_err:
            state["errors"].append(f"API correction failed: {groq_err}")
            
    return state


def load_env_db_url() -> str:
    env_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env")
    if os.path.exists(env_path):
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                if line.strip().startswith("DATABASE_URL="):
                    val = line.strip().split("DATABASE_URL=", 1)[1]
                    if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
                        val = val[1:-1]
                    return val
    return os.environ.get("DATABASE_URL", "postgresql://postgres:0907@localhost:5432/ross_notes?schema=public")

def to_uuid(key: str) -> str:
    if not key:
        return ""
    uuid_regex = r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    if re.match(uuid_regex, key, re.IGNORECASE):
        return key.lower()
        
    hash_hex = hashlib.sha1(key.encode('utf-8')).hexdigest()
    part1 = hash_hex[0:8]
    part2 = hash_hex[8:12]
    part3 = '5' + hash_hex[13:16]
    var_byte = int(hash_hex[16:18], 16)
    part4 = hex((var_byte & 0x3f) | 0x80)[2:].zfill(2) + hash_hex[18:20]
    part5 = hash_hex[20:32]
    return f"{part1}-{part2}-{part3}-{part4}-{part5}"

def persist_node(state: IngestionState) -> IngestionState:
    """Formats and compiles the ingestion state into a structured JSON payload, skipping database access."""
    print("Node: compiling and formatting ingestion payload...", file=sys.stderr)
    
    book_id = state["book_id"]
    chapter_num = state["chapter_num"]
    
    if not state.get("success") or not state.get("chunks"):
        print("Final ingestion state unsuccessful. Running local regex fallback...", file=sys.stderr)
        state["chunks"] = local_regex_fallback(state["raw_text"], book_id, chapter_num)
        state["success"] = True
        
    chunks_list = state["chunks"]
    
    formulas_list = []
    problems_list = []
    formatted_chunks = []
    concepts_list = []
    id_map = {}
    
    # 1. Build stable ID map
    for idx, c in enumerate(chunks_list):
        custom_id = c.get("id")
        title = c.get("title", f"Segment {idx+1}")
        
        if custom_id:
            clean = re.sub(r'[^a-zA-Z0-9_]', '_', custom_id.lower())
            db_id = f"ai_card_{book_id}_{chapter_num}_{clean}"
        else:
            slug = re.sub(r'[^a-zA-Z0-9_]', '_', title.lower())
            db_id = f"ai_card_{book_id}_{chapter_num}_{slug}"
            
        id_map[title.lower()] = db_id
        if custom_id:
            id_map[custom_id.lower()] = db_id
            
        c["db_id"] = db_id

    # 2. Build formatted chunks and concepts
    for idx, c in enumerate(chunks_list):
        chunk_id = c["db_id"]
        c_type = c.get("chunk_type", "concept")
        content = c.get("content", "").strip()
        tags = c.get("tags", [])
        title = c.get("title", f"Segment {idx+1}")
        
        formatted_chunks.append({
            "id": chunk_id,
            "chunk_type": c_type,
            "content": content,
            "tags": tags,
            "title": title
        })
        
        if c_type == "formula":
            formulas_list.append(f"### {title}\n{content}")
        elif c_type == "problem":
            problems_list.append(f"### {title}\n{content}")
            
        concepts_list.append({
            "id": chunk_id,
            "title": title,
            "info": content,
            "type": c_type,
            "keywords": tags
        })
            
    formulas_str = "\n\n".join(formulas_list)
    problems_str = "\n\n".join(problems_list)
    
    # 3. Resolve Edges (Dependencies)
    formatted_edges = []
    edges_list = state.get("edges", [])
    
    def resolve_id(ref: str) -> str:
        if not ref:
            return ""
        ref_lower = ref.lower()
        if ref_lower in id_map:
            return id_map[ref_lower]
        sqlite_id = f"ai_card_{book_id}_{chapter_num}_{re.sub(r'[^a-zA-Z0-9_]', '_', ref_lower)}"
        return sqlite_id
        
    for edge in edges_list:
        src_raw = edge.get("source_id", "")
        tgt_raw = edge.get("target_id", "")
        
        src = resolve_id(src_raw)
        tgt = resolve_id(tgt_raw)
        rel = edge.get("relation", "depends_on")
        
        if src and tgt and src != tgt:
            formatted_edges.append({
                "source_id": src,
                "target_id": tgt,
                "relation": rel
            })
            
    state["payload"] = {
        "chunks": formatted_chunks,
        "concepts": concepts_list,
        "edges": formatted_edges,
        "notes": {
            "formulas": formulas_str,
            "problems": problems_str
        }
    }
    state["success"] = True
    return state


# ================= Graph Assembly and Main execution =================

# Define graph
workflow = StateGraph(IngestionState)

# Add nodes
workflow.add_node("preprocess", preprocess_node)
workflow.add_node("agentic_splitter", agentic_splitter_node)
workflow.add_node("validation", validation_node)
workflow.add_node("self_corrector", self_corrector_node)
workflow.add_node("persist", persist_node)

# Add edges
workflow.add_edge(START, "preprocess")
workflow.add_edge("preprocess", "agentic_splitter")
workflow.add_edge("agentic_splitter", "validation")

# Define conditional routing from validation node
def validation_router(state: IngestionState) -> str:
    if state.get("success"):
        return "persist"
    elif state.get("retry_count", 0) < 2 and state.get("chunks"):
        return "self_corrector"
    else:
        return "persist"

workflow.add_conditional_edges(
    "validation",
    validation_router,
    {
        "persist": "persist",
        "self_corrector": "self_corrector"
    }
)

workflow.add_edge("self_corrector", "validation")
workflow.add_edge("persist", END)

# Compile graph with MemorySaver checkpointer for state preservation/threading
from langgraph.checkpoint.memory import MemorySaver
memory_checkpointer = MemorySaver()
compiled_graph = workflow.compile(checkpointer=memory_checkpointer)


def run_state_graph(text: str, book_id: str, chapter_num: int, thread_id: Optional[str] = None) -> Dict[str, Any]:
    """Compiles and executes the LangGraph State Graph workflow."""
    
    # Initialize state
    initial_state: IngestionState = {
        "raw_text": text,
        "book_id": book_id,
        "chapter_num": chapter_num,
        "chunks": [],
        "errors": [],
        "retry_count": 0,
        "success": False,
        "payload": {}
    }
    
    try:
        # Run compiled LangGraph engine with configured checkpointer thread ID
        tid = thread_id or f"ingest_{book_id}_{chapter_num}"
        config = {"configurable": {"thread_id": tid}}
        final_state = compiled_graph.invoke(initial_state, config=config)
        return {
            "success": final_state.get("success", False),
            "chunks_count": len(final_state.get("chunks", [])),
            "errors": final_state.get("errors", []),
            "payload": final_state.get("payload", {})
        }
    except Exception as e:
        print(f"LangGraph execution failed: {e}", file=sys.stderr)
        return {
            "success": False,
            "chunks_count": 0,
            "errors": [str(e)],
            "payload": {}
        }


if __name__ == "__main__":
    if len(sys.argv) < 4:
        print(json.dumps({"success": False, "error": "Usage: python ingest.py <temp_file_path> <book_id> <chapter_num>"}))
        sys.exit(1)
        
    file_path = sys.argv[1]
    book_id = sys.argv[2]
    chapter_num = int(sys.argv[3])
    
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            raw_text = f.read()
            
        # Clean up temp file
        try:
            os.remove(file_path)
        except OSError:
            pass
            
        result = run_state_graph(raw_text, book_id, chapter_num)
        print(json.dumps(result))
        
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)
