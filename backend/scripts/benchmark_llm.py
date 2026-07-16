import os
import sys
import time
import json
import requests
from dotenv import load_dotenv

# Ensure we have access to Gemini API
try:
    import google.generativeai as genai
    HAS_GEMINI = True
except ImportError:
    HAS_GEMINI = False

load_dotenv()

def benchmark():
    concept = "Bayes' Theorem"
    reference = "P(A|B) = P(B|A)*P(A)/P(B)"
    attempt = "P(A|B) = P(B|A)P(A)/P(B)"
    
    prompt = f"""
    Evaluate the user's active recall attempt for this concept:
    Concept: "{concept}"
    Reference: "{reference}"
    User Attempt: "{attempt}"
    
    Output strictly as JSON:
    {{
       "rating": 3,
       "feedback": "correct"
    }}
    """
    
    print("=" * 60)
    print("         LLM LATENCY BENCHMARK UTILITY")
    print("=" * 60)
    
    # 1. Benchmark Local Ollama
    local_url = os.environ.get("LOCAL_LLM_URL", "http://localhost:11434/api/generate")
    model_name = os.environ.get("LOCAL_LLM_MODEL", "local-qwen")
    
    print(f"\n1. Testing Local LLM (Ollama: {model_name})...")
    local_start = time.time()
    try:
        response = requests.post(local_url, json={
            "model": model_name,
            "prompt": prompt,
            "format": "json",
            "stream": False
        }, timeout=10)
        local_duration = time.time() - local_start
        
        if response.status_code == 200:
            result = response.json()
            response_text = result.get("response", "").strip()
            print(f"   --> Success!")
            print(f"   --> Response: {response_text}")
            print(f"   --> Latency (Time-to-Completion): {local_duration:.3f} seconds")
        else:
            print(f"   --> Failed (Status code: {response.status_code})")
            local_duration = None
    except Exception as e:
        print(f"   --> Local LLM server is currently offline or loading.")
        print(f"       Error detail: {e}")
        local_duration = None

    # 2. Benchmark Cloud Gemini
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key or not HAS_GEMINI:
        print("\n2. Gemini API key or SDK is missing. Skipping cloud benchmark.")
        gemini_duration = None
    else:
        print("\n2. Testing Cloud LLM (Gemini 2.5 Flash)...")
        genai.configure(api_key=api_key)
        gemini_start = time.time()
        try:
            model = genai.GenerativeModel("gemini-2.5-flash")
            response = model.generate_content(prompt, generation_config={"response_mime_type": "application/json"})
            gemini_duration = time.time() - gemini_start
            print(f"   --> Success!")
            print(f"   --> Response: {response.text.strip()}")
            print(f"   --> Latency (Network + Inference): {gemini_duration:.3f} seconds")
        except Exception as e:
            print(f"   --> Gemini API Call failed: {e}")
            gemini_duration = None
            
    # Print comparison
    print("\n" + "=" * 60)
    print("                     BENCHMARK SUMMARY")
    print("=" * 60)
    if local_duration:
        print(f"Local Qwen (Ollama) : {local_duration:.3f} sec")
    else:
        print(f"Local Qwen (Ollama) : OFFLINE / NOT RUNNING YET")
        
    if gemini_duration:
        print(f"Cloud Gemini (2.5)  : {gemini_duration:.3f} sec")
    else:
        print(f"Cloud Gemini (2.5)  : CONFIGURATION ERROR")
    print("=" * 60)

if __name__ == "__main__":
    benchmark()
