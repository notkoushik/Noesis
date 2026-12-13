import { useState, useEffect, useRef } from 'react';
import { Sparkles, Send, Database, Compass, ChevronDown, ChevronUp, AlertCircle, ArrowLeft, Network, GitBranch, ChevronRight, Trash2 } from 'lucide-react';
import MathMarkdown from './MathMarkdown';
import { API_BASE, resolveApiUrl } from '../config/api';

export default function KnowledgeEngineQA({ bookId, activeChapterNum, chapters, onBack, activeStudentId }) {
  const [queryStr, setQueryStr] = useState('');
  
  // Persist chat history per book workspace using localStorage
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem(`obsidian_qa_messages_${bookId}`);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {}
    return [
      {
        id: 'welcome',
        sender: 'ai',
        text: "Hello! I am your Autonomous Knowledge Engine. Ask me any conceptual question, derivation query, or formula lookup for this book workspace. I will use structured data from your ingested chapters to answer.",
        strategy: 'System Ready',
        chunks: []
      }
    ];
  });

  // Track bookId changes to reload message history
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`obsidian_qa_messages_${bookId}`);
      if (saved) {
        setMessages(JSON.parse(saved));
      } else {
        setMessages([
          {
            id: 'welcome',
            sender: 'ai',
            text: "Hello! I am your Autonomous Knowledge Engine. Ask me any conceptual question, derivation query, or formula lookup for this book workspace. I will use structured data from your ingested chapters to answer.",
            strategy: 'System Ready',
            chunks: []
          }
        ]);
      }
    } catch (e) {}
  }, [bookId]);

  // Helper to update state and save to localStorage
  const updateMessages = (updater) => {
    setMessages(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      localStorage.setItem(`obsidian_qa_messages_${bookId}`, JSON.stringify(next));
      return next;
    });
  };

  const [selectedChapterNum, setSelectedChapterNum] = useState('current');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const chatContainerRef = useRef(null);
  const chatEndRef = useRef(null);
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' or 'map'

  // Automatically default selectedChapterNum when activeChapterNum changes
  useEffect(() => {
    if (activeChapterNum) {
      setSelectedChapterNum(String(activeChapterNum));
    } else {
      setSelectedChapterNum('all');
    }
  }, [activeChapterNum]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [messages, loading]);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!queryStr.trim() || loading) return;

    const userMsg = {
      id: 'msg_' + Date.now(),
      sender: 'user',
      text: queryStr
    };

    updateMessages(prev => [...prev, userMsg]);
    const currentQuery = queryStr;
    setQueryStr('');
    setLoading(true);
    setErrorMsg('');

    // Resolve chapter number for filter
    let chNum = null;
    if (selectedChapterNum === 'current') {
      chNum = activeChapterNum;
    } else if (selectedChapterNum !== 'all') {
      chNum = Number(selectedChapterNum);
    }

    try {
      const res = await fetch(`${API_BASE}/ai/query-knowledge-engine`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          query: currentQuery,
          book_id: bookId,
          chapter_num: chNum
        })
      });

      if (res.ok) {
        const data = await res.json();
        const aiMsg = {
          id: 'msg_' + Date.now() + '_ai',
          sender: 'ai',
          text: data.answer,
          strategy: data.strategyUsed,
          chunks: data.chunksRetrieved || [],
          traversalPath: data.traversalPath || null
        };
        updateMessages(prev => [...prev, aiMsg]);
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to query Knowledge Engine. Check server logs.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to connect to the backend server. Make sure it is running on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="qa-container animate-in" style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      background: 'var(--color-surface-offset)',
      borderRadius: 'var(--radius-xl)',
      border: '1px solid var(--color-border)',
      overflow: 'hidden'
    }}>
      {/* QA Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 'var(--space-4) var(--space-5)',
        background: 'var(--color-surface-2)',
        borderBottom: '1px solid var(--color-divider)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {onBack && (
            <button 
              onClick={onBack}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '32px',
                height: '32px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-surface-offset)',
                color: 'var(--color-text)',
                cursor: 'pointer',
                border: '1px solid var(--color-border)',
                transition: 'all 150ms ease'
              }}
              title="Back to Editor"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-primary)' }}>
            <Sparkles size={18} />
            <span style={{ fontWeight: 800, fontSize: 'var(--text-sm)', letterSpacing: '0.02em' }}>Autonomous Knowledge Engine</span>
          </div>
        </div>

        {/* Tab Selector & Filter Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* Tab Selector */}
          <div style={{
            display: 'flex',
            background: 'var(--color-surface-offset)',
            padding: '2px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-border)'
          }}>
            <button
              onClick={() => setActiveTab('chat')}
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                border: 'none',
                background: activeTab === 'chat' ? 'var(--color-primary)' : 'transparent',
                color: activeTab === 'chat' ? 'var(--color-text-inverse)' : 'var(--color-text-muted)',
                cursor: 'pointer',
                transition: 'all 150ms ease'
              }}
            >
              Chat QA
            </button>
            <button
              onClick={() => setActiveTab('map')}
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                border: 'none',
                background: activeTab === 'map' ? 'var(--color-primary)' : 'transparent',
                color: activeTab === 'map' ? 'var(--color-text-inverse)' : 'var(--color-text-muted)',
                cursor: 'pointer',
                transition: 'all 150ms ease'
              }}
            >
              Concept Map
            </button>
          </div>

          {activeTab === 'chat' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-text-muted)' }}>Search Scope:</span>
              <select
                value={selectedChapterNum}
                onChange={(e) => setSelectedChapterNum(e.target.value)}
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '6px 10px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--color-surface-offset)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text)',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="all">All Chapters</option>
                {activeChapterNum && (
                  <option value="current">Current Chapter (Ch {activeChapterNum})</option>
                )}
                {chapters.map(ch => (
                  <option key={ch.num} value={String(ch.num)}>Chapter {ch.num}: {ch.title.slice(0, 25)}...</option>
                ))}
              </select>
            </div>
          )}

          {activeTab === 'chat' && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Are you sure you want to clear this chat history?")) {
                  updateMessages([
                    {
                      id: 'welcome',
                      sender: 'ai',
                      text: "Hello! I am your Autonomous Knowledge Engine. Ask me any conceptual question, derivation query, or formula lookup for this book workspace. I will use structured data from your ingested chapters to answer.",
                      strategy: 'System Ready',
                      chunks: []
                    }
                  ]);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: 700,
                padding: '6px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(239, 68, 68, 0.1)',
                color: '#EF4444',
                border: '1px solid rgba(239, 68, 68, 0.2)',
                cursor: 'pointer',
                transition: 'all 150ms ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)';
              }}
              title="Clear Chat History"
            >
              <Trash2 size={13} />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {activeTab === 'chat' ? (
        <>
          {/* Chat Area */}
          <div 
            ref={chatContainerRef}
            style={{
              flex: 1,
              padding: 'var(--space-5)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-4)',
              background: 'rgba(0,0,0,0.1)'
            }}
          >
            {messages.map((msg) => (
              <ChatMessage key={msg.id} message={msg} />
            ))}

            {messages.length === 1 && (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-4)',
                maxWidth: '600px',
                margin: 'var(--space-6) auto',
                padding: 'var(--space-6)',
                borderRadius: 'var(--radius-xl)',
                background: 'var(--color-surface-2)',
                border: '1px solid var(--color-border)',
                boxShadow: 'var(--shadow-md)',
                animation: 'fadeIn 0.4s ease-out'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: 'var(--space-2)' }}>
                  <div style={{
                    background: 'var(--color-primary-highlight)',
                    color: 'var(--color-primary)',
                    padding: '8px',
                    borderRadius: 'var(--radius-lg)'
                  }}>
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 800 }}>Explore Concepts & Formulas</h3>
                    <p style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Select a suggestion to test the knowledge engine</p>
                  </div>
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <button 
                    type="button"
                    onClick={() => setQueryStr("Explain the Central Limit Theorem in simple terms")}
                    className="suggestion-chip"
                    style={{
                      padding: '12px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      textAlign: 'left',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 150ms ease',
                      color: 'var(--color-text)'
                    }}
                  >
                    💡 Explain Central Limit Theorem
                  </button>
                  <button 
                    type="button"
                    onClick={() => setQueryStr("State Bayes' Theorem and its components")}
                    className="suggestion-chip"
                    style={{
                      padding: '12px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      textAlign: 'left',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 150ms ease',
                      color: 'var(--color-text)'
                    }}
                  >
                    🎓 State Bayes' Theorem
                  </button>
                  <button 
                    type="button"
                    onClick={() => setQueryStr("What is Conditional Probability and its formula?")}
                    className="suggestion-chip"
                    style={{
                      padding: '12px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      textAlign: 'left',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 150ms ease',
                      color: 'var(--color-text)'
                    }}
                  >
                    📊 What is Conditional Probability
                  </button>
                  <button 
                    type="button"
                    onClick={() => setQueryStr("How do discrete and continuous random variables differ?")}
                    className="suggestion-chip"
                    style={{
                      padding: '12px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      textAlign: 'left',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 150ms ease',
                      color: 'var(--color-text)'
                    }}
                  >
                    🎲 Discrete vs Continuous RVs
                  </button>
                </div>
              </div>
            )}

            {loading && (
              <div style={{ display: 'flex', gap: '8px', alignSelf: 'flex-start', maxWidth: '85%' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'var(--color-primary-highlight)',
                  color: 'var(--color-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid var(--color-border)'
                }}>
                  <Sparkles size={14} className="animate-spin" />
                </div>
                <div className="glass-effect" style={{
                  padding: 'var(--space-4) var(--space-5)',
                  borderRadius: '0 var(--radius-lg) var(--radius-lg) var(--radius-lg)',
                  background: 'var(--color-surface-2)',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--color-text-muted)',
                  border: '1px solid var(--color-border)'
                }}>
                  Thinking and retrieving relevant concepts...
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="animate-in" style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                alignSelf: 'center',
                background: 'var(--color-warning-highlight)',
                border: '1px solid var(--color-warning)',
                color: 'var(--color-warning)',
                padding: 'var(--space-3) var(--space-4)',
                borderRadius: 'var(--radius-lg)',
                fontSize: 'var(--text-xs)',
                fontWeight: 600
              }}>
                <AlertCircle size={14} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Input Area */}
          <form onSubmit={handleSubmit} style={{
            padding: 'var(--space-4)',
            background: 'var(--color-surface-2)',
            borderTop: '1px solid var(--color-divider)',
            display: 'flex',
            gap: 'var(--space-3)'
          }}>
            <input
              type="text"
              value={queryStr}
              onChange={(e) => setQueryStr(e.target.value)}
              placeholder="Ask a question (e.g. 'Variance formula' or 'Intuition of Bayes Theorem')..."
              style={{
                flex: 1,
                padding: '10px 16px',
                background: 'var(--color-surface-offset)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-lg)',
                color: 'var(--color-text)',
                fontSize: 'var(--text-xs)',
                outline: 'none',
                transition: 'border-color 150ms ease'
              }}
              disabled={loading}
            />
            <button
              type="submit"
              disabled={!queryStr.trim() || loading}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                background: queryStr.trim() && !loading ? 'var(--color-primary)' : 'var(--color-surface-offset)',
                color: queryStr.trim() && !loading ? 'var(--color-text-inverse)' : 'var(--color-text-faint)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: queryStr.trim() && !loading ? 'pointer' : 'default',
                border: 'none',
                transition: 'all 150ms ease',
                boxShadow: queryStr.trim() && !loading ? 'var(--shadow-sm)' : 'none'
              }}
            >
              <Send size={16} />
            </button>
          </form>
        </>
      ) : (
        <ConceptMapContainer bookId={bookId} activeChapterNum={activeChapterNum} activeStudentId={activeStudentId} />
      )}
    </div>
  );
}

function ChatMessage({ message }) {
  const isAi = message.sender === 'ai';
  const [showSources, setShowSources] = useState(false);

  // Strategy badge styling
  const getStrategyBadge = (strat) => {
    if (!strat) return null;
    const isSQL = strat.includes('SQL') || strat.includes('Deterministic');
    const isBM25 = strat.includes('BM25');
    
    return (
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '9px',
        fontWeight: 800,
        textTransform: 'uppercase',
        padding: '3px 8px',
        borderRadius: 'var(--radius-sm)',
        background: isSQL ? 'rgba(16, 185, 129, 0.12)' : isBM25 ? 'rgba(139, 92, 246, 0.12)' : 'var(--color-surface-offset)',
        color: isSQL ? '#10b981' : isBM25 ? '#a78bfa' : 'var(--color-text-muted)',
        border: `1px solid ${isSQL ? 'rgba(16, 185, 129, 0.2)' : isBM25 ? 'rgba(139, 92, 246, 0.2)' : 'var(--color-border)'}`
      }}>
        {isSQL ? <Database size={10} /> : <Compass size={10} />}
        {strat}
      </span>
    );
  };

  return (
    <div style={{
      display: 'flex',
      gap: '12px',
      alignSelf: isAi ? 'flex-start' : 'flex-end',
      maxWidth: '85%',
      flexDirection: isAi ? 'row' : 'row-reverse'
    }}>
      {/* Icon */}
      <div style={{
        width: '32px',
        height: '32px',
        borderRadius: '50%',
        background: isAi ? 'var(--color-primary-highlight)' : 'var(--color-surface-2)',
        color: isAi ? 'var(--color-primary)' : 'var(--color-text-muted)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid var(--color-border)',
        flexShrink: 0
      }}>
        {isAi ? <Sparkles size={14} /> : <span style={{ fontSize: '10px', fontWeight: 800 }}>ME</span>}
      </div>

      {/* Bubble Wrapper */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: isAi ? 'flex-start' : 'flex-end' }}>
        <div className="glass-effect" style={{
          padding: 'var(--space-4) var(--space-5)',
          borderRadius: isAi 
            ? '0 var(--radius-lg) var(--radius-lg) var(--radius-lg)'
            : 'var(--radius-lg) 0 var(--radius-lg) var(--radius-lg)',
          background: isAi ? 'var(--color-surface-2)' : 'var(--color-primary)',
          color: isAi ? 'var(--color-text)' : 'var(--color-text-inverse)',
          fontSize: 'var(--text-xs)',
          lineHeight: '1.6',
          border: isAi ? '1px solid var(--color-border)' : 'none',
          boxShadow: 'var(--shadow-sm)'
        }}>
          {isAi ? (
            <MathMarkdown text={message.text} />
          ) : (
            <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{message.text}</p>
          )}
        </div>

        {/* AI Metadata & References */}
        {isAi && (message.strategy || (message.chunks && message.chunks.length > 0)) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {getStrategyBadge(message.strategy)}
              
              {message.traversalPath && (
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '9px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(217, 119, 6, 0.12)',
                  color: '#d97706',
                  border: '1px solid rgba(217, 119, 6, 0.2)'
                }} title="Prerequisite Concepts Path">
                  <Compass size={10} />
                  Path: {message.traversalPath}
                </span>
              )}
              
              {message.chunks && message.chunks.length > 0 && (
                <button
                  onClick={() => setShowSources(!showSources)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-text-muted)',
                    fontSize: '10px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2px',
                    padding: '2px 4px',
                    borderRadius: 'var(--radius-sm)',
                    transition: 'color 100ms ease'
                  }}
                  onMouseEnter={(e) => e.target.style.color = 'var(--color-text)'}
                  onMouseLeave={(e) => e.target.style.color = 'var(--color-text-muted)'}
                >
                  {showSources ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                  {showSources ? 'Hide' : 'Show'} {message.chunks.length} Reference Source(s)
                </button>
              )}
            </div>

            {/* Collapsible references list */}
        {/* Collapsible references list */}
            {isAi && showSources && message.chunks && message.chunks.length > 0 && (
              <div className="glass-effect animate-in" style={{
                marginTop: '4px',
                padding: 'var(--space-3)',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(0,0,0,0.15)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                maxWidth: '600px'
              }}>
                <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--color-text-faint)', borderBottom: '1px solid var(--color-divider)', paddingBottom: '2px' }}>
                  RETRIEVED TEXTBOOK CHUNKS:
                </span>
                {message.chunks.map((c, i) => (
                  <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: 'var(--color-primary)' }}>
                      <span>Source {i+1}: {c.title} (Chapter {c.chapter_num})</span>
                      {c.score !== undefined && (
                        <span style={{ color: 'var(--color-text-muted)' }}>BM25 Score: {c.score.toFixed(3)}</span>
                      )}
                    </div>
                    <div style={{
                      background: 'rgba(0,0,0,0.1)',
                      padding: '8px',
                      borderRadius: 'var(--radius-sm)',
                      fontFamily: 'monospace',
                      whiteSpace: 'pre-wrap',
                      color: 'var(--color-text-muted)',
                      borderLeft: '2px solid var(--color-primary)'
                    }}>
                      {c.content || c.info}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ConceptMapContainer({ bookId, activeStudentId }) {
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);
  const [chapterFilter, setChapterFilter] = useState('all');

  useEffect(() => {
    const fetchGraph = async () => {
      setLoading(true);
      try {
        const res = await fetch(resolveApiUrl(`/api/graph/data?book_id=${bookId}`), {
          credentials: 'include'
        });
        if (res.ok) {
          const data = await res.json();
          setNodes(data.nodes || []);
          setEdges(data.edges || []);
        }
      } catch (err) {
        console.error('Error fetching graph:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchGraph();
  }, [bookId, activeStudentId]);

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>
        <Sparkles size={20} className="animate-spin" style={{ marginRight: '8px', color: 'var(--color-primary)' }} />
        Loading Concept Graph...
      </div>
    );
  }

  const chapters = Array.from(new Set(nodes.map(n => n.chapter_num))).sort((a, b) => a - b);
  const dependencies = edges.filter(e => ['depends_on', 'uses', 'extends'].includes(e.relation));

  const parentMap = {};
  const childMap = {};

  dependencies.forEach(e => {
    if (!parentMap[e.source_id]) parentMap[e.source_id] = [];
    parentMap[e.source_id].push(e);

    if (!childMap[e.target_id]) childMap[e.target_id] = [];
    childMap[e.target_id].push(e);
  });

  const filteredNodes = chapterFilter === 'all' 
    ? nodes 
    : nodes.filter(n => n.chapter_num === Number(chapterFilter));

  const filteredNodeIds = new Set(filteredNodes.map(n => n.id));
  const roots = filteredNodes.filter(n => {
    const parents = parentMap[n.id] || [];
    return !parents.some(p => filteredNodeIds.has(p.target_id));
  });

  const getTypeColor = (type) => {
    switch (type) {
      case 'theorem': return { bg: 'var(--color-purple-highlight)', text: 'var(--color-purple)' };
      case 'definition': return { bg: 'var(--color-blue-highlight)', text: 'var(--color-blue)' };
      case 'formula': return { bg: 'var(--color-gold-highlight)', text: 'var(--color-gold)' };
      case 'problem': return { bg: 'var(--color-orange-highlight)', text: 'var(--color-orange)' };
      case 'example': return { bg: 'var(--color-success-highlight)', text: 'var(--color-success)' };
      case 'chapter': return { bg: 'var(--color-primary-highlight)', text: 'var(--color-primary)' };
      default: return { bg: 'var(--color-surface-offset-2)', text: 'var(--color-text-muted)' };
    }
  };

  const formatRelation = (rel) => {
    return rel.replace('_', ' ').toUpperCase();
  };

  const renderTree = (node, depth = 0, visited = new Set()) => {
    if (!node || visited.has(node.id)) return null;
    visited.add(node.id);

    const childrenEdges = childMap[node.id] || [];
    const childrenNodes = childrenEdges
      .map(e => nodes.find(n => n.id === e.source_id))
      .filter(n => n && filteredNodeIds.has(n.id));

    const typeColor = getTypeColor(node.type);
    const isSelected = selectedNode && selectedNode.id === node.id;

    return (
      <div key={node.id} style={{ marginLeft: depth > 0 ? '20px' : 0 }}>
        <div 
          onClick={() => setSelectedNode(node)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 12px',
            margin: '4px 0',
            borderRadius: 'var(--radius-md)',
            background: isSelected ? 'var(--color-primary-highlight)' : 'var(--color-surface)',
            border: `1px solid ${isSelected ? 'var(--color-primary)' : 'var(--color-border)'}`,
            cursor: 'pointer',
            transition: 'all 150ms ease',
            userSelect: 'none'
          }}
          onMouseEnter={(e) => {
            if (!isSelected) e.currentTarget.style.borderColor = 'var(--color-text-faint)';
          }}
          onMouseLeave={(e) => {
            if (!isSelected) e.currentTarget.style.borderColor = 'var(--color-border)';
          }}
        >
          {depth > 0 && <span style={{ color: 'var(--color-text-faint)', fontWeight: 500, marginRight: '4px' }}>└──</span>}
          
          <span style={{
            fontSize: '9px',
            fontWeight: 800,
            textTransform: 'uppercase',
            padding: '2px 6px',
            borderRadius: 'var(--radius-sm)',
            background: typeColor.bg,
            color: typeColor.text
          }}>
            {node.type || 'concept'}
          </span>

          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text)' }}>
            {node.title}
          </span>

          {(() => {
            const mastery = node.mastery || 0.0;
            const pct = Math.round(mastery * 100);
            let color = 'var(--color-text-muted)';
            let bg = 'rgba(255, 255, 255, 0.05)';
            let border = '1px solid var(--color-border)';
            let label = `${pct}%`;

            if (mastery >= 0.8) {
              color = 'var(--color-success)';
              bg = 'var(--color-success-highlight)';
              border = '1px solid rgba(16, 185, 129, 0.2)';
              label = `🏆 ${pct}%`;
            } else if (mastery > 0.0) {
              color = 'var(--color-warning)';
              bg = 'var(--color-warning-highlight)';
              border = '1px solid rgba(217, 119, 6, 0.2)';
              label = `⚡ ${pct}%`;
            } else {
              label = `💤 0%`;
            }

            return (
              <span style={{
                fontSize: '9px',
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: 'var(--radius-sm)',
                color,
                background: bg,
                border,
                marginLeft: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                whiteSpace: 'nowrap'
              }} title={`Mastery: ${pct}%`}>
                {label}
              </span>
            );
          })()}

          <span style={{ fontSize: '9px', color: 'var(--color-text-faint)', marginLeft: 'auto' }}>
            Ch {node.chapter_num}
          </span>
        </div>

        {childrenNodes.length > 0 && (
          <div style={{
            position: 'relative',
            borderLeft: depth === 0 ? '1px dashed var(--color-divider)' : 'none',
            paddingLeft: depth === 0 ? '10px' : 0
          }}>
            {childrenNodes.map(child => renderTree(child, depth + 1, visited))}
          </div>
        )}
      </div>
    );
  };

  const visitedNodes = new Set();

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden', height: '100%' }}>
      {/* Left panel: Tree visualizer */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        padding: 'var(--space-4)',
        overflowY: 'auto',
        borderRight: '1px solid var(--color-divider)',
        background: 'rgba(0,0,0,0.05)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyBetween: 'space-between', justifyContent: 'space-between', marginBottom: 'var(--space-3)' }}>
          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 800, color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Network size={12} /> CONCEPT HIERARCHY TREE
          </span>
          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            style={{
              fontSize: '10px',
              fontWeight: 700,
              padding: '4px 8px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-surface-2)',
              border: '1px solid var(--color-border)',
              color: 'var(--color-text)',
              cursor: 'pointer'
            }}
          >
            <option value="all">All Chapters</option>
            {chapters.map(c => <option key={c} value={String(c)}>Chapter {c}</option>)}
          </select>
        </div>

        {nodes.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', color: 'var(--color-text-faint)' }}>
            No concepts ingested. Upload chapters to build the knowledge graph!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {roots.map(root => renderTree(root, 0, visitedNodes))}
          </div>
        )}
      </div>

      {/* Right panel: Detail sidebar */}
      <div style={{
        width: '350px',
        display: 'flex',
        flexDirection: 'column',
        padding: 'var(--space-4)',
        background: 'var(--color-surface-2)',
        overflowY: 'auto'
      }}>
        {selectedNode ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span style={{
                  fontSize: '9px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: 'var(--radius-sm)',
                  background: getTypeColor(selectedNode.type).bg,
                  color: getTypeColor(selectedNode.type).text
                }}>
                  {selectedNode.type}
                </span>
                <span style={{ fontSize: '10px', color: 'var(--color-text-faint)', fontWeight: 600 }}>
                  Chapter {selectedNode.chapter_num}
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--color-primary)' }}>
                {selectedNode.title}
              </h3>
            </div>

            <div className="glass-effect" style={{
              padding: 'var(--space-3)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              fontSize: '11px',
              lineHeight: 1.5,
              background: 'rgba(255,255,255,0.01)',
              maxHeight: '250px',
              overflowY: 'auto'
            }}>
              <MathMarkdown text={selectedNode.info} />
            </div>

            {(() => {
              const directPrereqs = parentMap[selectedNode.id] || [];
              if (directPrereqs.length === 0) return null;
              return (
                <div>
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '10px', fontWeight: 800, color: 'var(--color-text-faint)' }}>
                    PREREQUISITES:
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {directPrereqs.map(edge => {
                      const parent = nodes.find(n => n.id === edge.target_id);
                      if (!parent) return null;
                      return (
                        <div 
                          key={edge.id}
                          onClick={() => setSelectedNode(parent)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 8px',
                            background: 'var(--color-surface-offset)',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--color-border)',
                            cursor: 'pointer',
                            fontSize: '10px',
                            transition: 'background 100ms'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'var(--color-surface-offset-2)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'var(--color-surface-offset)'}
                        >
                          <span style={{ fontWeight: 700, color: 'var(--color-text)' }}>{parent.title}</span>
                          <span style={{
                            fontSize: '7px',
                            fontWeight: 800,
                            color: '#d97706',
                            marginLeft: 'auto',
                            background: 'rgba(217, 119, 6, 0.1)',
                            padding: '2px 4px',
                            borderRadius: '2px',
                            border: '1px solid rgba(217, 119, 6, 0.2)'
                          }}>
                            {formatRelation(edge.relation)} ({edge.status})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {(() => {
              const dependents = childMap[selectedNode.id] || [];
              if (dependents.length === 0) return null;
              return (
                <div>
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '10px', fontWeight: 800, color: 'var(--color-text-faint)' }}>
                    USED BY / LEADS TO:
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {dependents.map(edge => {
                      const child = nodes.find(n => n.id === edge.source_id);
                      if (!child) return null;
                      return (
                        <div 
                          key={edge.id}
                          onClick={() => setSelectedNode(child)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 8px',
                            background: 'var(--color-surface-offset)',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--color-border)',
                            cursor: 'pointer',
                            fontSize: '10px',
                            transition: 'background 100ms'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'var(--color-surface-offset-2)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'var(--color-surface-offset)'}
                        >
                          <span style={{ fontWeight: 700, color: 'var(--color-text)' }}>{child.title}</span>
                          <span style={{
                            fontSize: '7px',
                            fontWeight: 800,
                            color: '#10b981',
                            marginLeft: 'auto',
                            background: 'rgba(16, 185, 129, 0.1)',
                            padding: '2px 4px',
                            borderRadius: '2px',
                            border: '1px solid rgba(16, 185, 129, 0.2)'
                          }}>
                            {formatRelation(edge.relation)} ({edge.status})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', textAlign: 'center', color: 'var(--color-text-faint)' }}>
            <Compass size={32} />
            <span style={{ fontSize: '11px', fontWeight: 600 }}>Select a concept node in the tree to view its mathematical definition, formulas, and prerequisite mapping.</span>
          </div>
        )}
      </div>
    </div>
  );
}
