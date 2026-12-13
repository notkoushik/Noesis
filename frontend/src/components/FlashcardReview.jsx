import { useState, useEffect, useMemo } from 'react';
import { Sparkles, Brain, CheckCircle, RotateCcw, AlertTriangle, HelpCircle, BookOpen, ChevronRight, Info } from 'lucide-react';
import MathMarkdown from './MathMarkdown';
import ErrorBoundary from './ErrorBoundary';
import { resolveApiUrl } from '../config/api';

function validateLaTeXBrackets(text) {
  if (!text) return { isValid: true };
  
  // Count occurrences of $$
  const doubleDollarCount = (text.match(/\$\$/g) || []).length;
  if (doubleDollarCount % 2 !== 0) {
    return { 
      isValid: false, 
      message: 'Warning: You have an unmatched double dollar ($$) block math bracket.' 
    };
  }
  
  // Count single $, but be careful: we must subtract the $$ ones first
  const cleanText = text.replace(/\$\$/g, '');
  const singleDollarCount = (cleanText.match(/\$/g) || []).length;
  if (singleDollarCount % 2 !== 0) {
    return { 
      isValid: false, 
      message: 'Warning: You have an unmatched single dollar ($) inline math bracket.' 
    };
  }
  
  return { isValid: true };
}

function choicePreview(text) {
  const normalized = String(text || '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/[>*`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized.length > 240 ? `${normalized.slice(0, 237)}...` : normalized;
}

export default function FlashcardReview({ notesStore, activeChapterNum, onReviewRecorded, onFlashcardsGenerated, activeBookId, activeChMetadata, activeStudentId }) {
  const [reviewScope, setReviewScope] = useState('chapter'); // 'chapter' or 'all'
  const [cards, setCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [loadingAI, setLoadingAI] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [userAnswer, setUserAnswer] = useState('');
  const [answerMode, setAnswerMode] = useState('type');
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState(null);
  const [showScopeDetails, setShowScopeDetails] = useState(false);
  const [showExplainedFeed, setShowExplainedFeed] = useState(false);
  const [expandedConcepts, setExpandedConcepts] = useState({});

  const toggleConceptExpanded = (conceptId) => {
    setExpandedConcepts(prev => ({
      ...prev,
      [conceptId]: !prev[conceptId]
    }));
  };

  const handleScrollToExplanation = (conceptId) => {
    setShowExplainedFeed(true);
    setExpandedConcepts(prev => ({
      ...prev,
      [conceptId]: true
    }));
    setTimeout(() => {
      const el = document.getElementById(`ai-feed-${conceptId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.borderColor = 'var(--color-primary)';
        el.style.boxShadow = '0 0 15px var(--color-primary-highlight)';
        el.style.transition = 'all 0.5s ease';
        setTimeout(() => {
          el.style.borderColor = 'var(--color-divider)';
          el.style.boxShadow = 'none';
        }, 2000);
      }
    }, 150);
  };

  // Collect and filter due cards
  useEffect(() => {
    const now = Date.now();
    const collected = [];

    const chaptersToProcess = reviewScope === 'chapter' && activeChapterNum !== null 
      ? [activeChapterNum] 
      : Object.keys(notesStore).map(Number);

    chaptersToProcess.forEach(chNum => {
      const chapterData = notesStore[chNum];
      if (chapterData && chapterData.concepts) {
        chapterData.concepts.forEach(c => {
          // A card is due if nextReview is in the past, or never reviewed (nextReview === 0)
          const isDue = !c.nextReview || c.nextReview <= now;
          if (isDue) {
            collected.push({ ...c, chapterNum: chNum });
          }
        });
      }
    });

    // Shuffle collected cards to mix chapters
    Promise.resolve().then(() => {
      setCards(collected.sort(() => Math.random() - 0.5));
      setCurrentIndex(0);
      setIsFlipped(false);
      setErrorMsg('');
      setUserAnswer('');
      setSelectedOptionId(null);
      setEvaluationResult(null);
    });
  }, [notesStore, activeChapterNum, reviewScope]);

  const activeCard = cards[currentIndex];

  const choiceOptions = useMemo(() => {
    if (!activeCard) return [];
    const correct = { id: activeCard.id, text: activeCard.info || activeCard.title, correct: true };
    const distractors = cards
      .filter((card) => card.id !== activeCard.id && (card.info || card.title))
      .sort(() => Math.random() - 0.5)
      .slice(0, 3)
      .map((card) => ({ id: card.id, text: card.info || card.title, correct: false }));
    return [correct, ...distractors].sort(() => Math.random() - 0.5);
  }, [activeCard, cards]);

  const handleEvaluateSubmit = async (answer = userAnswer) => {
    if (!activeCard) return;
    setEvaluating(true);
    setErrorMsg('');
    try {
      const res = await fetch(resolveApiUrl(`/api/concepts/${activeCard.id}/evaluate`), {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ userAnswer: answer })
      });
      if (res.ok) {
        const data = await res.json();
        setEvaluationResult({
          rating: data.rating,
          feedback: data.feedback
        });
        
        // Notify parent to update notesStore locally
        onReviewRecorded(activeCard.chapterNum, activeCard.id, {
          interval: data.interval,
          repetition: data.repetition,
          easeFactor: data.easeFactor,
          nextReview: data.nextReview,
          mastery: data.mastery,
          slipsCount: data.slipsCount,
          guessesCount: data.guessesCount
        });

        window.dispatchEvent(new CustomEvent('learning-review-recorded', {
          detail: {
            conceptId: activeCard.id,
            chapterNum: activeCard.chapterNum,
            mastery: data.mastery,
            rating: data.rating
          }
        }));
        
        setIsFlipped(true);
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Recall evaluation failed.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Network error. Failed to reach evaluation endpoint.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleNextCard = () => {
    setUserAnswer('');
    setSelectedOptionId(null);
    setEvaluationResult(null);
    setIsFlipped(false);
    setTimeout(() => {
      setCurrentIndex(prev => prev + 1);
    }, 150);
  };

  const handleAIGenerate = async () => {
    if (activeChapterNum === null) return;
    const chNotes = notesStore[activeChapterNum];
    if (!chNotes || (!chNotes.formulas?.trim() && !chNotes.insights?.trim() && !chNotes.problems?.trim())) {
      setErrorMsg('Please write some formulas, insights, or problem notes first so the AI can analyze them!');
      return;
    }

    setLoadingAI(true);
    setErrorMsg('');
    try {
      const res = await fetch(resolveApiUrl('/api/ai/generate-flashcards'), {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          chapterNum: activeChapterNum,
          formulas: chNotes.formulas,
          insights: chNotes.insights,
          problems: chNotes.problems,
          book_id: activeBookId
        })
      });
      if (res.ok) {
        const data = await res.json();
        onFlashcardsGenerated(activeChapterNum, data.cards);
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to generate flashcards.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Network error. Is the backend server running with your Gemini API key?');
    } finally {
      setLoadingAI(false);
    }
  };

  const mathValidation = validateLaTeXBrackets(userAnswer);

  return (
    <div className="flashcards-review-container animate-in" style={{ maxWidth: '640px', margin: '0 auto', padding: 'var(--space-4) 0' }}>
      {/* Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-6)' }}>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            onClick={() => setReviewScope('chapter')}
            style={{
              padding: '6px 12px',
              fontSize: 'var(--text-xs)',
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: reviewScope === 'chapter' ? 'var(--color-primary-highlight)' : 'var(--color-surface-offset)',
              color: reviewScope === 'chapter' ? 'var(--color-primary)' : 'var(--color-text-muted)'
            }}
            disabled={activeChapterNum === null}
          >
            Active Chapter
          </button>
          <button
            onClick={() => setReviewScope('all')}
            style={{
              padding: '6px 12px',
              fontSize: 'var(--text-xs)',
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: reviewScope === 'all' ? 'var(--color-primary-highlight)' : 'var(--color-surface-offset)',
              color: reviewScope === 'all' ? 'var(--color-primary)' : 'var(--color-text-muted)'
            }}
          >
            All Chapters
          </button>
        </div>

        {activeChapterNum !== null && reviewScope === 'chapter' && (
          <button
            onClick={handleAIGenerate}
            disabled={loadingAI}
            className="btn-add-keyword"
            style={{ fontSize: 'var(--text-xs)', height: '32px', gap: '6px' }}
          >
            <Sparkles size={12} />
            {loadingAI ? 'Generating...' : 'Generate AI Flashcards'}
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="glass-effect" style={{
          display: 'flex',
          gap: 'var(--space-2)',
          alignItems: 'center',
          borderColor: 'var(--color-warning)',
          background: 'var(--color-warning-highlight)',
          color: 'var(--color-warning)',
          padding: 'var(--space-3)',
          borderRadius: 'var(--radius-md)',
          fontSize: 'var(--text-xs)',
          marginBottom: 'var(--space-4)',
          fontWeight: 600
        }}>
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Chapter Topics & Review Scope */}
      {activeChMetadata && (
        <div className="glass-effect" style={{
          padding: 'var(--space-4)',
          borderRadius: 'var(--radius-lg)',
          marginBottom: 'var(--space-4)',
          border: '1px solid var(--color-divider)',
          background: 'rgba(255, 255, 255, 0.02)'
        }}>
          <div 
            onClick={() => setShowScopeDetails(!showScopeDetails)}
            style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BookOpen size={16} style={{ color: 'var(--color-primary)' }} />
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-text)' }}>
                Chapter Study Map: {activeChMetadata.title}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontSize: '10px', color: 'var(--color-text-faint)' }}>
                {showScopeDetails ? 'Hide details' : 'Show topics & queries'}
              </span>
              <ChevronRight 
                size={14} 
                style={{ 
                  color: 'var(--color-text-faint)', 
                  transform: showScopeDetails ? 'rotate(90deg)' : 'none',
                  transition: 'transform 0.2s'
                }} 
              />
            </div>
          </div>

          {showScopeDetails && (
            <div className="animate-in" style={{ marginTop: 'var(--space-3)', borderTop: '1px solid var(--color-divider)', paddingTop: 'var(--space-3)' }}>
              {/* Key Topics */}
              <div style={{ marginBottom: 'var(--space-3)' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                  Key Chapter Topics
                </span>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {(activeChMetadata.topics || []).map(topic => (
                    <span key={topic} style={{
                      fontSize: '10px',
                      padding: '3px 8px',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                      color: 'var(--color-text-muted)'
                    }}>
                      {topic}
                    </span>
                  ))}
                </div>
              </div>

              {/* Active Queries */}
              {cards.length > 0 && (
                <div>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                    Active Review Queries ({cards.length})
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '120px', overflowY: 'auto', paddingRight: '4px' }}>
                    {cards.map((c, idx) => {
                      const hasAI = !!(c.aiExplanation && c.aiExplanation.trim());
                      return (
                        <div 
                          key={c.id || idx} 
                          onClick={() => hasAI ? handleScrollToExplanation(c.id) : null}
                          title={hasAI ? "Click to view AI Explanation" : undefined}
                          style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'space-between',
                            gap: '6px', 
                            fontSize: 'var(--text-xs)', 
                            padding: '4px 6px',
                            borderRadius: 'var(--radius-sm)',
                            background: idx === currentIndex ? 'var(--color-primary-highlight)' : 'rgba(0,0,0,0.1)',
                            color: idx === currentIndex ? 'var(--color-primary)' : 'var(--color-text)',
                            borderLeft: idx === currentIndex ? '3px solid var(--color-primary)' : '3px solid transparent',
                            cursor: hasAI ? 'pointer' : 'default',
                            transition: 'background 0.2s'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                            <span style={{ fontWeight: 700, minWidth: '16px' }}>{idx + 1}.</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title || 'Untitled Concept'}</span>
                          </div>
                          {hasAI && (
                            <span style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: '3px', 
                              fontSize: '8px', 
                              fontWeight: 700, 
                              padding: '1px 5px', 
                              borderRadius: '4px', 
                              background: 'var(--color-primary-highlight)', 
                              color: 'var(--color-primary)'
                            }}>
                              <Sparkles size={8} /> AI Explained
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Flashcard view */}
      {cards.length === 0 ? (
        <div className="glass-effect" style={{
          padding: 'var(--space-10)',
          borderRadius: 'var(--radius-xl)',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 'var(--space-4)'
        }}>
          <CheckCircle size={48} style={{ color: 'var(--color-success)' }} />
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 400 }}>All Cards Reviewed!</h3>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
            There are no due cards right now. Check back later or generate new flashcards using the AI engine!
          </p>
        </div>
      ) : currentIndex >= cards.length ? (
        <div className="glass-effect" style={{
          padding: 'var(--space-10)',
          borderRadius: 'var(--radius-xl)',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 'var(--space-4)'
        }}>
          <CheckCircle size={48} style={{ color: 'var(--color-success)' }} />
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 400 }}>Session Completed!</h3>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
            You have reviewed all {cards.length} due cards in this deck. Great job keeping up with your spaced recall!
          </p>
          <button
            onClick={() => {
              setCards([...cards].sort(() => Math.random() - 0.5));
              setCurrentIndex(0);
            }}
            className="btn-add-keyword"
            style={{ marginTop: 'var(--space-2)' }}
          >
            <RotateCcw size={14} /> Study Again
          </button>
        </div>
      ) : (
        <div>
          {/* Progress Tracker */}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '8px', fontWeight: 600 }}>
            <span>Chapter {activeCard.chapterNum} Concept Card</span>
            <span>{currentIndex + 1} of {cards.length} cards</span>
          </div>

          {/* Flashcard Body */}
          <div 
            className={`flashcard ${isFlipped ? 'flipped' : ''}`}
            style={{
              height: '320px',
              perspective: '1000px',
              cursor: 'default',
              marginBottom: 'var(--space-6)',
              position: 'relative'
            }}
          >
            <div className="flashcard-inner" style={{
              width: '100%',
              height: '100%',
              transition: 'transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)',
              transformStyle: 'preserve-3d',
              position: 'relative',
              transform: isFlipped ? 'rotateY(180deg)' : 'none'
            }}>
              {/* Card Front */}
              <div className="flashcard-front glass-effect" style={{
                position: 'absolute',
                width: '100%',
                height: '100%',
                backfaceVisibility: 'hidden',
                borderRadius: 'var(--radius-xl)',
                padding: 'var(--space-6)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                textAlign: 'center',
                boxShadow: 'var(--shadow-md)'
              }}>
                <Brain size={32} style={{ color: 'var(--color-primary)', marginBottom: 'var(--space-4)' }} />
                {activeCard.keywords && activeCard.keywords.length > 0 && (
                   <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '12px' }}>
                     {activeCard.keywords.map(kw => (
                       <span key={kw} className="keyword-chip" style={{ fontSize: '9px', padding: '2px 8px', background: 'var(--color-primary-highlight)', color: 'var(--color-primary)', border: 'none' }}>{kw}</span>
                     ))}
                   </div>
                 )}
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 400, lineHeight: 1.2 }}>
                  {activeCard.title || 'Untitled Concept'}
                </h2>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', marginTop: 'var(--space-6)' }}>
                  {activeCard.type && activeCard.type !== 'concept' && (
                    <span className="keyword-chip" style={{ fontSize: '9px', textTransform: 'capitalize' }}>{activeCard.type} question</span>
                  )}
                  <span style={{ fontSize: '11px', color: 'var(--color-text-faint)', fontWeight: 600 }}>Answer from memory or choose the best explanation below</span>
                </div>
              </div>

              {/* Card Back */}
              <div className="flashcard-back glass-effect" style={{
                position: 'absolute',
                width: '100%',
                height: '100%',
                backfaceVisibility: 'hidden',
                borderRadius: 'var(--radius-xl)',
                padding: 'var(--space-6)',
                transform: 'rotateY(180deg)',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: 'var(--shadow-md)',
                overflowY: 'auto'
              }}>
                <div style={{ flex: 1 }}>
                  {/* Concept Name/Title as Heading */}
                  <h3 style={{ 
                    fontFamily: 'var(--font-display)', 
                    fontSize: '1.6rem', 
                    fontWeight: 600, 
                    color: 'var(--color-primary)', 
                    borderBottom: '1px solid var(--color-divider)', 
                    paddingBottom: '8px', 
                    marginBottom: '12px' 
                  }}>
                    {activeCard.title || 'Untitled Concept'}
                  </h3>
                  
                  {/* Basic Notes / Info */}
                  {activeCard.info && activeCard.info.trim() && (
                    <div style={{ fontSize: 'var(--text-sm)', marginBottom: 'var(--space-4)', color: 'var(--color-text)', lineHeight: 1.6 }}>
                      <ErrorBoundary fallbackText={activeCard.info}>
                        <MathMarkdown text={activeCard.info} />
                      </ErrorBoundary>
                    </div>
                  )}
 
                  {/* AI Explanation Feed at the Bottom */}
                  {activeCard.aiExplanation && (
                    <div style={{ 
                      marginTop: 'var(--space-4)', 
                      padding: 'var(--space-4)', 
                      background: 'rgba(0,0,0,0.2)', 
                      borderLeft: '3px solid var(--color-primary)', 
                      borderRadius: 'var(--radius-md)'
                    }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                        <Sparkles size={14} style={{ color: 'var(--color-primary)' }} />
                        <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>AI Professor Explanation</span>
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', lineHeight: 1.6, color: 'var(--color-text)' }}>
                        <ErrorBoundary fallbackText={activeCard.aiExplanation}>
                          <MathMarkdown text={activeCard.aiExplanation} />
                        </ErrorBoundary>
                      </div>
                    </div>
                  )}
 
                  {/* AI Recall Evaluation Result */}
                  {evaluationResult && (
                    <div style={{ 
                      marginTop: 'var(--space-5)', 
                      padding: 'var(--space-4)', 
                      background: evaluationResult.rating === 3 
                        ? 'var(--color-success-highlight)' 
                        : evaluationResult.rating === 2 
                          ? 'var(--color-blue-highlight)' 
                          : 'var(--color-warning-highlight)', 
                      border: `1px solid ${
                        evaluationResult.rating === 3 
                          ? 'var(--color-success)' 
                          : evaluationResult.rating === 2 
                            ? 'var(--color-blue)' 
                            : 'var(--color-warning)'
                      }`,
                      borderRadius: 'var(--radius-md)',
                      textAlign: 'left'
                    }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                        <Sparkles size={14} style={{ 
                          color: evaluationResult.rating === 3 
                            ? 'var(--color-success)' 
                            : evaluationResult.rating === 2 
                              ? 'var(--color-blue)' 
                              : 'var(--color-warning)'
                        }} />
                        <span style={{ 
                          fontSize: '11px', 
                          fontWeight: 700, 
                          color: evaluationResult.rating === 3 
                            ? 'var(--color-success)' 
                            : evaluationResult.rating === 2 
                              ? 'var(--color-blue)' 
                              : 'var(--color-warning)',
                          textTransform: 'uppercase', 
                          letterSpacing: '0.05em' 
                        }}>
                          AI Judge Result: {evaluationResult.rating === 3 ? 'Easy (Passed)' : evaluationResult.rating === 2 ? 'Good (Review later)' : 'Hard (Study again)'}
                        </span>
                      </div>
                      
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: '8px', borderLeft: '2px solid var(--color-border)', paddingLeft: '8px' }}>
                        <strong>Your Answer:</strong> {userAnswer || '(Empty)'}
                      </div>
 
                      <div style={{ fontSize: 'var(--text-xs)', lineHeight: 1.6, color: 'var(--color-text)' }}>
                        <ErrorBoundary fallbackText={evaluationResult.feedback}>
                          <MathMarkdown text={evaluationResult.feedback} />
                        </ErrorBoundary>
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ borderTop: '1px solid var(--color-divider)', paddingTop: 'var(--space-3)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {(activeCard.keywords || []).map(kw => (
                      <span key={kw} className="keyword-chip" style={{ fontSize: '10px', padding: '2px 8px' }}>{kw}</span>
                    ))}
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--color-text-faint)', fontWeight: 600 }}>Reference Details</span>
                </div>
              </div>
            </div>
          </div>

          {/* Recall response modes (card front) */}
          {!isFlipped && (
            <div className="glass-effect animate-in" style={{
              padding: 'var(--space-4)',
              borderRadius: 'var(--radius-xl)',
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
              marginBottom: 'var(--space-6)'
            }}>
              <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--color-divider)', paddingBottom: 'var(--space-3)' }}>
                <button onClick={() => setAnswerMode('type')} disabled={evaluating} style={{ padding: '6px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', background: answerMode === 'type' ? 'var(--color-primary-highlight)' : 'transparent', color: answerMode === 'type' ? 'var(--color-primary)' : 'var(--color-text-muted)', fontSize: '11px', fontWeight: 700 }}>Write your answer</button>
                <button onClick={() => setAnswerMode('choice')} disabled={evaluating || choiceOptions.length < 2} style={{ padding: '6px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', background: answerMode === 'choice' ? 'var(--color-primary-highlight)' : 'transparent', color: answerMode === 'choice' ? 'var(--color-primary)' : 'var(--color-text-muted)', fontSize: '11px', fontWeight: 700 }}>Choose the correct answer</button>
              </div>

              {answerMode === 'type' ? <>
                <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'left' }}>Write your recall response below</label>
                <textarea
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Type the concept definition, key terms, or LaTeX proof steps here..."
                  disabled={evaluating}
                  style={{ width: '100%', height: '90px', background: 'rgba(0,0,0,0.15)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)', color: 'var(--color-text)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-body)', resize: 'none', outline: 'none' }}
                />
              </> : <>
                <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'left' }}>Choose the best explanation for this concept</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {choiceOptions.map((option, index) => (
                    <button key={option.id} onClick={() => setSelectedOptionId(option.id)} disabled={evaluating} style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 'var(--radius-md)', border: `1px solid ${selectedOptionId === option.id ? 'var(--color-primary)' : 'var(--color-border)'}`, background: selectedOptionId === option.id ? 'var(--color-primary-highlight)' : 'rgba(0,0,0,0.12)', color: 'var(--color-text)', cursor: 'pointer', fontSize: '12px' }}>
                      <strong style={{ color: 'var(--color-primary)', marginRight: '8px' }}>{String.fromCharCode(65 + index)}.</strong>
                      <span>{choicePreview(option.text)}</span>
                    </button>
                  ))}
                </div>
              </>}

              {answerMode === 'type' && userAnswer.trim() && (
                <div style={{
                  padding: '12px',
                  background: 'rgba(255, 255, 255, 0.02)',
                  border: '1px dashed rgba(255, 255, 255, 0.08)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '13px',
                  color: 'var(--color-text)',
                  textAlign: 'left',
                  overflowX: 'auto'
                }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-faint)', marginBottom: '6px' }}>
                    Live Recall Preview (LaTeX Rendered)
                  </div>
                  <MathMarkdown text={userAnswer} />
                </div>
              )}
              {answerMode === 'type' && !mathValidation.isValid && (
                <div style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '6px', 
                  fontSize: '11px', 
                  color: 'var(--color-warning)',
                  fontWeight: 600,
                  marginTop: '-4px',
                  marginBottom: '2px'
                }}>
                  <AlertTriangle size={12} />
                  <span>{mathValidation.message}</span>
                </div>
              )}
              <button
                onClick={() => {
                  if (answerMode === 'choice') {
                    const selected = choiceOptions.find((option) => option.id === selectedOptionId);
                    if (selected) {
                      setUserAnswer(selected.text);
                      handleEvaluateSubmit(selected.text);
                    }
                  } else {
                    handleEvaluateSubmit();
                  }
                }}
                disabled={evaluating || (answerMode === 'type' ? !userAnswer.trim() : !selectedOptionId)}
                className="btn-add-keyword"
                style={{
                  alignSelf: 'flex-end',
                  height: '34px',
                  padding: '0 var(--space-4)',
                  fontWeight: 700,
                  fontSize: 'var(--text-xs)'
                }}
              >
                {evaluating ? 'Checking answer...' : answerMode === 'choice' ? 'Check selected answer' : 'Submit answer'}
              </button>
            </div>
          )}

          {/* Next Card Control (card back) */}
          {isFlipped && (
            <button
              onClick={handleNextCard}
              className="btn-add-keyword animate-in"
              style={{
                width: '100%',
                height: '42px',
                fontWeight: 700,
                fontSize: 'var(--text-xs)',
                background: 'var(--color-primary-highlight)',
                color: 'var(--color-primary)',
                justifyContent: 'center',
                marginBottom: 'var(--space-6)'
              }}
            >
              Continue Review Session <ChevronRight size={14} />
            </button>
          )}
        </div>
      )}

      {/* Revision Feed: AI Explained Concepts */}
      {(() => {
        // Collect concepts that have AI explanations
        const explainedConcepts = [];
        const chaptersToProcess = reviewScope === 'chapter' && activeChapterNum !== null 
          ? [activeChapterNum] 
          : Object.keys(notesStore).map(Number);

        chaptersToProcess.forEach(chNum => {
          const chapterData = notesStore[chNum];
          if (chapterData && chapterData.concepts) {
            chapterData.concepts.forEach(c => {
              if (c.aiExplanation && c.aiExplanation.trim()) {
                explainedConcepts.push({ ...c, chapterNum: chNum });
              }
            });
          }
        });

        if (explainedConcepts.length === 0) return null;

        return (
          <div className="glass-effect" style={{
            marginTop: 'var(--space-8)',
            padding: 'var(--space-5)',
            borderRadius: 'var(--radius-xl)',
            border: '1px solid var(--color-divider)',
            background: 'rgba(255, 255, 255, 0.01)'
          }}>
            {/* Header bar that toggles collapse */}
            <div 
              onClick={() => setShowExplainedFeed(!showExplainedFeed)}
              style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center', 
                cursor: 'pointer',
                userSelect: 'none'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Brain size={18} style={{ color: 'var(--color-primary)' }} />
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 600, margin: 0 }}>
                  AI Explained Concepts Feed ({explainedConcepts.length})
                </h3>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '10px', color: 'var(--color-text-faint)' }}>
                  {showExplainedFeed ? 'Hide feed' : 'Show feed'}
                </span>
                <ChevronRight 
                  size={14} 
                  style={{ 
                    color: 'var(--color-text-faint)', 
                    transform: showExplainedFeed ? 'rotate(90deg)' : 'none',
                    transition: 'transform 0.2s'
                  }} 
                />
              </div>
            </div>
            
            {showExplainedFeed && (
              <div className="animate-in" style={{ marginTop: 'var(--space-5)', borderTop: '1px solid var(--color-divider)', paddingTop: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
                {explainedConcepts.map((c, idx) => {
                  const isExpanded = !!(expandedConcepts[c.id] || expandedConcepts[idx]);
                  const keyId = c.id || idx;
                  return (
                    <div 
                      key={keyId} 
                      id={`ai-feed-${c.id}`}
                      style={{
                        padding: 'var(--space-4)',
                        borderRadius: 'var(--radius-lg)',
                        border: '1px solid var(--color-divider)',
                        background: 'rgba(255,255,255,0.01)',
                        transition: 'all 0.5s ease'
                      }}
                    >
                      {/* Name of Key Concept as Clickable Heading */}
                      <h4 
                        onClick={() => toggleConceptExpanded(keyId)}
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: '1.25rem',
                          fontWeight: 600,
                          color: 'var(--color-primary)',
                          marginBottom: 0,
                          marginTop: 0,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          cursor: 'pointer',
                          userSelect: 'none',
                          transition: 'opacity 0.2s'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.opacity = 0.85}
                        onMouseLeave={(e) => e.currentTarget.style.opacity = 1}
                      >
                        <Sparkles size={14} style={{ color: 'var(--color-primary)' }} />
                        <span>{c.title || 'Untitled Concept'}</span>
                        <ChevronRight 
                          size={14} 
                          style={{ 
                            color: 'var(--color-text-faint)', 
                            transform: isExpanded ? 'rotate(90deg)' : 'none',
                            transition: 'transform 0.3s ease'
                          }} 
                        />
                        <span style={{ fontSize: '9px', color: 'var(--color-text-faint)', fontWeight: 600, marginLeft: 'auto', background: 'var(--color-surface-offset)', padding: '2px 6px', borderRadius: 'var(--radius-sm)' }}>
                          Ch {c.chapterNum}
                        </span>
                      </h4>

                      {/* Collapsible content area with smooth flow transition */}
                      <div style={{
                        maxHeight: isExpanded ? '2000px' : '0px',
                        opacity: isExpanded ? 1 : 0,
                        overflow: 'hidden',
                        transition: 'all 0.5s cubic-bezier(0.4, 0, 0.2, 1)',
                        paddingTop: isExpanded ? 'var(--space-3)' : '0px'
                      }}>
                        {/* Concept Basic Note */}
                        {c.info && c.info.trim() && (
                          <div style={{
                            fontSize: 'var(--text-xs)',
                            color: 'var(--color-text-muted)',
                            marginBottom: 'var(--space-3)',
                            lineHeight: 1.5
                          }}>
                            <ErrorBoundary fallbackText={c.info}>
                              <MathMarkdown text={c.info} />
                            </ErrorBoundary>
                          </div>
                        )}

                        {/* AI Explanation Feed at the Bottom */}
                        <div style={{
                          padding: 'var(--space-4)',
                          background: 'rgba(0,0,0,0.15)',
                          borderRadius: 'var(--radius-md)',
                          borderLeft: '3px solid var(--color-primary)',
                          fontSize: 'var(--text-xs)',
                          lineHeight: 1.6
                        }}>
                          <ErrorBoundary fallbackText={c.aiExplanation}>
                            <MathMarkdown text={c.aiExplanation} />
                          </ErrorBoundary>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
