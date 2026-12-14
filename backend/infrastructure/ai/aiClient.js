import { GoogleGenerativeAI } from '@google/generative-ai';
import Groq from 'groq-sdk';

let aiClient = null;
let groqClient = null;
let clientsInitialized = false;

export function initAIClients() {
  if (clientsInitialized) return;
  clientsInitialized = true;

  const aiKey = process.env.GEMINI_API_KEY;
  if (aiKey) {
    try {
      aiClient = new GoogleGenerativeAI(aiKey);
      console.log('✅ Gemini API Client initialized.');
    } catch (err) {
      console.error('Failed to initialize Gemini API Client:', err);
    }
  } else {
    console.warn('⚠️  GEMINI_API_KEY not found. Gemini fallback disabled.');
  }

  const groqKey = process.env.GROQ_API_KEY || process.env.Groq_API_KEY;
  if (groqKey) {
    try {
      groqClient = new Groq({ apiKey: groqKey });
      console.log('✅ Groq API Client initialized.');
    } catch (err) {
      console.error('Failed to initialize Groq API Client:', err);
    }
  } else {
    console.warn('⚠️  GROQ_API_KEY not found. Groq fallback disabled.');
  }
}

export function hasAIConfigured() {
  initAIClients();
  return Boolean(aiClient || groqClient || process.env.LLM_MODE === 'local');
}

export function hasVisionConfigured() {
  initAIClients();
  return Boolean(aiClient);
}

export async function classifyBookDomain(title, author) {
  initAIClients();
  const prompt = `You are a book domain classifier. Given the title and author of a book, classify it into exactly ONE of these domains:
- mathematics  (statistics, probability, calculus, algebra, geometry)
- business      (MBA, management, finance, marketing, strategy, economics, accounting)
- medicine      (MBBS, anatomy, pharmacology, physiology, pathology, clinical, surgery)
- physics       (mechanics, electrodynamics, optics, quantum, thermodynamics)
- chemistry     (organic, inorganic, biochemistry, physical chemistry)
- computer_science (algorithms, programming, data structures, networking, AI, ML)
- law           (legal, jurisprudence, contracts, constitutional)
- humanities    (history, philosophy, literature, sociology, psychology)
- general       (does not clearly fit any specific domain above)

Book Title: "${title}"
Author: "${author || 'Unknown'}"

Respond with ONLY the single domain word from the list above. No explanation, no punctuation.`;

  const valid = ['mathematics', 'business', 'medicine', 'physics', 'chemistry', 'computer_science', 'law', 'humanities', 'general'];
  try {
    if (groqClient) {
      const domain = (await groqChat(prompt)).toLowerCase();
      return valid.includes(domain) ? domain : 'general';
    }
    if (aiClient) {
      const model = aiClient.getGenerativeModel({ model: 'gemini-2.5-flash-lite' });
      const result = await model.generateContent(prompt);
      const domain = result.response.text().trim().toLowerCase();
      return valid.includes(domain) ? domain : 'general';
    }
  } catch (err) {
    console.warn('Domain classification failed, defaulting to general:', err.message);
  }
  return 'general';
}

const DEFAULT_GROQ_MODEL = () => process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

export async function groqChat(prompt, model = DEFAULT_GROQ_MODEL(), maxTokens = 1024) {
  initAIClients();
  if (!groqClient) throw new Error('Groq client not initialized');
  const candidates = [...new Set([process.env.GROQ_MODEL, model, 'openai/gpt-oss-120b'].filter(Boolean))];
  let lastErr;
  for (const m of candidates) {
    try {
      const response = await groqClient.chat.completions.create({
        model: m,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: maxTokens
      });
      return response.choices[0]?.message?.content?.trim() || '';
    } catch (err) {
      lastErr = err;
      if (err?.status === 403 || err?.status === 404) continue;
      throw err;
    }
  }
  throw lastErr || new Error('All Groq candidate models failed');
}

export async function ollamaChat(
  prompt,
  model = process.env.LOCAL_LLM_MODEL || 'local-qwen:latest',
  maxTokens = 4096,
  { format = null, options = {} } = {}
) {
  const configuredContext = Number.parseInt(process.env.LOCAL_LLM_CONTEXT || '8192', 10);
  const baseUrl = process.env.OLLAMA_BASE_URL
    ? `${process.env.OLLAMA_BASE_URL.replace(/\/+$/, '')}/api/generate`
    : (process.env.LOCAL_LLM_URL || 'http://localhost:11434/api/generate');

  const response = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      keep_alive: '10m',
      ...(format ? { format } : {}),
      options: {
        num_ctx: Number.isFinite(configuredContext) ? configuredContext : 8192,
        num_predict: maxTokens,
        temperature: 0.1,
        ...options
      }
    })
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(`Ollama HTTP ${response.status}${errorBody ? `: ${errorBody.slice(0, 500)}` : ''}`);
  }
  const data = await response.json();
  return data.response?.trim() || '';
}

export async function callAI(
  parts,
  {
    geminiModel = 'gemini-2.5-flash',
    groqModel = 'llama-3.3-70b-versatile',
    maxTokens = 4096,
    retries = 1,
    localFormat = null,
    localOptions = {},
    validateLocalResponse = null
  } = {}
) {
  initAIClients();
  const isTextOnly = typeof parts === 'string' || (Array.isArray(parts) && parts.every((p) => typeof p === 'string'));
  const textParts = Array.isArray(parts) ? parts.filter((p) => typeof p === 'string').join('\n\n') : String(parts);

  if (process.env.LLM_MODE === 'local' && isTextOnly && textParts.trim()) {
    try {
      const localModel = process.env.LOCAL_LLM_MODEL || 'local-qwen:latest';
      const text = await ollamaChat(textParts, localModel, maxTokens, { format: localFormat, options: localOptions });
      if (text && (!validateLocalResponse || validateLocalResponse(text))) return text;
      throw new Error('Local model did not return a valid structured response.');
    } catch (err) {
      console.warn(`[callAI] Local Ollama failed; falling back to Gemini/Groq: ${err.message}`);
    }
  }

  if (aiClient) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const modelInstance = aiClient.getGenerativeModel({ model: geminiModel });
        const result = await modelInstance.generateContent(parts);
        const text = result.response.text();
        if (text && text.trim().length > 0) return text.trim();
      } catch (err) {
        const is503 =
          err?.status === 503 ||
          err?.message?.includes('503') ||
          err?.message?.includes('Service Unavailable') ||
          err?.message?.includes('high demand');
        if (is503 && attempt < retries) {
          await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        console.warn(`[callAI] Gemini failed (${err?.status || err?.message}). Falling back to Groq...`);
        break;
      }
    }
  }

  if (groqClient && textParts.trim().length > 0) {
    const text = await groqChat(textParts, process.env.GROQ_MODEL || groqModel, maxTokens);
    if (text && text.trim().length > 0) return text.trim();
  }

  throw new Error('All AI providers failed. Please try again in a moment.');
}

export function base64ToGenerativePart(base64DataUrl) {
  const matches = base64DataUrl.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
  if (!matches || matches.length !== 3) {
    throw new Error('Invalid base64 data URL');
  }
  return {
    inlineData: {
      data: matches[2],
      mimeType: matches[1]
    }
  };
}

export const DEFAULT_CHAPTERS = [
  { num: 1, title: 'Introduction to Statistics', color: 'primary', desc: 'Descriptive statistics, frequency distributions, histograms, sample mean, variance, and standard deviation.', topics: ['Descriptive Statistics', 'Frequency Tables', 'Histograms', 'Sample Mean', 'Variance'], pages: '1–35' },
  { num: 2, title: 'Elements of Probability', color: 'blue', desc: "Sample spaces, events, axioms of probability, equally likely outcomes, conditional probability, Bayes' formula.", topics: ['Sample Space', "Bayes' Formula", 'Conditional Probability', 'Independence'], pages: '37–90' },
  { num: 3, title: 'Random Variables & Expectation', color: 'purple', desc: 'Discrete and continuous random variables, expectation, variance, covariance, and moment generating functions.', topics: ['Discrete RV', 'Continuous RV', 'Expectation', 'Variance', 'MGF'], pages: '91–154' },
  { num: 4, title: 'Special Random Variables', color: 'gold', desc: 'Binomial, Poisson, hypergeometric, normal, exponential, gamma, chi-square, and t-distributions.', topics: ['Binomial', 'Poisson', 'Normal', 'Exponential', 't-Distribution'], pages: '155–228' },
  { num: 5, title: 'Distributions of Sampling Statistics', color: 'orange', desc: 'Sampling distributions, Central Limit Theorem, distributions of sample mean and variance.', topics: ['Central Limit Theorem', 'Sample Mean Dist.', 'Sample Variance Dist.'], pages: '229–262' },
  { num: 6, title: 'Parameter Estimation', color: 'primary', desc: 'Maximum likelihood estimation, confidence intervals for mean, proportion, and variance.', topics: ['MLE', 'Confidence Intervals', 'Point Estimation', 'Interval Estimation'], pages: '263–330' },
  { num: 7, title: 'Hypothesis Testing', color: 'blue', desc: 'Significance tests, p-values, t-tests, chi-square tests, F-tests, and power of a test.', topics: ['p-values', 't-test', 'Chi-square Test', 'Type I/II Errors', 'Power'], pages: '331–406' },
  { num: 8, title: 'Regression', color: 'purple', desc: 'Simple and multiple linear regression, least squares, coefficient of determination, and prediction intervals.', topics: ['Simple Regression', 'Multiple Regression', 'Least Squares', 'R-squared'], pages: '407–480' },
  { num: 9, title: 'Analysis of Variance', color: 'gold', desc: 'One-way ANOVA, two-way ANOVA, F-test for regression, interaction effects.', topics: ['One-way ANOVA', 'Two-way ANOVA', 'F-test', 'Interaction'], pages: '481–530' },
  { num: 10, title: 'Goodness of Fit Tests', color: 'orange', desc: 'Chi-square goodness-of-fit tests, tests for independence in contingency tables.', topics: ['Chi-square GoF', 'Contingency Tables', 'Independence Tests'], pages: '531–564' },
  { num: 11, title: 'Nonparametric Hypothesis Tests', color: 'primary', desc: 'Sign test, signed-rank test, rank-sum test, runs test, Spearman rank correlation.', topics: ['Sign Test', 'Wilcoxon', 'Rank-Sum Test', 'Spearman Correlation'], pages: '565–614' },
  { num: 12, title: 'Quality Control', color: 'blue', desc: 'Control charts for measurements and attributes, X-bar, R, p, and c charts, acceptance sampling.', topics: ['Control Charts', 'X-bar Chart', 'R Chart', 'Acceptance Sampling'], pages: '615–654' },
  { num: 13, title: 'Life Testing', color: 'purple', desc: 'Hazard rate, exponential and Weibull models, reliability, censored data analysis.', topics: ['Hazard Rate', 'Exponential Model', 'Weibull Model', 'Reliability'], pages: '655–692' },
  { num: 14, title: 'Simulation, Bootstrap & Permutation Tests', color: 'gold', desc: 'Monte Carlo simulation, bootstrap confidence intervals, permutation tests.', topics: ['Monte Carlo', 'Bootstrap', 'Permutation Tests', 'Simulation'], pages: '693–730' },
  { num: 15, title: 'Appendix: Tables & References', color: 'orange', desc: 'Standard normal table, t-table, chi-square table, F-distribution table, and references.', topics: ['Z-table', 't-table', 'Chi-square Table', 'F-table'], pages: '731–760' }
];
