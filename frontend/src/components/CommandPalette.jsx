import React, { useState, useEffect, useRef } from 'react';
import { Search, Terminal, FileText, Layout, Play, HelpCircle } from 'lucide-react';

export default function CommandPalette({ isOpen, onClose, concepts, onSelectConcept, onExecuteAction }) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);

  // Build the list of executable commands/actions
  const systemActions = [
    { id: 'open-graph', title: 'Open Global Graph View', category: 'Navigation', icon: <Terminal size={16} />, action: 'open-graph' },
    { id: 'open-study', title: 'Open Study Review Deck', category: 'Navigation', icon: <Play size={16} />, action: 'open-study' },
    { id: 'open-qa', title: 'Open AI Tutor Q&A', category: 'Navigation', icon: <HelpCircle size={16} />, action: 'open-qa' },
    { id: 'split-vertical', title: 'Split Screen Vertically', category: 'Layout', icon: <Layout size={16} />, action: 'split-vertical' },
    { id: 'merge-splits', title: 'Merge Splits (Single Column)', category: 'Layout', icon: <Layout size={16} />, action: 'merge-splits' },
    { id: 'create-concept', title: 'Create New Concept Note', category: 'Actions', icon: <FileText size={16} />, action: 'create-concept' },
  ];

  // Map concepts to palette items
  const conceptItems = concepts.map(c => ({
    id: `concept-${c.id}`,
    title: c.title || 'Untitled Concept',
    subtitle: `Chapter ${c.chapterNum || c.chapter_num || 'General'}`,
    category: 'Concepts',
    icon: <FileText size={16} />,
    concept: c
  }));

  const allItems = [...systemActions, ...conceptItems];

  // Filter items based on query
  const filteredItems = allItems.filter(item => 
    item.title.toLowerCase().includes(query.toLowerCase()) || 
    (item.subtitle && item.subtitle.toLowerCase().includes(query.toLowerCase())) ||
    item.category.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Handle key navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % Math.max(1, filteredItems.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          handleSelect(filteredItems[selectedIndex]);
        }
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex]);

  const handleSelect = (item) => {
    if (item.action) {
      onExecuteAction(item.action);
    } else if (item.concept) {
      onSelectConcept(item.concept);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="command-palette-backdrop" onClick={onClose}>
      <div className="command-palette-modal" onClick={e => e.stopPropagation()}>
        <div className="command-palette-input-wrapper">
          <Search size={20} className="text-muted" />
          <input
            ref={inputRef}
            type="text"
            className="command-palette-input"
            placeholder="Type a command or search notes..."
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
        </div>
        
        <div className="command-palette-list">
          {filteredItems.length === 0 ? (
            <div className="command-palette-empty">No results found for "{query}"</div>
          ) : (
            filteredItems.map((item, idx) => (
              <div
                key={item.id}
                className={`command-item ${idx === selectedIndex ? 'selected' : ''}`}
                onClick={() => handleSelect(item)}
                onMouseEnter={() => setSelectedIndex(idx)}
              >
                {item.icon}
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <span className="command-item-title">{item.title}</span>
                  {item.subtitle && (
                    <span style={{ fontSize: '10px', opacity: 0.6 }}>{item.subtitle}</span>
                  )}
                </div>
                <span className="command-item-shortcut">{item.category}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
