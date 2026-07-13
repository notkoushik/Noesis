import dotenv from 'dotenv';
import { GoogleGenerativeAI } from '@google/generative-ai';

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenerativeAI(apiKey);

async function testModel(modelName) {
  try {
    const model = ai.getGenerativeModel({ model: modelName });
    const result = await model.generateContent("Say hello");
    console.log(`✅ Model ${modelName} worked: ${result.response.text().trim()}`);
    return true;
  } catch (err) {
    console.log(`❌ Model ${modelName} failed: ${err.message}`);
    return false;
  }
}

async function run() {
  await testModel("gemini-2.0-flash-lite");
  await testModel("gemini-2.0-flash");
  await testModel("gemini-1.5-flash-lite");
  await testModel("gemini-1.5-flash");
}

run();
