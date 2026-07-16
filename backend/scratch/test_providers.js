import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const geminiKey = process.env.GEMINI_API_KEY;

async function testGemini(modelName) {
  try {
    const genAI = new GoogleGenerativeAI(geminiKey);
    console.log(`Testing Gemini ${modelName}...`);
    const model = genAI.getGenerativeModel({ model: modelName });
    const response = await model.generateContent('Hi! Are you online? Keep it short.');
    console.log(`Gemini ${modelName} Success! Response:`, response.response.text().trim());
  } catch (err) {
    console.error(`Gemini ${modelName} Failed:`, err.message);
  }
}

async function run() {
  await testGemini('gemini-2.5-flash');
  console.log('----------------');
  await testGemini('gemini-3.5-flash');
  console.log('----------------');
  await testGemini('gemini-2.0-flash');
}

run();
