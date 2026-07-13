import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("No API key found in .env!");
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(apiKey);

async function checkModels() {
  try {
    console.log("Connecting to Gemini API using key in .env...");
    // Inspected using default model list or simple completion
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const response = await model.generateContent("Hello! What is your name and which model are you running on? Keep it short.");
    console.log("Success! Response:", response.response.text());
    
    console.log("\nAttempting to query other model families (like gemini-1.5-flash)...");
    try {
      const model25 = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
      const response25 = await model25.generateContent("Hi, just checking if you are available. Say yes.");
      console.log("gemini-1.5-flash is available! Response:", response25.response.text());
    } catch (e) {
      console.log("gemini-1.5-flash is NOT available or throws:", e.message);
    }
  } catch (err) {
    console.error("API Connection error:", err.message);
  }
}

checkModels();
