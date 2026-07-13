import { GoogleGenerativeAI } from '@google/generative-ai';
import Groq from 'groq-sdk';
import dotenv from 'dotenv';

dotenv.config();

let geminiClient = null;
let groqClient = null;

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
    const { model = 'gemini-1.5-flash', groqModel = 'llama-3.1-8b-instant', maxTokens = 2048 } = options;
    
    // Attempt Gemini first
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
