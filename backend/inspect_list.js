import dotenv from 'dotenv';
dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("No API key found in .env!");
  process.exit(1);
}

async function listModels() {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
    const res = await fetch(url);
    const data = await res.json();
    
    if (data.error) {
      console.error("API returned error:", data.error);
    } else {
      console.log("Supported Models:");
      data.models.forEach(m => {
        if (m.supportedGenerationMethods.includes("generateContent")) {
          console.log(`- Name: ${m.name} (DisplayName: ${m.displayName})`);
        }
      });
    }
  } catch (e) {
    console.error("Fetch error:", e.message);
  }
}

listModels();
