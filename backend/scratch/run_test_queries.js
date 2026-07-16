import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

// Import the actual LLMProvider from the codebase
import { LLMProvider } from '../knowledge_engine/providers/LLMProvider.js';

async function runQuery(prompt, description) {
  console.log('='.repeat(60));
  console.log(`Test Case: ${description}`);
  console.log(`Prompt: "${prompt.trim().replace(/\n/g, ' ')}"`);
  console.log('-'.repeat(60));
  
  const startTime = Date.now();
  try {
    const response = await LLMProvider.generateCompletion(prompt);
    const duration = (Date.now() - startTime) / 1000;
    console.log(`Response:\n${response}`);
    console.log(`Latency: ${duration.toFixed(3)} seconds`);
  } catch (err) {
    console.error('Error during query:', err.message);
  }
  console.log('='.repeat(60) + '\n');
}

async function main() {
  console.log('Starting LLM Provider Queries Test...\n');
  
  // Test Case 1: Bayes' Theorem Evaluation
  const evalPrompt = `
You are acting as an active recall judge.
Evaluate the user's active recall attempt for this concept:
Concept: "Bayes' Theorem"
Reference Answer: "P(A|B) = P(B|A)*P(A)/P(B)"
User's Attempted Answer: "P(A|B) is the conditional probability of A given B, which is equal to the probability of B given A multiplied by P(A) divided by the total probability of B."

You MUST output response strictly as a JSON object matching this schema:
{
   "rating": 1 (Hard) or 2 (Good) or 3 (Easy),
   "feedback": "constructive explanation in LaTeX"
}
`;
  await runQuery(evalPrompt, 'Bayes Theorem Recall Evaluation');

  // Test Case 2: Probability Query
  const probabilityPrompt = `
Explain the difference between Mutually Exclusive events and Independent events in probability theory. Keep it to one short paragraph.
`;
  await runQuery(probabilityPrompt, 'Conceptual Explanation - Mutually Exclusive vs Independent');

  // Test Case 3: Conditional Probability calculation check
  const calcPrompt = `
A fair six-sided die is rolled. What is the probability that the result is an even number, given that it is greater than 3? Explain briefly.
`;
  await runQuery(calcPrompt, 'Conditional Probability Calculation');
}

main();
