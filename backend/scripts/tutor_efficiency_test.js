import dotenv from 'dotenv';
import path from 'url';
import http from 'http';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

import dotenvLib from 'dotenv';
dotenvLib.config({ path: resolve(__dirname, '../.env') });

const API_URL = `http://127.0.0.1:${process.env.PORT || 5000}`;

// Global cookie storage for request headers
let sessionCookies = '';

// Custom HTTP Client helper
function fetchHttp(url, options = {}) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const reqOptions = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname + parsedUrl.search,
      method: options.method || 'GET',
      headers: {
        ...(options.headers || {}),
        'Cookie': sessionCookies
      }
    };

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          headers: res.headers,
          json: async () => {
            try {
              return JSON.parse(data);
            } catch (e) {
              throw new Error(`Failed to parse JSON: ${data}`);
            }
          },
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

function printHeader(title) {
  console.log('\n' + '='.repeat(80));
  console.log(`⏱️  TUTOR MODULE EFFICIENCY BENCHMARK: ${title}`);
  console.log('='.repeat(80));
}

// Perform automated register & login to obtain session cookies
async function authenticateQA() {
  console.log("🔑 Authenticating QA test session...");
  const credentials = {
    email: 'qa_tutor_benchmarker@local',
    password: 'securePassword123!',
    name: 'QA Tutor Benchmarker'
  };

  // 1. Try to register (will fail if already exists, which is fine)
  try {
    await fetchHttp(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials)
    });
  } catch (err) {
    // Ignore registration failures (already registered)
  }

  // 2. Perform login to get session cookies
  try {
    const res = await fetchHttp(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: credentials.email, password: credentials.password })
    });

    if (!res.ok) {
      throw new Error(`Login responded with status: ${res.status}`);
    }

    const setCookieHeaders = res.headers['set-cookie'] || [];
    // Concatenate cookies into a single string for subsequent header injections
    sessionCookies = setCookieHeaders.map(c => c.split(';')[0]).join('; ');
    console.log("✅ QA Authentication successful.");
  } catch (err) {
    console.error("❌ Authentication handshake failed. Running unauthenticated (may 401). Error:", err.message);
  }
}

async function runEfficiencyTests() {
  await authenticateQA();

  console.log('\n' + '='.repeat(80));
  console.log('             TUTOR MODULE PERFORMANCE & EFFICIENCY AUDIT');
  console.log('='.repeat(80));

  const bookId = 'book_1783939376529'; // Martin Kleppmann textbook workspace slug
  
  // 1. Benchmark Pending Concepts Retrieval Latency
  printHeader("Pending Concepts Retrieval (DB Query Performance)");
  try {
    const start = Date.now();
    const res = await fetchHttp(`${API_URL}/api/tutor/concepts?book_id=${bookId}&status=PENDING`);
    const duration = Date.now() - start;

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    
    console.log(`   --> Chunks count in pending list: ${data.concepts ? data.concepts.length : 0}`);
    console.log(`   --> DB Query & Network latency: ${duration}ms`);
    if (duration < 150) {
      console.log("   ✅ PASS: Database response is highly optimal (< 150ms)");
    } else {
      console.log("   ⚠️ WARNING: Latency is slightly high (> 150ms). Consider adding index on (bookId, status, chapterNum).");
    }
  } catch (err) {
    console.error("   ❌ Failed Pending Concept Audit:", err.message);
  }

  // 2. Benchmark Bulk Relationship Mapping Latency
  printHeader("Prerequisite Relationship Resolution");
  try {
    const start = Date.now();
    const res = await fetchHttp(`${API_URL}/api/tutor/edges?book_id=${bookId}`);
    const duration = Date.now() - start;

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    console.log(`   --> Prerequisite Edges fetched: ${data.edges ? data.edges.length : 0}`);
    console.log(`   --> Edge fetch latency (with JOINs): ${duration}ms`);
    if (duration < 200) {
      console.log("   ✅ PASS: Relational JOIN query resolved efficiently (< 200ms)");
    } else {
      console.log("   ⚠️ WARNING: Consider caching or query optimization.");
    }
  } catch (err) {
    console.error("   ❌ Failed Prerequisite Link Audit:", err.message);
  }

  // 3. Benchmark Bulk Publish Latency (Transaction stress test)
  printHeader("Bulk Publish Chapter (Transaction execution time)");
  try {
    const start = Date.now();
    // Simulate bulk publishing Chapter 99
    const res = await fetchHttp(`${API_URL}/api/tutor/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        book_id: bookId,
        chapter_num: 99
      })
    });
    const duration = Date.now() - start;

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    console.log(`   --> Concepts published: ${data.conceptsCount || 0}`);
    console.log(`   --> Dependency edges approved: ${data.edgesCount || 0}`);
    console.log(`   --> Publish action transaction execution time: ${duration}ms`);
    if (duration < 300) {
      console.log("   ✅ PASS: Bulk update transaction resolved safely and efficiently (< 300ms)");
    } else {
      console.log("   ⚠️ WARNING: Transaction time is long. Large batch updates could hold locks.");
    }
  } catch (err) {
    console.error("   ❌ Failed Bulk Publish Audit:", err.message);
  }

  // 4. Benchmark Class Blindspots Analytics (aggregation + heatmap computation)
  printHeader("Class Blindspots Analytics (Cross-student aggregation)");
  try {
    const start = Date.now();
    const res = await fetchHttp(`${API_URL}/api/tutor/class-analytics?book_id=${bookId}`);
    const duration = Date.now() - start;

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    console.log(`   --> Concepts in heatmap: ${data.conceptHeatmap ? data.conceptHeatmap.length : 0}`);
    console.log(`   --> Students tracked: ${data.totalStudentsTracked || 0}`);
    console.log(`   --> Chapters summarized: ${data.chapterSummaries ? data.chapterSummaries.length : 0}`);
    console.log(`   --> Curriculum suggestions: ${data.curriculumSuggestions ? data.curriculumSuggestions.length : 0}`);
    console.log(`   --> Full aggregation + heatmap computation latency: ${duration}ms`);
    if (duration < 300) {
      console.log("   ✅ PASS: Cross-student aggregation resolved efficiently (< 300ms)");
    } else {
      console.log("   ⚠️ WARNING: Aggregation is slow. Consider materializing views or caching heatmap data.");
    }
  } catch (err) {
    console.error("   ❌ Failed Class Blindspots Audit:", err.message);
  }

  console.log('\n' + '='.repeat(80));
  console.log('                  TUTOR MODULE PERFORMANCE AUDIT COMPLETE');
  console.log('='.repeat(80));
}

runEfficiencyTests();
