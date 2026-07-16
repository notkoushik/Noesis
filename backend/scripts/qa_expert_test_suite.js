import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { LLMProvider } from '../knowledge_engine/providers/LLMProvider.js';
import { prisma } from '../infrastructure/prisma/client.js';

const COPROCESSOR_URL = `http://127.0.0.1:${process.env.COPROCESSOR_PORT || 8000}`;

// Custom bulletproof HTTP fetch client using native Node.js http module (bypasses flaky undici sockets)
function fetchHttp(url, options = {}) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const reqOptions = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname + parsedUrl.search,
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          json: async () => JSON.parse(data),
          text: async () => data
        });
      });
    });

    req.on('error', (err) => reject(err));

    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

// Helper print utilities
function printHeader(title) {
  console.log('\n' + '='.repeat(80));
  console.log(`🛡️  SENIOR QA SUITE: ${title}`);
  console.log('='.repeat(80));
}

function pass(message) {
  console.log(`  ✅ [PASS] ${message}`);
}

function fail(message, details = null) {
  console.error(`  ❌ [FAIL] ${message}`);
  if (details) console.error(`     Details:`, details);
}

// --- Test Case A: Automatic Fallback Resilience ---
async function runFallbackResilienceTest() {
  printHeader("Test Case A: Connection Loss & Automatic Fallback Resilience");
  
  // Back up original environment
  const originalLlmMode = process.env.LLM_MODE;
  const originalLocalUrl = process.env.LOCAL_LLM_URL;

  console.log("1. Simulating local model crash (pointing LOCAL_LLM_URL to an offline port 9999)...");
  process.env.LLM_MODE = 'local';
  process.env.LOCAL_LLM_URL = 'http://localhost:9999/api/generate';

  const testPrompt = "Translate the word 'probability' to French. Output only the translated word.";
  const start = Date.now();
  
  try {
    const response = await LLMProvider.generateCompletion(testPrompt);
    const latency = (Date.now() - start) / 1000;
    
    if (response.toLowerCase().includes('probabilité') || response.toLowerCase().includes('probabilite')) {
      pass(`Resilience chain worked! Fell back to cloud models successfully.`);
      console.log(`     Response: "${response.trim()}"`);
      console.log(`     Fallback Latency: ${latency.toFixed(2)}s`);
    } else {
      fail(`Unexpected response received during fallback: "${response}"`);
    }
  } catch (err) {
    fail("System crashed when local model was offline instead of falling back!", err.message);
  } finally {
    // Restore environment
    process.env.LLM_MODE = originalLlmMode;
    process.env.LOCAL_LLM_URL = originalLocalUrl;
  }
}

// --- Test Case B: Irrelevant Query & Noise Injection (Semantic Filtering) ---
async function runSemanticFilteringTest() {
  printHeader("Test Case B: Semantic Noise Filtering & Out-of-Distribution Queries");

  const junkQuery = "How do you bake a pepperoni pizza from scratch?";
  console.log(`Querying vector store with out-of-distribution noise: "${junkQuery}"`);

  const bookId = "38c038ee-eef6-4637-ad6f-ea65fb06dbdc"; // Designing Data Intensive Applications Book ID
  
  try {
    const res = await fetchHttp(`${COPROCESSOR_URL}/retrieve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: junkQuery,
        book_id: bookId,
        chapter_num: 1
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const results = await res.json();
    
    console.log(`     Results retrieved for junk query: ${results.length}`);
    pass("Vector store handled out-of-distribution query without throwing errors.");
  } catch (err) {
    fail("Vector store search crashed on irrelevant query", err);
    if (err.cause) console.error("     Cause:", err.cause);
  }
}

// --- Test Case C: Ingestion Boundary & LaTeX Parsing Stress Test ---
async function runIngestionStressTest() {
  printHeader("Test Case C: Ingestion Boundary & Mathematical Formula Formatting Stress Test");

  const stressText = `
  Here is a complex math definition for Central Limit Theorem:
  Let $X_1, X_2, \\dots, X_n$ be a sequence of independent and identically distributed (i.i.d.) random variables with mean $\\mu$ and finite variance $\\sigma^2$. 
  Then, as $n \\to \\infty$, the sample average $\\bar{X}_n$ converges in distribution:
  $$ \\sqrt{n}(\\bar{X}_n - \\mu) \\xrightarrow{d} \\mathcal{N}(0, \\sigma^2) $$
  
  Here is some code in Python:
  \`\`\`python
  def calculate_mean(data):
      return sum(data) / len(data) if data else 0.0
  \`\`\`
  
  Special Character symbols check: 🚀 🍎 漢字 (Hanzi) 100% € £ ¥
  `;

  console.log("Ingesting stress text with complex LaTeX equations and special characters...");
  
  const testBookId = "f245649e-1173-4596-a6aa-7f48351f396e"; // Test Book ID
  const chapterNum = 88; // Test Chapter

  try {
    const res = await fetchHttp(`${COPROCESSOR_URL}/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: stressText,
        book_id: testBookId,
        chapter_num: chapterNum
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const result = await res.json();
    
    if (result.success && result.chunks_count > 0) {
      pass(`Parser processed stress text. Chunks extracted: ${result.chunks_count}`);
      
      const parsedChunks = result.payload.chunks || [];
      const hasMath = parsedChunks.some(c => c.content.includes('$') || c.content.includes('$$'));
      if (hasMath) {
        pass("LaTeX environments ($ and $$) were successfully preserved in output chunks.");
      } else {
        fail("Mathematical markers were stripped or modified during parsing.");
      }
    } else {
      fail("Ingestion returned success = false or zero chunks.");
    }
  } catch (err) {
    fail("Ingestion pipeline crashed under complex LaTeX/Formatting stress text", err);
    if (err.cause) console.error("     Cause:", err.cause);
  }
}

// --- Test Case D: Concurrency Stress Test ---
async function runConcurrencyStressTest() {
  printHeader("Test Case D: Concurrent Model Request Load Check");

  const queryPrompt = "Calculate 12 * 12. Respond with ONLY the number.";
  console.log("Simulating 3 concurrent requests hitting the local LLM concurrently...");

  const startTime = Date.now();
  try {
    const promises = [
      LLMProvider.generateCompletion(queryPrompt),
      LLMProvider.generateCompletion(queryPrompt),
      LLMProvider.generateCompletion(queryPrompt)
    ];

    const responses = await Promise.all(promises);
    const duration = (Date.now() - startTime) / 1000;

    pass(`All concurrent requests completed successfully!`);
    console.log(`     Responses: [ ${responses.map(r => r.trim()).join(', ')} ]`);
    console.log(`     Total Duration: ${duration.toFixed(2)} seconds`);
  } catch (err) {
    fail("Concurrency request failed (possible lockup or timeout)", err.message);
  }
}

// --- Test Runner ---
async function runSuite() {
  console.log('='.repeat(80));
  console.log('        SENIOR QA ENGINEER - ROBUSTNESS, FALLBACK & PERFORMANCE TESTS');
  console.log('='.repeat(80));

  await runFallbackResilienceTest();
  await runSemanticFilteringTest();
  await runIngestionStressTest();
  await runConcurrencyStressTest();

  console.log('\n' + '='.repeat(80));
  console.log('                  SENIOR QA SUITE EXECUTION COMPLETED');
  console.log('='.repeat(80));
}

runSuite();
