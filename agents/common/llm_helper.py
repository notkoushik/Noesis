import os
import sys
import json
import urllib.request
import urllib.error
from dotenv import load_dotenv

# Ensure environment variables are loaded
agent_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
backend_dir = os.path.dirname(agent_dir)
load_dotenv(os.path.join(backend_dir, "backend", ".env"))

def query_local_ollama(prompt: str, model_name: str, max_tokens: int = 512) -> str:
    """Helper to query local Ollama instance on port 11434."""
    local_url = os.environ.get("LOCAL_LLM_URL", "http://localhost:11434/api/generate")
    data = {
        "model": model_name,
        "prompt": prompt,
        "stream": False,
        "options": {
            "num_ctx": 4096,
            "num_predict": max_tokens,
            "temperature": 0.2
        }
    }
    
    req = urllib.request.Request(
        local_url,
        data=json.dumps(data).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    
    with urllib.request.urlopen(req, timeout=90) as response:
        res_data = json.loads(response.read().decode("utf-8"))
        return res_data.get("response", "").strip()

def query_gemini(prompt: str, model_name: str = "gemini-2.5-flash") -> str:
    """Helper to query cloud Gemini API."""
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY not set")
        
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
    data = {
        "contents": [{"parts": [{"text": prompt}]}]
    }
    
    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    
    with urllib.request.urlopen(req, timeout=15) as response:
        res_data = json.loads(response.read().decode("utf-8"))
        return res_data["candidates"][0]["content"]["parts"][0]["text"].strip()

def query_model(prompt: str, max_tokens: int = 512) -> str:
    """
    Main LLM query interface with fallback routing:
    Local Ollama -> Gemini Cloud -> Fallback error
    """
    mode = os.environ.get("LLM_MODE", "local")
    local_model = os.environ.get("LOCAL_LLM_MODEL", "local-qwen:latest")
    
    if mode == "local":
        try:
            return query_local_ollama(prompt, local_model, max_tokens)
        except Exception as e:
            # Fall back to Gemini
            print(f"[LLM Helper] Local Ollama query failed ({e}). Falling back to Gemini...", file=sys.stderr)
            
    # Cloud / Fallback
    try:
        return query_gemini(prompt)
    except Exception as cloud_err:
        raise RuntimeError(f"All LLM connection attempts failed. Cloud Error: {cloud_err}")
