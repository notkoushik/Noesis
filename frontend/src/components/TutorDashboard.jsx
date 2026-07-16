import React, { useState, useEffect } from 'react';
import MathMarkdown from './MathMarkdown';

export default function TutorDashboard({ activeBookId, apiFetch }) {
  const [activeTab, setActiveTab] = useState('queue'); // 'queue', 'linker', 'upload', 'blindspots'
  const [chapters, setChapters] = useState([]);
  const [selectedChapterNum, setSelectedChapterNum] = useState(1);
  const [concepts, setConcepts] = useState([]);
  const [allConcepts, setAllConcepts] = useState([]);
  const [edges, setEdges] = useState([]);
  
  // Upload states
  const [chapterTitle, setChapterTitle] = useState('');
  const [inputText, setInputText] = useState('');
  const [ingesting, setIngesting] = useState(false);
  const [ingestStatus, setIngestStatus] = useState('');

  // Editor states
  const [editingConcept, setEditingConcept] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editInfo, setEditInfo] = useState('');
  const [editExplanation, setEditExplanation] = useState('');

  // Linker states
  const [linkerSourceId, setLinkerSourceId] = useState('');
  const [linkerTargetId, setLinkerTargetId] = useState('');

  // Class Analytics states
  const [classAnalytics, setClassAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  // Assignments & Gradebook states
  const [assignments, setAssignments] = useState([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [gradebookDetails, setGradebookDetails] = useState(null);
  const [gradebookLoading, setGradebookLoading] = useState(false);
  const [inspectSubmission, setInspectSubmission] = useState(null);

  // Assignment Creator states
  const [newAssignmentTitle, setNewAssignmentTitle] = useState('');
  const [selectedConceptIds, setSelectedConceptIds] = useState([]);
  const [newAssignmentDueDate, setNewAssignmentDueDate] = useState('');
  const [creatingAssignment, setCreatingAssignment] = useState(false);

  useEffect(() => {
    if (activeBookId) {
      fetchChapters();
      fetchPendingConcepts();
      fetchAllConcepts();
      fetchEdges();
      fetchClassAnalytics();
      fetchAssignments();
    }
  }, [activeBookId, selectedChapterNum]);

  const fetchAssignments = async () => {
    try {
      const res = await apiFetch(`/api/tutor/assignments?book_id=${activeBookId}`);
      if (res && res.assignments) setAssignments(res.assignments);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchGradebook = async (assignmentId) => {
    if (!assignmentId) return;
    setGradebookLoading(true);
    try {
      const res = await apiFetch(`/api/tutor/assignments/${assignmentId}/gradebook`);
      if (res && res.success) {
        setGradebookDetails(res);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setGradebookLoading(false);
    }
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    if (!newAssignmentTitle.trim()) {
      alert('Assignment title is required.');
      return;
    }
    if (selectedConceptIds.length === 0) {
      alert('Please select at least one concept card.');
      return;
    }
    setCreatingAssignment(true);
    try {
      const res = await apiFetch('/api/tutor/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newAssignmentTitle,
          bookId: activeBookId,
          conceptIds: selectedConceptIds,
          dueDate: newAssignmentDueDate || null
        })
      });
      if (res && res.success) {
        alert('Assignment created successfully!');
        setNewAssignmentTitle('');
        setSelectedConceptIds([]);
        setNewAssignmentDueDate('');
        fetchAssignments();
      }
    } catch (err) {
      alert(`Failed to create assignment: ${err.message}`);
    } finally {
      setCreatingAssignment(false);
    }
  };

  const fetchChapters = async () => {
    try {
      const res = await apiFetch(`/api/chapters?book_id=${activeBookId}`);
      if (res && res.chapters) setChapters(res.chapters);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchPendingConcepts = async () => {
    try {
      const res = await apiFetch(`/api/tutor/concepts?book_id=${activeBookId}&chapter_num=${selectedChapterNum}&status=PENDING`);
      if (res && res.concepts) setConcepts(res.concepts);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchAllConcepts = async () => {
    try {
      const res = await apiFetch(`/api/tutor/concepts?book_id=${activeBookId}`);
      if (res && res.concepts) setAllConcepts(res.concepts);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchEdges = async () => {
    try {
      const res = await apiFetch(`/api/tutor/edges?book_id=${activeBookId}`);
      if (res && res.edges) setEdges(res.edges);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchClassAnalytics = async () => {
    setAnalyticsLoading(true);
    try {
      const res = await apiFetch(`/api/tutor/class-analytics?book_id=${activeBookId}`);
      if (res) setClassAnalytics(res);
    } catch (e) {
      console.error(e);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  // Heat level visual config
  const heatConfig = {
    critical: { bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.4)', color: '#F87171', label: 'CRITICAL' },
    hot:      { bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)', color: '#FBBF24', label: 'HOT' },
    warm:     { bg: 'rgba(234, 179, 8, 0.08)',  border: 'rgba(234, 179, 8, 0.25)',  color: '#FDE047', label: 'WARM' },
    cold:     { bg: 'rgba(34, 197, 94, 0.08)',  border: 'rgba(34, 197, 94, 0.2)',   color: '#4ADE80', label: 'OK' }
  };

  // Ingest handler
  const handleIngest = async (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    setIngesting(true);
    setIngestStatus('Ingesting textbook chapter and executing state graph... (this can take a moment)');
    try {
      // First, create the chapter in Table of Contents if not exists
      await apiFetch('/api/book/chapters/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          book_id: activeBookId,
          chapters: [...chapters, { num: Number(selectedChapterNum), title: chapterTitle || `Chapter ${selectedChapterNum}` }]
        })
      });

      const res = await apiFetch('/api/ai/ingest-chapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: inputText,
          book_id: activeBookId,
          chapter_num: Number(selectedChapterNum)
        })
      });

      if (res && res.success) {
        setIngestStatus(`Success! Ingested and generated ${res.conceptsCount || 0} pending concepts.`);
        setInputText('');
        setChapterTitle('');
        fetchChapters();
        fetchPendingConcepts();
        fetchAllConcepts();
      } else {
        setIngestStatus(`Ingestion failed.`);
      }
    } catch (err) {
      setIngestStatus(`Error during ingestion: ${err.message}`);
    } finally {
      setIngesting(false);
    }
  };

  // Edit concept handler
  const startEditing = (c) => {
    setEditingConcept(c);
    setEditTitle(c.title);
    setEditInfo(c.info);
    setEditExplanation(c.aiExplanation || '');
  };

  const handleUpdateConcept = async (e) => {
    e.preventDefault();
    if (!editingConcept) return;

    try {
      await apiFetch('/api/tutor/concepts/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingConcept.id,
          title: editTitle,
          info: editInfo,
          aiExplanation: editExplanation
        })
      });
      setEditingConcept(null);
      fetchPendingConcepts();
      fetchAllConcepts();
    } catch (err) {
      alert(`Failed to update concept: ${err.message}`);
    }
  };

  const handleApproveConcept = async (id) => {
    try {
      await apiFetch('/api/tutor/concepts/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: 'APPROVED' })
      });
      fetchPendingConcepts();
      fetchAllConcepts();
    } catch (err) {
      alert(`Approval failed: ${err.message}`);
    }
  };

  const handlePublishChapter = async () => {
    if (!confirm(`Are you sure you want to publish Chapter ${selectedChapterNum}? This will approve all remaining pending concepts and edges and make them visible to students.`)) {
      return;
    }

    try {
      const res = await apiFetch('/api/tutor/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          book_id: activeBookId,
          chapter_num: selectedChapterNum
        })
      });
      alert(`Success! Published ${res.conceptsCount} concepts and approved ${res.edgesCount} prerequisite edges.`);
      fetchPendingConcepts();
    } catch (err) {
      alert(`Publish failed: ${err.message}`);
    }
  };

  // Linker handlers
  const handleLinkPrerequisites = async (e) => {
    e.preventDefault();
    if (!linkerSourceId || !linkerTargetId || linkerSourceId === linkerTargetId) {
      alert("Please select distinct source and target concepts.");
      return;
    }

    try {
      await apiFetch('/api/tutor/edges/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          book_id: activeBookId,
          source_id: linkerSourceId,
          target_id: linkerTargetId
        })
      });
      setLinkerSourceId('');
      setLinkerTargetId('');
      fetchEdges();
    } catch (err) {
      alert(`Linking failed: ${err.message}`);
    }
  };

  const handleDeleteEdge = async (id) => {
    try {
      await apiFetch('/api/tutor/edges/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      fetchEdges();
    } catch (err) {
      alert(`Unlinking failed: ${err.message}`);
    }
  };

  return (
    <div className="editor-area" style={{ padding: 'var(--space-6)', overflowY: 'auto', height: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <div className="glass-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2>Tutor Curriculum Builder</h2>
          <p>Ingest textbooks, edit concept cards, draw dependency links, and release learning materials.</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button 
            className={`glass-tab-btn ${activeTab === 'queue' ? 'active' : ''}`}
            onClick={() => setActiveTab('queue')}
          >
            Approval Queue ({concepts.length})
          </button>
          <button 
            className={`glass-tab-btn ${activeTab === 'linker' ? 'active' : ''}`}
            onClick={() => setActiveTab('linker')}
          >
            Prerequisite Linker ({edges.length})
          </button>
          <button 
            className={`glass-tab-btn ${activeTab === 'upload' ? 'active' : ''}`}
            onClick={() => setActiveTab('upload')}
          >
            Ingest Textbook
          </button>
          <button 
            className={`glass-tab-btn ${activeTab === 'blindspots' ? 'active' : ''}`}
            onClick={() => setActiveTab('blindspots')}
          >
            Class Blindspots
          </button>
          <button 
            className={`glass-tab-btn ${activeTab === 'assignments' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('assignments');
              fetchAssignments();
            }}
          >
            Assignments & Gradebook
          </button>
        </div>
      </div>

      {/* Chapter Selection Banner */}
      <div className="glass-metric-card" style={{ display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Select Chapter</label>
          <select 
            value={selectedChapterNum} 
            onChange={(e) => setSelectedChapterNum(Number(e.target.value))}
            style={{ padding: '6px 12px', background: '#1E293B', border: '1px solid #334155', borderRadius: '6px', color: '#FFF' }}
          >
            {Array.from({ length: 20 }, (_, i) => i + 1).map(num => (
              <option key={num} value={num}>Ch {num} {chapters.find(c => c.num === num) ? `— ${chapters.find(c => c.num === num).title}` : ''}</option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1 }} />
        {activeTab === 'queue' && concepts.length > 0 && (
          <button 
            onClick={handlePublishChapter}
            style={{ padding: '8px 16px', background: 'var(--color-primary)', border: 'none', borderRadius: '8px', color: '#FFF', fontWeight: 600, cursor: 'pointer' }}
          >
            Publish Chapter {selectedChapterNum}
          </button>
        )}
      </div>

      {/* TAB CONTENT: APPROVAL QUEUE */}
      {activeTab === 'queue' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {concepts.length === 0 ? (
            <div style={{ padding: '48px', textAlign: 'center', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '12px', border: '1px dashed #334155' }}>
              <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>No pending concept cards to approve for Chapter {selectedChapterNum}.</p>
              <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>Upload notes/syllabus or select another chapter to review.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px' }}>
              {concepts.map(c => (
                <div key={c.id} className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '20px' }}>
                  {editingConcept?.id === c.id ? (
                    <form onSubmit={handleUpdateConcept} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <input 
                        type="text" 
                        value={editTitle} 
                        onChange={(e) => setEditTitle(e.target.value)} 
                        style={{ padding: '8px', background: '#1E293B', border: '1px solid #475569', borderRadius: '6px', color: '#FFF', fontSize: '14px', fontWeight: 600 }}
                      />
                      <textarea 
                        value={editInfo} 
                        onChange={(e) => setEditInfo(e.target.value)} 
                        placeholder="Definition / Core Description"
                        rows={3}
                        style={{ padding: '8px', background: '#1E293B', border: '1px solid #475569', borderRadius: '6px', color: '#FFF', fontSize: '12px' }}
                      />
                      <textarea 
                        value={editExplanation} 
                        onChange={(e) => setEditExplanation(e.target.value)} 
                        placeholder="Detailed AI Explanation (LaTeX supported)"
                        rows={6}
                        style={{ padding: '8px', background: '#1E293B', border: '1px solid #475569', borderRadius: '6px', color: '#FFF', fontSize: '12px' }}
                      />
                      {/* LaTeX Preview */}
                      {editExplanation && (
                        <div style={{ padding: '12px', background: 'rgba(0,0,0,0.2)', border: '1px solid #334155', borderRadius: '6px' }}>
                          <span style={{ fontSize: '9px', fontWeight: 700, color: 'var(--color-text-muted)' }}>LaTeX Live Preview:</span>
                          <MathMarkdown content={editExplanation} />
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="submit" style={{ padding: '6px 12px', background: 'var(--color-primary)', border: 'none', borderRadius: '6px', color: '#FFF', cursor: 'pointer' }}>Save Changes</button>
                        <button type="button" onClick={() => setEditingConcept(null)} style={{ padding: '6px 12px', background: '#475569', border: 'none', borderRadius: '6px', color: '#FFF', cursor: 'pointer' }}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span className="pill" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#F87171', border: '1px solid rgba(239, 68, 68, 0.2)' }}>PENDING REVIEW</span>
                          <h3 style={{ margin: '8px 0 2px', fontSize: '16px', fontWeight: 600, color: '#FFF' }}>{c.title}</h3>
                          <p style={{ margin: 0, fontSize: '12px', color: 'var(--color-text-muted)' }}>{c.info}</p>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button onClick={() => startEditing(c)} style={{ padding: '6px 12px', background: 'rgba(255,255,255,0.05)', border: '1px solid #334155', borderRadius: '6px', color: '#E2E8F0', cursor: 'pointer' }}>Edit Card</button>
                          <button onClick={() => handleApproveConcept(c.id)} style={{ padding: '6px 12px', background: '#10B981', border: 'none', borderRadius: '6px', color: '#FFF', fontWeight: 600, cursor: 'pointer' }}>Approve</button>
                        </div>
                      </div>
                      
                      <div style={{ padding: '12px', background: 'rgba(255,255,255,0.02)', border: '1px solid #1E293B', borderRadius: '8px' }}>
                        <h4 style={{ margin: '0 0 6px', fontSize: '11px', fontWeight: 700, color: 'var(--color-text-muted)' }}>Explanation & Formula Preview:</h4>
                        <MathMarkdown content={c.aiExplanation} />
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: PREREQUISITE LINKER */}
      {activeTab === 'linker' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
          {/* Edge Builder Form */}
          <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3>Draw Dependency Edge</h3>
            <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '12px' }}>
              Create logical paths. For instance, link *Conditional Probability* as a prerequisite of *Bayes' Theorem*.
            </p>
            <form onSubmit={handleLinkPrerequisites} style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Prerequisite Concept (Source)</label>
                <select 
                  value={linkerSourceId} 
                  onChange={(e) => setLinkerSourceId(e.target.value)}
                  style={{ padding: '8px', background: '#1E293B', border: '1px solid #334155', borderRadius: '6px', color: '#FFF' }}
                >
                  <option value="">-- Select Prerequisite --</option>
                  {allConcepts.map(c => (
                    <option key={c.id} value={c.id}>{c.title} (Ch {c.chapterNum})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Target Concept</label>
                <select 
                  value={linkerTargetId} 
                  onChange={(e) => setLinkerTargetId(e.target.value)}
                  style={{ padding: '8px', background: '#1E293B', border: '1px solid #334155', borderRadius: '6px', color: '#FFF' }}
                >
                  <option value="">-- Select Target --</option>
                  {allConcepts.map(c => (
                    <option key={c.id} value={c.id}>{c.title} (Ch {c.chapterNum})</option>
                  ))}
                </select>
              </div>

              <button type="submit" style={{ padding: '8px 16px', background: 'var(--color-primary)', border: 'none', borderRadius: '6px', color: '#FFF', fontWeight: 600, cursor: 'pointer', alignSelf: 'flex-start' }}>Link Concepts</button>
            </form>
          </div>

          {/* Active Links Grid */}
          <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3>Prerequisite Links List</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '400px', overflowY: 'auto' }}>
              {edges.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '12px' }}>No dependency links mapped for this book workspace.</p>
              ) : (
                edges.map(e => (
                  <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'rgba(255,255,255,0.02)', border: '1px solid #1E293B', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                      <span style={{ color: '#A78BFA', fontWeight: 600 }}>{e.source?.title || 'Unknown'}</span>
                      <span style={{ color: 'var(--color-text-muted)' }}>&rarr;</span>
                      <span style={{ color: '#FFF', fontWeight: 600 }}>{e.target?.title || 'Unknown'}</span>
                    </div>
                    <button onClick={() => handleDeleteEdge(e.id)} style={{ padding: '4px 8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '4px', color: '#F87171', fontSize: '10px', cursor: 'pointer' }}>Delete</button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: INGEST TEXTBOOK */}
      {activeTab === 'upload' && (
        <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '24px' }}>
          <h3>Ingest Textbook / Course Content</h3>
          <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '12px' }}>
            Upload raw textbook text, lecture transcriptions, or syllabus content for Chapter {selectedChapterNum}.
            The state graph will extract concepts, draft LaTeX descriptions, and edge relation maps, putting them in your Approval Queue.
          </p>
          <form onSubmit={handleIngest} style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Chapter Title (Optional)</label>
              <input 
                type="text" 
                value={chapterTitle} 
                onChange={(e) => setChapterTitle(e.target.value)} 
                placeholder="e.g. Conditional Probability and Bayes Rule"
                style={{ padding: '8px', background: '#1E293B', border: '1px solid #334155', borderRadius: '6px', color: '#FFF' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Textbook Chapter Text Content</label>
              <textarea 
                value={inputText} 
                onChange={(e) => setInputText(e.target.value)} 
                placeholder="Paste the raw text content of the chapter here..."
                rows={10}
                required
                style={{ padding: '12px', background: '#1E293B', border: '1px solid #334155', borderRadius: '6px', color: '#FFF', fontSize: '13px', lineHeight: 1.5 }}
              />
            </div>

            <button 
              type="submit" 
              disabled={ingesting}
              style={{ padding: '10px 20px', background: ingesting ? '#475569' : 'var(--color-primary)', border: 'none', borderRadius: '8px', color: '#FFF', fontWeight: 600, cursor: ingesting ? 'not-allowed' : 'pointer', alignSelf: 'flex-start' }}
            >
              {ingesting ? 'Processing Ingestion...' : 'Ingest Chapter Content'}
            </button>
          </form>

          {ingestStatus && (
            <div style={{ padding: '12px 16px', background: 'rgba(255,255,255,0.03)', border: '1px solid #334155', borderRadius: '8px', fontSize: '12px', color: '#E2E8F0' }}>
              {ingestStatus}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: CLASS BLINDSPOTS ANALYTICS */}
      {activeTab === 'blindspots' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {analyticsLoading ? (
            <div style={{ padding: '48px', textAlign: 'center', color: 'var(--color-text-muted)' }}>Loading class analytics...</div>
          ) : !classAnalytics ? (
            <div style={{ padding: '48px', textAlign: 'center', color: 'var(--color-text-muted)' }}>No analytics data available.</div>
          ) : (
            <>
              {/* Summary Banner */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
                <div className="glass-metric-card" style={{ textAlign: 'center', padding: '16px' }}>
                  <span style={{ fontSize: '28px', fontWeight: 800, color: '#A78BFA' }}>{classAnalytics.totalConcepts}</span>
                  <p style={{ margin: '4px 0 0', fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Total Concepts</p>
                </div>
                <div className="glass-metric-card" style={{ textAlign: 'center', padding: '16px' }}>
                  <span style={{ fontSize: '28px', fontWeight: 800, color: '#60A5FA' }}>{classAnalytics.totalStudentsTracked}</span>
                  <p style={{ margin: '4px 0 0', fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Students Tracked</p>
                </div>
                <div className="glass-metric-card" style={{ textAlign: 'center', padding: '16px' }}>
                  <span style={{ fontSize: '28px', fontWeight: 800, color: '#F87171' }}>{classAnalytics.conceptHeatmap?.filter(c => c.heatLevel === 'critical').length || 0}</span>
                  <p style={{ margin: '4px 0 0', fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Critical Blindspots</p>
                </div>
                <div className="glass-metric-card" style={{ textAlign: 'center', padding: '16px' }}>
                  <span style={{ fontSize: '28px', fontWeight: 800, color: '#FBBF24' }}>{classAnalytics.curriculumSuggestions?.length || 0}</span>
                  <p style={{ margin: '4px 0 0', fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Action Items</p>
                </div>
              </div>

              {/* Curriculum Optimization Suggestions */}
              {classAnalytics.curriculumSuggestions && classAnalytics.curriculumSuggestions.length > 0 && (
                <div className="glass-metric-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#FFF' }}>Curriculum Optimization Suggestions</h3>
                  <p style={{ margin: 0, fontSize: '11px', color: 'var(--color-text-muted)' }}>Automated instructional recommendations based on class-wide mastery aggregation and prerequisite mapping.</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
                    {classAnalytics.curriculumSuggestions.map((s, idx) => {
                      const severityStyles = {
                        critical: { bg: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)', icon: '!', iconColor: '#F87171' },
                        warning: { bg: 'rgba(245, 158, 11, 0.06)', border: '1px solid rgba(245, 158, 11, 0.2)', icon: '!', iconColor: '#FBBF24' },
                        'slip-alert': { bg: 'rgba(139, 92, 246, 0.06)', border: '1px solid rgba(139, 92, 246, 0.2)', icon: '~', iconColor: '#A78BFA' }
                      };
                      const style = severityStyles[s.severity] || severityStyles.warning;
                      return (
                        <div key={idx} style={{ display: 'flex', gap: '12px', padding: '12px 16px', background: style.bg, border: style.border, borderRadius: '10px', alignItems: 'flex-start' }}>
                          <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: style.bg, border: `2px solid ${style.iconColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                            <span style={{ fontSize: '14px', fontWeight: 900, color: style.iconColor }}>{style.icon}</span>
                          </div>
                          <div>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                              <span style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', color: style.iconColor, letterSpacing: '0.05em' }}>{s.severity.replace('-', ' ')}</span>
                              <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>Ch {s.chapterNum}</span>
                            </div>
                            <p style={{ margin: 0, fontSize: '12px', color: '#E2E8F0', lineHeight: 1.5 }}>{s.message}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Chapter Summary Bar */}
              {classAnalytics.chapterSummaries && classAnalytics.chapterSummaries.length > 0 && (
                <div className="glass-metric-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#FFF' }}>Chapter Difficulty Overview</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '10px' }}>
                    {classAnalytics.chapterSummaries.map(ch => {
                      const masteryPct = Math.round(ch.avgChapterMastery * 100);
                      const barColor = masteryPct >= 70 ? '#4ADE80' : masteryPct >= 40 ? '#FBBF24' : '#F87171';
                      return (
                        <div key={ch.chapterNum} style={{ padding: '14px', background: 'rgba(255,255,255,0.02)', border: '1px solid #1E293B', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#FFF' }}>Ch {ch.chapterNum}</span>
                            <span style={{ fontSize: '11px', fontWeight: 600, color: barColor }}>{masteryPct}%</span>
                          </div>
                          <div style={{ height: '6px', background: '#1E293B', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${masteryPct}%`, background: barColor, borderRadius: '3px', transition: 'width 0.5s ease' }} />
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--color-text-muted)' }}>
                            <span>{ch.totalConcepts} concepts</span>
                            <span>{ch.criticalConcepts > 0 ? `${ch.criticalConcepts} critical` : `${ch.totalSlips} slips`}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Concept Difficulty Heatmap */}
              <div className="glass-metric-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#FFF' }}>Concept Difficulty Heatmap</h3>
                <p style={{ margin: 0, fontSize: '11px', color: 'var(--color-text-muted)' }}>Sorted by severity. Concepts with the lowest average mastery and highest slip rates are prioritized.</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '500px', overflowY: 'auto' }}>
                  {(classAnalytics.conceptHeatmap || []).map(cm => {
                    const heat = heatConfig[cm.heatLevel] || heatConfig.cold;
                    const masteryBarPct = Math.round(cm.avgMastery * 100);
                    return (
                      <div key={cm.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 14px', background: heat.bg, border: `1px solid ${heat.border}`, borderRadius: '8px' }}>
                        {/* Heat Badge */}
                        <span style={{ fontSize: '8px', fontWeight: 800, textTransform: 'uppercase', color: heat.color, width: '56px', textAlign: 'center', letterSpacing: '0.04em', flexShrink: 0 }}>{heat.label}</span>
                        {/* Concept Info */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '12px', fontWeight: 600, color: '#FFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cm.title}</span>
                            <span style={{ fontSize: '9px', color: 'var(--color-text-muted)', flexShrink: 0 }}>Ch {cm.chapterNum}</span>
                          </div>
                          {cm.prerequisites.length > 0 && (
                            <div style={{ fontSize: '9px', color: '#94A3B8', marginTop: '2px' }}>Prerequisites: {cm.prerequisites.map(p => p.title).join(', ')}</div>
                          )}
                        </div>
                        {/* Mastery Bar */}
                        <div style={{ width: '100px', flexShrink: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--color-text-muted)', marginBottom: '2px' }}>
                            <span>Mastery</span>
                            <span style={{ color: heat.color }}>{masteryBarPct}%</span>
                          </div>
                          <div style={{ height: '4px', background: '#1E293B', borderRadius: '2px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${masteryBarPct}%`, background: heat.color, borderRadius: '2px' }} />
                          </div>
                        </div>
                        {/* Stats */}
                        <div style={{ display: 'flex', gap: '12px', flexShrink: 0, fontSize: '10px' }}>
                          <div style={{ textAlign: 'center' }}>
                            <div style={{ fontWeight: 700, color: '#FFF' }}>{cm.totalSlips}</div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '8px' }}>slips</div>
                          </div>
                          <div style={{ textAlign: 'center' }}>
                            <div style={{ fontWeight: 700, color: '#FFF' }}>{Math.round(cm.strugglingPct * 100)}%</div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '8px' }}>struggling</div>
                          </div>
                          <div style={{ textAlign: 'center' }}>
                            <div style={{ fontWeight: 700, color: '#FFF' }}>{cm.enrolledStudents}</div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '8px' }}>students</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB CONTENT: ASSIGNMENTS & GRADEBOOK */}
      {activeTab === 'assignments' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '24px' }}>
          
          {/* ASSIGNMENT CREATOR */}
          <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px', height: 'fit-content' }}>
            <h3>Create Homework Assignment</h3>
            <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '12px' }}>
              Select specific concept cards to assign to students for active recall evaluation.
            </p>
            <form onSubmit={handleCreateAssignment} style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600 }}>Assignment Title</label>
                <input 
                  type="text" 
                  value={newAssignmentTitle} 
                  onChange={(e) => setNewAssignmentTitle(e.target.value)} 
                  placeholder="e.g. Chapter 3: Conditional Probability Recall"
                  required
                  style={{ padding: '8px', background: '#1E293B', border: '1px solid #334155', borderRadius: '6px', color: '#FFF' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600 }}>Due Date (Optional)</label>
                <input 
                  type="datetime-local" 
                  value={newAssignmentDueDate} 
                  onChange={(e) => setNewAssignmentDueDate(e.target.value)} 
                  style={{ padding: '8px', background: '#1E293B', border: '1px solid #334155', borderRadius: '6px', color: '#FFF' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                  Select Concept Cards ({selectedConceptIds.length} selected)
                </label>
                <div style={{ maxHeight: '250px', overflowY: 'auto', border: '1px solid #334155', borderRadius: '6px', background: '#1E293B', padding: '8px' }}>
                  {allConcepts.length === 0 ? (
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', textAlign: 'center', padding: '16px' }}>
                      No concepts available. Please ingest a chapter first.
                    </div>
                  ) : (
                    allConcepts.map(c => {
                      const isSelected = selectedConceptIds.includes(c.id);
                      return (
                        <label 
                          key={c.id} 
                          style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '8px', 
                            padding: '6px 8px', 
                            cursor: 'pointer', 
                            borderRadius: '4px',
                            background: isSelected ? 'rgba(124, 58, 237, 0.1)' : 'transparent',
                            marginBottom: '2px',
                            fontSize: '12px'
                          }}
                        >
                          <input 
                            type="checkbox" 
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedConceptIds([...selectedConceptIds, c.id]);
                              } else {
                                setSelectedConceptIds(selectedConceptIds.filter(id => id !== c.id));
                              }
                            }}
                          />
                          <div>
                            <span style={{ fontWeight: 600, color: '#FFF' }}>{c.title}</span>
                            <span style={{ color: 'var(--color-text-muted)', marginLeft: '6px', fontSize: '10px' }}>Ch {c.chapterNum}</span>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <button 
                type="submit" 
                disabled={creatingAssignment}
                style={{ padding: '8px 16px', background: 'var(--color-primary)', border: 'none', borderRadius: '6px', color: '#FFF', fontWeight: 600, cursor: 'pointer', alignSelf: 'flex-start' }}
              >
                {creatingAssignment ? 'Creating...' : 'Assign Homework'}
              </button>
            </form>
          </div>

          {/* ASSIGNMENTS LIST & GRADEBOOK */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h3>Assigned Homework Lists</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '300px', overflowY: 'auto' }}>
                {assignments.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '12px' }}>No homework assigned yet.</p>
                ) : (
                  assignments.map(a => {
                    const conceptCount = JSON.parse(a.conceptIds || '[]').length;
                    const submissionCount = a.submissions?.length || 0;
                    const isSelected = selectedAssignmentId === a.id;
                    return (
                      <div 
                        key={a.id} 
                        style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center', 
                          padding: '12px 16px', 
                          background: isSelected ? 'rgba(124, 58, 237, 0.08)' : 'rgba(255,255,255,0.02)', 
                          border: isSelected ? '1px solid rgba(124, 58, 237, 0.4)' : '1px solid #1E293B', 
                          borderRadius: '10px' 
                        }}
                      >
                        <div>
                          <h4 style={{ margin: 0, color: '#FFF', fontSize: '13px', fontWeight: 600 }}>{a.title}</h4>
                          <div style={{ display: 'flex', gap: '12px', fontSize: '10px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                            <span>{conceptCount} Concept Cards</span>
                            <span>{submissionCount} Submissions</span>
                            {a.dueDate && <span>Due: {new Date(a.dueDate).toLocaleDateString()}</span>}
                          </div>
                        </div>
                        <button 
                          onClick={() => {
                            setSelectedAssignmentId(a.id);
                            fetchGradebook(a.id);
                          }}
                          style={{ padding: '6px 12px', background: isSelected ? 'var(--color-primary)' : 'rgba(255,255,255,0.05)', border: '1px solid #334155', borderRadius: '6px', color: '#FFF', cursor: 'pointer', fontSize: '11px' }}
                        >
                          View Gradebook
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* GRADEBOOK DETAILS */}
            {selectedAssignmentId && (
              <div className="glass-metric-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {gradebookLoading ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--color-text-muted)' }}>Loading gradebook details...</div>
                ) : !gradebookDetails ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--color-text-muted)' }}>Select an assignment to view grades.</div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3 style={{ margin: 0 }}>Gradebook: {gradebookDetails.assignment.title}</h3>
                      <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                        {gradebookDetails.submissions.length} total student submissions
                      </span>
                    </div>

                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid #334155', color: 'var(--color-text-muted)' }}>
                            <th style={{ padding: '8px' }}>Student</th>
                            <th style={{ padding: '8px' }}>Email</th>
                            <th style={{ padding: '8px' }}>Score</th>
                            <th style={{ padding: '8px' }}>Submitted At</th>
                            <th style={{ padding: '8px', textAlign: 'right' }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {gradebookDetails.submissions.length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                                No student submissions recorded yet.
                              </td>
                            </tr>
                          ) : (
                            gradebookDetails.submissions.map(sub => (
                              <tr key={sub.id} style={{ borderBottom: '1px solid #1E293B' }}>
                                <td style={{ padding: '8px', color: '#FFF', fontWeight: 600 }}>{sub.user?.name || 'Anonymous Student'}</td>
                                <td style={{ padding: '8px', color: 'var(--color-text-muted)' }}>{sub.user?.email || 'N/A'}</td>
                                <td style={{ padding: '8px' }}>
                                  <span 
                                    className="pill" 
                                    style={{ 
                                      background: sub.score >= 80 ? 'rgba(16, 185, 129, 0.1)' : sub.score >= 50 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)', 
                                      color: sub.score >= 80 ? '#10B981' : sub.score >= 50 ? '#F59E0B' : '#EF4444', 
                                      border: 'none',
                                      fontWeight: 'bold' 
                                    }}
                                  >
                                    {sub.score}%
                                  </span>
                                </td>
                                <td style={{ padding: '8px', color: 'var(--color-text-muted)' }}>
                                  {new Date(sub.createdAt).toLocaleString()}
                                </td>
                                <td style={{ padding: '8px', textAlign: 'right' }}>
                                  <button 
                                    onClick={() => setInspectSubmission(sub)}
                                    style={{ padding: '4px 8px', background: 'rgba(255,255,255,0.05)', border: '1px solid #334155', borderRadius: '4px', color: '#FFF', cursor: 'pointer', fontSize: '10px' }}
                                  >
                                    Inspect Responses
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* INSPECTION MODAL */}
          {inspectSubmission && (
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
                    <h3 style={{ margin: 0 }}>Submission Detail: {inspectSubmission.user?.name || 'Student'}</h3>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Score: {inspectSubmission.score}%</span>
                  </div>
                  <button 
                    onClick={() => setInspectSubmission(null)}
                    style={{ padding: '6px 12px', background: '#334155', border: 'none', borderRadius: '6px', color: '#FFF', cursor: 'pointer' }}
                  >
                    Close
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {Object.entries(JSON.parse(inspectSubmission.gradeReport || '{}')).map(([conceptId, detail]) => {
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
                          <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginBottom: '2px', fontWeight: 700 }}>Student Recall Explanation:</div>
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
      )}
    </div>
  );
}
