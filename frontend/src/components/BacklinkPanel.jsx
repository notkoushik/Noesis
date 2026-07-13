import React, { useMemo } from 'react';
import { ArrowLeftRight, Link, Link2Off, Compass } from 'lucide-react';

export default function BacklinkPanel({ activeConcept, bookGraph, onSelectConcept }) {
  if (!activeConcept) {
    return (
      <div className="right-sidebar-panel">
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          Select a concept note to view links and backlinks.
        </div>
      </div>
    );
  }

  const nodes = bookGraph?.nodes || [];
  const edges = bookGraph?.edges || [];

  function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // 1. Get incoming links (Backlinks)
  const backlinks = useMemo(() => {
    return edges
      .filter(edge => edge.target_id === activeConcept.id)
      .map(edge => nodes.find(n => n.id === edge.source_id))
      .filter(Boolean);
  }, [edges, nodes, activeConcept.id]);

  // 2. Get outgoing links
  const outgoingLinks = useMemo(() => {
    return edges
      .filter(edge => edge.source_id === activeConcept.id)
      .map(edge => nodes.find(n => n.id === edge.target_id))
      .filter(Boolean);
  }, [edges, nodes, activeConcept.id]);

  // 3. Get unlinked mentions
  const unlinkedMentions = useMemo(() => {
    const list = [];
    const currentTitle = (activeConcept.title || '').trim();
    if (currentTitle.length > 3) {
      try {
        const searchRegex = new RegExp(`\\b${escapeRegExp(currentTitle)}\\b`, 'i');
        const linkRegex = new RegExp(`\\[\\[${escapeRegExp(currentTitle)}(?:\\|[^\\]]+)?\\]\\]`, 'i');

        nodes.forEach(node => {
          if (node.id === activeConcept.id) return;
          const infoText = node.info || '';
          if (searchRegex.test(infoText) && !linkRegex.test(infoText)) {
            const matchIdx = infoText.toLowerCase().indexOf(currentTitle.toLowerCase());
            const start = Math.max(0, matchIdx - 30);
            const end = Math.min(infoText.length, matchIdx + currentTitle.length + 30);
            let snippet = infoText.slice(start, end).replace(/\n/g, ' ');
            if (start > 0) snippet = '...' + snippet;
            if (end < infoText.length) snippet = snippet + '...';

            list.push({
              node,
              snippet
            });
          }
        });
      } catch (e) {
        console.warn("Invalid RegExp in backlink panel:", e.message);
      }
    }
    return list;
  }, [nodes, activeConcept.id, activeConcept.title]);

  return (
    <div className="right-sidebar-panel">
      <div className="sidebar-panel-header">
        <Compass size={16} />
        <span>References</span>
      </div>

      {/* Backlinks */}
      <div className="backlink-section">
        <div className="backlink-section-title">
          <ArrowLeftRight size={12} style={{ display: 'inline', marginRight: '6px' }} />
          Backlinks ({backlinks.length})
        </div>
        <div className="backlink-list">
          {backlinks.length === 0 ? (
            <span style={{ fontSize: '12px', color: 'var(--color-text-faint)', fontStyle: 'italic' }}>
              No incoming links
            </span>
          ) : (
            backlinks.map(node => (
              <button 
                key={node.id} 
                className="backlink-item-link"
                onDoubleClick={() => onSelectConcept(node)}
                draggable={true}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", `[[${node.title || 'Untitled Concept'}]]`);
                }}
                style={{ cursor: 'grab' }}
              >
                {node.title}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Outgoing Links */}
      <div className="backlink-section">
        <div className="backlink-section-title">
          <Link size={12} style={{ display: 'inline', marginRight: '6px' }} />
          Outgoing Links ({outgoingLinks.length})
        </div>
        <div className="backlink-list">
          {outgoingLinks.length === 0 ? (
            <span style={{ fontSize: '12px', color: 'var(--color-text-faint)', fontStyle: 'italic' }}>
              No outgoing links
            </span>
          ) : (
            outgoingLinks.map(node => (
              <button 
                key={node.id} 
                className="backlink-item-link"
                onDoubleClick={() => onSelectConcept(node)}
                draggable={true}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", `[[${node.title || 'Untitled Concept'}]]`);
                }}
                style={{ cursor: 'grab' }}
              >
                {node.title}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Unlinked Mentions */}
      <div className="backlink-section" style={{ borderBottom: 'none' }}>
        <div className="backlink-section-title">
          <Link2Off size={12} style={{ display: 'inline', marginRight: '6px' }} />
          Unlinked Mentions ({unlinkedMentions.length})
        </div>
        <div className="unlinked-mentions-container">
          {unlinkedMentions.length === 0 ? (
            <span style={{ fontSize: '12px', color: 'var(--color-text-faint)', fontStyle: 'italic' }}>
              No unlinked mentions
            </span>
          ) : (
            unlinkedMentions.map(({ node, snippet }) => (
              <div 
                key={node.id} 
                className="unlinked-mention-card"
                onDoubleClick={() => onSelectConcept(node)}
                draggable={true}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", `[[${node.title || 'Untitled Concept'}]]`);
                }}
                style={{ cursor: 'grab' }}
              >
                <div className="unlinked-mention-title">{node.title}</div>
                <div className="unlinked-mention-context">{snippet}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
