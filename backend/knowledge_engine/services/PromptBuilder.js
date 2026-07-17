export const PromptBuilder = {
  /**
   * Builds the finalized prompts for the LLM using graph and search contexts.
   */
  buildPrompt(queryStr, graphContext, searchContext, traversalPath, studentProfile = '') {
    let contextSection = '';
    
    if (graphContext) {
      contextSection += `
FOUNDATIONAL KNOWLEDGE GRAPH PATH (in prerequisite order):
These concepts build on top of each other. Walk through the explanation following this conceptual path: "${traversalPath}".
---
${graphContext}
---
`;
    }

    if (searchContext) {
      contextSection += `
ADDITIONAL SEARCH DETAILS:
Use these chunks for specific definitions, formulas, or practice problem examples:
---
${searchContext}
---
`;
    }

    if (!graphContext && !searchContext) {
      contextSection += `
*(Note: No notes or chunks for this chapter/book are ingested in the database yet. Answer using general statistics and probability knowledge.)*
`;
    }

    const profileSection = studentProfile ? `
STUDENT LEARNING PROFILE (personalize only when relevant):
---
${studentProfile}
---
Use this evidence to calibrate depth and examples. Address prerequisite gaps before advanced material, but do not mention internal profiling unless it directly helps the student.
` : '';

    return `You are a professional textbook teaching assistant.
Answer the following user question:
"${queryStr}"

${contextSection}
${profileSection}

Guidelines:
1. Provide a clear, comprehensive answer using the context.
2. If a foundational knowledge path is provided, explain the concepts in that logical order. Explain the prerequisite concepts first before moving to more advanced concepts.
3. Format all equations/math using LaTeX ($ for inline, $$ for block formulas).
4. Maintain a premium, academic, and direct tone.
5. ADAPT TO STUDENT MASTERY: For each concept node in the FOUNDATIONAL KNOWLEDGE GRAPH PATH, note the "Student Mastery" percentage:
   - If mastery is high (>= 80%), treat it as mastered. Do not explain basic definitions of it in depth; instead, reference it briefly as a solid foundation and focus your response on building the next concept.
   - If mastery is low (< 80%), treat it as a weak area or new concept. Explain it thoroughly using intuitive descriptions, analogies, and step-by-step mathematical examples.
   - If a prerequisite concept on the path has very low mastery (< 50%), dedicate extra care to it, as understanding it is critical for the target concept.
   - If the student's question assumes knowledge of a prerequisite that they have not mastered, gently remind them of this diagnostic insight (e.g., "Note: We'll start with [Prerequisite] since your mastery is currently 20%...").`;
  }
};
export default PromptBuilder;
