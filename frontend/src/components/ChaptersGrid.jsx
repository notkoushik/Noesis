import { BookOpen, HelpCircle, FileText, CheckCircle2 } from 'lucide-react';

export default function ChaptersGrid({ chapters, notesStore, onSelectChapter }) {
  const getChapterStats = (chNum) => {
    const chData = notesStore[chNum];
    if (!chData) {
      return {
        notesCount: 0,
        conceptsCount: 0,
        avgMastery: 0,
        status: 'Not Started',
        statusColor: { color: '#64748B', background: 'rgba(255, 255, 255, 0.05)' }
      };
    }

    const conceptsCount = chData.concepts ? chData.concepts.length : 0;
    const formulasLength = chData.formulas ? chData.formulas.trim().length : 0;
    const insightsLength = chData.insights ? chData.insights.trim().length : 0;
    const problemsLength = chData.problems ? chData.problems.trim().length : 0;

    let notesCount = 0;
    if (formulasLength > 0) notesCount++;
    if (insightsLength > 0) notesCount++;
    if (problemsLength > 0) notesCount++;

    let avgMastery = 0;
    if (conceptsCount > 0 && chData.concepts) {
      const sum = chData.concepts.reduce((acc, c) => acc + (c.mastery || 0), 0);
      avgMastery = sum / conceptsCount;
    }

    let status = 'Not Started';
    let statusColor = { color: '#64748B', background: 'rgba(255, 255, 255, 0.05)' };

    if (conceptsCount > 0) {
      if (avgMastery >= 0.85) {
        status = 'Mastered';
        statusColor = { color: '#22C55E', background: 'rgba(34, 197, 94, 0.1)' };
      } else if (avgMastery >= 0.5) {
        status = 'Active';
        statusColor = { color: '#A78BFA', background: 'rgba(124, 58, 237, 0.15)' };
      } else {
        status = 'In Progress';
        statusColor = { color: '#F59E0B', background: 'rgba(245, 158, 11, 0.1)' };
      }
    } else if (notesCount > 0) {
      status = 'Notes Written';
      statusColor = { color: '#3B82F6', background: 'rgba(59, 130, 246, 0.1)' };
    }

    return {
      notesCount,
      conceptsCount,
      avgMastery: Math.round(avgMastery * 100),
      status,
      statusColor
    };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 600, color: '#E2E8F0', margin: '0 0 4px 0' }}>Chapters Directory</h2>
        <p style={{ fontSize: '12px', color: '#94A3B8', margin: 0 }}>Overview of all textbook chapters and detailed study metrics.</p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
        gap: '20px',
        overflowY: 'auto',
        flex: 1,
        paddingBottom: '24px'
      }}>
        {chapters.map((ch) => {
          const stats = getChapterStats(ch.num);
          return (
            <div
              key={ch.num}
              onClick={() => onSelectChapter && onSelectChapter(ch.num)}
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                backdropFilter: 'blur(24px)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '16px',
                padding: '20px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '180px',
                transition: 'transform 0.2s ease, border-color 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'rgba(167, 139, 250, 0.4)';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.08)';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                  <span style={{ fontSize: '10px', uppercase: 'true', fontWeight: 600, color: '#64748B', fontFamily: 'monospace' }}>
                    Chapter {ch.num}
                  </span>
                  <span style={{
                    fontSize: '9px',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    fontWeight: 700,
                    color: stats.statusColor.color,
                    background: stats.statusColor.background
                  }}>
                    {stats.status}
                  </span>
                </div>

                <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#E2E8F0', margin: 0, lineHeight: 1.4 }}>
                  {ch.title}
                </h3>
                {ch.desc && (
                  <p style={{ fontSize: '11px', color: '#94A3B8', margin: '8px 0 0 0', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {ch.desc}
                  </p>
                )}
              </div>

              <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10px', color: '#64748B', fontWeight: 600 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <FileText size={12} /> {stats.notesCount} note sections
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <HelpCircle size={12} /> {stats.conceptsCount} concept cards
                  </span>
                </div>

                {stats.conceptsCount > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                      <span style={{ color: '#64748B', fontWeight: 600 }}>Average Mastery</span>
                      <span style={{ color: '#E2E8F0', fontWeight: 600 }}>{stats.avgMastery}%</span>
                    </div>
                    <div style={{ width: '100%', height: '4px', background: 'rgba(255, 255, 255, 0.05)', borderRadius: '999px', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          background: 'linear-gradient(90deg, #7C3AED 0%, #A78BFA 100%)',
                          width: `${stats.avgMastery}%`,
                          borderRadius: '999px',
                          transition: 'width 0.5s ease'
                        }}
                      ></div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
