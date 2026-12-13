
import { useState, useEffect, useRef, useCallback } from 'react';
import { API_BASE, resolveApiUrl } from './config/api';
import { 
  BookOpen, PencilLine, FunctionSquare, Lightbulb, ClipboardList, 
  Search, PanelLeftClose, PanelLeftOpen, CloudCheck, Download, 
  Moon, Sun, Menu, Trash2, ChevronDown, PlusCircle, Plus, Tag, Book, Type, Calendar, Eye, EyeOff, Edit2, Sparkles, X, Brain, Settings, AlertTriangle, Upload, Palette, Maximize2, Minimize2, ArrowLeft, ArrowRight,
  RotateCcw, HelpCircle, FileText, Layout, Users, Play, Info
} from 'lucide-react';
import MathMarkdown from './components/MathMarkdown';
import InteractiveSimulator from './components/InteractiveSimulator';
import FlashcardReview from './components/FlashcardReview';
import SketchCard from './components/SketchCard';
import SlashCommandMenu from './components/SlashCommandMenu';
import KnowledgeEngineQA from './components/KnowledgeEngineQA';
import CommandPalette from './components/CommandPalette';
import TabManager from './components/TabManager';
import GraphView from './components/GraphView';
import BacklinkPanel from './components/BacklinkPanel';
import SpacedRepetitionKanban from './components/SpacedRepetitionKanban';
import ChaptersGrid from './components/ChaptersGrid';
import TutorDashboard from './components/TutorDashboard';
import StudentHomework from './components/StudentHomework';


const generateConceptId = () => {
  return 'concept_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
};

const TAG_COLORS = {
  primary:{bg:"var(--color-primary-highlight)",color:"var(--color-primary)"},
  blue:{bg:"var(--color-blue-highlight)",color:"var(--color-blue)"},
  purple:{bg:"var(--color-purple-highlight)",color:"var(--color-purple)"},
  gold:{bg:"var(--color-gold-highlight)",color:"var(--color-gold)"},
  orange:{bg:"var(--color-orange-highlight)",color:"var(--color-orange)"},
};

// API_BASE imported from ./config/api

function App() {
  const [chapters, setChapters] = useState([]);
  const [notesStore, setNotesStore] = useState({});
  const [activeChapterNum, setActiveChapterNum] = useState(null);
  const [expandedConceptId, setExpandedConceptId] = useState(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [theme, setTheme] = useState('dark');
  const [saveStatus, setSaveStatus] = useState('saved'); // 'saved', 'saving', 'error'
  const [isMobile, setIsMobile] = useState(false);
  const [appMode, setAppMode] = useState('notes'); // 'notes' or 'study'

  const [splits, setSplits] = useState(() => {
    try {
      const saved = localStorage.getItem('obsidian_splits');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.length > 0 && parsed[0].length > 0) return parsed;
      }
    } catch (e) {}
    return [[ { id: 'graph', title: 'Graph View', type: 'graph' } ]];
  });

  const [activeTabIndices, setActiveTabIndices] = useState(() => {
    try {
      const saved = localStorage.getItem('obsidian_active_indices');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [0];
  });

  const [activeSplitIndex, setActiveSplitIndex] = useState(() => {
    try {
      const saved = localStorage.getItem('obsidian_active_split');
      if (saved !== null) return parseInt(saved, 10);
    } catch (e) {}
    return 0;
  });

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Settings Modal (Book Uploader)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [indexImages, setIndexImages] = useState([]);
  const [indexText, setIndexText] = useState('');
  const [settingsTab, setSettingsTab] = useState('upload'); // 'upload' or 'text'
  const [parsedChapters, setParsedChapters] = useState(null);
  const [isReviewing, setIsReviewing] = useState(false);

  // Books / Workspaces State
  const [books, setBooks] = useState([]);
  const [activeBookId, setActiveBookId] = useState('ross_probability_statistics');
  const [isNewBookModalOpen, setIsNewBookModalOpen] = useState(false);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookAuthor, setNewBookAuthor] = useState('');
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [conceptLoading, setConceptLoading] = useState(false);
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const [autoFillProgress, setAutoFillProgress] = useState('');
  const [aiCmdQuery, setAiCmdQuery] = useState('');

  // Student Auth States
  const [currentUser, setCurrentUser] = useState(null);
  const [authError, setAuthError] = useState('');
  const [authMode, setAuthMode] = useState('login'); // 'login' or 'register'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const apiFetch = useCallback(async (url, options = {}) => {
    const headers = {
      ...(options.headers || {})
    };
    try {
      const res = await fetch(resolveApiUrl(url), { 
        ...options, 
        headers,
        credentials: 'include'
      });
      if (res.status === 401 && !url.includes('/api/auth/')) {
        setCurrentUser(null);
      }
      return res;
    } catch (err) {
      console.error("Fetch error:", err);
      throw err;
    }
  }, []);

  // AI Tutor recommendation & connection states
  const [bookGraph, setBookGraph] = useState({ nodes: [], edges: [] });
  const [bookAnalytics, setBookAnalytics] = useState(null);

  const fetchBookGraph = useCallback(async () => {
    try {
      const res = await apiFetch(`${API_BASE}/graph/data?book_id=${activeBookId}`);
      if (res.ok) {
        const data = await res.json();
        setBookGraph(data);
      }
    } catch (err) {
      console.error("Failed to load book graph:", err);
    }
  }, [activeBookId, apiFetch]);

  const fetchBookAnalytics = useCallback(async () => {
    try {
      const res = await apiFetch(`${API_BASE}/student/analytics?book_id=${activeBookId}`);
      if (res.ok) {
        const data = await res.json();
        setBookAnalytics(data);
      }
    } catch (err) {
      console.error("Failed to load book analytics:", err);
    }
  }, [activeBookId, apiFetch]);

  useEffect(() => {
    if (activeBookId) {
      fetchBookGraph();
      fetchBookAnalytics();
    }
  }, [activeBookId, fetchBookGraph, fetchBookAnalytics]);

  // Global keyboard shortcut for Command Palette
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const getAllConceptsList = useCallback(() => {
    const list = [];
    Object.entries(notesStore).forEach(([chNum, data]) => {
      if (data.concepts) {
        data.concepts.forEach(c => {
          list.push({
            ...c,
            chapterNum: parseInt(chNum, 10)
          });
        });
      }
    });
    return list;
  }, [notesStore]);

  const handleOpenTab = useCallback((tab) => {
    setSplits(prevSplits => {
      let targetSplitIdx = -1;
      let targetTabIdx = -1;

      for (let sIdx = 0; sIdx < prevSplits.length; sIdx++) {
        const col = prevSplits[sIdx];
        const tIdx = col.findIndex(t => t.id === tab.id);
        if (tIdx !== -1) {
          targetSplitIdx = sIdx;
          targetTabIdx = tIdx;
          break;
        }
      }

      if (targetSplitIdx !== -1 && targetTabIdx !== -1) {
        // Switch focus to that split and tab
        setActiveSplitIndex(targetSplitIdx);
        setActiveTabIndices(prevIndices => {
          const newIndices = [...prevIndices];
          newIndices[targetSplitIdx] = targetTabIdx;
          return newIndices;
        });
        return prevSplits;
      } else {
        // Open in the active split column
        const newSplits = prevSplits.map((col, sIdx) => {
          if (sIdx !== activeSplitIndex) return col;
          return [...col, tab];
        });
        setActiveTabIndices(prevIndices => {
          const newIndices = [...prevIndices];
          newIndices[activeSplitIndex] = newSplits[activeSplitIndex].length - 1;
          return newIndices;
        });
        return newSplits;
      }
    });
  }, [activeSplitIndex]);

  const handleOpenConceptTab = useCallback((concept) => {
    const chNum = concept.chapterNum || concept.chapter_num || activeChapterNum || 1;
    setConceptLoading(true);
    setTimeout(() => {
      handleOpenTab({
        id: concept.id,
        title: concept.title || 'Untitled Concept',
        type: 'concept',
        chapterNum: chNum
      });
      setConceptLoading(false);
    }, 80);
  }, [handleOpenTab, activeChapterNum]);

  const handleOpenChapterTab = useCallback((chapterNum, chapterTitle) => {
    setActiveChapterNum(chapterNum); // Set active chapter for autosave context
    handleOpenTab({
      id: `chapter-${chapterNum}`,
      title: `Ch ${chapterNum}: ${chapterTitle}`,
      type: 'chapter-notes',
      chapterNum
    });
  }, [handleOpenTab]);

  const renderDashboardView = () => {
    const allConcepts = getAllConceptsList();
    const dueConcepts = allConcepts.filter(c => !c.nextReview || Number(c.nextReview) <= Date.now());
    const avgMastery = allConcepts.length > 0
      ? Math.round((allConcepts.reduce((acc, c) => acc + (c.mastery || 0), 0) / allConcepts.length) * 100)
      : 0;

    return (
      <div className="editor-area dashboard-view" style={{ padding: 'var(--space-6)', overflowY: 'auto', height: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        <div className="glass-page-header">
          <h2>Dashboard</h2>
          <p>Personalized study status and daily study workflows.</p>
        </div>

        {/* Student "Today" Flow */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '8px' }}>
          <div 
            onClick={() => handleOpenChapterTab(activeChapterNum || 1, chapters.find(ch => ch.num === (activeChapterNum || 1))?.title || 'Chapter Note')}
            style={{
              padding: '16px',
              background: 'rgba(124, 58, 237, 0.08)',
              border: '1px solid rgba(124, 58, 237, 0.25)',
              borderRadius: '12px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              transition: 'transform 0.2s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
          >
            <span style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', color: '#A78BFA', letterSpacing: '0.05em' }}>TODAY'S FLOW</span>
            <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>Continue active chapter</h4>
            <p style={{ fontSize: '10px', color: '#94A3B8', margin: 0 }}>Resume reading Ch {activeChapterNum || 1}</p>
          </div>

          <div 
            onClick={() => handleOpenTab({ id: 'study', title: 'Study Active Recall', type: 'study' })}
            style={{
              padding: '16px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '12px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              transition: 'transform 0.2s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
          >
            <span style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', color: '#64748B', letterSpacing: '0.05em' }}>ACTIVE RECALL</span>
            <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>Review due concepts</h4>
            <p style={{ fontSize: '10px', color: '#94A3B8', margin: 0 }}>{dueConcepts.length} cards scheduled for today</p>
          </div>

          <div 
            onClick={() => handleOpenTab({ id: 'qa', title: 'AI Tutor Q&A', type: 'qa' })}
            style={{
              padding: '16px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '12px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              transition: 'transform 0.2s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
          >
            <span style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', color: '#64748B', letterSpacing: '0.05em' }}>AI MENTOR</span>
            <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>Ask AI tutor</h4>
            <p style={{ fontSize: '10px', color: '#94A3B8', margin: 0 }}>Get explanations with formulas</p>
          </div>

          <div 
            onClick={() => handleOpenTab({ id: 'analytics', title: 'Analytics', type: 'analytics' })}
            style={{
              padding: '16px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '12px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              transition: 'transform 0.2s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
          >
            <span style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', color: '#64748B', letterSpacing: '0.05em' }}>DIAGNOSTICS</span>
            <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>View weak areas</h4>
            <p style={{ fontSize: '10px', color: '#94A3B8', margin: 0 }}>Check slips, guesses & mastery trends</p>
          </div>
        </div>

        {/* KPIs Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
          <div className="glass-metric-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Active Book</span>
                <span style={{ fontSize: '16px', fontWeight: 600, color: '#E2E8F0', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeBookObj?.title || 'No Book'}
                </span>
              </div>
              <BookOpen size={16} style={{ color: '#7C3AED' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
              <span style={{ fontSize: '10px', color: '#94A3B8' }}>{chapters.length} Chapters</span>
              <span style={{ fontSize: '9px', background: 'rgba(34, 197, 94, 0.1)', color: '#22C55E', padding: '2px 6px', borderRadius: '999px', fontWeight: 700 }}>Active</span>
            </div>
          </div>

          <div className="glass-metric-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Concept Cards</span>
                <span style={{ fontSize: '22px', fontWeight: 600, color: '#E2E8F0' }}>{allConcepts.length}</span>
              </div>
              <Brain size={16} style={{ color: '#7C3AED' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
              <span style={{ fontSize: '10px', color: '#94A3B8' }}>Total cards</span>
              <svg width="50" height="16" viewBox="0 0 50 16" fill="none">
                <path d="M 0 12 L 10 12 L 20 8 L 35 10 L 50 4" stroke="#7C3AED" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>

          <div className="glass-metric-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Due Reviews</span>
                <span style={{ fontSize: '22px', fontWeight: 600, color: dueConcepts.length > 0 ? '#EF4444' : '#E2E8F0' }}>{dueConcepts.length}</span>
              </div>
              <Calendar size={16} style={{ color: dueConcepts.length > 0 ? '#EF4444' : '#64748B' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
              <span style={{ fontSize: '9px', background: dueConcepts.length > 0 ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)', color: dueConcepts.length > 0 ? '#EF4444' : '#22C55E', padding: '2px 6px', borderRadius: '999px', fontWeight: 700 }}>
                {dueConcepts.length > 0 ? 'Action needed' : 'Clear'}
              </span>
              <svg width="50" height="16" viewBox="0 0 50 16" fill="none">
                <path d="M 0 4 L 15 8 L 30 12 L 50 14" stroke={dueConcepts.length > 0 ? '#EF4444' : '#22C55E'} strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>

          <div className="glass-metric-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Recall Mastery</span>
                <span style={{ fontSize: '22px', fontWeight: 600, color: '#E2E8F0' }}>{avgMastery}%</span>
              </div>
              <Sparkles size={16} style={{ color: '#A78BFA' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
              <span style={{ fontSize: '10px', color: '#94A3B8' }}>Average score</span>
              <svg width="50" height="16" viewBox="0 0 50 16" fill="none">
                <path d="M 0 14 Q 12 6 25 10 T 50 4" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </div>

        {/* Weekly Study Velocity Area Chart */}
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Memory Retention Velocity</h3>
              <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: '2px 0 0' }}>Active recall reviews completed over the last 7 days</p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <span style={{ fontSize: '10px', padding: '3px 10px', borderRadius: '999px', background: 'var(--color-primary-highlight)', color: 'var(--color-primary)', fontWeight: 700 }}>Daily average: 18.4 cards</span>
            </div>
          </div>

          <div style={{ position: 'relative', width: '100%', height: '160px' }}>
            <svg width="100%" height="140" viewBox="0 0 600 140" preserveAspectRatio="none" style={{ display: 'block' }}>
              <defs>
                <linearGradient id="areaGradientThemed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.18" />
                  <stop offset="55%" stopColor="#A78BFA" stopOpacity="0.07" />
                  <stop offset="100%" stopColor="#7C3AED" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="lineGradientThemed" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#7C3AED" />
                  <stop offset="50%" stopColor="#9B6EFF" />
                  <stop offset="100%" stopColor="#C4B5FD" />
                </linearGradient>
                <filter id="lineShadow">
                  <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="blur" />
                  <feFlood floodColor="#7C3AED" floodOpacity="0.35" result="color" />
                  <feComposite in="color" in2="blur" operator="in" result="shadow" />
                  <feMerge>
                    <feMergeNode in="shadow" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Grid lines — use currentColor adapting to theme */}
              <line x1="0" y1="35" x2="600" y2="35" stroke="currentColor" strokeOpacity="0.05" strokeWidth="1" />
              <line x1="0" y1="70" x2="600" y2="70" stroke="currentColor" strokeOpacity="0.05" strokeWidth="1" />
              <line x1="0" y1="105" x2="600" y2="105" stroke="currentColor" strokeOpacity="0.05" strokeWidth="1" />

              {/* Area fill — smooth S-curve closed polygon */}
              <path
                d="M 0 140 L 0 118 C 30 118 60 108 100 100 C 140 92 160 100 200 108 C 240 116 280 80 340 55 C 380 38 430 32 480 28 C 520 25 560 22 600 18 L 600 140 Z"
                fill="url(#areaGradientThemed)"
              />

              {/* Stroke line — smooth S-curve */}
              <path
                d="M 0 118 C 30 118 60 108 100 100 C 140 92 160 100 200 108 C 240 116 280 80 340 55 C 380 38 430 32 480 28 C 520 25 560 22 600 18"
                fill="none"
                stroke="url(#lineGradientThemed)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#lineShadow)"
              />

              {/* Data point dots */}
              <circle cx="200" cy="108" r="4" fill="#7C3AED" stroke="white" strokeWidth="2" opacity="0.9" />
              <circle cx="340" cy="55" r="4" fill="#A78BFA" stroke="white" strokeWidth="2" opacity="0.9" />
              <circle cx="600" cy="18" r="4" fill="#C4B5FD" stroke="white" strokeWidth="2" opacity="0.9" />
            </svg>

            {/* Day labels */}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--color-text-faint)', marginTop: '4px', fontWeight: 600, letterSpacing: '0.03em' }}>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
              <span>Sun</span>
            </div>
          </div>
        </div>

        {/* Dashboard Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 'var(--space-5)' }}>
          {/* Today's Tasks */}
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-divider)', paddingBottom: '12px' }}>
              <h3 style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                <Brain size={14} /> Concepts Due for Review
              </h3>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${dueConcepts.length > 0 ? 'text-rose-400 bg-rose-500/10' : 'text-slate-500 bg-white/5'}`}>
                {dueConcepts.length}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '300px', overflowY: 'auto' }}>
              {dueConcepts.length === 0 ? (
                <div style={{ padding: '40px 0', textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                  All caught up. No active recall reviews due today.
                </div>
              ) : (
                dueConcepts.slice(0, 5).map(c => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
                    <div>
                      <h4 style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>{c.title}</h4>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>Chapter {c.chapterNum}</span>
                    </div>
                    <button
                      onClick={() => handleOpenConceptTab(c)}
                      className="glass-btn"
                      style={{ padding: '4px 10px', fontSize: '10px', fontWeight: 700 }}
                    >
                      Study
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Quick AI Help Console */}
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 'var(--space-4)' }}>
            <div>
              <h3 style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', margin: 0 }}>
                <Sparkles size={14} style={{ color: 'var(--color-primary)' }} /> AI Coach Assistant
              </h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', lineHeight: 1.6, margin: 0 }}>
                Need help with formulas, logic, or theorem proofs? Engage our cognitive AI assistant to query textbook concepts, run diagnostic learning simulations, or ask questions directly.
              </p>
            </div>

            <button
              onClick={() => handleOpenTab({ id: 'qa', title: 'AI Tutor Q&A', type: 'qa' })}
              className="glass-btn"
              style={{
                width: '100%',
                padding: '10px 0',
                background: 'linear-gradient(135deg, #B6A3FF, #7C5CFF)',
                borderColor: 'rgba(199,185,255,0.4)',
                color: '#fff',
                boxShadow: '0 14px 32px rgba(124, 91, 255, 0.28)',
                fontWeight: 700,
                fontSize: 'var(--text-xs)',
                borderRadius: 'var(--radius-md)'
              }}
            >
              Consult AI Tutor
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderAICommandView = () => {
    return (
      <div className="editor-area ai-command-view" style={{ padding: 'var(--space-8) var(--space-6)', overflowY: 'auto', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-6)' }}>
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <div className="ai-command-logo">
            <Sparkles size={22} style={{ alignSelf: 'center' }} />
          </div>
          <p style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--color-text-faint)', marginTop: '6px' }}>
            Core Feature
          </p>
          <h2 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--color-text)', margin: '0' }}>AI Command Center</h2>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', maxWidth: '460px', lineHeight: 1.5 }}>
            Instruct Noesis AI engine to build learning paths, scan textbook formulas, or analyze recall queues.
          </p>
        </div>

        <div className="glass-panel command-console" style={{ width: '100%', maxWidth: '760px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <input
            type="text"
            className="glass-input"
            style={{ width: '100%', padding: '16px 18px', fontSize: 'var(--text-sm)', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '8px', color: '#fff' }}
            placeholder="Ask AI Tutor... (e.g. 'Draft a mock exam for Bayes Theorem' or 'Summarize chapter 2 formulas')"
            value={aiCmdQuery}
            onChange={(e) => setAiCmdQuery(e.target.value)}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button 
              onClick={() => setAiCmdQuery('Summarize active chapter formulas')} 
              className="glass-btn"
              style={{ padding: '6px 12px', fontSize: '10px', color: 'var(--color-text-muted)', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '6px' }}
            >
              Summarize formulas
            </button>
            <button 
              onClick={() => setAiCmdQuery('Draft 5 active recall flashcards')} 
              className="glass-btn"
              style={{ padding: '6px 12px', fontSize: '10px', color: 'var(--color-text-muted)', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '6px' }}
            >
              Draft flashcards
            </button>
            <button 
              onClick={() => setAiCmdQuery('Test my understanding of statistics')} 
              className="glass-btn"
              style={{ padding: '6px 12px', fontSize: '10px', color: 'var(--color-text-muted)', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '6px' }}
            >
              Test my knowledge
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <button
              onClick={() => {
                if (aiCmdQuery.trim()) {
                  handleOpenTab({ id: 'qa', title: 'AI Tutor Q&A', type: 'qa' });
                  setAiCmdQuery('');
                }
              }}
              className="glass-action-button"
              style={{ padding: '9px 18px', fontWeight: 800, fontSize: '11px' }}
            >
              Run command
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', width: '100%', maxWidth: '760px' }}>
          <div className="glass-metric-card">
            <div className="metric-icon" style={{ width: '28px', height: '28px', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(124, 58, 237, 0.1)', borderRadius: '6px', color: '#A78BFA' }}><Upload size={14} /></div>
            <h4 style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-text)', marginBottom: '4px', margin: 0 }}>Knowledge Ingest</h4>
            <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', lineHeight: 1.5, margin: 0 }}>Scan indexing files to ingest chapters directly into card lists.</p>
          </div>
          <div className="glass-metric-card">
            <div className="metric-icon" style={{ width: '28px', height: '28px', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(124, 58, 237, 0.1)', borderRadius: '6px', color: '#A78BFA' }}><Brain size={14} /></div>
            <h4 style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-text)', marginBottom: '4px', margin: 0 }}>Recall Checks</h4>
            <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', lineHeight: 1.5, margin: 0 }}>Evaluate natural language explanations for precision scores.</p>
          </div>
          <div className="glass-metric-card">
            <div className="metric-icon" style={{ width: '28px', height: '28px', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(124, 58, 237, 0.1)', borderRadius: '6px', color: '#A78BFA' }}><Users size={14} /></div>
            <h4 style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-text)', marginBottom: '4px', margin: 0 }}>Mentorship Hub</h4>
            <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', lineHeight: 1.5, margin: 0 }}>Review careless slips, lucky guesses, and style taxonomy trends.</p>
          </div>
        </div>
      </div>
    );
  };

  const renderBooksLibraryView = () => {
    return (
      <div className="editor-area" style={{ padding: 'var(--space-6)', height: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <div className="glass-page-header" style={{ margin: 0 }}>
            <h2>Workspaces Portfolio</h2>
            <p>Add and navigate textbook domains to synchronize study metadata.</p>
          </div>
          <button
            onClick={() => setIsNewBookModalOpen(true)}
            className="glass-action-button"
            style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}
          >
            <Plus size={14} /> Add Book
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 'var(--space-5)' }}>
          {books.map(b => {
            const isBookActive = activeBookId === b.id;
            return (
              <div
                key={b.id}
                onClick={() => {
                  setActiveBookId(b.id);
                  setActiveChapterNum(null);
                }}
                className="glass-metric-card"
                style={{
                  cursor: 'pointer',
                  minHeight: '160px',
                  border: isBookActive ? '1px solid var(--color-primary)' : '1px solid var(--glass-border)',
                  background: isBookActive ? 'rgba(124, 58, 237, 0.04)' : 'var(--glass-bg)'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '9px', textTransform: 'uppercase', color: 'var(--color-text-muted)', fontFamily: 'monospace' }}>{b.domain || 'general'}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '9px', padding: '2px 8px', borderRadius: '999px', background: isBookActive ? 'rgba(124, 58, 237, 0.12)' : 'rgba(255,255,255,0.05)', color: isBookActive ? 'var(--color-primary)' : 'var(--color-text-muted)', fontWeight: 700 }}>
                        {isBookActive ? 'Active' : 'Standby'}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveBookId(b.id);
                          setIsSettingsOpen(true);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--color-text-muted)',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: '4px',
                          transition: 'all 150ms ease'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.color = 'var(--color-text)';
                          e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.color = 'var(--color-text-muted)';
                          e.currentTarget.style.background = 'transparent';
                        }}
                        title="Configure Chapters"
                      >
                        <Settings size={12} />
                      </button>
                    </div>
                  </div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>{b.title}</h3>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginTop: '4px', display: 'block' }}>{b.author || 'Study Notes'}</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid var(--color-divider)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--color-text-muted)', fontWeight: 700 }}>
                    <span>Recall Mastery</span>
                    <span>78%</span>
                  </div>
                  <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '9999px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: isBookActive ? '78%' : '20%', background: 'var(--color-primary)' }}></div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderConceptsListView = () => {
    const allConcepts = getAllConceptsList();

    const handleAutoFillConcept = async (concept) => {
      if (!concept || !activeBookId) return;
      try {
        const res = await fetch(`${API_BASE}/ai/query-knowledge-engine`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json'
          },
          credentials: 'include',
          body: JSON.stringify({
            query: `State the precise definition and key mathematical formulas for the topic: "${concept.title}". Provide a concise explanation.`,
            book_id: activeBookId,
            chapter_num: concept.chapterNum
          })
        });

        if (res.ok) {
          const data = await res.json();
          const chNum = concept.chapterNum;
          const chapterData = notesStore[chNum];
          if (chapterData && chapterData.concepts) {
            const updatedConcepts = chapterData.concepts.map(c => {
              if (c.id === concept.id) {
                return { ...c, info: data.answer };
              }
              return c;
            });
            const updatedNotes = { ...chapterData, concepts: updatedConcepts };
            setNotesStore(prev => ({ ...prev, [chNum]: updatedNotes }));
            triggerAutosave(chNum, updatedNotes);
          }
        }
      } catch (err) {
        console.error('Auto-fill failed:', err);
      }
    };

    const handleBatchAutoFill = async () => {
      const emptyConcepts = allConcepts.filter(c => !c.info || !c.info.trim());
      if (emptyConcepts.length === 0) {
        alert("All concepts already have context!");
        return;
      }
      
      setIsAutoFilling(true);
      for (let i = 0; i < emptyConcepts.length; i++) {
        const concept = emptyConcepts[i];
        setAutoFillProgress(`RAG Context generation: "${concept.title}" (${i + 1} of ${emptyConcepts.length})...`);
        await handleAutoFillConcept(concept);
      }
      setIsAutoFilling(false);
      setAutoFillProgress('');
    };

    return (
      <div className="editor-area" style={{ padding: 'var(--space-6)', height: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="glass-page-header" style={{ margin: 0 }}>
            <h2>Tasks & Concept Database</h2>
            <p>Complete catalogue of cards, spaced repetition logs, and cognitive metrics.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {isAutoFilling && (
              <span style={{ fontSize: '11px', color: 'var(--color-primary)', fontWeight: 600 }}>
                {autoFillProgress}
              </span>
            )}
            <button
              onClick={handleBatchAutoFill}
              disabled={isAutoFilling || allConcepts.filter(c => !c.info || !c.info.trim()).length === 0}
              className="glass-action-button"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                fontSize: '11px',
                background: 'rgba(124, 58, 237, 0.1)',
                color: '#A78BFA',
                border: '1px solid rgba(124, 58, 237, 0.2)'
              }}
            >
              <Sparkles size={12} />
              {isAutoFilling ? 'Auto-Filling...' : '🪄 Auto-Fill All Empty'}
            </button>
          </div>
        </div>

        <div className="glass-panel" style={{ overflow: 'hidden', padding: 0 }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)', textAlign: 'left', color: 'var(--color-text)' }}>
              <thead>
                <tr style={{ background: 'var(--color-surface-offset)', borderBottom: '1px solid var(--color-divider)', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                  <th style={{ padding: '12px var(--space-4)', width: '22%' }}>Concept Card Name</th>
                  <th style={{ padding: '12px var(--space-4)', width: '8%' }}>Chapter</th>
                  <th style={{ padding: '12px var(--space-4)', width: '38%' }}>Context Prompt Preview</th>
                  <th style={{ padding: '12px var(--space-4)', width: '10%' }}>Status</th>
                  <th style={{ padding: '12px var(--space-4)', width: '10%' }}>Mastery</th>
                  <th style={{ padding: '12px var(--space-4)', width: '12%', textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {allConcepts.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '32px', textAlign: 'center', color: 'var(--color-text-muted)' }}>No concepts found. Put details inside chapters first.</td>
                  </tr>
                ) : (
                  allConcepts.map(c => {
                    const isDue = !c.nextReview || Number(c.nextReview) <= Date.now();
                    const hasContext = c.info && c.info.trim();
                    return (
                      <tr key={c.id} style={{ borderBottom: '1px solid var(--color-divider)' }}>
                        <td style={{ padding: '12px var(--space-4)', fontWeight: 600 }}>{c.title}</td>
                        <td style={{ padding: '12px var(--space-4)', color: 'var(--color-text-muted)' }}>Ch {c.chapterNum}</td>
                        <td style={{ padding: '12px var(--space-4)' }}>
                          {hasContext ? (
                            <span style={{ color: 'var(--color-text-muted)', fontSize: '11px', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '380px' }}>
                              {c.info}
                            </span>
                          ) : (
                            <span style={{ color: '#F59E0B', fontSize: '11px', fontWeight: 600, fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              ⚠️ No context prompt (Click Auto-Fill)
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px var(--space-4)' }}>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '999px',
                            fontSize: '9px',
                            fontWeight: 700,
                            background: isDue ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
                            color: isDue ? '#EF4444' : '#22C55E'
                          }}>
                            {isDue ? 'Due Now' : 'Scheduled'}
                          </span>
                        </td>
                        <td style={{ padding: '12px var(--space-4)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{ width: '64px', height: '4px', background: 'var(--color-surface-offset-2)', borderRadius: '9999px', overflow: 'hidden' }}>
                              <div style={{ height: '100%', background: 'var(--color-primary)', width: `${Math.max(5, (c.mastery || 0) * 100)}%` }}></div>
                            </div>
                            <span style={{ fontSize: '10px', fontWeight: 600 }}>{Math.round((c.mastery || 0) * 100)}%</span>
                          </div>
                        </td>
                        <td style={{ padding: '12px var(--space-4)' }}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center' }}>
                            <button
                              onClick={() => {
                                setActiveChapterNum(c.chapterNum);
                                handleOpenTab({ id: 'study', title: 'Study Active Recall', type: 'study' });
                              }}
                              className="glass-btn"
                              style={{ padding: '4px 10px', fontSize: '10px', borderRadius: '4px', background: 'rgba(124, 58, 237, 0.1)', color: '#A78BFA', border: '1px solid rgba(124, 58, 237, 0.2)' }}
                            >
                              Review
                            </button>
                            {!hasContext && (
                              <button
                                onClick={() => handleAutoFillConcept(c)}
                                className="glass-btn"
                                style={{ padding: '4px 10px', fontSize: '10px', borderRadius: '4px', display: 'flex', alignItems: 'center', gap: '4px', background: 'rgba(16, 185, 129, 0.1)', color: '#10B981', border: '1px solid rgba(16, 185, 129, 0.2)' }}
                                title="Auto-Fill Details using Textbook RAG"
                              >
                                <Sparkles size={10} /> Auto-Fill
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderTimelineView = () => {
    const allConcepts = getAllConceptsList();
    const now = Date.now();
    const upcoming = allConcepts
      .filter(c => c.nextReview && Number(c.nextReview) > now)
      .sort((a, b) => Number(a.nextReview) - Number(b.nextReview));

    return (
      <div className="editor-area" style={{ padding: 'var(--space-6)', height: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        <div className="glass-page-header">
          <h2>Study Schedule & Timeline</h2>
          <p>Milestones log of upcoming concept reviews and Spaced Repetition queue.</p>
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Upcoming Recalls Schedule</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {upcoming.length === 0 ? (
              <div className="glass-empty-state">
                <Calendar size={24} />
                <p>No upcoming reviews scheduled. Complete daily reviews to graduate cards.</p>
              </div>
            ) : (
              upcoming.slice(0, 8).map(c => {
                const dueTime = new Date(Number(c.nextReview)).toLocaleString();
                return (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
                    <div>
                      <h4 style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>{c.title}</h4>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>Chapter {c.chapterNum}</span>
                    </div>
                    <span style={{ fontSize: '10px', color: 'var(--color-primary)', fontWeight: 700 }}>{dueTime}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderSupportView = () => {
    return (
      <div className="editor-area" style={{ padding: 'var(--space-6)', height: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        <div className="glass-page-header">
          <h2>Help & Assistance</h2>
          <p>Troubleshooting, FAQs, and support resources.</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
          <div className="glass-metric-card" style={{ textAlign: 'center', alignItems: 'center' }}>
            <h4 style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Frequently Asked Questions</h4>
            <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', lineHeight: 1.5, margin: 0 }}>Read core docs and learn user guidelines.</p>
          </div>
          <div className="glass-metric-card" style={{ textAlign: 'center', alignItems: 'center' }}>
            <h4 style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>AI Tutor Walkthrough</h4>
            <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', lineHeight: 1.5, margin: 0 }}>Browse video guides showing how to study with Noesis.</p>
          </div>
          <div className="glass-metric-card" style={{ textAlign: 'center', alignItems: 'center' }}>
            <h4 style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Report an Issue</h4>
            <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', lineHeight: 1.5, margin: 0 }}>Log bugs or submit feature suggestions.</p>
          </div>
        </div>
      </div>
    );
  };

  const renderTabContent = (tab, splitIdx) => {
    if (tab.type === 'tutor-curriculum') {
      return (
        <TutorDashboard
          activeBookId={activeBookId}
          apiFetch={apiFetch}
        />
      );
    }

    if (tab.type === 'student-homework') {
      return (
        <StudentHomework
          activeBookId={activeBookId}
          apiFetch={apiFetch}
        />
      );
    }

    if (tab.type === 'dashboard') {
      return renderDashboardView();
    }

    if (tab.type === 'ai-command') {
      return renderAICommandView();
    }

    if (tab.type === 'books-library') {
      return renderBooksLibraryView();
    }

    if (tab.type === 'concepts-list') {
      return renderConceptsListView();
    }

    if (tab.type === 'timeline') {
      return renderTimelineView();
    }

    if (tab.type === 'support') {
      return renderSupportView();
    }

    if (tab.type === 'kanban') {
      return (
        <div style={{ height: '100%', overflow: 'auto', padding: 'var(--space-4)' }}>
          <SpacedRepetitionKanban
            notesStore={notesStore}
            onStartReview={(c) => handleOpenConceptTab(c)}
          />
        </div>
      );
    }

    if (tab.type === 'chapters') {
      return (
        <div style={{ height: '100%', overflow: 'auto', padding: 'var(--space-4)' }}>
          <ChaptersGrid
            chapters={chapters}
            notesStore={notesStore}
            onSelectChapter={(chNum) => handleOpenChapterTab(chNum, chapters.find(ch => ch.num === chNum)?.title)}
          />
        </div>
      );
    }
    if (tab.type === 'graph') {
      return (
        <GraphView
          bookGraph={bookGraph}
          onSelectConcept={handleOpenConceptTab}
          activeConceptId={splits[activeSplitIndex]?.[activeTabIndices[activeSplitIndex]]?.id}
          activeBookId={activeBookId}
          activeBookTitle={activeBookObj?.title}
          chapters={chapters}
          onSelectChapter={handleOpenChapterTab}
        />
      );
    }
    
    if (tab.type === 'study') {
      return (
        <div className="editor-area" style={{ height: '100%', overflow: 'auto' }}>
          <FlashcardReview
            notesStore={notesStore}
            activeChapterNum={activeChapterNum || 1}
            onReviewRecorded={handleReviewRecorded}
            onFlashcardsGenerated={handleFlashcardsGenerated}
            activeBookId={activeBookId}
            activeChMetadata={chapters.find(ch => ch.num === (activeChapterNum || 1)) || chapters[0]}
          />
        </div>
      );
    }

    if (tab.type === 'qa') {
      return (
        <div className="editor-area" style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
          <KnowledgeEngineQA 
            bookId={activeBookId}
            activeChapterNum={activeChapterNum || 1}
            chapters={chapters}
            onBack={() => {}}
          />
        </div>
      );
    }

    if (tab.type === 'analytics') {
      return (
        <div style={{ height: '100%', overflow: 'auto' }}>
          <StudentAnalytics 
            activeBookId={activeBookId}
            apiFetch={apiFetch}
          />
        </div>
      );
    }

    if (tab.type === 'coaching-reports') {
      return (
        <div style={{ height: '100%', overflow: 'auto' }}>
          <CoachingReports 
            activeBookId={activeBookId}
            apiFetch={apiFetch}
          />
        </div>
      );
    }

    if (tab.type === 'chapter-notes') {
      const chNum = tab.chapterNum;
      const chMeta = chapters.find(ch => ch.num === chNum);
      const chNotes = notesStore[chNum] || { concepts: [], formulas: '', insights: '', problems: '', drawing: '' };

      return (
        <div className="editor-area" style={{ height: '100%', overflow: 'auto', padding: 'var(--space-4)' }}>
          <div className="editor-container" style={{ margin: 0, width: '100%', maxWidth: 'none' }}>
            <div className="tutor-panel-card animate-in" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
              <div>
                <h1 style={{ fontSize: 'var(--text-lg)', fontWeight: 800, fontFamily: 'var(--font-display)', margin: '4px 0 8px 0' }}>
                  {chMeta?.title || `Chapter ${chNum}`}
                </h1>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                  {chMeta?.desc || ''}
                </p>
              </div>
            </div>

            <div className="note-sections" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 'var(--space-4)' }}>
              {/* Concepts Section */}
              <div className="note-card glass-effect" style={{ padding: 'var(--space-4)' }}>
                <h3 style={{ marginBottom: 'var(--space-3)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <PencilLine size={16} /> Concepts inside this Chapter
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {chNotes.concepts?.filter(c => !c.parentId).map(concept => (
                    <button
                      key={concept.id}
                      className="backlink-item-link"
                      onClick={() => handleOpenConceptTab(concept)}
                      draggable={true}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", `[[${concept.title || 'Untitled Concept'}]]`);
                      }}
                      style={{ fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'grab' }}
                    >
                      <span>{concept.title || 'Untitled Concept'}</span>
                      <span style={{ fontSize: '10px', opacity: 0.6 }}>{concept.keywords?.join(', ')}</span>
                    </button>
                  ))}
                  <button
                    className="btn-add-concept-action"
                    onClick={() => {
                      const newConcept = addConcept(null, chNum);
                      if (newConcept) handleOpenConceptTab(newConcept);
                    }}
                    style={{ marginTop: '8px' }}
                  >
                    <PlusCircle size={16} /> Add Key Concept
                  </button>
                </div>
              </div>

              {/* Formulas */}
              <div className="note-card glass-effect" style={{ padding: 'var(--space-4)' }}>
                <h3 style={{ marginBottom: 'var(--space-2)', fontWeight: 700 }}><FunctionSquare size={16} /> Formulas & Equations</h3>
                <textarea
                  className="concept-info-input"
                  style={{ minHeight: '120px', width: '100%', marginBottom: '12px' }}
                  value={chNotes.formulas}
                  onChange={(e) => {
                    const updated = { ...chNotes, formulas: e.target.value };
                    setNotesStore(prev => ({ ...prev, [chNum]: updated }));
                    triggerAutosave(chNum, updated);
                  }}
                  placeholder="Enter chapter math formulas in LaTeX..."
                />
                {chNotes.formulas && (
                  <div style={{ background: 'var(--color-surface-offset)', padding: 'var(--space-3)', borderRadius: 'var(--radius-sm)' }}>
                    <MathMarkdown text={chNotes.formulas} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (tab.type === 'concept') {
      const conceptId = tab.id;
      // Search notesStore for this concept
      let concept = null;
      let chNum = null;
      for (const [key, data] of Object.entries(notesStore)) {
        const found = data.concepts?.find(c => c.id === conceptId);
        if (found) {
          concept = found;
          chNum = parseInt(key, 10);
          break;
        }
      }

      if (!concept) {
        return (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            Concept not found. It may have been deleted.
          </div>
        );
      }

      const allConcepts = notesStore[chNum]?.concepts || [];
      const nonSubConcepts = allConcepts.filter(c => !c.parentId);
      const currentIdx = nonSubConcepts.findIndex(c => c.id === conceptId);
      
      const navigateConcept = (direction) => {
        if (currentIdx === -1) return;
        const nextIdx = direction === 'next' ? currentIdx + 1 : currentIdx - 1;
        if (nextIdx >= 0 && nextIdx < nonSubConcepts.length) {
          const targetConcept = nonSubConcepts[nextIdx];
          setConceptLoading(true);
          setTimeout(() => {
            // Replace current tab with target concept instead of opening a new tab
            const newSplits = splits.map((cols, sIdx) => {
              if (sIdx !== splitIdx) return cols;
              return cols.map((tabItem, tIdx) => {
                if (tIdx === activeTabIndices[splitIdx]) {
                  return {
                    ...tabItem,
                    id: targetConcept.id,
                    title: targetConcept.title || 'Untitled Concept'
                  };
                }
                return tabItem;
              });
            });
            setSplits(newSplits);
            setConceptLoading(false);
          }, 180);
        }
      };

      return (
        <div key={concept.id} className="concept-tab-wrapper" style={{ padding: 'var(--space-5)', height: '100%', overflow: 'auto', animation: 'fade-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
          <ConceptItem 
            concept={concept}
            index={currentIdx}
            isExpanded={true}
            onToggle={() => {}}
            onDelete={() => {
              deleteConcept(concept.id);
              // Close active tab
              const newSplits = splits.map((cols, sIdx) => {
                if (sIdx !== splitIdx) return cols;
                return cols.filter((_, tIdx) => tIdx !== activeTabIndices[splitIdx]);
              });
              setSplits(newSplits);
            }}
            onChangeField={(field, val) => updateConceptField(concept.id, field, val)}
            onAddKeyword={(kw) => addConceptKeyword(concept.id, kw)}
            onRemoveKeyword={(idx) => removeConceptKeyword(concept.id, idx)}
            onAIExplain={triggerAIExplain}
            allConcepts={allConcepts}
            onAddSubConcept={(pid) => addConcept(pid, chNum)}
            onDeleteSubConcept={deleteConcept}
            onChangeSubConceptField={updateConceptField}
            onAddSubConceptKeyword={addConceptKeyword}
            onRemoveSubConceptKeyword={removeConceptKeyword}
            onNavigate={navigateConcept}
            hasPrev={currentIdx > 0}
            hasNext={currentIdx < nonSubConcepts.length - 1}
          />
        </div>
      );
    }

    return null;
  };


  const getActiveChapterMastery = () => {
    if (!activeChapterNum || !notesStore[activeChapterNum]) return { rate: 0, mastered: 0, total: 0 };
    const concepts = notesStore[activeChapterNum].concepts || [];
    if (concepts.length === 0) return { rate: 0, mastered: 0, total: 0 };
    const mastered = concepts.filter(c => (c.mastery || 0) >= 0.8).length;
    return {
      rate: Math.round((mastered / concepts.length) * 100),
      mastered,
      total: concepts.length
    };
  };

  const getTutorRecommendations = () => {
    if (!activeChapterNum) return null;
    const now = Date.now();
    const currentNotes = notesStore[activeChapterNum] || { concepts: [] };
    const chConcepts = currentNotes.concepts || [];
    
    const dueInActiveChapter = chConcepts.filter(c => !c.nextReview || c.nextReview <= now).length;
    
    let totalDue = 0;
    Object.values(notesStore).forEach(ch => {
      if (ch.concepts) {
        totalDue += ch.concepts.filter(c => !c.nextReview || c.nextReview <= now).length;
      }
    });

    const prereqs = [];
    const unlocks = [];
    
    if (bookGraph && bookGraph.edges) {
      const activeConceptIds = new Set(chConcepts.map(c => c.id));
      bookGraph.edges.forEach(edge => {
        if (activeConceptIds.has(edge.target_id) && !activeConceptIds.has(edge.source_id)) {
          const srcNode = bookGraph.nodes?.find(n => n.id === edge.source_id);
          if (srcNode) {
            prereqs.push({
              title: srcNode.title,
              chapter: srcNode.chapter_num,
              mastered: (srcNode.mastery || 0) >= 0.8
            });
          }
        }
        if (activeConceptIds.has(edge.source_id) && !activeConceptIds.has(edge.target_id)) {
          const tgtNode = bookGraph.nodes?.find(n => n.id === edge.target_id);
          if (tgtNode) {
            unlocks.push({
              title: tgtNode.title,
              chapter: tgtNode.chapter_num
            });
          }
        }
      });
    }

    const uniquePrereqs = Array.from(new Map(prereqs.map(p => [p.title, p])).values()).slice(0, 3);
    const uniqueUnlocks = Array.from(new Map(unlocks.map(u => [u.title, u])).values()).slice(0, 3);

    return {
      dueInActiveChapter,
      totalDue,
      prereqs: uniquePrereqs,
      unlocks: uniqueUnlocks
    };
  };

  // AI Modal States
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiExplainText, setAiExplainText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiExplainResult, setAiExplainResult] = useState('');
  const [aiExplainMode, setAiExplainMode] = useState('simple'); // 'simple' or 'rigorous'
  const [activeExplainConceptId, setActiveExplainConceptId] = useState(null);

  // Textbook Auto-Ingestion states
  const [isIngestModalOpen, setIsIngestModalOpen] = useState(false);
  const [ingestText, setIngestText] = useState('');
  const [ingestLoading, setIngestLoading] = useState(false);
  const [ingestError, setIngestError] = useState('');
  const [isConfirmOverwriteOpen, setIsConfirmOverwriteOpen] = useState(false);
  const [ingestProgress, setIngestProgress] = useState(0);
  const [ingestMessage, setIngestMessage] = useState('');

  const handleIngestChapterText = async () => {
    if (!ingestText.trim() || !activeChapterNum) return;

    const activeNotes = getActiveChapterNotes();
    const hasExistingContent = activeNotes.formulas?.trim() || activeNotes.problems?.trim() || (activeNotes.concepts && activeNotes.concepts.length > 0);

    if (hasExistingContent && !isConfirmOverwriteOpen) {
      setIsConfirmOverwriteOpen(true);
      return;
    }

    setIsConfirmOverwriteOpen(false);
    setIngestLoading(true);
    setIngestError('');
    setIngestProgress(10);
    setIngestMessage('Starting chapter ingestion...');

    try {
      const res = await apiFetch(`${API_BASE}/ai/ingest-chapter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: ingestText,
          book_id: activeBookId,
          chapter_num: activeChapterNum
        })
      });

      if (res.ok) {
        const initData = await res.json();
        const taskId = initData.taskId;
        
        // Poll status
        const pollInterval = setInterval(async () => {
          try {
            const statusRes = await apiFetch(`${API_BASE}/ai/ingest-status/${taskId}`);
            if (statusRes.ok) {
              const statusData = await statusRes.json();
              setIngestProgress(statusData.progress || 0);
              setIngestMessage(statusData.message || '');
              
              if (statusData.status === 'completed') {
                clearInterval(pollInterval);
                await fetchNotes();
                setIsIngestModalOpen(false);
                setIngestText('');
                setIngestProgress(0);
                setIngestMessage('');
                setIngestLoading(false);
                alert(`Chapter text ingested successfully! Created ${statusData.chunksCount} concepts/formulas.`);
              } else if (statusData.status === 'failed') {
                clearInterval(pollInterval);
                setIngestError(statusData.message || 'Ingestion failed.');
                setIngestLoading(false);
              }
            } else {
              clearInterval(pollInterval);
              setIngestError('Failed to check ingestion progress.');
              setIngestLoading(false);
            }
          } catch (pollErr) {
            clearInterval(pollInterval);
            setIngestError(`Polling connection lost: ${pollErr.message}`);
            setIngestLoading(false);
          }
        }, 1500);
      } else {
        const data = await res.json();
        setIngestError(data.error || 'Failed to start chapter ingestion.');
        setIngestLoading(false);
      }
    } catch (err) {
      console.error(err);
      setIngestError('Failed to connect to the server.');
      setIngestLoading(false);
    }
  };

  // Card view options: Edit vs Preview
  const [previewModes, setPreviewModes] = useState({
    formulas: false,
    insights: false,
    problems: false
  });

  const saveTimeoutRef = useRef(null);

  // Refs for slash command textareas
  const formulasRef = useRef(null);
  const insightsRef = useRef(null);
  const problemsRef = useRef(null);

  // Slash command menu state
  const [slashMenu, setSlashMenu] = useState({ isOpen: false, coords: null, field: null, targetRef: null });

  const handleAppTextareaChange = (field, e, ref) => {
    const val = e.target.value;
    updateActiveChapterField(field, val);
    
    const caret = e.target.selectionStart;
    if (val[caret - 1] === '/') {
      const rect = e.target.getBoundingClientRect();
      setSlashMenu({
        isOpen: true,
        coords: {
          top: rect.top + window.scrollY + 35,
          left: Math.min(rect.left + window.scrollX + 15, window.innerWidth - 260)
        },
        field,
        targetRef: ref
      });
    }
  };

  const handleAppSlashSelect = (newVal, newCursor) => {
    const field = slashMenu.field;
    updateActiveChapterField(field, newVal);
    setTimeout(() => {
      const target = slashMenu.targetRef?.current;
      if (target) {
        target.focus();
        target.setSelectionRange(newCursor, newCursor);
      }
    }, 50);
  };

  const handleBacklinkClick = useCallback((conceptTitle) => {
    let foundCh = null;
    let foundConceptId = null;
    for (const chNum in notesStore) {
      const concepts = notesStore[chNum]?.concepts || [];
      const match = concepts.find(c => c.title.toLowerCase().trim() === conceptTitle.toLowerCase().trim());
      if (match) {
        foundCh = Number(chNum);
        foundConceptId = match.id;
        break;
      }
    }
    
    if (foundCh !== null) {
      setActiveChapterNum(foundCh);
      if (foundConceptId) {
        setExpandedConceptId(foundConceptId);
        setTimeout(() => {
          const elem = document.getElementById(foundConceptId);
          if (elem) {
            elem.scrollIntoView({ behavior: 'smooth', block: 'center' });
            elem.style.boxShadow = '0 0 20px var(--color-primary)';
            setTimeout(() => {
              elem.style.boxShadow = '';
            }, 1500);
          }
        }, 300);
      }
    } else {
      alert(`Concept "${conceptTitle}" not found in notes.`);
    }
  }, [notesStore]);

  useEffect(() => {
    const handleBacklinkEvent = (e) => {
      handleBacklinkClick(e.detail);
    };
    window.addEventListener('backlink-click', handleBacklinkEvent);
    return () => window.removeEventListener('backlink-click', handleBacklinkEvent);
  }, [handleBacklinkClick]);

  // Fetch all book workspaces
  const fetchBooks = useCallback(async () => {
    try {
      const res = await apiFetch(`${API_BASE}/books`);
      if (res.ok) {
        const data = await res.json();
        setBooks(data);
      }
    } catch (err) {
      console.error("Failed to load books list:", err);
    }
  }, [apiFetch]);

  // Fetch chapters scoped by active book workspace
  const fetchChapters = useCallback(async () => {
    try {
      const res = await apiFetch(`${API_BASE}/chapters?book_id=${activeBookId}`);
      if (res.ok) {
        const data = await res.json();
        setChapters(data);
      }
    } catch (err) {
      console.error("Failed to load chapters list:", err);
    }
  }, [activeBookId, apiFetch]);

  // Fetch notes scoped by active book workspace
  const fetchNotes = useCallback(async () => {
    try {
      const res = await apiFetch(`${API_BASE}/notes?book_id=${activeBookId}`);
      if (res.ok) {
        const data = await res.json();
        setNotesStore(data);
      }
    } catch (err) {
      console.error("Failed to load notes store:", err);
    }
  }, [activeBookId, apiFetch]);

  // Create a new book workspace
  const handleCreateBook = async (e) => {
    if (e) e.preventDefault();
    if (!newBookTitle.trim()) {
      alert("Book title is required");
      return;
    }
    const newId = 'book_' + Date.now();
    try {
      const res = await apiFetch(`${API_BASE}/books`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: newId, title: newBookTitle, author: newBookAuthor })
      });
      if (res.ok) {
        setNewBookTitle('');
        setNewBookAuthor('');
        setIsNewBookModalOpen(false);
        await fetchBooks();
        setActiveBookId(newId);
        setActiveChapterNum(null);
      } else {
        alert("Failed to create book workspace.");
      }
    } catch (err) {
      console.error(err);
      alert("Error connecting to server.");
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');

    if (authMode === 'register' && authPassword !== authConfirmPassword) {
      setAuthError('Passwords do not match.');
      setAuthLoading(false);
      return;
    }

    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const res = await apiFetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: authEmail,
          password: authPassword,
          name: authName
        })
      });

      const data = await res.json();
      if (res.ok) {
        if (authMode === 'login') {
          setCurrentUser(data.user);
          setAuthEmail('');
          setAuthPassword('');
          setAuthConfirmPassword('');
          setAuthName('');
          await fetchBooks();
        } else {
          setAuthMode('login');
          setAuthPassword('');
          setAuthConfirmPassword('');
          setAuthError('Registration successful! Please login.');
        }
      } else {
        setAuthError(data.error || 'Authentication failed.');
      }
    } catch (err) {
      console.error(err);
      setAuthError('Failed to connect to the authentication server.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch(`${API_BASE}/auth/logout`, { method: 'POST' });
    } catch (e) {
      console.error("Logout request failed:", e);
    }
    setCurrentUser(null);
  };

  // Toggle preview mode for formulas, insights, problems
  const togglePreview = useCallback((field) => {
    setPreviewModes(prev => ({
      ...prev,
      [field]: !prev[field]
    }));
  }, []);

  // Initial load: Check session
  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await apiFetch(`${API_BASE}/auth/session`);
        if (res.ok) {
          const user = await res.json();
          setCurrentUser(user);
        }
      } catch (err) {
        console.warn("No active session found.");
      }
    };
    checkSession();

    // Check mobile viewport
    const checkViewport = () => setIsMobile(window.innerWidth <= 900);
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, [apiFetch]);

  // Fetch content when switching books or student profiles
  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    setWorkspaceLoading(true);
    
    const loadContent = async () => {
      try {
        await Promise.all([fetchChapters(), fetchNotes()]);
      } catch (err) {
        console.error("Failed to load workspace:", err);
      } finally {
        if (active) {
          setWorkspaceLoading(false);
        }
      }
    };
    
    loadContent();
    setActiveChapterNum(null);

    return () => {
      active = false;
    };
  }, [currentUser, activeBookId, fetchChapters, fetchNotes]);

  // Load books when user logs in
  useEffect(() => {
    if (currentUser) {
      fetchBooks();
    }
  }, [currentUser, fetchBooks]);

  // Theme configuration
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Reset window scroll when switching modes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [appMode]);

  // Reset previews when chapter changes
  useEffect(() => {
    Promise.resolve().then(() => {
      setPreviewModes({
        formulas: false,
        insights: false,
        problems: false
      });
    });
  }, [activeChapterNum]);

  // Debounced Autosave to Backend (scoped to active book workspace and student context)
  const triggerAutosave = useCallback((chapterNum, updatedNotes) => {
    setSaveStatus('saving');
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    saveTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await apiFetch(`${API_BASE}/notes/${chapterNum}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...updatedNotes, book_id: activeBookId })
        });
        if (res.ok) {
          setSaveStatus('saved');
        } else {
          setSaveStatus('error');
        }
      } catch (err) {
        console.error("Save failed:", err);
        setSaveStatus('error');
      }
    }, 800);
  }, [activeBookId, apiFetch]);

  const getActiveChapterNotes = useCallback(() => {
    return notesStore[activeChapterNum] || {
      concepts: [],
      formulas: '',
      insights: '',
      problems: '',
      drawing: ''
    };
  }, [notesStore, activeChapterNum]);

  const updateActiveChapterField = useCallback((field, value) => {
    const currentNotes = getActiveChapterNotes();
    const updatedNotes = { ...currentNotes, [field]: value };
    const updatedStore = { ...notesStore, [activeChapterNum]: updatedNotes };
    
    setNotesStore(updatedStore);
    triggerAutosave(activeChapterNum, updatedNotes);
  }, [getActiveChapterNotes, notesStore, activeChapterNum, triggerAutosave]);

  const addConcept = useCallback((parentId = null, chapterNum = null) => {
    const actualParentId = typeof parentId === 'string' ? parentId : null;
    const targetChapterNum = chapterNum || activeChapterNum;
    if (!targetChapterNum) return null;

    const currentNotes = notesStore[targetChapterNum] || { concepts: [], formulas: '', insights: '', problems: '', drawing: '' };
    const newConcept = {
      id: generateConceptId(),
      parentId: actualParentId,
      title: '',
      info: '',
      keywords: [],
      interval: 0,
      repetition: 0,
      easeFactor: 2.5,
      nextReview: 0,
      drawing: '',
      chapterNum: targetChapterNum
    };
    const updatedNotes = {
      ...currentNotes,
      concepts: [...(currentNotes.concepts || []), newConcept]
    };
    
    if (!actualParentId) {
      setExpandedConceptId(newConcept.id);
    }
    setNotesStore({ ...notesStore, [targetChapterNum]: updatedNotes });
    triggerAutosave(targetChapterNum, updatedNotes);
    return newConcept;
  }, [notesStore, activeChapterNum, triggerAutosave]);

  const deleteConcept = useCallback((conceptId) => {
    if (!confirm("Are you sure you want to delete this concept?")) return;
    
    let chapterNum = activeChapterNum;
    for (const [chNum, data] of Object.entries(notesStore)) {
      if (data.concepts?.some(c => c.id === conceptId)) {
        chapterNum = parseInt(chNum, 10);
        break;
      }
    }
    if (!chapterNum) return;

    const currentNotes = notesStore[chapterNum] || { concepts: [], formulas: '', insights: '', problems: '', drawing: '' };
    const updatedNotes = {
      ...currentNotes,
      concepts: (currentNotes.concepts || []).filter(c => c.id !== conceptId)
    };
    
    if (expandedConceptId === conceptId) {
      setExpandedConceptId(null);
    }
    setNotesStore({ ...notesStore, [chapterNum]: updatedNotes });
    triggerAutosave(chapterNum, updatedNotes);
  }, [notesStore, activeChapterNum, expandedConceptId, triggerAutosave]);

  const updateConceptField = useCallback((conceptId, field, value) => {
    let chapterNum = activeChapterNum;
    for (const [chNum, data] of Object.entries(notesStore)) {
      if (data.concepts?.some(c => c.id === conceptId)) {
        chapterNum = parseInt(chNum, 10);
        break;
      }
    }
    if (!chapterNum) return;

    const currentNotes = notesStore[chapterNum] || { concepts: [], formulas: '', insights: '', problems: '', drawing: '' };
    const updatedConcepts = (currentNotes.concepts || []).map(c => {
      if (c.id === conceptId) {
        return { ...c, [field]: value };
      }
      return c;
    });
    const updatedNotes = { ...currentNotes, concepts: updatedConcepts };

    setNotesStore(prev => ({ ...prev, [chapterNum]: updatedNotes }));
    triggerAutosave(chapterNum, updatedNotes);
  }, [notesStore, activeChapterNum, triggerAutosave]);

  const addConceptKeyword = useCallback((conceptId, kwValue) => {
    const val = kwValue.trim();
    if (!val) return;

    let chapterNum = activeChapterNum;
    for (const [chNum, data] of Object.entries(notesStore)) {
      if (data.concepts?.some(c => c.id === conceptId)) {
        chapterNum = parseInt(chNum, 10);
        break;
      }
    }
    if (!chapterNum) return;

    const currentNotes = notesStore[chapterNum] || { concepts: [], formulas: '', insights: '', problems: '', drawing: '' };
    const updatedConcepts = (currentNotes.concepts || []).map(c => {
      if (c.id === conceptId) {
        const keywords = c.keywords || [];
        if (keywords.map(k=>k.toLowerCase()).includes(val.toLowerCase())) return c;
        return { ...c, keywords: [...keywords, val] };
      }
      return c;
    });
    const updatedNotes = { ...currentNotes, concepts: updatedConcepts };
    setNotesStore(prev => ({ ...prev, [chapterNum]: updatedNotes }));
    triggerAutosave(chapterNum, updatedNotes);
  }, [notesStore, activeChapterNum, triggerAutosave]);

  const removeConceptKeyword = useCallback((conceptId, index) => {
    let chapterNum = activeChapterNum;
    for (const [chNum, data] of Object.entries(notesStore)) {
      if (data.concepts?.some(c => c.id === conceptId)) {
        chapterNum = parseInt(chNum, 10);
        break;
      }
    }
    if (!chapterNum) return;

    const currentNotes = notesStore[chapterNum] || { concepts: [], formulas: '', insights: '', problems: '', drawing: '' };
    const updatedConcepts = (currentNotes.concepts || []).map(c => {
      if (c.id === conceptId) {
        const keywords = [...(c.keywords || [])];
        keywords.splice(index, 1);
        return { ...c, keywords };
      }
      return c;
    });
    const updatedNotes = { ...currentNotes, concepts: updatedConcepts };
    setNotesStore(prev => ({ ...prev, [chapterNum]: updatedNotes }));
    triggerAutosave(chapterNum, updatedNotes);
  }, [notesStore, activeChapterNum, triggerAutosave]);


  // Review & Generated Flashcards Callbacks
  const handleReviewRecorded = (chNum, conceptId, reviewResult) => {
    setNotesStore(prev => {
      const chapterData = prev[chNum];
      if (!chapterData?.concepts) return prev;
      const updatedConcepts = chapterData.concepts.map(c => c.id === conceptId
        ? {
            ...c,
            interval: reviewResult.interval,
            repetition: reviewResult.repetition,
            easeFactor: reviewResult.easeFactor,
            nextReview: reviewResult.nextReview,
            mastery: reviewResult.mastery,
            slipsCount: reviewResult.slipsCount,
            guessesCount: reviewResult.guessesCount
          }
        : c
      );
      return { ...prev, [chNum]: { ...chapterData, concepts: updatedConcepts } };
    });
  };

  const handleFlashcardsGenerated = (chNum, newCards) => {
    const chapterData = notesStore[chNum] || { concepts: [], formulas: '', insights: '', problems: '', drawing: '' };
    setNotesStore({
      ...notesStore,
      [chNum]: {
        ...chapterData,
        concepts: [...(chapterData.concepts || []), ...newCards]
      }
    });
  };

  // AI Explanations Trigger
  const triggerAIExplain = useCallback(async (textToExplain, conceptId, overrideMode) => {
    if (!textToExplain || !textToExplain.trim()) return;
    const targetMode = overrideMode || aiExplainMode;
    setAiExplainText(textToExplain);
    setActiveExplainConceptId(conceptId || null);
    setAiModalOpen(true);
    setAiLoading(true);
    setAiExplainResult('');

    try {
      const res = await apiFetch(`${API_BASE}/ai/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToExplain, conceptId: conceptId, mode: targetMode })
      });
      if (res.ok) {
        const data = await res.json();
        setAiExplainResult(data.explanation);

        if (conceptId) {
          setNotesStore(prev => {
            const chNotes = prev[activeChapterNum];
            if (!chNotes) return prev;
            const updatedConcepts = (chNotes.concepts || []).map(c => {
              if (c.id === conceptId) {
                return { ...c, aiExplanation: data.explanation };
              }
              return c;
            });
            return {
              ...prev,
              [activeChapterNum]: { ...chNotes, concepts: updatedConcepts }
            };
          });
        }
      } else {
        const data = await res.json();
        setAiExplainResult(data.error || 'Failed to generate explanation. Check your Gemini API key configuration.');
      }
    } catch (err) {
      console.error(err);
      setAiExplainResult('Connection error. Is the backend running on http://localhost:5000?');
    } finally {
      setAiLoading(false);
    }
  }, [aiExplainMode]);

  // Client-side image compression to optimize Gemini credits and bandwidth
  const compressImage = (file, maxWidth = 1200, maxHeight = 1200, quality = 0.7) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          // Aspect ratio resizing
          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  // Book Index Multi-Image Uploader
  const handleIndexFiles = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    
    setUploadLoading(true);
    setUploadError('');
    try {
      const compressedB64s = await Promise.all(
        files.map(file => compressImage(file))
      );
      setIndexImages(prev => [...prev, ...compressedB64s]);
    } catch (err) {
      console.error('Error compressing uploaded images:', err);
      setUploadError('Failed to load and compress some images. Try again.');
    } finally {
      setUploadLoading(false);
    }
  };

  const removeIndexImage = (indexToRemove) => {
    setIndexImages(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleIndexUploadSubmit = async () => {
    if (settingsTab === 'upload' && indexImages.length === 0) {
      setUploadError('Please select at least one textbook index screenshot image first.');
      return;
    }
    if (settingsTab === 'text' && !indexText.trim()) {
      setUploadError('Please paste raw table of contents text first.');
      return;
    }

    setUploadLoading(true);
    setUploadError('');
    try {
      const payload = settingsTab === 'upload' 
        ? { images: indexImages } 
        : { text: indexText };

      const res = await apiFetch(`${API_BASE}/book/index`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const data = await res.json();
        setParsedChapters(data.chapters);
        setIsReviewing(true);
      } else {
        const data = await res.json();
        setUploadError(data.error || 'Failed to parse index.');
      }
    } catch (err) {
      console.error(err);
      setUploadError('Network error. Is the backend server running with your Gemini key?');
    } finally {
      setUploadLoading(false);
    }
  };

  const handleSaveParsedChapters = async () => {
    if (!parsedChapters || parsedChapters.length === 0) return;

    setUploadLoading(true);
    setUploadError('');
    try {
      const res = await apiFetch(`${API_BASE}/book/chapters/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapters: parsedChapters, book_id: activeBookId })
      });
      if (res.ok) {
        setActiveChapterNum(null);
        setIsSettingsOpen(false);
        setIndexImages([]);
        setIndexText('');
        setParsedChapters(null);
        setIsReviewing(false);
        setSettingsTab('upload');
        fetchChapters();
        alert('Successfully saved the edited book index!');
      } else {
        const data = await res.json();
        setUploadError(data.error || 'Failed to save chapters.');
      }
    } catch (err) {
      console.error(err);
      setUploadError('Network error while saving chapters to database.');
    } finally {
      setUploadLoading(false);
    }
  };

  const handleCancelReview = () => {
    setIsReviewing(false);
    setParsedChapters(null);
  };

  // Parsed chapters table editing operations
  const updateParsedChapterField = (index, field, value) => {
    setParsedChapters(prev => prev.map((ch, idx) => {
      if (idx === index) {
        let val = value;
        if (field === 'num') {
          val = parseInt(value) || 0;
        } else if (field === 'topics') {
          // split comma separated topics
          val = value.split(',').map(t => t.trim()).filter(Boolean);
        }
        return { ...ch, [field]: val };
      }
      return ch;
    }));
  };

  const addParsedChapterRow = () => {
    const nextNum = parsedChapters && parsedChapters.length > 0 
      ? Math.max(...parsedChapters.map(c => c.num || 0)) + 1 
      : 1;
    const newRow = {
      num: nextNum,
      title: 'New Chapter Title',
      color: 'primary',
      desc: 'Description of subtopics.',
      topics: ['Topic 1'],
      pages: ''
    };
    setParsedChapters(prev => [...prev || [], newRow]);
  };

  const removeParsedChapterRow = (index) => {
    setParsedChapters(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleResetIndex = async () => {
    if (!confirm('Are you sure you want to reset the book index back to Sheldon Ross defaults? All custom chapters list will be lost.')) return;
    setUploadLoading(true);
    setUploadError('');
    try {
      const res = await apiFetch(`${API_BASE}/book/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ book_id: activeBookId })
      });
      if (res.ok) {
        setActiveChapterNum(null);
        setIsSettingsOpen(false);
        fetchChapters();
      } else {
        const data = await res.json();
        setUploadError(data.error || 'Failed to reset index.');
      }
    } catch (err) {
      console.error(err);
      setUploadError('Failed to connect to backend.');
    } finally {
      setUploadLoading(false);
    }
  };

  const handleDeleteBook = async () => {
    if (!confirm(`Are you sure you want to delete the book workspace "${activeBookObj?.title}"? All chapters, notes, formulas, and flashcards will be permanently lost!`)) {
      return;
    }
    setUploadLoading(true);
    setUploadError('');
    try {
      const res = await apiFetch(`${API_BASE}/books/${activeBookId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setIsSettingsOpen(false);
        setIndexImages([]);
        setIndexText('');
        setParsedChapters(null);
        setIsReviewing(false);
        setSettingsTab('upload');
        
        const remaining = books.filter(b => b.id !== activeBookId);
        if (remaining.length > 0) {
          setActiveBookId(remaining[0].id);
        } else {
          setActiveBookId('');
        }
        setActiveChapterNum(null);
        await fetchBooks();
        alert('Book workspace deleted successfully.');
      } else {
        const data = await res.json();
        setUploadError(data.error || 'Failed to delete book.');
      }
    } catch (err) {
      console.error(err);
      setUploadError('Failed to connect to backend.');
    } finally {
      setUploadLoading(false);
    }
  };

  const handleExport = () => {
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(notesStore, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `ross_notes_backup_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (err) {
      console.error("Export failed:", err);
      alert("Failed to export notes database.");
    }
  };

  // Stats Helpers

  const getKeywordsCount = (chNum) => {
    const n = notesStore[chNum];
    if (!n || !n.concepts) return 0;
    return n.concepts.reduce((acc, c) => acc + (c.keywords?.length || 0), 0);
  };

  const calculateWords = () => {
    const n = getActiveChapterNotes();
    let total = 0;
    if (n.concepts) {
      n.concepts.forEach(c => {
        if (c.title && c.title.trim()) total += c.title.trim().split(/\s+/).length;
        if (c.info && c.info.trim()) total += c.info.trim().split(/\s+/).length;
      });
    }
    const fields = [n.formulas, n.insights, n.problems];
    fields.forEach(f => {
      if (f && f.trim()) total += f.trim().split(/\s+/).length;
    });
    return total;
  };

  const filteredChapters = chapters.filter(ch => {
    if (!searchFilter.trim()) return true;
    const query = searchFilter.toLowerCase();
    const titleMatch = ch.title?.toLowerCase().includes(query);
    const numMatch = ch.num?.toString().includes(query);
    const topicMatch = ch.topics?.some(t => t.toLowerCase().includes(query));
    return titleMatch || numMatch || topicMatch;
  });

  const activeChMetadata = chapters.find(c => c.num === activeChapterNum);
  const activeNotes = getActiveChapterNotes();
  const activeBookObj = books.find(b => b.id === activeBookId);

  const getChapterProgress = (chNum) => {
    const n = notesStore[chNum];
    if (!n) return 0;
    let score = 0;
    const hasConcepts = n.concepts && n.concepts.length > 0;
    if (hasConcepts) score += 25;
    if (n.formulas && n.formulas.trim().length > 0) score += 25;
    if (n.insights && n.insights.trim().length > 0) score += 25;
    if (n.problems && n.problems.trim().length > 0) score += 25;
    return score;
  };

  const renderProgressRing = (progress) => {
    const radius = 8;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (progress / 100) * circumference;
    const isCompleted = progress === 100;
    
    return (
      <div className="progress-ring-container" title={`${progress}% completed`}>
        <svg width="20" height="20">
          <circle
            className="progress-ring-bg"
            cx="10"
            cy="10"
            r={radius}
            fill="transparent"
          />
          <circle
            className={`progress-ring-indicator ${isCompleted ? 'completed' : ''}`}
            cx="10"
            cy="10"
            r={radius}
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            transform="rotate(-90 10 10)"
          />
        </svg>
      </div>
    );
  };

  if (!currentUser) {
    return (
      <div className="auth-overlay-container" style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--color-bg)',
        zIndex: 10000,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '24px',
        color: 'var(--color-text)',
        fontFamily: 'var(--font-body)'
      }}>
        <div className="glass-effect animate-in" style={{
          width: '100%',
          maxWidth: '400px',
          padding: '32px',
          borderRadius: 'var(--radius-xl)',
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px'
        }}>
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--color-primary)', marginBottom: '8px' }}>
              Noesis
            </h1>
            <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              {authMode === 'login' ? 'Login to your personalized student workspace' : 'Register a new student profile'}
            </p>
          </div>

          {authError && (
            <div style={{
              background: 'var(--color-warning-highlight)',
              color: 'var(--color-warning)',
              padding: '10px',
              borderRadius: 'var(--radius-md)',
              fontSize: '11px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <AlertTriangle size={14} />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {authMode === 'register' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Full Name</label>
                <input
                  type="text"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="e.g. Alice Miller"
                  required
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    background: 'var(--color-surface-offset)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--color-text)',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Email Address</label>
              <input
                type="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="email@example.com"
                required
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  background: 'var(--color-surface-offset)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--color-text)',
                  fontSize: '13px',
                  outline: 'none'
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Password</label>
              <div style={{ position: 'relative', width: '100%' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  style={{
                    width: '100%',
                    padding: '8px 40px 8px 12px',
                    background: 'var(--color-surface-offset)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--color-text)',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--color-text-faint)',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {authMode === 'register' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Confirm Password</label>
                <div style={{ position: 'relative', width: '100%' }}>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={authConfirmPassword}
                    onChange={(e) => setAuthConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    style={{
                      width: '100%',
                      padding: '8px 40px 8px 12px',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                      color: 'var(--color-text)',
                      fontSize: '13px',
                      outline: 'none'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--color-text-faint)',
                      padding: '4px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                  >
                    {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              style={{
                width: '100%',
                height: '38px',
                background: 'var(--color-primary)',
                color: 'white',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                marginTop: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              {authLoading ? (
                <div style={{
                  width: '14px',
                  height: '14px',
                  border: '2px solid rgba(255,255,255,0.4)',
                  borderTop: '2px solid white',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite'
                }} />
              ) : (
                authMode === 'login' ? 'Sign In' : 'Create Account'
              )}
            </button>
          </form>

          <div style={{ textAlign: 'center', fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '8px' }}>
            {authMode === 'login' ? (
              <span>
                New student?{' '}
                <button
                  onClick={() => { setAuthMode('register'); setAuthError(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--color-primary)', cursor: 'pointer', fontWeight: 600 }}
                >
                  Create an account
                </button>
              </span>
            ) : (
              <span>
                Already have an account?{' '}
                <button
                  onClick={() => { setAuthMode('login'); setAuthError(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--color-primary)', cursor: 'pointer', fontWeight: 600 }}
                >
                  Sign In
                </button>
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* Mobile Overlay */}
      {isMobileSidebarOpen && (
        <div className="mobile-overlay show" onClick={() => setIsMobileSidebarOpen(false)}></div>
      )}

      {/* New Book Workspace Modal */}
      {isNewBookModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.6)',
          zIndex: 100,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 'var(--space-4)',
          backdropFilter: 'blur(6px)'
        }}>
          <div className="glass-effect" style={{
            width: '100%',
            maxWidth: '400px',
            borderRadius: 'var(--radius-xl)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 'var(--space-4) var(--space-5)',
              background: 'var(--color-surface-2)',
              borderBottom: '1px solid var(--color-divider)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-primary)' }}>
                <PlusCircle size={18} />
                <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                  Create New Book Workspace
                </span>
              </div>
              <button className="btn-concept-action" onClick={() => { setIsNewBookModalOpen(false); setNewBookTitle(''); setNewBookAuthor(''); }}>
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleCreateBook} style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Book Title *</label>
                <input 
                  type="text" 
                  value={newBookTitle}
                  onChange={(e) => setNewBookTitle(e.target.value)}
                  placeholder="e.g. Atomic Habits"
                  required
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    background: 'var(--color-surface-2)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--color-text)',
                    fontSize: 'var(--text-xs)',
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Author Name</label>
                <input 
                  type="text" 
                  value={newBookAuthor}
                  onChange={(e) => setNewBookAuthor(e.target.value)}
                  placeholder="e.g. James Clear"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    background: 'var(--color-surface-2)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--color-text)',
                    fontSize: 'var(--text-xs)',
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
                <button
                  type="button"
                  onClick={() => { setIsNewBookModalOpen(false); setNewBookTitle(''); setNewBookAuthor(''); }}
                  style={{
                    flex: 1,
                    height: '38px',
                    background: 'var(--color-surface-offset)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--text-xs)',
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: 'var(--color-text)'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-add-keyword"
                  style={{ flex: 1.5, height: '38px', justifyContent: 'center' }}
                >
                  Create Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Book Settings Modal */}
      {isSettingsOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.6)',
          zIndex: 99,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 'var(--space-4)',
          backdropFilter: 'blur(6px)'
        }}>
          <div className="glass-effect" style={{
            width: '100%',
            maxWidth: isReviewing ? '900px' : '540px',
            borderRadius: 'var(--radius-xl)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-lg)',
            transition: 'max-width 200ms ease-in-out'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 'var(--space-4) var(--space-5)',
              background: 'var(--color-surface-2)',
              borderBottom: '1px solid var(--color-divider)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-primary)' }}>
                <BookOpen size={18} />
                <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                  {isReviewing ? (settingsTab === 'manage' ? 'Manage Book Chapters' : 'Review & Edit Parsed Index') : 'Book Workspace Settings'}
                </span>
              </div>
              <button className="btn-concept-action" onClick={() => { setIsSettingsOpen(false); setUploadError(''); setParsedChapters(null); setIsReviewing(false); }} disabled={uploadLoading}>
                <X size={18} />
              </button>
            </div>

            {isReviewing ? (
              /* ================= Review & Edit Table View ================= */
              <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', overflow: 'hidden' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                    Review the parsed chapters list. Double-click or edit any cell. You can also add or delete chapters before saving.
                  </p>
                  <button 
                    onClick={addParsedChapterRow}
                    className="btn-add-keyword" 
                    style={{ padding: '6px 12px', height: 'auto', fontSize: '11px', gap: '4px' }}
                  >
                    + Add Chapter
                  </button>
                </div>

                {uploadError && (
                  <div style={{
                    display: 'flex', gap: '6px', alignItems: 'center',
                    background: 'var(--color-warning-highlight)', color: 'var(--color-warning)',
                    padding: 'var(--space-3)', borderRadius: 'var(--radius-md)',
                    fontSize: '11px', fontWeight: 600
                  }}>
                    <AlertTriangle size={14} />
                    <span>{uploadError}</span>
                  </div>
                )}

                <div style={{ 
                  overflowX: 'auto', 
                  maxHeight: '320px', 
                  border: '1px solid var(--color-border)', 
                  borderRadius: 'var(--radius-md)', 
                  background: 'var(--color-surface-offset)' 
                }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', minWidth: '700px' }}>
                    <thead>
                      <tr style={{ background: 'var(--color-surface-2)', borderBottom: '1px solid var(--color-divider)', textAlign: 'left' }}>
                        <th style={{ padding: 'var(--space-2) var(--space-3)', width: '50px', textAlign: 'center' }}>No.</th>
                        <th style={{ padding: 'var(--space-2) var(--space-3)', width: '180px' }}>Title</th>
                        <th style={{ padding: 'var(--space-2) var(--space-3)', width: '80px', textAlign: 'center' }}>Pages</th>
                        <th style={{ padding: 'var(--space-2) var(--space-3)', width: '100px' }}>Color</th>
                        <th style={{ padding: 'var(--space-2) var(--space-3)' }}>Description & topics</th>
                        <th style={{ padding: 'var(--space-2) var(--space-3)', width: '50px', textAlign: 'center' }}>Delete</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedChapters && parsedChapters.map((ch, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--color-divider)', background: idx % 2 === 0 ? 'transparent' : 'var(--color-surface-offset)' }}>
                          <td style={{ padding: 'var(--space-2)', textAlign: 'center' }}>
                            <input 
                              type="number" 
                              value={ch.num || ''} 
                              onChange={(e) => updateParsedChapterField(idx, 'num', e.target.value)}
                              style={{ width: '100%', padding: '4px', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', textAlign: 'center', color: 'var(--color-text)' }}
                            />
                          </td>
                          <td style={{ padding: 'var(--space-2)' }}>
                            <input 
                              type="text" 
                              value={ch.title || ''} 
                              onChange={(e) => updateParsedChapterField(idx, 'title', e.target.value)}
                              style={{ width: '100%', padding: '4px', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text)' }}
                            />
                          </td>
                          <td style={{ padding: 'var(--space-2)', textAlign: 'center' }}>
                            <input 
                              type="text" 
                              value={ch.pages || ''} 
                              placeholder="e.g. 1-35"
                              onChange={(e) => updateParsedChapterField(idx, 'pages', e.target.value)}
                              style={{ width: '100%', padding: '4px', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', textAlign: 'center', color: 'var(--color-text)' }}
                            />
                          </td>
                          <td style={{ padding: 'var(--space-2)' }}>
                            <select 
                              value={ch.color || 'primary'} 
                              onChange={(e) => updateParsedChapterField(idx, 'color', e.target.value)}
                              style={{ width: '100%', padding: '4px', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text)' }}
                            >
                              <option value="primary">Teal</option>
                              <option value="blue">Blue</option>
                              <option value="purple">Purple</option>
                              <option value="gold">Gold</option>
                              <option value="orange">Orange</option>
                            </select>
                          </td>
                          <td style={{ padding: 'var(--space-2)' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <input 
                                type="text" 
                                placeholder="Brief description..."
                                value={ch.desc || ''} 
                                onChange={(e) => updateParsedChapterField(idx, 'desc', e.target.value)}
                                style={{ width: '100%', padding: '4px', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: 'var(--color-text)' }}
                              />
                              <input 
                                type="text" 
                                placeholder="Topics (comma separated)..."
                                value={Array.isArray(ch.topics) ? ch.topics.join(', ') : ch.topics || ''} 
                                onChange={(e) => updateParsedChapterField(idx, 'topics', e.target.value)}
                                style={{ width: '100%', padding: '4px', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '10px', color: 'var(--color-text-muted)' }}
                              />
                            </div>
                          </td>
                          <td style={{ padding: 'var(--space-2)', textAlign: 'center' }}>
                            <button 
                              onClick={() => removeParsedChapterRow(idx)}
                              style={{ color: 'var(--color-error)', cursor: 'pointer', background: 'none', border: 'none' }}
                              title="Delete row"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Review Actions */}
                <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
                  <button
                    onClick={() => {
                      if (settingsTab === 'manage') {
                        setIsReviewing(false);
                        setParsedChapters(null);
                        setSettingsTab('upload');
                      } else {
                        handleCancelReview();
                      }
                    }}
                    disabled={uploadLoading}
                    style={{
                      flex: 1,
                      height: '38px',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      color: 'var(--color-text)'
                    }}
                  >
                    {settingsTab === 'manage' ? 'Cancel' : 'Back to Upload'}
                  </button>
                  <button
                    onClick={handleSaveParsedChapters}
                    disabled={uploadLoading || !parsedChapters || parsedChapters.length === 0}
                    className="btn-add-keyword"
                    style={{ flex: 2, height: '38px', justifyContent: 'center', gap: '6px' }}
                  >
                    {uploadLoading ? 'Saving changes...' : 'Confirm & Save Chapters'}
                  </button>
                </div>
              </div>
            ) : (
              /* ================= Upload & Pasting Config View ================= */
              <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
                  Need to study a different textbook? Scan your book's **Table of Contents or Index**. 
                  You can upload multiple page screenshots (which we compress to save credits) or paste plain text.
                </p>

                {/* Tab selectors */}
                <div style={{ display: 'flex', borderBottom: '1px solid var(--color-divider)', marginBottom: 'var(--space-1)' }}>
                  <button
                    onClick={() => { setSettingsTab('upload'); setUploadError(''); }}
                    style={{
                      flex: 1,
                      padding: '10px 0',
                      fontWeight: 700,
                      fontSize: 'var(--text-xs)',
                      borderBottom: settingsTab === 'upload' ? '2px solid var(--color-primary)' : 'none',
                      color: settingsTab === 'upload' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                      background: 'transparent'
                    }}
                  >
                    Upload Screenshots
                  </button>
                  <button
                    onClick={() => { setSettingsTab('text'); setUploadError(''); }}
                    style={{
                      flex: 1,
                      padding: '10px 0',
                      fontWeight: 700,
                      fontSize: 'var(--text-xs)',
                      borderBottom: settingsTab === 'text' ? '2px solid var(--color-primary)' : 'none',
                      color: settingsTab === 'text' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                      background: 'transparent'
                    }}
                  >
                    Paste Raw Text
                  </button>
                  <button
                    onClick={() => {
                      setSettingsTab('manage');
                      setUploadError('');
                      setParsedChapters(chapters);
                      setIsReviewing(true);
                    }}
                    style={{
                      flex: 1,
                      padding: '10px 0',
                      fontWeight: 700,
                      fontSize: 'var(--text-xs)',
                      borderBottom: settingsTab === 'manage' ? '2px solid var(--color-primary)' : 'none',
                      color: settingsTab === 'manage' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                      background: 'transparent'
                    }}
                  >
                    Manage Chapters
                  </button>
                </div>

                {uploadError && (
                  <div style={{
                    display: 'flex', gap: '6px', alignItems: 'center',
                    background: 'var(--color-warning-highlight)', color: 'var(--color-warning)',
                    padding: 'var(--space-3)', borderRadius: 'var(--radius-md)',
                    fontSize: '11px', fontWeight: 600
                  }}>
                    <AlertTriangle size={14} />
                    <span>{uploadError}</span>
                  </div>
                )}

                {settingsTab === 'upload' ? (
                  /* Image Mode Uploader */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    <div style={{
                      border: '2px dashed var(--color-border)',
                      borderRadius: 'var(--radius-lg)',
                      padding: 'var(--space-5)',
                      textAlign: 'center',
                      background: 'rgba(0,0,0,0.1)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                      <Upload size={24} style={{ color: 'var(--color-text-faint)' }} />
                      <input 
                        type="file" 
                        accept="image/*" 
                        id="bookIndexFile" 
                        multiple
                        onChange={handleIndexFiles}
                        style={{ display: 'none' }} 
                      />
                      <label 
                        htmlFor="bookIndexFile"
                        style={{
                          padding: '8px 16px',
                          background: 'var(--color-surface-offset)',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: 'var(--text-xs)',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: '1px solid var(--color-border)',
                          color: 'var(--color-text)'
                        }}
                      >
                        Choose Screenshot Image(s)
                      </label>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-faint)' }}>
                        You can select multiple images if the index covers multiple pages.
                      </span>
                    </div>

                    {/* Image thumbnails preview */}
                    {indexImages.length > 0 && (
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(70px, 1fr))',
                        gap: '8px',
                        maxHeight: '120px',
                        overflowY: 'auto',
                        padding: 'var(--space-2)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--color-surface-offset)'
                      }}>
                        {indexImages.map((img, idx) => (
                          <div key={idx} style={{ position: 'relative', width: '70px', height: '70px', borderRadius: 'var(--radius-sm)', overflow: 'hidden', border: '1px solid var(--color-border)' }}>
                            <img src={img} alt={`Page ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            <button
                              onClick={() => removeIndexImage(idx)}
                              style={{
                                position: 'absolute',
                                top: '2px',
                                right: '2px',
                                background: 'rgba(0,0,0,0.6)',
                                color: 'white',
                                borderRadius: '50%',
                                width: '18px',
                                height: '18px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '10px',
                                border: 'none',
                                cursor: 'pointer'
                              }}
                              title="Remove image"
                            >
                              <X size={10} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Text Mode Input */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    <textarea
                      placeholder="Paste raw table of contents or index text here..."
                      value={indexText}
                      onChange={(e) => setIndexText(e.target.value)}
                      style={{
                        width: '100%',
                        height: '150px',
                        background: 'rgba(0,0,0,0.15)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        padding: 'var(--space-3)',
                        color: 'var(--color-text)',
                        fontSize: 'var(--text-xs)',
                        resize: 'vertical',
                        fontFamily: 'monospace',
                        outline: 'none'
                      }}
                    />
                  </div>
                )}

                {/* Actions */}
                <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
                  <button
                    onClick={handleIndexUploadSubmit}
                    disabled={uploadLoading || (settingsTab === 'upload' && indexImages.length === 0) || (settingsTab === 'text' && !indexText.trim())}
                    className="btn-add-keyword"
                    style={{ flex: 1, height: '38px', justifyContent: 'center', gap: '6px' }}
                  >
                    {uploadLoading ? 'Scanning & Parsing...' : 'Scan Index with Gemini'}
                  </button>
                  
                  <button
                    onClick={handleResetIndex}
                    disabled={uploadLoading}
                    style={{
                      padding: '0 var(--space-4)',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      color: 'var(--color-text)'
                    }}
                  >
                    Reset defaults
                  </button>
                </div>

                {/* Danger Zone */}
                <div style={{ 
                  borderTop: '1px solid var(--color-divider)', 
                  paddingTop: 'var(--space-4)', 
                  marginTop: 'var(--space-2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}>
                  <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--color-error)', letterSpacing: '0.05em' }}>DANGER ZONE</span>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Delete this entire book workspace and all related notes forever.</span>
                    <button
                      onClick={handleDeleteBook}
                      disabled={uploadLoading}
                      className="btn-concept-action delete"
                      style={{ 
                        padding: '6px 12px', 
                        fontSize: '11px', 
                        fontWeight: 700,
                        border: '1px solid var(--color-error)',
                        borderRadius: 'var(--radius-md)',
                        background: 'rgba(239, 68, 68, 0.1)',
                        color: 'var(--color-error)'
                      }}
                    >
                      Delete Book
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI Explanation Modal */}
      {aiModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.6)',
          zIndex: 99,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 'var(--space-4)',
          backdropFilter: 'blur(6px)'
        }}>
          <div className="glass-effect" style={{
            width: '100%',
            maxWidth: '700px',
            borderRadius: 'var(--radius-xl)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: '85vh',
            boxShadow: 'var(--shadow-lg)'
          }}>
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 'var(--space-4) var(--space-5)',
              background: 'var(--color-surface-2)',
              borderBottom: '1px solid var(--color-divider)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-primary)' }}>
                <Sparkles size={18} />
                <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>AI Professor Explainer</span>
              </div>
              
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <select
                  value={aiExplainMode}
                  onChange={(e) => {
                    const newMode = e.target.value;
                    setAiExplainMode(newMode);
                    triggerAIExplain(aiExplainText, activeExplainConceptId, newMode);
                  }}
                  style={{
                    fontSize: '11px',
                    padding: '4px 8px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--color-surface-offset)',
                    border: '1px solid var(--color-border)',
                    outline: 'none',
                    fontWeight: 700
                  }}
                >
                  <option value="simple">Simple Analogies</option>
                  <option value="rigorous">Mathematical Proof</option>
                </select>

                <button className="btn-concept-action" onClick={() => setAiModalOpen(false)}>
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 'var(--space-5)', overflowY: 'auto', flex: 1 }}>
              {aiLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '200px', gap: 'var(--space-3)' }}>
                  <div style={{
                    width: '32px',
                    height: '32px',
                    border: '4px solid var(--color-primary-highlight)',
                    borderTop: '4px solid var(--color-primary)',
                    borderRadius: '50%',
                    animation: 'spin 1s linear infinite'
                  }}></div>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', fontWeight: 600 }}>Analyzing equations and formatting explanation...</span>
                </div>
              ) : (
                <div style={{ lineHeight: 1.8 }}>
                  <MathMarkdown text={aiExplainResult} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Textbook Ingestion Modal */}
      {isIngestModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.6)',
          zIndex: 100,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 'var(--space-4)',
          backdropFilter: 'blur(6px)'
        }}>
          <div className="glass-effect" style={{
            width: '100%',
            maxWidth: '600px',
            borderRadius: 'var(--radius-xl)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 'var(--space-4) var(--space-5)',
              background: 'var(--color-surface-2)',
              borderBottom: '1px solid var(--color-divider)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-primary)' }}>
                <Upload size={18} />
                <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>Auto-Ingest Textbook Chapter Text</span>
              </div>
              <button className="btn-concept-action" onClick={() => { setIsIngestModalOpen(false); setIngestText(''); setIngestError(''); }} disabled={ingestLoading}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                Paste the raw text of Chapter {activeChapterNum} below. Our self-correcting ingestion graph will parse formulas, create concept flashcards, index problem sets, and synchronize your SQLite databases.
              </p>

              {ingestError && (
                <div style={{
                  display: 'flex', gap: '6px', alignItems: 'center',
                  background: 'var(--color-warning-highlight)', color: 'var(--color-warning)',
                  padding: 'var(--space-3)', borderRadius: 'var(--radius-md)',
                  fontSize: '11px', fontWeight: 600
                }}>
                  <AlertTriangle size={14} />
                  <span>{ingestError}</span>
                </div>
              )}

              <textarea
                placeholder="Paste chapter text, theorem statements, problems, and textbook sections here..."
                value={ingestText}
                onChange={(e) => setIngestText(e.target.value)}
                style={{
                  width: '100%',
                  height: '220px',
                  background: 'rgba(0,0,0,0.15)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-3)',
                  color: 'var(--color-text)',
                  fontSize: 'var(--text-xs)',
                  resize: 'vertical',
                  outline: 'none',
                  lineHeight: 1.5
                }}
                disabled={ingestLoading}
              />

              {ingestLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', width: '100%', marginTop: 'var(--space-2)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                    <span>{ingestMessage || 'Processing...'}</span>
                    <span style={{ fontWeight: 700 }}>{ingestProgress}%</span>
                  </div>
                  <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${ingestProgress}%`, height: '100%', background: 'var(--color-primary)', transition: 'width 0.4s cubic-bezier(0.16, 1, 0.3, 1)' }} />
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-1)', width: '100%' }}>
                  <button
                    onClick={() => { setIsIngestModalOpen(false); setIngestText(''); setIngestError(''); }}
                    style={{
                      flex: 1,
                      height: '38px',
                      background: 'var(--color-surface-offset)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      color: 'var(--color-text)'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleIngestChapterText}
                    disabled={!ingestText.trim()}
                    className="btn-add-keyword"
                    style={{ flex: 2, height: '38px', justifyContent: 'center', gap: '6px' }}
                  >
                    Start Ingestion
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Overwrite Confirmation Modal */}
      {isConfirmOverwriteOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.7)',
          zIndex: 101,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 'var(--space-4)',
          backdropFilter: 'blur(8px)'
        }}>
          <div className="glass-effect" style={{
            width: '100%',
            maxWidth: '420px',
            borderRadius: 'var(--radius-xl)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: 'var(--space-4) var(--space-5)',
              background: 'var(--color-warning-highlight)',
              color: 'var(--color-warning)',
              borderBottom: '1px solid rgba(245, 158, 11, 0.2)'
            }}>
              <AlertTriangle size={24} />
              <span style={{ fontWeight: 800, fontSize: 'var(--text-sm)' }}>Confirm Overwrite Notes</span>
            </div>

            <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text)', lineHeight: 1.6 }}>
                You already have notes, formulas, or flashcards entered for **Chapter {activeChapterNum}**. Auto-ingesting will **overwrite** the Formulas, Concepts, and Problem Notes editor fields for this chapter.
              </p>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                Are you sure you want to proceed? This action cannot be undone.
              </p>

              <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
                <button
                  onClick={() => setIsConfirmOverwriteOpen(false)}
                  style={{
                    flex: 1,
                    height: '38px',
                    background: 'var(--color-surface-offset)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--text-xs)',
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: 'var(--color-text)'
                  }}
                >
                  No, Keep My Notes
                </button>
                <button
                  onClick={() => handleIngestChapterText()}
                  style={{
                    flex: 1.2,
                    height: '38px',
                    background: 'var(--color-warning)',
                    color: 'white',
                    border: 'none',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--text-xs)',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Yes, Overwrite & Ingest
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Workspace Switcher Dock */}
      <div className="workspace-dock">
        {books.map(b => {
          const initials = b.title 
            ? b.title.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
            : '??';
          return (
            <div 
              key={b.id} 
              className={`workspace-item ${activeBookId === b.id ? 'active' : ''}`}
              onClick={() => {
                setActiveBookId(b.id);
                setActiveChapterNum(null);
              }}
            >
              {initials}
              <span className="tooltip">{b.title}</span>
            </div>
          );
        })}
        <button 
          className="workspace-add" 
          onClick={() => setIsNewBookModalOpen(true)}
        >
          <Plus size={20} />
          <span className="tooltip">Add New Book Workspace</span>
        </button>
      </div>

      {/* Sidebar */}
      <aside className={`sidebar glass-effect ${isSidebarCollapsed ? 'collapsed' : ''} ${isMobileSidebarOpen ? 'mobile-open' : ''}`} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div className="sidebar-header" style={{ padding: '16px', borderBottom: '1px solid var(--color-divider)' }}>
          <div className="logo-wrap" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', width: '32px', height: '32px', borderRadius: '6px', backgroundColor: 'var(--color-primary)', alignItems: 'center', justifyContent: 'center', fontWeight: 800, color: 'var(--color-text-inverse)' }}>N</div>
            <div className="logo-text" style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <h1 style={{ fontSize: '13px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                {activeBookObj?.title || 'Study Workspace'}
                {!isSidebarCollapsed && (() => {
                  const allConcepts = getAllConceptsList();
                  const progress = allConcepts.length > 0
                    ? Math.round((allConcepts.reduce((acc, c) => acc + (c.mastery || 0), 0) / allConcepts.length) * 100)
                    : 0;
                  return (
                    <span style={{ fontSize: '9px', background: 'rgba(34, 197, 94, 0.15)', color: '#22C55E', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>
                      {progress}%
                    </span>
                  );
                })()}
              </h1>
              <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {workspaceLoading ? 'Syncing...' : (activeBookObj?.author || 'Study Notes')}
              </span>
            </div>
          </div>
          <button className="btn-icon" onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}>
            {isSidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        {/* Sidebar Menu Items (Aivora Style) */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {(() => {
            const activeTab = splits[activeSplitIndex]?.[activeTabIndices[activeSplitIndex]];
            const activeTypeToLabel = {
              'dashboard': 'Dashboard',
              'ai-command': 'AI Command',
              'study': 'Spaced Study',
              'books-library': 'Projects',
              'concepts-list': 'Tasks',
              'kanban': 'Kanban',
              'timeline': 'Timeline',
              'graph': 'Workflow Builder',
              'analytics': 'Analytics',
              'coaching-reports': 'Reports',
              'chapters': 'Chapters',
              'tutor-curriculum': 'Curriculum Builder',
              'student-homework': 'Assigned Homework',
              'support': 'Help & Support'
            };
            const activeMenuLabel = activeTab ? activeTypeToLabel[activeTab.type] : '';

            return [
              { label: 'Dashboard', icon: Layout, action: () => handleOpenTab({ id: 'dashboard', title: 'Dashboard', type: 'dashboard' }) },
              { label: 'AI Command', icon: Sparkles, action: () => handleOpenTab({ id: 'ai-command', title: 'AI Command Center', type: 'ai-command' }) },
              { label: 'Spaced Study', icon: Brain, action: () => handleOpenTab({ id: 'study', title: 'Study Active Recall', type: 'study' }) },
              { label: 'Projects', icon: BookOpen, action: () => handleOpenTab({ id: 'books', title: 'Books Library', type: 'books-library' }) },
              { label: 'Curriculum Builder', icon: Palette, action: () => handleOpenTab({ id: 'tutor-curriculum', title: 'Curriculum Builder', type: 'tutor-curriculum' }) },
              { label: 'Assigned Homework', icon: ClipboardList, action: () => handleOpenTab({ id: 'homework', title: 'Assigned Homework', type: 'student-homework' }) },
              { label: 'Tasks', icon: ClipboardList, action: () => handleOpenTab({ id: 'concepts', title: 'Concepts List', type: 'concepts-list' }) },
              { label: 'Kanban', icon: RotateCcw, action: () => handleOpenTab({ id: 'kanban', title: 'Kanban Board', type: 'kanban' }) },
              { label: 'Timeline', icon: Calendar, action: () => handleOpenTab({ id: 'timeline', title: 'Timeline', type: 'timeline' }) },
              { label: 'Workflow Builder', icon: Palette, action: () => handleOpenTab({ id: 'graph', title: 'Graph View', type: 'graph' }) },
              { label: 'Analytics', icon: FileText, action: () => handleOpenTab({ id: 'analytics', title: 'Analytics', type: 'analytics' }) },
              { label: 'Reports', icon: Info, action: () => handleOpenTab({ id: 'coaching-reports', title: 'Coaching Insights', type: 'coaching-reports' }) },
              { label: 'Chapters', icon: Book, action: () => handleOpenTab({ id: 'chapters', title: 'Chapters', type: 'chapters' }) },
              { label: 'Help & Support', icon: HelpCircle, action: () => handleOpenTab({ id: 'support', title: 'Help & Support', type: 'support' }) }
            ].map((item, idx) => {
              const isItemActive = activeMenuLabel === item.label;
              return (
                <button
                  key={idx}
                  onClick={item.action}
                  className="glass-btn"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 12px',
                    width: '100%',
                    background: isItemActive ? 'rgba(124, 58, 237, 0.08)' : 'transparent',
                    border: 'none',
                    borderLeft: isItemActive ? '2px solid var(--color-primary)' : '2px solid transparent',
                    color: isItemActive ? 'var(--color-text)' : 'var(--color-text-muted)',
                    boxShadow: isItemActive ? 'inset 0 0 8px rgba(124, 58, 237, 0.15)' : 'none',
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: '11px',
                    fontWeight: 600,
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (!isItemActive) {
                      e.currentTarget.style.color = 'var(--color-text)';
                      e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isItemActive) {
                      e.currentTarget.style.color = 'var(--color-text-muted)';
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                >
                  <item.icon size={13} style={{ flexShrink: 0, color: isItemActive ? 'var(--color-primary)' : 'inherit' }} />
                  {!isSidebarCollapsed && <span>{item.label}</span>}
                </button>
              );
            });
          })()}

          {/* Chapters Explorer section */}
          {!isSidebarCollapsed && (
            <>
              <div className="explorer-section-label" style={{ padding: '16px 8px 8px 8px', fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-faint)' }}>
                Chapters Explorer
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {filteredChapters.map(ch => {
                  const progress = getChapterProgress(ch.num);
                  const isChActive = activeChapterNum === ch.num;
                  const chConcepts = notesStore[ch.num]?.concepts || [];

                  return (
                    <div key={ch.num}>
                      <div 
                        className={`chapter-item ${isChActive ? 'active' : ''}`}
                        onClick={() => {
                          handleOpenChapterTab(ch.num, ch.title);
                          setIsMobileSidebarOpen(false);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 12px',
                          borderRadius: 'var(--radius-sm)',
                          cursor: 'pointer',
                          background: isChActive ? 'rgba(139, 92, 246, 0.05)' : 'transparent',
                          color: isChActive ? 'var(--color-primary)' : 'var(--color-text-muted)',
                          fontSize: '11px'
                        }}
                      >
                        <span style={{ fontSize: '10px', fontStyle: 'italic', opacity: 0.6 }}>{String(ch.num).padStart(2, '0')}</span>
                        <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{ch.title}</span>
                        {progress > 0 && (
                           <span style={{ fontSize: '9px', background: 'rgba(34, 197, 94, 0.15)', color: '#22C55E', padding: '1px 4px', borderRadius: '3px', fontWeight: 700 }}>
                             {Math.round(progress)}%
                           </span>
                        )}
                      </div>
                      
                      {isChActive && (
                        <div style={{ paddingLeft: '20px', borderLeft: '1px solid var(--color-divider)', margin: '4px 0 4px 14px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          {chConcepts.filter(c => !c.parentId).map(concept => (
                            <div
                              key={concept.id}
                              style={{
                                padding: '4px 8px',
                                fontSize: '10px',
                                color: 'var(--color-text-muted)',
                                cursor: 'pointer',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                borderRadius: 'var(--radius-sm)'
                              }}
                              onClick={() => handleOpenConceptTab(concept)}
                              onMouseEnter={(e) => e.currentTarget.style.color = 'var(--color-text)'}
                              onMouseLeave={(e) => e.currentTarget.style.color = 'var(--color-text-muted)'}
                            >
                              {concept.title || 'Untitled Concept'}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Sidebar Footer / Ask AI Coach (Aivora Style) */}
        {!isSidebarCollapsed && (
          <div className="sidebar-footer" style={{ padding: '16px', borderTop: '1px solid var(--color-divider)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="glass-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-primary)' }}>
                <Sparkles size={12} />
                <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ask Noesis AI</span>
              </div>
              <p style={{ fontSize: '9px', color: 'var(--color-text-muted)', lineHeight: 1.4, margin: 0 }}>Get instant explanations or formulate concept cards.</p>
              <button
                onClick={() => handleOpenTab({ id: 'qa', title: 'AI Tutor Q&A', type: 'qa' })}
                style={{
                  width: '100%',
                  padding: '6px 0',
                  background: 'var(--color-primary)',
                  border: 'none',
                  color: 'white',
                  fontWeight: 700,
                  fontSize: '10px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(124, 58, 237, 0.2)'
                }}
              >
                Ask AI Coach
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Area */}
      <div className="main-area">
        <header className="topbar glass-effect">
          {isMobile && (
            <button className="btn-icon" onClick={() => setIsMobileSidebarOpen(true)}>
              <Menu size={16} />
            </button>
          )}
          {isSidebarCollapsed && !isMobile && (
            <button className="btn-icon" onClick={() => setIsSidebarCollapsed(false)} style={{ marginRight: '12px' }}>
              <PanelLeftOpen size={16} />
            </button>
          )}

          <div className="topbar-left">
            <h2>{activeBookObj ? activeBookObj.title : 'Ross Notes'}</h2>
          </div>
          
          <div className="topbar-actions">
            {/* Configure Workspace Button */}
            {activeBookObj && (
              <button 
                className="btn-icon" 
                onClick={() => setIsSettingsOpen(true)}
                title="Configure Workspace Chapters"
                style={{ color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginRight: '8px' }}
              >
                <Settings size={15} />
              </button>
            )}

            {/* Cmd Palette hint */}
            {!isMobile && (
              <span className="topbar-hint">
                <kbd>Ctrl+P</kbd>
              </span>
            )}

            {currentUser && (
              <>
                <div className="student-profile-badge">
                  <span className="student-name">{currentUser.name || currentUser.email}</span>
                  <span className="student-tag">
                    {currentUser.learningStyleTag || 'Concept Explorer'}
                  </span>
                  <button className="btn-logout" onClick={handleLogout} title="Log Out">
                    <X size={12} />
                  </button>
                </div>
                <div className="topbar-sep" />
              </>
            )}

            <button className="btn-icon" title={saveStatus === 'saved' ? 'All synced' : saveStatus === 'saving' ? 'Saving...' : 'Save error'}>
              <CloudCheck size={16} style={{color: saveStatus === 'saved' ? 'var(--color-success)' : saveStatus === 'saving' ? 'var(--color-warning)' : 'var(--color-error)'}} />
            </button>
            <button className="btn-icon" onClick={handleExport} title="Export notes">
              <Download size={16} />
            </button>
            <button className="btn-icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Toggle theme">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        {/* Obsidian Workspace (Splits and Tabs) */}
        <div className="obsidian-workspace" style={{ position: 'relative' }}>
          {conceptLoading && (
            <div style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(19, 19, 26, 0.4)',
              backdropFilter: 'blur(3px)',
              zIndex: 999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              animation: 'fade-in 0.15s ease-out'
            }}>
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
                background: 'var(--color-surface)',
                padding: '16px 24px',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-md)',
                border: '1px solid var(--color-border)'
              }}>
                <div style={{
                  width: '20px',
                  height: '20px',
                  border: '2.5px solid var(--color-primary-highlight)',
                  borderTop: '2.5px solid var(--color-primary)',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite'
                }}></div>
                <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--color-text-muted)' }}>Loading concept details...</span>
              </div>
            </div>
          )}

          <TabManager
            splits={splits}
            setSplits={setSplits}
            activeTabIndices={activeTabIndices}
            setActiveTabIndices={setActiveTabIndices}
            activeSplitIndex={activeSplitIndex}
            setActiveSplitIndex={setActiveSplitIndex}
            onAddTab={(splitIdx) => {
              setIsCommandPaletteOpen(true);
            }}
            renderTabContent={renderTabContent}
          />

          {/* Right Sidebar - Backlink Panel for active concept tab */}
          {(() => {
            const activeTab = splits[activeSplitIndex]?.[activeTabIndices[activeSplitIndex]];
            if (activeTab && activeTab.type === 'concept') {
              const activeConcept = getAllConceptsList().find(c => c.id === activeTab.id);
              return (
                <BacklinkPanel
                  activeConcept={activeConcept}
                  bookGraph={bookGraph}
                  onSelectConcept={(concept) => handleOpenConceptTab(concept)}
                />
              );
            }
            return null;
          })()}
        </div>

      {/* Global Command Palette Keyboard Overlay */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        concepts={getAllConceptsList()}
        onSelectConcept={(concept) => handleOpenConceptTab(concept)}
        onExecuteAction={(action) => {
          if (action === 'open-graph') {
            handleOpenTab({ id: 'graph', title: 'Graph View', type: 'graph' });
          } else if (action === 'open-study') {
            handleOpenTab({ id: 'study', title: 'Study Active Recall', type: 'study' });
          } else if (action === 'open-qa') {
            handleOpenTab({ id: 'qa', title: 'AI Tutor Q&A', type: 'qa' });
          } else if (action === 'split-vertical') {
            if (splits.length === 1 && splits[0].length > 0) {
              const activeTab = splits[0][activeTabIndices[0]];
              setSplits([...splits, [{ ...activeTab }]]);
              setActiveTabIndices([...activeTabIndices, 0]);
              setActiveSplitIndex(1);
            }
          } else if (action === 'merge-splits') {
            if (splits.length > 1) {
              const allTabs = splits.reduce((acc, col) => [...acc, ...col], []);
              const uniqueTabs = [];
              const seenIds = new Set();
              allTabs.forEach(t => {
                if (!seenIds.has(t.id)) {
                  seenIds.add(t.id);
                  uniqueTabs.push(t);
                }
              });
              setSplits([uniqueTabs]);
              setActiveTabIndices([0]);
              setActiveSplitIndex(0);
            }
          } else if (action === 'create-concept') {
            const newConcept = addConcept(null, activeChapterNum || 1);
            if (newConcept) handleOpenConceptTab(newConcept);
          }
        }}
      />

        {/* Status Bar */}
        <footer className="statusbar">
          <div className="status-item">
            <div className={`status-dot ${saveStatus === 'saved' ? 'saved' : 'unsaved'}`}></div>
            <span>
              {saveStatus === 'saved' ? 'All notes synced to backend' : saveStatus === 'saving' ? 'Saving changes...' : 'Error saving to backend'}
            </span>
          </div>
          <div className="status-spacer"></div>
          {activeChapterNum !== null && (
            <div className="status-item">
              <Type size={12} />
              <span>{calculateWords()} words</span>
            </div>
          )}
          <div className="status-item">
            <Calendar size={12} />
            <span>{new Date().toLocaleDateString("en-IN", {day: "2-digit", month: "short", year: "numeric"})}</span>
          </div>
        </footer>
      </div>
      
      {/* Floating Slash Command Menu */}
      {slashMenu.isOpen && (
        <SlashCommandMenu 
          targetRef={slashMenu.targetRef}
          coords={slashMenu.coords}
          onSelect={handleAppSlashSelect}
          onClose={() => setSlashMenu({ isOpen: false, coords: null, field: null, targetRef: null })}
        />
      )}
    </div>
  );
}

// Child Component for nested sub-concepts
function SubConceptItem({ concept, index, parentIndex, onDelete, onChangeField, onAddKeyword, onRemoveKeyword, onAIExplain }) {
  const [sketchOpen, setSketchOpen] = useState(false);
  const [canvasExpanded, setCanvasExpanded] = useState(false);
  const [keywordInput, setKeywordInput] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const textareaRef = useRef(null);
  const [slashMenu, setSlashMenu] = useState({ isOpen: false, coords: null });
  const [subExpanded, setSubExpanded] = useState(false);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [concept.info, isPreview, subExpanded]);

  // Lock body scroll when sketch panel open
  useEffect(() => {
    if (sketchOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [sketchOpen]);

  // Escape key closes panel
  useEffect(() => {
    if (!sketchOpen) return;
    const handler = (e) => { if (e.key === 'Escape') setSketchOpen(false); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [sketchOpen]);

  const handleAddKeyword = () => {
    if (keywordInput.trim()) {
      onAddKeyword(keywordInput);
      setKeywordInput('');
    }
  };

  const handleInfoChange = (e) => {
    const val = e.target.value;
    onChangeField('info', val);
    const caret = e.target.selectionStart;
    if (val[caret - 1] === '/') {
      const rect = e.target.getBoundingClientRect();
      setSlashMenu({
        isOpen: true,
        coords: {
          top: rect.top + window.scrollY + 35,
          left: Math.min(rect.left + window.scrollX + 15, window.innerWidth - 260)
        }
      });
    }
  };

  const handleSlashSelect = (newVal, newCursor) => {
    onChangeField('info', newVal);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursor, newCursor);
      }
    }, 50);
  };

  const hasDrawing = !!concept.drawing;

  const notesEditor = (inPanel = false) => (
    <>
      {isPreview ? (
        <div style={{ padding: 'var(--space-2) 0', borderBottom: '1px solid var(--color-divider)', marginBottom: 'var(--space-2)' }}>
          <h4 style={{ fontSize: inPanel ? '1.5rem' : '1.25rem', fontWeight: 600, color: 'var(--color-text)', borderBottom: '1px solid var(--color-divider)', paddingBottom: '4px', marginBottom: '6px' }}>
            {concept.title || 'Untitled Sub-Concept'}
          </h4>
          <MathMarkdown text={concept.info} />
        </div>
      ) : (
        <>
          <input 
            type="text" 
            className="concept-title-input sub"
            placeholder="Sub-concept title..."
            value={concept.title}
            onChange={(e) => onChangeField('title', e.target.value)}
          />
          <textarea 
            ref={inPanel ? null : textareaRef}
            className="concept-info-input sub"
            placeholder="Write nested details or notes..."
            value={concept.info}
            onChange={handleInfoChange}
            style={inPanel ? { minHeight: '120px', fontSize: 'var(--text-sm)', lineHeight: '1.7' } : {}}
          />
        </>
      )}

      <div className="keywords-section">
        <div className="keywords-input-row" onClick={(e) => e.stopPropagation()}>
          <input 
            type="text" 
            className="keyword-input"
            placeholder="Add keyword..."
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); handleAddKeyword(); }
            }}
          />
          <button className="btn-add-keyword" onClick={handleAddKeyword} style={{ height: '32px' }}>
            <Plus size={10} /> Add
          </button>
        </div>
        <div className="keywords-chips">
          {(concept.keywords || []).map((kw, i) => (
            <span key={kw + i} className="keyword-chip" style={{ fontSize: '10px', padding: '2px 8px' }}>
              {kw}
              <button className="chip-remove" onClick={() => onRemoveKeyword(i)}>✕</button>
            </span>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <>
      <div id={concept.id} className={`concept-item sub-concept-item ${subExpanded ? 'expanded' : ''}`}>
        <div className="concept-item-header" onClick={() => setSubExpanded(!subExpanded)}>
          <div className="concept-header-drag-icon">
            <Menu size={12} />
          </div>
          <span className="concept-header-title" style={{ fontSize: '11px', fontWeight: 600 }}>
            {concept.title.trim() || `Sub-Concept ${parentIndex + 1}.${index + 1}`}
          </span>
          <div className="concept-header-actions" onClick={(e) => e.stopPropagation()}>
            {/* Sketch button */}
            <button
              className={`btn-sketch-open ${hasDrawing ? 'has-drawing' : ''}`}
              onClick={() => setSketchOpen(true)}
              title="Open handsketch board"
              style={{ height: '24px', fontSize: '10px', padding: '3px 8px' }}
            >
              <Palette size={10} />
              <span>Sketch</span>
              {hasDrawing && <span className="sketch-has-dot" />}
            </button>
            {(concept.title?.trim() || concept.info?.trim()) && (
              <button
                className="btn-concept-action"
                onClick={() => onAIExplain(concept.info || concept.title)}
                title="AI Explain"
                style={{ width: '24px', height: '24px' }}
              >
                <Sparkles size={10} />
              </button>
            )}
            <button
              className="btn-concept-action"
              onClick={() => setIsPreview(!isPreview)}
              title={isPreview ? 'Edit mode' : 'Preview mode'}
              style={{ width: '24px', height: '24px' }}
            >
              {isPreview ? <Edit2 size={11} /> : <Eye size={11} />}
            </button>
            <button className="btn-concept-action delete" onClick={onDelete} title="Delete Sub-Concept" style={{ width: '24px', height: '24px' }}>
              <Trash2 size={12} />
            </button>
            <button className="btn-concept-action" onClick={() => setSubExpanded(!subExpanded)} style={{ width: '24px', height: '24px' }}>
              <ChevronDown className="concept-chevron" size={14} />
            </button>
          </div>
        </div>

        {subExpanded && (
          <div className="concept-item-body sub-concept-body">
            {notesEditor(false)}
            {slashMenu.isOpen && (
              <SlashCommandMenu 
                targetRef={textareaRef}
                coords={slashMenu.coords}
                onSelect={handleSlashSelect}
                onClose={() => setSlashMenu({ isOpen: false, coords: null })}
              />
            )}
          </div>
        )}
      </div>

      {/* Immersive Sketch Panel Overlay */}
      {sketchOpen && (
        <div className="sketch-panel-overlay">
          <div className="sketch-panel-header">
            <div className="sketch-panel-header-left">
              <span className="sketch-panel-header-badge">
                <Palette size={9} /> Sub-Concept Sketch
              </span>
              <span className="sketch-panel-header-title">
                {concept.title.trim() || `Sub-Concept ${parentIndex + 1}.${index + 1}`}
              </span>
            </div>
            <div className="sketch-panel-header-actions">
              <button
                className={`btn-sketch-expand ${canvasExpanded ? 'active' : ''}`}
                onClick={() => setCanvasExpanded(!canvasExpanded)}
                title={canvasExpanded ? 'Show notes panel' : 'Expand canvas to full screen'}
              >
                {canvasExpanded
                  ? <><Minimize2 size={13} /><span>Show Notes</span></>
                  : <><Maximize2 size={13} /><span>Full Canvas</span></>}
              </button>
              <button
                className="sketch-panel-close"
                onClick={() => { setSketchOpen(false); setCanvasExpanded(false); }}
                title="Close sketch panel (Esc)"
              >
                <X size={14} />
                <span>Close</span>
              </button>
            </div>
          </div>

          <div className={`sketch-panel-body${canvasExpanded ? ' canvas-expanded' : ''}`}>
            <div className="sketch-panel-left">
              <div className="sketch-panel-section-label">
                <PencilLine size={11} /> Sub-Concept Notes
              </div>
              {notesEditor(true)}
            </div>

            <div className="sketch-panel-right">
              <div className="sketch-panel-canvas-label">
                <Palette size={11} /> Canvas
              </div>
              <SketchCard 
                savedDrawing={concept.drawing || ''}
                onDrawingChange={(dataUrl) => onChangeField('drawing', dataUrl)}
                activeChapterNum={concept.id}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// Child Component for individual Concept Accordion item
function ConceptItem({ 
  concept, index, isExpanded, onToggle, onDelete, onChangeField, onAddKeyword, onRemoveKeyword, onAIExplain,
  allConcepts, onAddSubConcept, onDeleteSubConcept, onChangeSubConceptField, onAddSubConceptKeyword, onRemoveSubConceptKeyword,
  onNavigate, hasPrev, hasNext
}) {
  const [sketchOpen, setSketchOpen] = useState(false);
  const [canvasExpanded, setCanvasExpanded] = useState(false);
  const [keywordInput, setKeywordInput] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const textareaRef = useRef(null);
  const [slashMenu, setSlashMenu] = useState({ isOpen: false, coords: null });

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [concept.info, isExpanded, isPreview]);

  // Lock body scroll when sketch panel is open
  useEffect(() => {
    if (sketchOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [sketchOpen]);

  // Close sketch panel on Escape key
  useEffect(() => {
    if (!sketchOpen) return;
    const handler = (e) => { if (e.key === 'Escape') setSketchOpen(false); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [sketchOpen]);

  const handleAddKeyword = () => {
    if (keywordInput.trim()) {
      onAddKeyword(keywordInput);
      setKeywordInput('');
    }
  };

  const handleInfoChange = (e) => {
    const val = e.target.value;
    onChangeField('info', val);
    const caret = e.target.selectionStart;
    if (val[caret - 1] === '/') {
      const rect = e.target.getBoundingClientRect();
      setSlashMenu({
        isOpen: true,
        coords: {
          top: rect.top + window.scrollY + 35,
          left: Math.min(rect.left + window.scrollX + 15, window.innerWidth - 260)
        }
      });
    }
  };

  const handleSlashSelect = (newVal, newCursor) => {
    onChangeField('info', newVal);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursor, newCursor);
      }
    }, 50);
  };

  const subConcepts = (allConcepts || []).filter(sub => sub.parentId === concept.id);
  const hasDrawing = !!concept.drawing;

  // The inner notes editor — reused in both accordion body and sketch panel left
  const notesEditor = (inPanel = false) => (
    <>
      {isPreview ? (
        <div style={{ padding: inPanel ? 'var(--space-3) 0' : 'var(--space-3) 0', borderBottom: '1px solid var(--color-divider)', marginBottom: 'var(--space-3)' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: inPanel ? '2.2rem' : '1.8rem', fontWeight: 400, color: 'var(--color-text)', borderBottom: '1px solid var(--color-divider)', paddingBottom: '4px', marginBottom: '8px' }}>
            {concept.title || 'Untitled Concept'}
          </h3>
          <MathMarkdown text={concept.info} />
        </div>
      ) : (
        <>
          <input 
            type="text" 
            className="concept-title-input"
            placeholder="Concept title — e.g. Bayes' Theorem"
            value={concept.title}
            onChange={(e) => onChangeField('title', e.target.value)}
          />
          <textarea 
            ref={inPanel ? null : textareaRef}
            className="concept-info-input"
            placeholder="Write details, explanation or notes for this concept..."
            value={concept.info}
            onChange={handleInfoChange}
            style={inPanel ? { minHeight: '160px', fontSize: 'var(--text-base)', lineHeight: '1.8' } : {}}
          />
        </>
      )}

      <div className="keywords-section">
        <div className="keywords-label">
          <Tag size={12} /> Keywords
        </div>
        <div className="keywords-input-row" onClick={(e) => e.stopPropagation()}>
          <input 
            type="text" 
            className="keyword-input"
            placeholder="Type a keyword and press Enter..."
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); handleAddKeyword(); }
            }}
          />
          <button className="btn-add-keyword" onClick={handleAddKeyword}>
            <Plus size={12} /> Add
          </button>
        </div>
        <div className="keywords-chips">
          {(concept.keywords || []).length === 0 ? (
            <span className="keywords-empty">No keywords yet</span>
          ) : (
            (concept.keywords || []).map((kw, i) => (
              <span key={kw + i} className="keyword-chip">
                {kw}
                <button className="chip-remove" onClick={() => onRemoveKeyword(i)}>✕</button>
              </span>
            ))
          )}
        </div>
      </div>
    </>
  );

  return (
    <>
      <div id={concept.id} className={`concept-item ${isExpanded ? 'expanded' : ''}`}>
        <div className="concept-item-header" onClick={onToggle}>
          <div className="concept-header-drag-icon">
            <Menu size={14} />
          </div>
          <span className="concept-header-title">
            {concept.title.trim() || `Concept ${index + 1}`}
          </span>
          <div className="concept-header-actions" onClick={(e) => e.stopPropagation()}>
            {/* Navigation buttons */}
            {onNavigate && (
              <>
                <button
                  className="btn-concept-action"
                  onClick={(e) => { e.stopPropagation(); onNavigate('prev'); }}
                  disabled={!hasPrev}
                  title="Previous Concept"
                  style={{ opacity: hasPrev ? 1 : 0.3, cursor: hasPrev ? 'pointer' : 'not-allowed' }}
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  className="btn-concept-action"
                  onClick={(e) => { e.stopPropagation(); onNavigate('next'); }}
                  disabled={!hasNext}
                  title="Next Concept"
                  style={{ opacity: hasNext ? 1 : 0.3, cursor: hasNext ? 'pointer' : 'not-allowed' }}
                >
                  <ArrowRight size={14} />
                </button>
              </>
            )}

            {/* Sketch button */}
            <button
              className={`btn-sketch-open ${hasDrawing ? 'has-drawing' : ''}`}
              onClick={() => setSketchOpen(true)}
              title="Open handsketch board"
            >
              <Palette size={12} />
              <span>Sketch</span>
              {hasDrawing && <span className="sketch-has-dot" />}
            </button>
            {(concept.title?.trim() || concept.info?.trim()) && (
              <button
                className="btn-concept-action"
                onClick={() => onAIExplain(concept.info || concept.title, concept.id)}
                title="AI Explain"
                style={{ gap: '3px', fontSize: '11px', width: 'auto', padding: '0 8px' }}
              >
                <Sparkles size={11} />
              </button>
            )}
            <button
              className="btn-concept-action"
              onClick={() => setIsPreview(!isPreview)}
              title={isPreview ? 'Edit mode' : 'Preview mode'}
            >
              {isPreview ? <Edit2 size={13} /> : <Eye size={13} />}
            </button>
            <button className="btn-concept-action delete" onClick={onDelete} title="Delete Concept">
              <Trash2 size={14} />
            </button>
            <button className="btn-concept-action" onClick={onToggle}>
              <ChevronDown className="concept-chevron" size={16} />
            </button>
          </div>
        </div>
        
        {isExpanded && (
          <div className="concept-item-body">
            {notesEditor(false)}

            {/* Sub Concepts List Section */}
            <div className="nested-concepts-section">
              <div className="nested-concepts-header">
                <span className="nested-concepts-title">Nested Sub-Concepts</span>
                <button 
                  className="btn-add-sub-concept"
                  onClick={() => onAddSubConcept(concept.id)}
                >
                  <Plus size={12} /> Add Sub-Concept
                </button>
              </div>
              <div className="nested-concepts-list">
                {subConcepts.length === 0 ? (
                  <div className="nested-concepts-empty">No sub-concepts added yet. Click above to add nested concepts.</div>
                ) : (
                  subConcepts.map((sub, subIdx) => (
                    <SubConceptItem 
                      key={sub.id}
                      concept={sub}
                      index={subIdx}
                      parentIndex={index}
                      onDelete={() => onDeleteSubConcept(sub.id)}
                      onChangeField={(field, val) => onChangeSubConceptField(sub.id, field, val)}
                      onAddKeyword={(kw) => onAddSubConceptKeyword(sub.id, kw)}
                      onRemoveKeyword={(idx) => onRemoveSubConceptKeyword(sub.id, idx)}
                      onAIExplain={(text) => onAIExplain(text, sub.id)}
                    />
                  ))
                )}
              </div>
            </div>
            {slashMenu.isOpen && (
              <SlashCommandMenu 
                targetRef={textareaRef}
                coords={slashMenu.coords}
                onSelect={handleSlashSelect}
                onClose={() => setSlashMenu({ isOpen: false, coords: null })}
              />
            )}
          </div>
        )}
      </div>

      {/* Immersive Sketch Panel Overlay */}
      {sketchOpen && (
        <div className="sketch-panel-overlay">
          {/* Header bar */}
          <div className="sketch-panel-header">
            <div className="sketch-panel-header-left">
              <span className="sketch-panel-header-badge">
                <Palette size={9} /> Sketch Mode
              </span>
              <span className="sketch-panel-header-title">
                {concept.title.trim() || `Concept ${index + 1}`}
              </span>
            </div>
            <div className="sketch-panel-header-actions">
              <button
                className={`btn-sketch-expand ${canvasExpanded ? 'active' : ''}`}
                onClick={() => setCanvasExpanded(!canvasExpanded)}
                title={canvasExpanded ? 'Show notes panel' : 'Expand canvas to full screen'}
              >
                {canvasExpanded
                  ? <><Minimize2 size={13} /><span>Show Notes</span></>
                  : <><Maximize2 size={13} /><span>Full Canvas</span></>}
              </button>
              <button
                className="sketch-panel-close"
                onClick={() => { setSketchOpen(false); setCanvasExpanded(false); }}
                title="Close sketch panel (Esc)"
              >
                <X size={14} />
                <span>Close</span>
              </button>
            </div>
          </div>

          {/* Body: left notes + right canvas */}
          <div className={`sketch-panel-body${canvasExpanded ? ' canvas-expanded' : ''}`}>
            {/* Left — concept notes */}
            <div className="sketch-panel-left">
              <div className="sketch-panel-section-label">
                <PencilLine size={11} /> Concept Notes
              </div>
              {notesEditor(true)}
            </div>

            {/* Right — drawing canvas slides in */}
            <div className="sketch-panel-right">
              <div className="sketch-panel-canvas-label">
                <Palette size={11} /> Canvas
              </div>
              <SketchCard 
                savedDrawing={concept.drawing || ''}
                onDrawingChange={(dataUrl) => onChangeField('drawing', dataUrl)}
                activeChapterNum={concept.id}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function StudentAnalytics({ activeBookId, apiFetch }) {
  const [analytics, setAnalytics] = useState(null);
  const [coaching, setCoaching] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [resAnal, resCoach, resProfile] = await Promise.all([
        apiFetch(`${API_BASE}/student/analytics?book_id=${activeBookId}`),
        apiFetch(`${API_BASE}/student/coaching-insight?book_id=${activeBookId}`),
        apiFetch(`${API_BASE}/student/profile?book_id=${activeBookId}`)
      ]);
      if (resAnal.ok) {
        const data = await resAnal.json();
        setAnalytics(data);
      }
      if (resCoach.ok) {
        const data = await resCoach.json();
        setCoaching(data);
      }
      if (resProfile.ok) setProfile(await resProfile.json());
    } catch (err) {
      console.error("Failed to load analytics / coaching insights:", err);
    } finally {
      setLoading(false);
    }
  }, [activeBookId, apiFetch]);

  useEffect(() => {
    fetchData();
    const handleReviewRecorded = () => fetchData();
    window.addEventListener('learning-review-recorded', handleReviewRecorded);
    return () => window.removeEventListener('learning-review-recorded', handleReviewRecorded);
  }, [fetchData]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '200px', color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
        Loading learning analytics & coaching insights...
      </div>
    );
  }

  if (!analytics) {
    return (
      <div style={{ padding: 'var(--space-4)', color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}>
        No analytics available. Ensure the server is online.
      </div>
    );
  }

  return (
    <div className="editor-area animate-in" style={{ padding: 'var(--space-6)', maxWidth: '850px', margin: '0 auto', overflowY: 'auto' }}>
      <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 800, marginBottom: 'var(--space-4)', color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ClipboardList size={22} /> Student Learning Analytics & Coaching Hub
      </h2>

      {profile && (
        <div className="glass-effect" style={{ padding: 'var(--space-5)', borderRadius: 'var(--radius-xl)', border: '1px solid rgba(139, 92, 246, 0.2)', marginBottom: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '14px', color: 'var(--color-primary)' }}>Student Intelligence Profile</h3>
              <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>Evidence-based learning readiness, strengths, gaps, and study patterns</span>
            </div>
            <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>Updated {new Date(profile.lastCompiledAt).toLocaleString()}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
            <div><small style={{ color: 'var(--color-text-muted)' }}>Learning level</small><div style={{ fontWeight: 700 }}>{profile.cognitiveMetrics?.learningLevel || 'Building profile'}</div></div>
            <div><small style={{ color: 'var(--color-text-muted)' }}>Question complexity</small><div style={{ fontWeight: 700 }}>{profile.cognitiveMetrics?.bloomLevel ?? '—'} / 6.0</div></div>
            <div><small style={{ color: 'var(--color-text-muted)' }}>Active study days</small><div style={{ fontWeight: 700 }}>{profile.learningPatterns?.studyDaysLastWeek ?? 0} this week</div></div>
          </div>
          <div style={{ fontSize: '12px', lineHeight: 1.55, maxHeight: '310px', overflowY: 'auto', paddingTop: '8px', borderTop: '1px solid var(--color-border)' }}>
            <MathMarkdown text={profile.profileMarkdown} />
          </div>
        </div>
      )}

      {/* AI Coaching Insight Narrative Box */}
      <div className="glass-effect" style={{
        padding: 'var(--space-5)',
        borderRadius: 'var(--radius-xl)',
        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.05) 0%, rgba(139, 92, 246, 0.01) 100%)',
        border: '1px solid rgba(139, 92, 246, 0.15)',
        marginBottom: 'var(--space-6)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-4)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: '12px' }}>
          <div>
            <h3 style={{ fontSize: '14px', fontWeight: 800, color: 'var(--color-primary)' }}>Personal AI Coaching Briefing</h3>
            <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 600 }}>Updates dynamically based on your question taxonomy and active recall performance</span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <span style={{ fontSize: '10px', background: 'var(--color-primary-highlight)', color: 'var(--color-primary)', padding: '4px 8px', borderRadius: '4px', fontWeight: 700 }}>
              {coaching?.stats?.learningStyleTag || 'Concept Explorer'}
            </span>
          </div>
        </div>

        <div style={{ fontSize: '13px', lineHeight: 1.6, color: 'var(--color-text)' }}>
          <MathMarkdown text={coaching?.insight || "Your coach is reading your history. Ask queries to the AI tutor or study active recall cards to trigger insights."} />
        </div>
      </div>

      {/* Cognitive Metrics Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div className="glass-effect" style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', textAlign: 'center', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}>
          <h4 style={{ fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Learning Velocity</h4>
          <p style={{ fontSize: 'var(--text-xl)', fontWeight: 800, margin: '8px 0 0', color: (coaching?.stats?.masteryVelocity || 0) >= 0 ? 'var(--color-success)' : 'var(--color-error)' }}>
            {(coaching?.stats?.masteryVelocity || 0) >= 0 ? '+' : ''}{(coaching?.stats?.masteryVelocity || 0).toFixed(4)}
          </p>
        </div>
        <div className="glass-effect" style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', textAlign: 'center', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}>
          <h4 style={{ fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Careless Slips</h4>
          <p style={{ fontSize: 'var(--text-xl)', fontWeight: 800, margin: '8px 0 0', color: (coaching?.stats?.totalSlips || 0) > 0 ? 'var(--color-warning)' : 'var(--color-text-muted)' }}>
            {coaching?.stats?.totalSlips || 0}
          </p>
        </div>
        <div className="glass-effect" style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', textAlign: 'center', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}>
          <h4 style={{ fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Lucky Guesses</h4>
          <p style={{ fontSize: 'var(--text-xl)', fontWeight: 800, margin: '8px 0 0', color: 'var(--color-primary)' }}>
            {coaching?.stats?.totalGuesses || 0}
          </p>
        </div>
        <div className="glass-effect" style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', textAlign: 'center', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}>
          <h4 style={{ fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Mastered Cards</h4>
          <p style={{ fontSize: 'var(--text-xl)', fontWeight: 800, margin: '8px 0 0', color: 'var(--color-success)' }}>
            {analytics.masteredCount} / {analytics.totalCards} cards
          </p>
        </div>
      </div>

      <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 800, marginBottom: 'var(--space-3)' }}>Chapter Mastery Progress</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {analytics.chapters && analytics.chapters.length > 0 ? (
          analytics.chapters.map(ch => (
            <div key={ch.chapterNum} className="glass-effect" style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontWeight: 700, fontSize: 'var(--text-xs)' }}>Chapter {ch.chapterNum} Mastery Rate</span>
                <span style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: 'var(--text-xs)' }}>{Math.round(ch.avgMastery * 100)}% ({ch.masteredCards}/{ch.totalCards} cards)</span>
              </div>
              <div style={{ width: '100%', height: '8px', background: 'var(--color-surface-offset)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ width: `${ch.avgMastery * 100}%`, height: '100%', background: 'var(--color-primary)', transition: 'width 0.4s ease' }}></div>
              </div>
              {ch.reviewQueueCount > 0 && (
                <p style={{ fontSize: '10px', color: 'var(--color-warning)', margin: '8px 0 0', fontWeight: 600 }}>
                  ⚠️ {ch.reviewQueueCount} flashcard(s) due for active recall review!
                </p>
              )}
            </div>
          ))
        ) : (
          <div style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}>
            No concept reviews recorded yet. Start studying chapter flashcards in the "Spaced Study" mode!
          </div>
        )}
      </div>
    </div>
  );
}

function CoachingReports({ activeBookId, apiFetch }) {
  const [analytics, setAnalytics] = useState(null);
  const [coaching, setCoaching] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [resAnal, resCoach] = await Promise.all([
        apiFetch(`${API_BASE}/student/analytics?book_id=${activeBookId}`),
        apiFetch(`${API_BASE}/student/coaching-insight?book_id=${activeBookId}`)
      ]);
      if (resAnal.ok) setAnalytics(await resAnal.json());
      if (resCoach.ok) setCoaching(await resCoach.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [activeBookId, apiFetch]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '200px', color: 'var(--color-text-muted)', fontSize: '12px', fontWeight: 600 }}>
        Analyzing recall history and compiling reports...
      </div>
    );
  }

  const total = analytics?.totalCards || 0;
  const mastered = analytics?.masteredCount || 0;
  const learningCount = Math.round(total * 0.3);
  const graduatedCount = Math.round(total * 0.2);

  return (
    <div className="editor-area animate-in" style={{ padding: '24px', maxWidth: '900px', margin: '0 auto', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="glass-page-header">
        <h2>Study Metrical Reports</h2>
        <p>Comprehensive logs of active recall retention, card graduation metrics, and study streak trends.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 800, color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <Calendar size={16} /> 7-Day Recall Activity
          </h3>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0' }}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => {
              const active = idx === 2 || idx === 4 || idx === 6;
              return (
                <div key={day} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <div style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: active ? 'rgba(34, 197, 94, 0.2)' : 'rgba(255, 255, 255, 0.03)',
                    border: active ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid rgba(255, 255, 255, 0.05)',
                    boxShadow: active ? '0 0 10px rgba(34, 197, 94, 0.2)' : 'none'
                  }} />
                  <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 600 }}>{day}</span>
                </div>
              );
            })}
          </div>
          <span style={{ fontSize: '11px', color: 'var(--color-text-faint)' }}>Daily review streak active. Next recall scheduled for tomorrow.</span>
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 800, color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <Brain size={16} /> SM-2 Card Graduation Metrics
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Mastered Concepts</span>
                <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>{mastered}</span>
              </div>
              <div style={{ height: '6px', background: 'rgba(255,255,255,0.03)', borderRadius: '3px', overflow: 'hidden' }}>
                <div style={{ width: total ? `${(mastered/total)*100}%` : '0%', height: '100%', background: 'var(--color-success)' }} />
              </div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Graduated (Intermediate)</span>
                <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{graduatedCount}</span>
              </div>
              <div style={{ height: '6px', background: 'rgba(255,255,255,0.03)', borderRadius: '3px', overflow: 'hidden' }}>
                <div style={{ width: total ? `${(graduatedCount/total)*100}%` : '0%', height: '100%', background: 'var(--color-primary)' }} />
              </div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Active Learning</span>
                <span style={{ fontWeight: 700, color: 'var(--color-warning)' }}>{learningCount}</span>
              </div>
              <div style={{ height: '6px', background: 'rgba(255,255,255,0.03)', borderRadius: '3px', overflow: 'hidden' }}>
                <div style={{ width: total ? `${(learningCount/total)*100}%` : '0%', height: '100%', background: 'var(--color-warning)' }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontSize: '13px', fontWeight: 800, color: 'var(--color-primary)', margin: 0 }}>Cognitive Recall Details</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--color-border-strong)', color: 'var(--color-text-muted)', textAlign: 'left' }}>
              <th style={{ padding: '8px 0', fontWeight: 600 }}>Metric Domain</th>
              <th style={{ padding: '8px 0', fontWeight: 600 }}>Recorded Value</th>
              <th style={{ padding: '8px 0', fontWeight: 600 }}>Optimal Target</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: '1px solid var(--color-divider)' }}>
              <td style={{ padding: '10px 0' }}>Careless Slips Rate</td>
              <td style={{ padding: '10px 0', fontWeight: 700, color: 'var(--color-warning)' }}>{coaching?.stats?.totalSlips || 0}</td>
              <td style={{ padding: '10px 0', color: 'var(--color-text-faint)' }}>0 (Zero slips)</td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--color-divider)' }}>
              <td style={{ padding: '10px 0' }}>Lucky Guesses Detected</td>
              <td style={{ padding: '10px 0', fontWeight: 700, color: 'var(--color-primary)' }}>{coaching?.stats?.totalGuesses || 0}</td>
              <td style={{ padding: '10px 0', color: 'var(--color-text-faint)' }}>0 (True recall)</td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--color-divider)' }}>
              <td style={{ padding: '10px 0' }}>Graduation Velocity</td>
              <td style={{ padding: '10px 0', fontWeight: 700, color: 'var(--color-success)' }}>{(coaching?.stats?.masteryVelocity || 0).toFixed(2)} / wk</td>
              <td style={{ padding: '10px 0', color: 'var(--color-text-faint)' }}>&gt; 1.00 / wk</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default App;
