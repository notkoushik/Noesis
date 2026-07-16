import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { LLMProvider } from '../knowledge_engine/providers/LLMProvider.js';

async function queryLocal(prompt, description) {
  console.log('='.repeat(60));
  console.log(`Question: ${description}`);
  console.log(`Prompt: "${prompt.trim()}"`);
  console.log('-'.repeat(60));
  
  const startTime = Date.now();
  try {
    const response = await LLMProvider.generateCompletion(prompt);
    const duration = (Date.now() - startTime) / 1000;
    console.log(`Response:\n${response}`);
    console.log(`Latency: ${duration.toFixed(3)} seconds`);
  } catch (err) {
    console.error('Error:', err.message);
  }
  console.log('='.repeat(60) + '\n');
}

async function main() {
  console.log('Querying Local Model (local-qwen:latest) with custom questions...\n');
  
  await queryLocal(
    "Explain the Central Limit Theorem in simple terms.",
    "Central Limit Theorem Explanation"
  );

  await queryLocal(
    "If I flip a fair coin 5 times, what is the probability of getting exactly 3 heads? Show your step-by-step math.",
    "Binomial Probability Calculation"
  );

  await queryLocal(
    "Explain the difference between a PDF (Probability Density Function) and a CDF (Cumulative Distribution Function).",
    "PDF vs CDF"
  );
}

main();
