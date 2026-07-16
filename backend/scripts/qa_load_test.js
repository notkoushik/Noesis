import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { LLMProvider } from '../knowledge_engine/providers/LLMProvider.js';

async function sendBatch(batchSize, query) {
  const startTime = Date.now();
  const promises = [];
  
  for (let i = 0; i < batchSize; i++) {
    promises.push(
      LLMProvider.generateCompletion(query)
        .then(res => ({ success: true, response: res }))
        .catch(err => ({ success: false, error: err.message }))
    );
  }
  
  const results = await Promise.all(promises);
  const duration = (Date.now() - startTime) / 1000;
  
  const successCount = results.filter(r => r.success).length;
  const failureCount = results.filter(r => !r.success).length;
  
  // Calculate average latency (since requests run concurrently, we look at the time-to-completion)
  return {
    batchSize,
    duration,
    successCount,
    failureCount,
    avgTimePerRequest: duration / batchSize,
    successRate: (successCount / batchSize) * 100
  };
}

async function runLoadTest() {
  console.log('='.repeat(80));
  console.log('                QA EXPORT LOAD & CONCURRENCY BENCHMARK');
  console.log('='.repeat(80));
  console.log('Testing local model (local-qwen:latest) concurrency limit...');
  
  const query = "What is the capital of France? Answer in one word.";
  
  // Define concurrency steps to test
  const steps = [1, 3, 5, 10, 15];
  const report = [];

  for (const concurrency of steps) {
    console.log(`\n🚀 Testing Concurrency Level: ${concurrency} users...`);
    try {
      const stats = await sendBatch(concurrency, query);
      report.push(stats);
      console.log(`   --> Completed in ${stats.duration.toFixed(2)}s`);
      console.log(`   --> Success Rate: ${stats.successRate}%`);
      console.log(`   --> Effective Latency: ${(stats.duration).toFixed(2)}s (Avg: ${stats.avgTimePerRequest.toFixed(2)}s/request)`);
    } catch (err) {
      console.error(`   ❌ Crash at concurrency ${concurrency}:`, err.message);
    }
  }

  // Print Summary Table
  console.log('\n' + '='.repeat(80));
  console.log('                        CONCURRENCY LOAD SUMMARY');
  console.log('='.repeat(80));
  console.log(String('Users').padEnd(10) + ' | ' + String('Success %').padEnd(12) + ' | ' + String('Total Time').padEnd(12) + ' | ' + String('Avg Latency').padEnd(15) + ' | ' + String('Status'));
  console.log('-'.repeat(80));
  
  for (const row of report) {
    let status = "EXCELLENT";
    if (row.avgTimePerRequest > 3) status = "HIGH QUEUE TIME";
    if (row.successRate < 100) status = "CRITICAL FAILURES";
    
    console.log(
      String(row.batchSize).padEnd(10) + ' | ' +
      (String(row.successRate) + "%").padEnd(12) + ' | ' +
      (row.duration.toFixed(2) + "s").padEnd(12) + ' | ' +
      (row.avgTimePerRequest.toFixed(2) + "s").padEnd(15) + ' | ' +
      status
    );
  }
  console.log('='.repeat(80));
  
  // Deployment bottleneck analysis
  console.log("\n💡 DEPLOYMENT RECOMMENDATIONS & ANALYSES:");
  console.log("1. Ollama Queueing: Ollama processes requests sequentially by default. With multiple users,");
  console.log("   latency scales linearly (N times baseline). Standard CPU setups cannot handle > 5 parallel users.");
  console.log("2. Production Deployment: In production, switch LLM_MODE to 'cloud' (Gemini/Groq) or use a hosting provider");
  console.log("   like vLLM, Hugging Face TGI, or Together AI which support continuous batching, tensor parallelism,");
  console.log("   and high concurrent request scheduling.");
  console.log("3. Vector DB Pool: Ensure PGVector/ChromaDB has an active connection pool (> 20 connections) in production.");
}

runLoadTest();
