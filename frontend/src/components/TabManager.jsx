import React, { useEffect } from 'react';
import { X, Plus, Columns, Minimize2 } from 'lucide-react';

export default function TabManager({ 
  splits, 
  setSplits, 
  activeTabIndices, 
  setActiveTabIndices, 
  activeSplitIndex, 
  setActiveSplitIndex,
  renderTabContent,
  onAddTab
}) {

  // Save layout to localStorage when it changes
  useEffect(() => {
    try {
      localStorage.setItem('obsidian_splits', JSON.stringify(splits));
      localStorage.setItem('obsidian_active_indices', JSON.stringify(activeTabIndices));
      localStorage.setItem('obsidian_active_split', activeSplitIndex.toString());
    } catch (e) {
      console.error('Failed to save tab layout to localStorage', e);
    }
  }, [splits, activeTabIndices, activeSplitIndex]);

  const handleTabClick = (splitIdx, tabIdx) => {
    setActiveSplitIndex(splitIdx);
    const newIndices = [...activeTabIndices];
    newIndices[splitIdx] = tabIdx;
    setActiveTabIndices(newIndices);
  };

  const handleCloseTab = (splitIdx, tabIdx, e) => {
    e.stopPropagation();
    
    const newSplits = splits.map((cols, sIdx) => {
      if (sIdx !== splitIdx) return cols;
      return cols.filter((_, tIdx) => tIdx !== tabIdx);
    });

    // Check if column is now empty
    const columnIsEmpty = newSplits[splitIdx].length === 0;

    if (columnIsEmpty && newSplits.length > 1) {
      // Remove split column entirely
      const filteredSplits = newSplits.filter((_, sIdx) => sIdx !== splitIdx);
      const filteredIndices = activeTabIndices.filter((_, sIdx) => sIdx !== splitIdx);
      
      setSplits(filteredSplits);
      setActiveTabIndices(filteredIndices);
      setActiveSplitIndex(Math.max(0, splitIdx - 1));
    } else {
      // Keep column, adjust active index
      const currentActiveIdx = activeTabIndices[splitIdx];
      let newActiveIdx = currentActiveIdx;
      
      if (currentActiveIdx >= newSplits[splitIdx].length) {
        newActiveIdx = Math.max(0, newSplits[splitIdx].length - 1);
      }
      
      const newIndices = [...activeTabIndices];
      newIndices[splitIdx] = newActiveIdx;

      setSplits(newSplits);
      setActiveTabIndices(newIndices);
    }
  };

  const handleSplit = (splitIdx) => {
    if (splits.length >= 2) return; // Limit to 2 splits for clean UI

    const activeTab = splits[splitIdx][activeTabIndices[splitIdx]];
    if (!activeTab) return;

    // Create a new column with the active tab copied
    const newSplits = [...splits, [ { ...activeTab } ]];
    const newIndices = [...activeTabIndices, 0];

    setSplits(newSplits);
    setActiveTabIndices(newIndices);
    setActiveSplitIndex(newSplits.length - 1);
  };

  const handleMerge = () => {
    if (splits.length <= 1) return;

    // Merge all tabs into the first split column
    const allTabs = splits.reduce((acc, col) => [...acc, ...col], []);
    
    // Remove duplicates by ID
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
  };

  return (
    <div className="obsidian-workspace-center">
      {splits.map((columnTabs, splitIdx) => {
        const activeTabIdx = activeTabIndices[splitIdx] || 0;
        const activeTab = columnTabs[activeTabIdx];

        return (
          <div 
            key={splitIdx} 
            className={`split-column ${activeSplitIndex === splitIdx ? 'active-split' : ''}`}
            onClick={() => setActiveSplitIndex(splitIdx)}
            style={{ 
              borderLeft: splitIdx > 0 ? '1px solid var(--color-border)' : 'none',
              boxShadow: activeSplitIndex === splitIdx ? 'inset 0 0 0 1px var(--color-primary-highlight)' : 'none'
            }}
          >
            {/* Tab Header Bar */}
            <div className="workspace-tabs-header">
              {columnTabs.map((tab, tabIdx) => {
                const isActive = tabIdx === activeTabIdx;
                return (
                  <button
                    key={tabIdx}
                    className={`tab-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleTabClick(splitIdx, tabIdx)}
                  >
                    <span>{tab.title || 'Untitled'}</span>
                    <span 
                      className="tab-close-btn" 
                      onClick={(e) => handleCloseTab(splitIdx, tabIdx, e)}
                    >
                      <X size={12} />
                    </span>
                  </button>
                );
              })}

              {/* Tab Header Buttons */}
              <button 
                className="tab-add-btn" 
                title="Open New Concept"
                onClick={() => onAddTab && onAddTab(splitIdx)}
              >
                <Plus size={16} />
              </button>

              {splits.length === 1 ? (
                <button 
                  className="tab-split-btn" 
                  title="Split Vertically"
                  onClick={() => handleSplit(splitIdx)}
                >
                  <Columns size={15} />
                </button>
              ) : (
                <button 
                  className="tab-split-btn" 
                  title="Merge Panes"
                  onClick={handleMerge}
                >
                  <Minimize2 size={15} />
                </button>
              )}
            </div>

            {/* Tab Content Area */}
            <div className="workspace-tab-content">
              {activeTab ? renderTabContent(activeTab, splitIdx) : (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                  No active tab. Open a concept note from the explorer sidebar.
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
