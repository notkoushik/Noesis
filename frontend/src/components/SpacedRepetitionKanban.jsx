import { useState, useEffect } from 'react';
import { Calendar, Award, BookOpen, Clock, Play } from 'lucide-react';
import MathMarkdown from './MathMarkdown';

export default function SpacedRepetitionKanban({ notesStore, onStartReview }) {
  const [columns, setColumns] = useState({
    new: [],
    learning: [],
    graduated: [],
    mastered: []
  });

  useEffect(() => {
    const fresh = [];
    const learning = [];
    const graduated = [];
    const mastered = [];

    Object.keys(notesStore).forEach(chNum => {
      const chapter = notesStore[chNum];
      if (chapter && chapter.concepts) {
        chapter.concepts.forEach(c => {
          const conceptWithCh = { ...c, chapterNum: Number(chNum) };
          if (!c.repetition || c.repetition === 0) {
            fresh.push(conceptWithCh);
          } else if (c.mastery >= 0.85) {
            mastered.push(conceptWithCh);
          } else if (c.mastery >= 0.6) {
            graduated.push(conceptWithCh);
          } else {
            learning.push(conceptWithCh);
          }
        });
      }
    });

    setColumns({
      new: fresh,
      learning,
      graduated,
      mastered
    });
  }, [notesStore]);

  const getNextReviewLabel = (nextReviewVal) => {
    if (!nextReviewVal) return 'Never reviewed';
    const nextReview = Number(nextReviewVal);
    const diff = nextReview - Date.now();
    if (diff <= 0) return 'Due Now';
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `Due in ${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `Due in ${hrs}h`;
    const days = Math.floor(hrs / 24);
    return `Due in ${days}d`;
  };

  const getStatusStyle = (nextReviewVal) => {
    if (!nextReviewVal) return { color: '#3B82F6', background: 'rgba(59, 130, 246, 0.1)' };
    const nextReview = Number(nextReviewVal);
    if (nextReview <= Date.now()) return { color: '#EF4444', background: 'rgba(239, 68, 68, 0.1)' };
    return { color: '#22C55E', background: 'rgba(34, 197, 94, 0.1)' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 600, color: '#E2E8F0', margin: '0 0 4px 0' }}>Spaced Repetition Board</h2>
        <p style={{ fontSize: '12px', color: '#94A3B8', margin: 0 }}>Track and review concept cards grouped by their memory graduation status.</p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'row', gap: '16px', overflowX: 'auto', flex: 1, paddingBottom: '16px', alignItems: 'stretch' }}>
        {/* New Concepts */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: '270px',
          flex: 1,
          background: 'rgba(255, 255, 255, 0.04)',
          backdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '16px',
          padding: '16px',
          maxHeight: 'calc(100vh - 220px)',
          overflowY: 'auto'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', marginBottom: '16px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#3B82F6' }}></span>
              <span style={{ fontWeight: 600, color: '#E2E8F0', fontSize: '13px' }}>New / To Learn</span>
            </div>
            <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.06)', color: '#94A3B8', fontFamily: 'monospace', fontWeight: 600 }}>
              {columns.new.length}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {columns.new.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 0', fontSize: '11px', color: '#64748B' }}>No new concepts</div>
            ) : (
              columns.new.map(c => (
                <KanbanCard key={c.id} c={c} onStartReview={onStartReview} getNextReviewLabel={getNextReviewLabel} getStatusStyle={getStatusStyle} />
              ))
            )}
          </div>
        </div>

        {/* Learning */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: '270px',
          flex: 1,
          background: 'rgba(255, 255, 255, 0.04)',
          backdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '16px',
          padding: '16px',
          maxHeight: 'calc(100vh - 220px)',
          overflowY: 'auto'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', marginBottom: '16px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#F59E0B' }}></span>
              <span style={{ fontWeight: 600, color: '#E2E8F0', fontSize: '13px' }}>Learning</span>
            </div>
            <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.06)', color: '#94A3B8', fontFamily: 'monospace', fontWeight: 600 }}>
              {columns.learning.length}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {columns.learning.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 0', fontSize: '11px', color: '#64748B' }}>No active learning cards</div>
            ) : (
              columns.learning.map(c => (
                <KanbanCard key={c.id} c={c} onStartReview={onStartReview} getNextReviewLabel={getNextReviewLabel} getStatusStyle={getStatusStyle} />
              ))
            )}
          </div>
        </div>

        {/* Graduated */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: '270px',
          flex: 1,
          background: 'rgba(255, 255, 255, 0.04)',
          backdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '16px',
          padding: '16px',
          maxHeight: 'calc(100vh - 220px)',
          overflowY: 'auto'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', marginBottom: '16px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#7C3AED' }}></span>
              <span style={{ fontWeight: 600, color: '#E2E8F0', fontSize: '13px' }}>Graduated</span>
            </div>
            <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.06)', color: '#94A3B8', fontFamily: 'monospace', fontWeight: 600 }}>
              {columns.graduated.length}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {columns.graduated.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 0', fontSize: '11px', color: '#64748B' }}>No graduated cards</div>
            ) : (
              columns.graduated.map(c => (
                <KanbanCard key={c.id} c={c} onStartReview={onStartReview} getNextReviewLabel={getNextReviewLabel} getStatusStyle={getStatusStyle} />
              ))
            )}
          </div>
        </div>

        {/* Mastered */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: '270px',
          flex: 1,
          background: 'rgba(255, 255, 255, 0.04)',
          backdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '16px',
          padding: '16px',
          maxHeight: 'calc(100vh - 220px)',
          overflowY: 'auto'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', marginBottom: '16px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#22C55E' }}></span>
              <span style={{ fontWeight: 600, color: '#E2E8F0', fontSize: '13px' }}>Mastered</span>
            </div>
            <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.06)', color: '#94A3B8', fontFamily: 'monospace', fontWeight: 600 }}>
              {columns.mastered.length}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {columns.mastered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 0', fontSize: '11px', color: '#64748B' }}>No mastered concepts yet</div>
            ) : (
              columns.mastered.map(c => (
                <KanbanCard key={c.id} c={c} onStartReview={onStartReview} getNextReviewLabel={getNextReviewLabel} getStatusStyle={getStatusStyle} />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KanbanCard({ c, onStartReview, getNextReviewLabel, getStatusStyle }) {
  const [showDetail, setShowDetail] = useState(false);
  const statusColors = getStatusStyle(c.nextReview);

  return (
    <div style={{
      padding: '12px',
      background: 'rgba(255, 255, 255, 0.02)',
      border: '1px solid rgba(255, 255, 255, 0.06)',
      borderRadius: '12px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      transition: 'all 0.2s ease-in-out'
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
        <h4 style={{ fontSize: '12px', fontWeight: 600, color: '#E2E8F0', margin: 0, lineHeight: 1.4, flex: 1 }}>{c.title}</h4>
        <button
          onClick={() => onStartReview && onStartReview(c)}
          style={{
            padding: '4px',
            borderRadius: '6px',
            background: 'rgba(124, 58, 237, 0.15)',
            border: 'none',
            color: '#A78BFA',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          title="Review card"
        >
          <Play size={10} fill="currentColor" />
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', color: '#94A3B8' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <BookOpen size={10} /> Ch {c.chapterNum}
        </span>
        {c.easeFactor && (
          <span style={{ fontFamily: 'monospace' }}>EF {Number(c.easeFactor).toFixed(2)}</span>
        )}
      </div>

      {/* Mastery Progress Bar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#64748B', fontWeight: 600 }}>
          <span>Mastery</span>
          <span>{Math.round((c.mastery || 0) * 100)}%</span>
        </div>
        <div style={{ width: '100%', height: '4px', background: 'rgba(255, 255, 255, 0.05)', borderRadius: '999px', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              background: 'linear-gradient(90deg, #7C3AED 0%, #A78BFA 100%)',
              width: `${Math.max(5, (c.mastery || 0) * 100)}%`,
              borderRadius: '999px',
              transition: 'width 0.3s ease'
            }}
          ></div>
        </div>
      </div>

      {/* Review Queue Status Badge */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px', paddingTop: '8px', borderTop: '1px solid rgba(255, 255, 255, 0.06)' }}>
        <span style={{
          fontSize: '9px',
          padding: '2px 8px',
          borderRadius: '999px',
          fontWeight: 700,
          background: statusColors.background,
          color: statusColors.color
        }}>
          {getNextReviewLabel(c.nextReview)}
        </span>
        <button 
          onClick={() => setShowDetail(!showDetail)} 
          style={{
            fontSize: '9px',
            color: '#64748B',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 0
          }}
        >
          {showDetail ? 'Hide definition' : 'Show definition'}
        </button>
      </div>

      {showDetail && (
        <div style={{
          marginTop: '8px',
          fontSize: '10px',
          color: '#94A3B8',
          borderLeft: '2px solid rgba(124, 58, 237, 0.4)',
          paddingLeft: '8px',
          maxHeight: '80px',
          overflowY: 'auto'
        }}>
          <MathMarkdown content={c.info || ''} />
        </div>
      )}
    </div>
  );
}
