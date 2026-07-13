import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { GoogleGenerativeAI } from '@google/generative-ai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env variables
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("Error: GEMINI_API_KEY is not defined in backend/.env");
  process.exit(1);
}

const ai = new GoogleGenerativeAI(apiKey);
const model = ai.getGenerativeModel({ model: 'gemini-1.5-flash' });

const outputDir = 'C:\\Users\\koushik\\.gemini\\antigravity-ide\\brain\\fdc1ecd8-1455-4b5b-bf56-71b2f5f87456\\design_team';
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const agents = [
  {
    name: '1_ux_researcher.md',
    title: 'UX Research Critique',
    prompt: `You are the UX Research Agent.
Task: Review the entire user experience of our "Ross Notes" learning companion app.
Focus on identifying:
- Confusing flows (e.g. indexing textbooks, creating card states)
- Unnecessary clicks (e.g. jumping between editor, study, and dashboard)
- Cognitive overload (e.g. dense formula views, cluttered concept accordions)
- Dead screens (e.g. initial view with no books, empty search results)
- Inconsistent interactions (e.g. manual saving versus debounced autosaves)

Think and critique like a first-year engineering student trying to master probability and statistics.
DO NOT suggest visual redesign solutions. Act as a critical reviewer and critique the existing flow.`
  },
  {
    name: '2_product_designer.md',
    title: 'Product Design Workflow Blueprint',
    prompt: `You are the Product Designer.
Task: Redesign the core learning experience workflows of the application.
Do NOT focus on visual styles or colors. Focus on task workflows and state transitions.

Address these workflow questions:
1. What happens immediately after uploading/pasting a textbook index?
2. What happens immediately after a student asks the AI Tutor a question?
3. What is the workflow after finishing a chapter in the editor?
4. What is the workflow after reviewing active recall flashcards?`
  },
  {
    name: '3_design_system.md',
    title: 'Unified Design System Spec',
    prompt: `You are the Design System Agent.
Task: Establish a shared language of components to prevent the application from looking like a set of ad-hoc widgets.
Define consistent behaviors, spacing, typography, and structures for:
- Panels (sidebar workspace switcher, editor widgets)
- Cards (concept cards, formula cards, active recall flashcards)
- Learning Widgets (interactive simulations, formula detail popups)
- Progress & Mastery Widgets (completion rings, student analytics counters)
- Dialogs (new workspace modal, ingestion overlay)
- Navigation (main mode bar, chapter list)`
  },
  {
    name: '4_interaction_designer.md',
    title: 'Micro-interactions and Feedback Plan',
    prompt: `You are the Interaction Designer.
Task: Locate every moment in the learning workflow where the application feels stagnant or "dead".
Propose premium micro-interactions, smooth CSS transitions, and feedback loops for:
- Loading states (AI indexing, parsing, generating flashcards)
- Empty states (no concepts written, zero search results)
- Success states (successfully parsed book index, review completed)
- Error states (Gemini API rate limit, invalid chapter ingestion)
- Tab/mode transitions (switching between Editor, Spaced Study, and Q&A)`
  },
  {
    name: '5_cognitive_learning.md',
    title: 'Cognitive Science Learning Architecture',
    prompt: `You are a Cognitive Science Expert.
Task: Redesign this application so students retain concepts long-term instead of passively reading them.
Suggest educational features leveraging:
- Retrieval practice (writing formulas/answers from memory)
- Spaced repetition (SM-2 intervals and review scheduling)
- Interleaving (mixing probability problems across different chapters)
- Active recall (LLM-as-a-judge grading and structured feedback)
- Dual coding (sketching math diagrams alongside LaTeX formulas)
- Concept mapping (knowledge graph node relationships)`
  },
  {
    name: '6_information_architecture.md',
    title: 'Information Architecture Audit',
    prompt: `You are the Information Architecture Agent.
Task: Analyze the structural navigation of the app.
Critique:
- Does the navigation make sense? Should it be a Dashboard, a Workspace, or a Learning Journey?
- How should books, chapters, notes, and study modes be organized hierarchically?`
  },
  {
    name: '7_visual_designer.md',
    title: 'Premium Visual Theme & AI Tutor Interface',
    prompt: `You are the Visual Designer.
Task: Define the aesthetic identity of the application.
Design the app to feel like a premium AI tutor guiding a student through learning probability.
Ensure that at any given moment, the user clearly knows:
1. Where they are in their curriculum
2. What they have learned so far (chapter mastery percentages)
3. What they should study next (spaced repetition queues)
4. Why they should study it (conceptual prerequisites and connection maps)`
  }
];

async function run() {
  console.log("🚀 Initializing Design Team Agents execution...");
  
  for (const agent of agents) {
    console.log(`🤖 Invoking Agent: ${agent.title}...`);
    try {
      const result = await model.generateContent([
        agent.prompt,
        "Here is the context of our current project: It is an active recall learning platform built with React, FastAPI, Prisma, and PostgreSQL. It contains a notes editor, drawing canvases, KaTeX formula renderers, an active recall SM-2 flashcard reviewer, and an AI graph Q&A engine."
      ]);
      
      const text = result.response.text();
      const content = `# ${agent.title}\n\n${text}`;
      const filePath = path.join(outputDir, agent.name);
      fs.writeFileSync(filePath, content, 'utf-8');
      console.log(`   Saved report to ${filePath}`);
    } catch (err) {
      console.error(`   Error running agent ${agent.title}:`, err.message);
    }
  }
  
  console.log("✅ All Design Team Agents have completed their audits!");
}

run();
