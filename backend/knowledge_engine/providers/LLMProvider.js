import { GoogleGenerativeAI } from '@google/generative-ai';
import Groq from 'groq-sdk';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

let geminiClient = null;
let groqClient = null;

async function ollamaCompletion(prompt, model, maxTokens) {
  const response = await fetch(process.env.LOCAL_LLM_URL || 'http://localhost:11434/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model || process.env.LOCAL_LLM_MODEL || 'local-qwen:latest',
      prompt,
      stream: false,
      keep_alive: '10m',
      options: { num_ctx: 4096, num_predict: maxTokens, temperature: 0.2 }
    })
  });
  if (!response.ok) throw new Error(`Ollama HTTP ${response.status}`);
  const data = await response.json();
  return data.response?.trim() || '';
}

// Initialize Gemini Client
const geminiKey = process.env.GEMINI_API_KEY;
if (geminiKey) {
  try {
    geminiClient = new GoogleGenerativeAI(geminiKey);
    console.log('✅ LLMProvider: Gemini Client initialized.');
  } catch (err) {
    console.error('LLMProvider: Failed to initialize Gemini Client:', err.message);
  }
}

// Initialize Groq Client
const groqKey = process.env.Groq_API_KEY || process.env.GROQ_API_KEY;
if (groqKey) {
  try {
    groqClient = new Groq({ apiKey: groqKey });
    console.log('✅ LLMProvider: Groq Client initialized.');
  } catch (err) {
    console.error('LLMProvider: Failed to initialize Groq Client:', err.message);
  }
}

export const LLMProvider = {
  async generateCompletion(prompt, options = {}) {
    const { model = 'gemini-2.5-flash', groqModel = 'llama-3.1-8b-instant', maxTokens = 2048 } = options;
    
    if (process.env.LLM_MODE === 'local') {
      try {
        const localModel = process.env.LOCAL_LLM_MODEL || 'local-qwen:latest';
        console.log(`🤖 LLMProvider: Querying local Ollama (${localModel})...`);
        const text = await ollamaCompletion(prompt, localModel, maxTokens);
        if (text) return text;
      } catch (err) {
        console.warn(`LLMProvider: Local Ollama failed, trying API fallbacks. Error: ${err.message}`);
      }
    }

    // API fallback when local inference is unavailable
    if (geminiClient) {
      try {
        console.log(`🤖 LLMProvider: Querying Gemini (${model})...`);
        const modelInstance = geminiClient.getGenerativeModel({ model });
        const result = await modelInstance.generateContent(prompt);
        const text = result.response.text();
        if (text) return text.trim();
      } catch (err) {
        console.warn(`LLMProvider: Gemini call failed, trying Groq fallback. Error: ${err.message}`);
      }
    }
    
    // Fallback to Groq
    if (groqClient) {
      try {
        console.log(`🤖 LLMProvider: Falling back to Groq (${groqModel})...`);
        const response = await groqClient.chat.completions.create({
          model: groqModel,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2,
          max_tokens: maxTokens
        });
        const text = response.choices[0]?.message?.content;
        if (text) return text.trim();
      } catch (err) {
        console.error(`LLMProvider: Groq fallback failed. Error: ${err.message}`);
      }
    }
    
    throw new Error('LLMProvider: No active LLM clients available or all API calls failed.');
  }
};
export default LLMProvider;
