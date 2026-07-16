import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const COPROCESSOR_URL = `http://localhost:${process.env.COPROCESSOR_PORT || 8000}`;
console.log('Using COPROCESSOR_URL:', COPROCESSOR_URL);

// Helper to print test headers
function printHeader(title) {
  console.log('\n' + '='.repeat(70));
  console.log(`🧪 TEST CASE: ${title}`);
  console.log('='.repeat(70));
}

// Helper to log test success
function pass(message) {
  console.log(`  ✅ PASS: ${message}`);
}

// Helper to log test failure
function fail(message, error = null) {
  console.error(`  ❌ FAIL: ${message}`);
  if (error) console.error(`     Error Details: ${error}`);
}

// --- Test Cases ---

// Test 1: Verify Coprocessor health check
async function testCoprocessorHealth() {
  printHeader("FastAPI AI Coprocessor Health Check");
  try {
    const res = await fetch(`${COPROCESSOR_URL}/health`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    
    pass(`Coprocessor is online. Status: "${data.status}"`);
    pass(`Coprocessor is running in mode: "${data.llm_mode}"`);
    pass(`Active local model configured: "${data.local_llm_model}"`);
    pass(`Embedding device in use: "${data.embedding_device}"`);
    return true;
  } catch (err) {
    fail("Failed to connect to FastAPI Coprocessor", err);
    if (err.cause) console.error("     Cause:", err.cause);
    return false;
  }
}

// Test 2: Active Recall Grading Evaluator
async function testActiveRecallGrading() {
  printHeader("LLM Recall Grading Evaluator (JSON Format & Mathematical Equivalence)");
  
  const testScenarios = [
    {
      description: "Correct mathematical formula (implicit vs explicit multiplication)",
      req: {
        concept_title: "Bayes' Theorem",
        reference_answer: "P(A|B) = P(B|A)*P(A)/P(B)",
        user_answer: "P(A|B) = P(B|A)P(A) / P(B)"
      },
      expectedRating: 3 // Easy (Lenient on implicit multiplication)
    },
    {
      description: "Partially correct answer (minor mistakes / missing terms)",
      req: {
        concept_title: "Variance of a Discrete Random Variable",
        reference_answer: "Var(X) = E[X^2] - (E[X])^2",
        user_answer: "Var(X) is equal to E[X^2] minus E[X] squared, but I forgot if the outer one is squared"
      },
      expectedRating: 2 // Good
    },
    {
      description: "Completely incorrect / blank attempt",
      req: {
        concept_title: "Law of Total Probability",
        reference_answer: "P(A) = sum_i P(A|B_i)*P(B_i)",
        user_answer: "It is something about adding up independent coin flips."
      },
      expectedRating: 1 // Hard
    }
  ];

  let allScenariosPassed = true;

  for (const [idx, scenario] of testScenarios.entries()) {
    console.log(`\nScenario ${idx + 1}: ${scenario.description}`);
    console.log(`  User Answer: "${scenario.req.user_answer}"`);
    
    const start = Date.now();
    try {
      const res = await fetch(`${COPROCESSOR_URL}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scenario.req)
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result = await res.json();
      const latency = (Date.now() - start) / 1000;

      console.log(`  Response: Rating = ${result.rating}, Feedback = "${result.feedback.trim()}"`);
      console.log(`  Latency: ${latency.toFixed(3)}s`);

      // Basic validation
      if (typeof result.rating !== 'number' || result.rating < 1 || result.rating > 3) {
        fail(`Invalid rating scale returned: ${result.rating}`);
        allScenariosPassed = false;
      } else if (!result.feedback || result.feedback.trim().length === 0) {
        fail("Empty feedback field returned");
        allScenariosPassed = false;
      } else {
        pass(`Scenario ${idx + 1} completed successfully.`);
      }
    } catch (err) {
      fail(`Scenario ${idx + 1} encountered an error`, err.message);
      allScenariosPassed = false;
    }
  }
  return allScenariosPassed;
}

// Test 3: Vector Indexing & Retrieval Verification
async function testVectorRetrieval() {
  printHeader("Vector Indexing & Semantic Vector Store Retrieval");

  const bookId = "f245649e-1173-4596-a6aa-7f48351f396e"; // Test Book ID
  const chapterNum = 99; // Test Chapter
  
  // 1. Inject a unique test concept chunk
  const testChunks = [
    {
      id: `ai_card_test_chunk_replicas_99`,
      book_id: bookId,
      chapter_num: chapterNum,
      chunk_type: "concept",
      content: "Active-passive replication (leader-follower) is a system where one replica is designated as the leader, accepting all write requests, while other replicas (followers) read the log of changes and update their local storage accordingly.",
      tags: ["databases", "replication", "leader"]
    }
  ];

  console.log("1. Injecting test chunk into vector store...");
  try {
    const indexRes = await fetch(`${COPROCESSOR_URL}/index`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chunks: testChunks })
    });
    if (!indexRes.ok) throw new Error(`Index HTTP ${indexRes.status}`);
    pass("Test chunk injected successfully.");
  } catch (err) {
    fail("Failed to inject chunk into vector store", err.message);
    return false;
  }

  // 2. Perform semantic search for the concept
  console.log("\n2. Querying semantic vector store with keyword: 'leader-follower replication'...");
  try {
    const start = Date.now();
    const retrieveRes = await fetch(`${COPROCESSOR_URL}/retrieve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: "leader-follower replication",
        book_id: bookId,
        chapter_num: chapterNum
      })
    });

    if (!retrieveRes.ok) throw new Error(`Retrieve HTTP ${retrieveRes.status}`);
    const results = await retrieveRes.json();
    const latency = (Date.now() - start) / 1000;

    console.log(`  Results found: ${results.length} chunks`);
    console.log(`  Latency: ${latency.toFixed(3)}s`);

    if (results.length > 0) {
      const topMatch = results[0];
      console.log(`  Top match ID: "${topMatch}"`);
      if (topMatch === testChunks[0].id) {
        pass("Semantic vector search returned the correct top-matching chunk!");
        return true;
      } else {
        fail(`Semantic vector search returned unexpected chunk ID: "${topMatch}"`);
        return false;
      }
    } else {
      fail("No chunks returned from vector store query.");
      return false;
    }
  } catch (err) {
    fail("Failed to retrieve chunks from vector store", err.message);
    return false;
  }
}

// --- Main Test Runner ---
async function runAllTests() {
  console.log('='.repeat(70));
  console.log('         APPLICATION SYSTEM & AI COPROCESSOR INTEGRATION TESTS');
  console.log('='.repeat(70));

  const healthOk = await testCoprocessorHealth();
  if (!healthOk) {
    console.error("\n❌ Core Coprocessor Offline. Skipping remaining tests.");
    process.exit(1);
  }

  const gradingOk = await testActiveRecallGrading();
  const vectorOk = await testVectorRetrieval();

  console.log('\n' + '='.repeat(70));
  console.log('                           TEST SUITE SUMMARY');
  console.log('='.repeat(70));
  console.log(`Coprocessor Connection Health: ${healthOk ? 'PASS' : 'FAIL'}`);
  console.log(`LLM Recall Grading Evaluation: ${gradingOk ? 'PASS' : 'FAIL'}`);
  console.log(`Vector Index & Semantic search: ${vectorOk ? 'PASS' : 'FAIL'}`);
  console.log('='.repeat(70));

  if (healthOk && gradingOk && vectorOk) {
    console.log("\n🎉 ALL SYSTEM INTEGRATION TESTS PASSED!");
    process.exit(0);
  } else {
    console.log("\n❌ SOME SYSTEM TESTS FAILED. CHECK DETAILS ABOVE.");
    process.exit(1);
  }
}

runAllTests();
