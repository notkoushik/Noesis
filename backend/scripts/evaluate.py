import os
import sys
import json
import requests
from typing import Dict, Any

# Ensure we have access to Gemini API
try:
    import google.generativeai as genai
    HAS_GEMINI_SDK = True
except ImportError:
    HAS_GEMINI_SDK = False

# Create persistent connection pool session for Ollama requests to reduce TCP handshake latency
http_session = requests.Session()

def evaluate_via_local(concept_title: str, reference_answer: str, user_answer: str) -> Dict[str, Any]:
    """Queries local Ollama GGUF server for structured JSON feedback."""
    local_url = os.environ.get("LOCAL_LLM_URL", "http://localhost:11434/api/generate")
    model_name = os.environ.get("LOCAL_LLM_MODEL", "local-qwen")
    
    prompt = f"""
    You are an expert statistics and probability professor acting as an active recall judge.
    Evaluate the user's active recall attempt for the following concept:
    
    Concept: "{concept_title}"
    Reference Answer (Source of Truth): "{reference_answer}"
    
    User's Attempted Answer: "{user_answer}"
    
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
            "stream": False
        }, timeout=25)
        
        if response.status_code == 200:
            result = response.json()
            response_text = result.get("response", "").strip()
            parsed = json.loads(response_text)
            return {
                "rating": int(parsed.get("rating", 1)),
                "feedback": parsed.get("feedback", "No feedback provided.")
            }
        else:
            raise Exception(f"Local server status code: {response.status_code}")
    except Exception as e:
        print(f"Error calling local LLM: {e}", file=sys.stderr)
        raise e

def evaluate_via_groq(concept_title: str, reference_answer: str, user_answer: str) -> Dict[str, Any]:
    """Queries Groq API as standard cloud fallback for structured JSON recall evaluation."""
    api_key = os.environ.get("Groq_API_KEY") or os.environ.get("GROQ_API_KEY")
    if not api_key:
        raise Exception("Groq API Key missing.")
        
    prompt = f"""
    You are an expert statistics and probability professor acting as an active recall judge.
    Evaluate the user's active recall attempt for the following concept:
    
    Concept: "{concept_title}"
    Reference Answer (Source of Truth): "{reference_answer}"
    
    User's Attempted Answer: "{user_answer}"
    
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
            parsed = json.loads(response_text)
            return {
                "rating": int(parsed.get("rating", 1)),
                "feedback": parsed.get("feedback", "No feedback provided.")
            }
        else:
            raise Exception(f"Groq API status code {response.status_code}")
    except Exception as e:
        print(f"Error calling Groq LLM: {e}", file=sys.stderr)
        raise e

def evaluate_via_cloud(concept_title: str, reference_answer: str, user_answer: str) -> Dict[str, Any]:
    """Uses Gemini 1.5 Flash to evaluate recall, automatically falling back to Groq on failure."""
    api_key = os.environ.get("GEMINI_API_KEY")
    
    # Try Gemini first if key exists
    if api_key and HAS_GEMINI_SDK:
        genai.configure(api_key=api_key)
        prompt = f"""
        You are an expert statistics and probability professor acting as an active recall judge.
        Evaluate the user's active recall attempt for the following concept:
        
        Concept: "{concept_title}"
        Reference Answer (Source of Truth): "{reference_answer}"
        
        User's Attempted Answer: "{user_answer}"
        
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
            model = genai.GenerativeModel("gemini-1.5-flash")
            response = model.generate_content(prompt, generation_config={"response_mime_type": "application/json"})
            result = json.loads(response.text.strip())
            return {
                "rating": result.get("rating", 1),
                "feedback": result.get("feedback", "No feedback provided.")
            }
        except Exception as e:
            print(f"Gemini evaluation failed: {e}. Trying Groq fallback...", file=sys.stderr)
            
    # Fallback to Groq API
    try:
        return evaluate_via_groq(concept_title, reference_answer, user_answer)
    except Exception as err:
        print(f"All cloud evaluation methods failed: {err}", file=sys.stderr)
        return {
            "rating": 1,
            "feedback": "All cloud evaluation engines failed. Defaulting to Hard."
        }

def evaluate_attempt(concept_title: str, reference_answer: str, user_answer: str) -> Dict[str, Any]:
    """Directs active recall grading request based on LLM_MODE environment switch."""
    mode = os.environ.get("LLM_MODE", "cloud").lower()
    
    if mode == "local":
        try:
            return evaluate_via_local(concept_title, reference_answer, user_answer)
        except Exception:
            print("Local evaluation failed. Falling back to Gemini/Groq cloud...", file=sys.stderr)
            return evaluate_via_cloud(concept_title, reference_answer, user_answer)
            
    elif mode == "comparison":
        qwen_res = {"rating": 1, "feedback": "Offline"}
        cloud_res = {"rating": 1, "feedback": "Offline"}
        
        try:
            qwen_res = evaluate_via_local(concept_title, reference_answer, user_answer)
        except Exception as e:
            qwen_res = {"rating": 1, "feedback": f"Local evaluation failed: {e}"}
            
        try:
            cloud_res = evaluate_via_cloud(concept_title, reference_answer, user_answer)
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
        return evaluate_via_cloud(concept_title, reference_answer, user_answer)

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
