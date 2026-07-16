import os
import sys
import json
import time
import requests
from typing import Union, List, Dict, Any, Optional

def get_ai_credentials():
    gemini_key = os.environ.get("GEMINI_API_KEY")
    groq_key = os.environ.get("Groq_API_KEY") or os.environ.get("GROQ_API_KEY")
    return gemini_key, groq_key

def get_local_llm_config():
    # Use API_URL and MODEL_NAME from .env (for Gemma 4 QAT)
    api_url = os.environ.get("API_URL", os.environ.get("LOCAL_LLM_URL", "http://localhost:11434/api/generate"))
    model_name = os.environ.get("MODEL_NAME", os.environ.get("LOCAL_LLM_MODEL", "qwen2.5:3b"))
    return api_url, model_name

def local_ollama_chat(prompt: str, max_tokens: int = 4096) -> str:
    api_url, model_name = get_local_llm_config()
    try:
        print(f"[local_ollama_chat] Querying local/network LLM {model_name} at {api_url}...")
        response = requests.post(
            api_url,
            json={
                "model": model_name,
                "prompt": prompt,
                "stream": False,
                "keep_alive": "10m",
                "options": {
                    "num_ctx": 4096,
                    "num_predict": max_tokens,
                    "temperature": 0.2
                }
            },
            timeout=120  # Gemma 31B loading can take up to a minute on cold start
        )
        if response.status_code == 200:
            data = response.json()
            return data.get("response", "").strip()
        else:
            raise Exception(f"Ollama server status {response.status_code}: {response.text}")
    except Exception as e:
        print(f"Ollama chat error: {e}", file=sys.stderr)
        raise e

async def call_ai(
    parts: Union[str, List[Union[str, Dict[str, Any]]]],
    gemini_model: str = "gemini-2.5-flash",
    groq_model: str = "llama-3.3-70b-versatile",
    max_tokens: int = 4096,
    retries: int = 1
) -> str:
    llm_mode = os.environ.get("LLM_MODE", "cloud").lower()
    
    # Check if parts is text-only
    is_text_only = False
    text_parts = ""
    if isinstance(parts, str):
        is_text_only = True
        text_parts = parts
    elif isinstance(parts, list):
        is_text_only = all(isinstance(p, str) for p in parts)
        text_parts = "\n\n".join(p for p in parts if isinstance(p, str))

    # 1. Handle Local/Network LLM mode if configured
    if llm_mode == "local" and is_text_only and text_parts.strip():
        try:
            res = local_ollama_chat(text_parts, max_tokens)
            if res:
                return res
        except Exception as err:
            print(f"[call_ai] Local/Network LLM failed: {err}. Falling back to Cloud...", file=sys.stderr)

    # 2. Gemini Cloud Fallback
    gemini_key, groq_key = get_ai_credentials()
    if gemini_key:
        try:
            import google.generativeai as genai
            genai.configure(api_key=gemini_key)
            
            for attempt in range(retries + 1):
                try:
                    # Map base64 parts if they are image dictionaries
                    generative_parts = []
                    if isinstance(parts, list):
                        for p in parts:
                            if isinstance(p, dict) and "inlineData" in p:
                                generative_parts.append(p)
                            elif isinstance(p, str):
                                generative_parts.append(p)
                    else:
                        generative_parts = [parts]
                        
                    model = genai.GenerativeModel(gemini_model)
                    response = model.generate_content(generative_parts)
                    if response.text and response.text.strip():
                        return response.text.strip()
                except Exception as ex:
                    # 503 or overloaded -> retry
                    is_503 = "503" in str(ex) or "Service Unavailable" in str(ex) or "overloaded" in str(ex)
                    if is_503 and attempt < retries:
                        time.sleep(2)
                        continue
                    print(f"[call_ai] Gemini failed: {ex}. Trying Groq...", file=sys.stderr)
                    break
        except Exception as e:
            print(f"[call_ai] Gemini setup failed: {e}", file=sys.stderr)

    # 3. Groq Cloud Fallback
    if groq_key and is_text_only and text_parts.strip():
        try:
            print(f"[call_ai] Using Groq fallback ({groq_model})...")
            response = requests.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {groq_key}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": groq_model,
                    "messages": [{"role": "user", "content": text_parts}],
                    "temperature": 0.1,
                    "max_tokens": max_tokens
                },
                timeout=12
            )
            if response.status_code == 200:
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                if content and content.strip():
                    return content.strip()
            else:
                print(f"[call_ai] Groq status code: {response.status_code}", file=sys.stderr)
        except Exception as e:
            print(f"[call_ai] Groq call failed: {e}", file=sys.stderr)

    raise Exception("All AI providers failed. Check your API keys and network connection.")
