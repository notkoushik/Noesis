import os
import sys
import json
import requests
import sqlite3
import time
import math
import re
from typing import Dict, Any, List, Optional

def safe_json_loads(json_str: str) -> dict:
    json_str = json_str.strip()
    if json_str.startswith("```"):
        json_str = re.sub(r'^```[a-zA-Z]*\n', '', json_str)
        json_str = re.sub(r'\n```$', '', json_str)
        json_str = json_str.strip()

    try:
        return json.loads(json_str)
    except json.JSONDecodeError:
        def escape_string_match(match):
            val = match.group(0)
            escaped = re.sub(r'\\(?![nrt"/])', r'\\\\', val)
            return escaped

        fixed_str = re.sub(r'"([^"\\]|\\.)*"', escape_string_match, json_str)
        try:
            return json.loads(fixed_str)
        except json.JSONDecodeError as e:
            rating_match = re.search(r'"rating"\s*:\s*(\d)', json_str)
            feedback_match = re.search(r'"feedback"\s*:\s*"((?:[^"\\]|\\.)*)"', json_str)
            if rating_match and feedback_match:
                fb = feedback_match.group(1).replace('\\"', '"')
                return {
                    "rating": int(rating_match.group(1)),
                    "feedback": fb
                }
            raise e

# Ensure we have access to Gemini API
try:
    import google.generativeai as genai
    HAS_GEMINI_SDK = True
except ImportError:
    HAS_GEMINI_SDK = False

# Create persistent connection pool session for Ollama requests to reduce TCP handshake latency
http_session = requests.Session()

def build_prereqs_prompt_context(prerequisites: Optional[List[Dict[str, Any]]] = None) -> str:
    if not prerequisites:
        return ""
    
    prereqs_str = "\nStudent Prerequisite Knowledge:\n"
    for p in prerequisites:
        title = p.get("title", "")
        mastery = p.get("mastery", -1.0)
        
        if mastery < 0:
            status = "Uninitiated/Cold Start (not yet studied)"
        elif mastery >= 0.7:
            status = "Mastered"
        elif mastery < 0.3:
            status = "Failing/Unlearned"
        else:
            status = "In progress"
            
        prereqs_str += f"- {title} (Status: {status}, Mastery Score: {mastery:.2f})\n"
        
    prereqs_str += (
        "\nUse this prerequisite context to structure your feedback:\n"
        "1. If the student made a mistake, check if it stems from a lack of understanding of a failing or uninitiated prerequisite, and address it.\n"
        "2. If they have uninitiated prerequisites, encourage them to explore those foundations first.\n"
        "3. Bridge the gap between their mastered and failing prerequisites to guide their learning path.\n"
    )
    return prereqs_str

def evaluate_via_local(concept_title: str, reference_answer: str, user_answer: str, prerequisites: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    """Queries local Ollama GGUF server for structured JSON feedback."""
    local_url = os.environ.get("LOCAL_LLM_URL", "http://localhost:11434/api/generate")
    model_name = os.environ.get("LOCAL_LLM_MODEL", "local-qwen")
    
    prereqs_str = build_prereqs_prompt_context(prerequisites)
    
    prompt = f"""
    You are an expert statistics and probability professor acting as an active recall judge.
    Evaluate the user's active recall attempt for the following concept:
    
    Concept: "{concept_title}"
    Reference Answer (Source of Truth): "{reference_answer}"
    
    User's Attempted Answer: "{user_answer}"
    {prereqs_str}
    
    Compare the User's Attempted Answer against the Reference Answer for semantic correctness and accuracy.
    
    Grading Rubric:
    - Rate 1 (Hard): If the user's answer is completely incorrect, blank, or misses the core concept entirely.
    - Rate 2 (Good): If the user's answer is partially correct, gets the main idea but has minor formula errors or misses minor details.
    - Rate 3 (Easy): If the user's answer is completely correct, well-explained, and mathematically equivalent to the reference.
    
    Strict Guidelines:
    1. Be lenient on phrasing, but strict on core mathematical meaning.
    2. Treat implicit multiplication (e.g., "P(B|A)P(A)") as identical to explicit multiplication (e.g., "P(B|A)*P(A)" or "P(B|A) \cdot P(A)").
    3. Spacing, ordering of terms in multiplication (e.g. A*B vs B*A), and grouping parentheses do not affect mathematical correctness.
    4. All mathematical equations in the feedback must be formatted in LaTeX ($ for inline, $$ for block).
    
    You MUST output response strictly as a JSON object matching this schema:
    {{
       "rating": 1 or 2 or 3,
       "feedback": "constructive explanation in LaTeX"
    }}
    """
    
    try:
        response = http_session.post(local_url, json={
            "model": model_name,
            "prompt": prompt,
            "format": "json",
            "stream": False,
            "keep_alive": "10m",
            "options": {
                "num_ctx": 4096,
                "num_predict": 512,
                "temperature": 0.1
            }
        }, timeout=25)
        
        if response.status_code == 200:
            result = response.json()
            response_text = result.get("response", "").strip()
            parsed = safe_json_loads(response_text)
            return {
                "rating": int(parsed.get("rating", 1)),
                "feedback": parsed.get("feedback", "No feedback provided.")
            }
        else:
            raise Exception(f"Local server status code: {response.status_code}")
    except Exception as e:
        print(f"Error calling local LLM: {e}", file=sys.stderr)
        raise e

def evaluate_via_groq(concept_title: str, reference_answer: str, user_answer: str, prerequisites: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    """Queries Groq API as standard cloud fallback for structured JSON recall evaluation."""
    api_key = os.environ.get("Groq_API_KEY") or os.environ.get("GROQ_API_KEY")
    if not api_key:
        raise Exception("Groq API Key missing.")
        
    prereqs_str = build_prereqs_prompt_context(prerequisites)
    
    prompt = f"""
    You are an expert statistics and probability professor acting as an active recall judge.
    Evaluate the user's active recall attempt for the following concept:
    
    Concept: "{concept_title}"
    Reference Answer (Source of Truth): "{reference_answer}"
    
    User's Attempted Answer: "{user_answer}"
    {prereqs_str}
    
    Compare the User's Attempted Answer against the Reference Answer for semantic correctness and accuracy.
    
    Grading Rubric:
    - Rate 1 (Hard): If the user's answer is completely incorrect, blank, or misses the core concept entirely.
    - Rate 2 (Good): If the user's answer is partially correct, gets the main idea but has minor formula errors or misses minor details.
    - Rate 3 (Easy): If the user's answer is completely correct, well-explained, and mathematically equivalent to the reference.
    
    Strict Guidelines:
    1. Be lenient on phrasing, but strict on core mathematical meaning.
    2. Treat implicit multiplication (e.g., "P(B|A)P(A)") as identical to explicit multiplication (e.g., "P(B|A)*P(A)" or "P(B|A) \cdot P(A)").
    3. Spacing, ordering of terms in multiplication (e.g. A*B vs B*A), and grouping parentheses do not affect mathematical correctness.
    4. All mathematical equations in the feedback must be formatted in LaTeX ($ for inline, $$ for block).
    
    You MUST output response strictly as a JSON object matching this schema:
    {{
       "rating": 1 or 2 or 3,
       "feedback": "constructive explanation in LaTeX"
    }}
    """
    
    try:
        response = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json"
            },
            json={
                "model": "llama-3.3-70b-versatile",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2,
                "response_format": {"type": "json_object"}
            },
            timeout=12
        )
        if response.status_code == 200:
            result = response.json()
            response_text = result["choices"][0]["message"]["content"].strip()
            parsed = safe_json_loads(response_text)
            return {
                "rating": int(parsed.get("rating", 1)),
                "feedback": parsed.get("feedback", "No feedback provided.")
            }
        else:
            raise Exception(f"Groq API status code {response.status_code}")
    except Exception as e:
        print(f"Error calling Groq LLM: {e}", file=sys.stderr)
        raise e

def evaluate_via_cloud(concept_title: str, reference_answer: str, user_answer: str, prerequisites: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    """Uses Gemini 1.5 Flash to evaluate recall, automatically falling back to Groq on failure."""
    api_key = os.environ.get("GEMINI_API_KEY")
    
    # Try Gemini first if key exists
    if api_key and HAS_GEMINI_SDK:
        genai.configure(api_key=api_key)
        prereqs_str = build_prereqs_prompt_context(prerequisites)
        
        prompt = f"""
        You are an expert statistics and probability professor acting as an active recall judge.
        Evaluate the user's active recall attempt for the following concept:
        
        Concept: "{concept_title}"
        Reference Answer (Source of Truth): "{reference_answer}"
        
        User's Attempted Answer: "{user_answer}"
        {prereqs_str}
        
        Compare the User's Attempted Answer against the Reference Answer for semantic correctness and accuracy.
        
        Grading Rubric:
        - Rate 1 (Hard): If the user's answer is completely incorrect, blank, or misses the core concept entirely.
        - Rate 2 (Good): If the user's answer is partially correct, gets the main idea but has minor formula errors or misses minor details.
        - Rate 3 (Easy): If the user's answer is completely correct, well-explained, and mathematically equivalent to the reference.
        
        Strict Guidelines:
        1. Be lenient on phrasing, but strict on core mathematical meaning.
        2. Treat implicit multiplication (e.g., "P(B|A)P(A)") as identical to explicit multiplication (e.g., "P(B|A)*P(A)" or "P(B|A) \cdot P(A)").
        3. Spacing, ordering of terms in multiplication (e.g. A*B vs B*A), and grouping parentheses do not affect mathematical correctness.
        4. All mathematical equations in the feedback must be formatted in LaTeX ($ for inline, $$ for block).
        
        You MUST output response strictly as a JSON object matching this schema:
        {{
           "rating": 1 or 2 or 3,
           "feedback": "constructive explanation in LaTeX"
        }}
        """
        try:
            model = genai.GenerativeModel("gemini-2.5-flash")
            response = model.generate_content(prompt, generation_config={"response_mime_type": "application/json"})
            result = safe_json_loads(response.text)
            return {
                "rating": result.get("rating", 1),
                "feedback": result.get("feedback", "No feedback provided.")
            }
        except Exception as e:
            print(f"Gemini evaluation failed: {e}. Trying Groq fallback...", file=sys.stderr)
            
    # Fallback to Groq API
    try:
        return evaluate_via_groq(concept_title, reference_answer, user_answer, prerequisites)
    except Exception as err:
        print(f"All cloud evaluation methods failed: {err}", file=sys.stderr)
        return {
            "rating": 1,
            "feedback": "All cloud evaluation engines failed. Defaulting to Hard."
        }

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "semantic_cache.db")

def init_cache_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS semantic_cache (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            concept_title TEXT,
            user_answer TEXT,
            embedding TEXT,
            rating INTEGER,
            feedback TEXT,
            timestamp REAL
        )
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_concept ON semantic_cache(concept_title)")
    conn.commit()
    conn.close()

try:
    init_cache_db()
except Exception as e:
    print(f"⚠️ Failed to initialize persistent semantic cache DB: {e}", file=sys.stderr)

def load_concept_cache_from_db(concept_title: str) -> List[Dict[str, Any]]:
    current_time = time.time()
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("DELETE FROM semantic_cache WHERE ? - timestamp > 172800", (current_time,))
        conn.commit()
        
        cursor.execute(
            "SELECT user_answer, embedding, rating, feedback, timestamp FROM semantic_cache WHERE LOWER(concept_title) = LOWER(?)",
            (concept_title,)
        )
        rows = cursor.fetchall()
        conn.close()
        
        cache = []
        for r in rows:
            cache.append({
                "concept_title": concept_title,
                "user_answer": r[0],
                "embedding": json.loads(r[1]),
                "rating": r[2],
                "feedback": r[3],
                "timestamp": r[4]
            })
        return cache
    except Exception as e:
        print(f"⚠️ SQLite cache load failed: {e}", file=sys.stderr)
        return []

def save_cache_to_db(concept_title: str, user_answer: str, embedding: List[float], rating: int, feedback: str):
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO semantic_cache (concept_title, user_answer, embedding, rating, feedback, timestamp) VALUES (?, ?, ?, ?, ?, ?)",
            (concept_title, user_answer, json.dumps(embedding), rating, feedback, time.time())
        )
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"⚠️ SQLite cache save failed: {e}", file=sys.stderr)

def cosine_similarity(v1, v2):
    """Computes the cosine similarity between two numeric vectors."""
    dot_product = sum(x * y for x, y in zip(v1, v2))
    mag1 = math.sqrt(sum(x * x for x in v1))
    mag2 = math.sqrt(sum(x * x for x in v2))
    if not mag1 or not mag2:
        return 0.0
    return dot_product / (mag1 * mag2)

def evaluate_attempt(concept_title: str, reference_answer: str, user_answer: str, prerequisites: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    """Directs active recall grading request based on LLM_MODE environment switch, with semantic caching."""
    concept_cache = load_concept_cache_from_db(concept_title)
    
    current_emb = None
    if concept_cache:
        try:
            from retrieve import get_embeddings
            embeddings_model = get_embeddings()
            if embeddings_model:
                current_emb = embeddings_model.embed_query(user_answer)
                for cached in concept_cache:
                    similarity = cosine_similarity(current_emb, cached["embedding"])
                    if similarity >= 0.95:
                        print(f"⚡ [SEMANTIC CACHE HIT] Cosine similarity: {similarity:.4f} for concept '{concept_title}'. Bypassing LLM.", file=sys.stderr)
                        return {
                            "rating": cached["rating"],
                            "feedback": cached["feedback"]
                        }
        except Exception as e:
            print(f"⚠️ Failed to perform semantic cache lookup: {e}", file=sys.stderr)

    # Cache miss: Run core evaluation logic
    result = _evaluate_attempt_core(concept_title, reference_answer, user_answer, prerequisites)
    
    # Cache the result if evaluation was successful
    if result and "feedback" in result and "rating" in result:
        try:
            if current_emb is None:
                from retrieve import get_embeddings
                embeddings_model = get_embeddings()
                if embeddings_model:
                    current_emb = embeddings_model.embed_query(user_answer)
            
            if current_emb:
                save_cache_to_db(concept_title, user_answer, current_emb, result["rating"], result["feedback"])
        except Exception as e:
            print(f"⚠️ Failed to write to semantic cache: {e}", file=sys.stderr)
            
    return result

def _evaluate_attempt_core(concept_title: str, reference_answer: str, user_answer: str, prerequisites: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    """Core evaluation router based on LLM_MODE configuration."""
    mode = os.environ.get("LLM_MODE", "cloud").lower()
    
    if mode == "local":
        try:
            return evaluate_via_local(concept_title, reference_answer, user_answer, prerequisites)
        except Exception:
            print("Local evaluation failed. Falling back to Gemini/Groq cloud...", file=sys.stderr)
            return evaluate_via_cloud(concept_title, reference_answer, user_answer, prerequisites)
            
    elif mode == "comparison":
        qwen_res = {"rating": 1, "feedback": "Offline"}
        cloud_res = {"rating": 1, "feedback": "Offline"}
        
        try:
            qwen_res = evaluate_via_local(concept_title, reference_answer, user_answer, prerequisites)
        except Exception as e:
            qwen_res = {"rating": 1, "feedback": f"Local evaluation failed: {e}"}
            
        try:
            cloud_res = evaluate_via_cloud(concept_title, reference_answer, user_answer, prerequisites)
        except Exception as e:
            cloud_res = {"rating": 1, "feedback": f"Cloud evaluation failed: {e}"}
            
        # Log comparison to scratch file
        try:
            base_dir = os.path.dirname(os.path.abspath(__file__))
            scratch_dir = os.path.join(os.path.dirname(base_dir), "scratch")
            os.makedirs(scratch_dir, exist_ok=True)
            comp_file = os.path.join(scratch_dir, "model_comparisons.json")
            
            comparison_log = {
                "concept": concept_title,
                "reference": reference_answer,
                "user_attempt": user_answer,
                "qwen_local": qwen_res,
                "cloud_response": cloud_res
            }
            
            logs = []
            if os.path.exists(comp_file):
                with open(comp_file, "r") as f:
                    try:
                        logs = json.load(f)
                        if not isinstance(logs, list):
                            logs = []
                    except Exception:
                        pass
            logs.append(comparison_log)
            logs = logs[-50:]
            with open(comp_file, "w") as f:
                json.dump(logs, f, indent=2)
        except Exception as err:
            print(f"Failed to write comparison log: {err}", file=sys.stderr)
            
        if "Local evaluation failed" in qwen_res["feedback"]:
            return cloud_res
        return qwen_res
        
    else:
        return evaluate_via_cloud(concept_title, reference_answer, user_answer, prerequisites)

if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv()
    
    if len(sys.argv) < 4:
        print(json.dumps({"rating": 1, "feedback": "Usage: python evaluate.py <concept_title> <reference_answer> <user_answer>"}))
        sys.exit(1)
        
    concept = sys.argv[1]
    reference = sys.argv[2]
    user = sys.argv[3]
    
    evaluation = evaluate_attempt(concept, reference, user)
    print(json.dumps(evaluation))
