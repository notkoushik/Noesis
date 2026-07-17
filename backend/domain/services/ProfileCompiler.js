const BLOOM_LEVELS = { Remember: 1, Understand: 2, Apply: 3, Analyze: 4, Evaluate: 5, Create: 6 };
const pct = (value) => `${Math.round(value * 100)}%`;

export class ProfileCompiler {
  constructor({ studentProfileRepository, activityEventRepository, studentConceptStateRepository, studentQuestionRepository, conceptRepository, graphTraversal }) {
    Object.assign(this, { studentProfileRepository, activityEventRepository, studentConceptStateRepository, studentQuestionRepository, conceptRepository, graphTraversal });
  }

  async getCompiledProfile(userId, bookId) {
    const profile = await this.studentProfileRepository.getProfile(userId, bookId);
    return profile?.profileMarkdown || '';
  }

  async compile(userId, bookId) {
    const [events, states, questions, concepts] = await Promise.all([
      this.activityEventRepository.getRecentEvents(userId, bookId, 200),
      this.studentConceptStateRepository.getStatesForUserInBook(userId, bookId),
      this.studentQuestionRepository.getQuestionsForUserInBook(userId, bookId),
      this.conceptRepository.getConceptsByBook(userId, bookId)
    ]);
    const conceptById = new Map(concepts.map((concept) => [concept.id, concept]));
    const stateByConcept = new Map(states.map((state) => [state.conceptId, state]));
    const strong = [], weak = [], gap = [];
    for (const state of states) {
      const concept = conceptById.get(state.conceptId);
      if (!concept) continue;
      const item = { title: concept.title, chapterNum: concept.chapterNum, mastery: state.mastery, slips: state.slipsCount || 0, guesses: state.guessesCount || 0 };
      if (state.mastery >= 0.8) strong.push(item);
      if (state.mastery < 0.5) weak.push(item);
    }
    for (const concept of concepts) {
      const prereqs = await this.safePrerequisites(userId, concept.id);
      const broken = prereqs.find((prereq) => (stateByConcept.get(prereq.id)?.mastery || 0) < 0.5);
      if (broken) gap.push({ title: concept.title, prerequisite: broken.title, prerequisiteMastery: stateByConcept.get(broken.id)?.mastery || 0 });
    }

    const bloomQuestions = questions.filter((question) => BLOOM_LEVELS[question.category]);
    const recent = bloomQuestions.slice(0, 30).reverse();
    const averageComplexity = recent.length ? recent.reduce((sum, q) => sum + q.complexity, 0) / recent.length : 0;
    const midpoint = Math.max(1, Math.floor(recent.length / 2));
    const olderAverage = recent.slice(0, midpoint).reduce((sum, q) => sum + q.complexity, 0) / midpoint || 0;
    const newer = recent.slice(midpoint);
    const newerAverage = newer.reduce((sum, q) => sum + q.complexity, 0) / newer.length || 0;
    const complexityTrend = newerAverage - olderAverage;
    const learningLevel = averageComplexity >= 4.5 ? 'Advanced analytical' : averageComplexity >= 3 ? 'Application-focused' : averageComplexity >= 2 ? 'Developing conceptual' : 'Foundation-building';
    const totalSlips = states.reduce((sum, state) => sum + (state.slipsCount || 0), 0);
    const totalGuesses = states.reduce((sum, state) => sum + (state.guessesCount || 0), 0);
    const eventCounts = events.reduce((counts, event) => ({ ...counts, [event.eventType]: (counts[event.eventType] || 0) + 1 }), {});
    const sessions = events.filter((event) => event.eventType === 'SESSION_START').length;
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const activeDays = new Set(events.filter((event) => event.createdAt >= weekStart).map((event) => event.createdAt.toISOString().slice(0, 10))).size;
    const cognitiveMetrics = { learningLevel, bloomLevel: Number(averageComplexity.toFixed(2)), complexityTrend: Number(complexityTrend.toFixed(2)), questionsAnalyzed: bloomQuestions.length };
    const learningPatterns = { studyDaysLastWeek: activeDays, sessionsObserved: sessions, preferredInteraction: Object.entries(eventCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'No activity yet' };
    const errorPatterns = { totalSlips, totalGuesses, slipTopics: weak.filter((item) => item.slips > 0).map((item) => item.title), guessTopics: weak.filter((item) => item.guesses > 0).map((item) => item.title) };
    const strengthWeaknessMap = { strong, weak, gap };
    const markdown = this.toMarkdown({ cognitiveMetrics, learningPatterns, errorPatterns, strengthWeaknessMap, recent });
    return this.studentProfileRepository.saveProfile(userId, bookId, {
      profileMarkdown: markdown,
      cognitiveMetrics: JSON.stringify(cognitiveMetrics),
      learningPatterns: JSON.stringify(learningPatterns),
      errorPatterns: JSON.stringify(errorPatterns),
      strengthWeaknessMap: JSON.stringify(strengthWeaknessMap)
    });
  }

  async safePrerequisites(userId, conceptId) {
    try {
      const prerequisites = await this.graphTraversal.getPrerequisites(userId, conceptId);
      return prerequisites.filter((concept) => concept.id !== conceptId);
    } catch { return []; }
  }

  toMarkdown({ cognitiveMetrics, learningPatterns, errorPatterns, strengthWeaknessMap, recent }) {
    const list = (items, format, empty = 'No evidence yet.') => items.length ? items.slice(0, 8).map(format).join('\n') : `- ${empty}`;
    const trend = cognitiveMetrics.complexityTrend > 0.2 ? 'Rising' : cognitiveMetrics.complexityTrend < -0.2 ? 'Falling' : 'Steady';
    return `# Student Learning Profile\n\n## Learning Readiness\n- **Current learning level:** ${cognitiveMetrics.learningLevel}\n- **Average question complexity:** ${cognitiveMetrics.bloomLevel}/6.0\n- **Question complexity trend:** ${trend}\n\n## Conceptual Understanding Map\n### Strong areas (mastery at least 80%)\n${list(strengthWeaknessMap.strong, (x) => `- ${x.title} (Ch. ${x.chapterNum}): ${pct(x.mastery)} mastery`)}\n\n### Areas to reinforce (mastery below 50%)\n${list(strengthWeaknessMap.weak, (x) => `- ${x.title} (Ch. ${x.chapterNum}): ${pct(x.mastery)} mastery, ${x.slips} slips, ${x.guesses} guesses`)}\n\n### Prerequisite gaps\n${list(strengthWeaknessMap.gap, (x) => `- ${x.title} depends on ${x.prerequisite} (${pct(x.prerequisiteMastery)} mastery)`)}\n\n## Learning Patterns\n- **Active study days, last week:** ${learningPatterns.studyDaysLastWeek}\n- **Preferred interaction:** ${learningPatterns.preferredInteraction}\n- **Sessions observed:** ${learningPatterns.sessionsObserved}\n\n## Error Patterns\n- **Careless slips:** ${errorPatterns.totalSlips}\n- **Possible guesses:** ${errorPatterns.totalGuesses}\n- **Slip-prone topics:** ${errorPatterns.slipTopics.join(', ') || 'None identified yet'}\n\n## Recent Question Evolution\n${list(recent.slice(-10), (q, index) => `${index + 1}. ${q.category} (${q.complexity.toFixed(1)}/6.0): ${q.question.slice(0, 160)}`, 'Ask questions or review concepts to build this section.')}`;
  }
}

export default ProfileCompiler;
