import React, { useState, useEffect } from 'react';
import MathMarkdown from './MathMarkdown';

export default function StudentHomework({ activeBookId, apiFetch }) {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [takingAssignment, setTakingAssignment] = useState(null); // active assignment details
  const [responses, setResponses] = useState({}); // conceptId -> userAnswer
  const [activeConceptIndex, setActiveConceptIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [viewingReport, setViewingReport] = useState(null); // submission grade report to review

  useEffect(() => {
    if (activeBookId) {
      fetchAssignments();
    }
  }, [activeBookId]);

  const fetchAssignments = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/student/assignments?book_id=${activeBookId}`);
      if (res && res.assignments) {
        setAssignments(res.assignments);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleStartAssignment = async (assignmentId) => {
    try {
      const res = await apiFetch(`/api/student/assignments/${assignmentId}`);
      if (res && res.success) {
        setTakingAssignment(res.assignment);
        setResponses({});
        setActiveConceptIndex(0);
      }
    } catch (e) {
      alert(`Failed to load assignment: ${e.message}`);
    }
  };

  const handleSubmitResponses = async () => {
    if (!takingAssignment) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/student/assignments/${takingAssignment.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responses })
      });
      if (res && res.success) {
        alert(`Assessment Submitted! Your overall score is: ${res.submission.score}%`);
        setTakingAssignment(null);
        setResponses({});
        fetchAssignments();
      }
    } catch (err) {
      alert(`Submission failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (takingAssignment) {
    const concept = takingAssignment.concepts[activeConceptIndex];
    const totalConcepts = takingAssignment.concepts.length;
    const currentResponse = responses[concept?.id] || '';

    return (
      <div className="editor-area" style={{ padding: 'var(--space-6)', overflowY: 'auto', height: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        <div className="glass-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>Homework: {takingAssignment.title}</h2>
            <p>Active Recall Assessment — Describe each concept in your own words. Mathematical formulas will render in LaTeX below.</p>
          </div>
          <button 
            onClick={() => {
              if (confirm('Are you sure you want to exit? Your progress on this attempt will not be saved.')) {
                setTakingAssignment(null);
              }
            }}
            style={{ padding: '6px 12px', background: '#EF4444', border: 'none', borderRadius: '6px', color: '#FFF', cursor: 'pointer' }}
          >
            Cancel Assessment
          </button>
        </div>

        {concept ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            {/* RESPONSE SHEET */}
            <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 700 }}>
                  CONCEPT {activeConceptIndex + 1} OF {totalConcepts}
                </span>
                <span className="pill" style={{ background: 'rgba(124,58,237,0.1)', color: '#A78BFA', border: 'none' }}>ACTIVE</span>
              </div>

              <div>
                <h3 style={{ margin: 0, fontSize: '18px', color: '#FFF' }}>{concept.title}</h3>
                <p style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  Provide a complete definition, explanation, and any relevant formulas.
                </p>
              </div>

              <textarea
                value={currentResponse}
                onChange={(e) => setResponses({ ...responses, [concept.id]: e.target.value })}
                placeholder="Type your active recall description here... (Use $ for inline LaTeX, $$ for blocks)"
                rows={10}
                style={{ padding: '12px', background: '#1E293B', border: '1px solid #334155', borderRadius: '8px', color: '#FFF', fontSize: '13px', lineHeight: 1.5 }}
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
                <button
                  disabled={activeConceptIndex === 0}
                  onClick={() => setActiveConceptIndex(activeConceptIndex - 1)}
                  style={{ padding: '8px 16px', background: '#334155', border: 'none', borderRadius: '6px', color: '#FFF', cursor: activeConceptIndex === 0 ? 'not-allowed' : 'pointer' }}
                >
                  Previous Card
                </button>
                {activeConceptIndex < totalConcepts - 1 ? (
                  <button
                    onClick={() => setActiveConceptIndex(activeConceptIndex + 1)}
                    style={{ padding: '8px 16px', background: 'var(--color-primary)', border: 'none', borderRadius: '6px', color: '#FFF', cursor: 'pointer' }}
                  >
                    Next Card
                  </button>
                ) : (
                  <button
                    disabled={submitting}
                    onClick={handleSubmitResponses}
                    style={{ padding: '8px 20px', background: '#10B981', border: 'none', borderRadius: '6px', color: '#FFF', fontWeight: 600, cursor: 'pointer' }}
                  >
                    {submitting ? 'Submitting & Grading...' : 'Submit Assignment'}
                  </button>
                )}
              </div>
            </div>

            {/* LIVE PREVIEW */}
            <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h4 style={{ margin: 0, fontSize: '11px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>LaTeX Live Rendering Preview</h4>
              <div style={{ padding: '16px', background: 'rgba(0,0,0,0.2)', border: '1px solid #1E293B', borderRadius: '8px', flex: 1, overflowY: 'auto' }}>
                {currentResponse ? (
                  <MathMarkdown content={currentResponse} />
                ) : (
                  <span style={{ color: 'var(--color-text-muted)', fontSize: '12px' }}>Start typing to see math formula formatting...</span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ padding: '48px', textAlign: 'center' }}>No concepts in this assignment.</div>
        )}
      </div>
    );
  }

  return (
    <div className="editor-area" style={{ padding: 'var(--space-6)', overflowY: 'auto', height: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <div className="glass-page-header">
        <h2>Assigned Homework</h2>
        <p>Active Recall assignments released by your tutor. Write descriptions to test your knowledge.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '24px' }}>
        
        {/* PENDING ASSIGNMENTS */}
        <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3>Assigned Assessments</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {loading ? (
              <p style={{ color: 'var(--color-text-muted)' }}>Loading assignments...</p>
            ) : assignments.filter(a => a.status === 'PENDING').length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', background: 'rgba(255, 255, 255, 0.01)', borderRadius: '8px', border: '1px dashed #334155' }}>
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '12px' }}>All caught up! No pending homework assigned.</p>
              </div>
            ) : (
              assignments.filter(a => a.status === 'PENDING').map(a => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid #1E293B', borderRadius: '10px' }}>
                  <div>
                    <h4 style={{ margin: 0, color: '#FFF', fontSize: '13px' }}>{a.title}</h4>
                    <div style={{ display: 'flex', gap: '12px', fontSize: '10px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                      <span>{a.conceptIdsCount} Concept Cards</span>
                      {a.dueDate && <span style={{ color: '#F87171' }}>Due: {new Date(a.dueDate).toLocaleDateString()}</span>}
                    </div>
                  </div>
                  <button 
                    onClick={() => handleStartAssignment(a.id)}
                    style={{ padding: '6px 12px', background: 'var(--color-primary)', border: 'none', borderRadius: '6px', color: '#FFF', cursor: 'pointer', fontSize: '11px', fontWeight: 600 }}
                  >
                    Take Recall Test
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* COMPLETED ASSIGNMENTS */}
        <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3>Submission History & AI Grades</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '400px', overflowY: 'auto' }}>
            {assignments.filter(a => a.status === 'GRADED').length === 0 ? (
              <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '12px' }}>No submissions recorded yet.</p>
            ) : (
              assignments.filter(a => a.status === 'GRADED').map(a => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid #1E293B', borderRadius: '10px' }}>
                  <div>
                    <h4 style={{ margin: 0, color: '#FFF', fontSize: '13px' }}>{a.title}</h4>
                    <div style={{ display: 'flex', gap: '12px', fontSize: '10px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                      <span>Grade: <b>{a.score}%</b></span>
                      <span>Graded by AI Judge</span>
                    </div>
                  </div>
                  <button 
                    onClick={() => setViewingReport(a.gradeReport)}
                    style={{ padding: '6px 12px', background: 'rgba(255,255,255,0.05)', border: '1px solid #334155', borderRadius: '6px', color: '#FFF', cursor: 'pointer', fontSize: '11px' }}
                  >
                    View Report
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* REPORT MODAL */}
      {viewingReport && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: 'rgba(0,0,0,0.75)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px'
        }}>
          <div className="glass-metric-card" style={{ width: '100%', maxWidth: '750px', maxHeight: '90%', overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #334155', paddingBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0 }}>Active Recall Evaluation Report</h3>
                <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Grades generated by statistics judge agent</span>
              </div>
              <button 
                onClick={() => setViewingReport(null)}
                style={{ padding: '6px 12px', background: '#334155', border: 'none', borderRadius: '6px', color: '#FFF', cursor: 'pointer' }}
              >
                Close Report
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {Object.entries(viewingReport).map(([conceptId, detail]) => {
                const ratingBadges = {
                  3: { label: 'Easy / Strong Recall', color: '#10B981', bg: 'rgba(16, 185, 129, 0.1)' },
                  2: { label: 'Good / Partial Recall', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.1)' },
                  1: { label: 'Hard / Weak Recall', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.1)' }
                };
                const badge = ratingBadges[detail.rating] || ratingBadges[1];
                return (
                  <div key={conceptId} style={{ padding: '16px', background: 'rgba(255,255,255,0.02)', border: '1px solid #1E293B', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h4 style={{ margin: 0, color: '#FFF', fontSize: '13px' }}>{detail.conceptTitle || 'Concept Card'}</h4>
                      <span className="pill" style={{ background: badge.bg, color: badge.color, border: 'none', fontWeight: 600 }}>{badge.label}</span>
                    </div>

                    <div>
                      <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: '2px', fontWeight: 700 }}>Your Recall Explanation:</div>
                      <div style={{ padding: '8px', background: 'rgba(0,0,0,0.2)', borderRadius: '6px', fontSize: '12px', color: '#E2E8F0' }}>
                        {detail.userAnswer || <i>(No description submitted)</i>}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: '2px', fontWeight: 700 }}>Reference Source Definition:</div>
                      <div style={{ padding: '8px', background: 'rgba(0,0,0,0.2)', borderRadius: '6px', fontSize: '12px', color: '#E2E8F0' }}>
                        {detail.referenceAnswer}
                      </div>
                    </div>

                    <div style={{ padding: '8px 12px', background: 'rgba(124,58,237,0.05)', borderLeft: '3px solid var(--color-primary)', borderRadius: '4px' }}>
                      <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: '2px', fontWeight: 700 }}>AI Judge Feedback:</div>
                      <MathMarkdown content={detail.feedback} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
