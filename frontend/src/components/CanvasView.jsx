import React, { useCallback, useState, useEffect } from 'react';
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  Panel,
  MarkerType,
  Handle,
  Position,
  getBezierPath,
  EdgeLabelRenderer,
  BaseEdge,
  NodeResizer
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { 
  Plus, 
  Trash2, 
  Edit, 
  Check, 
  X,
  FileText, 
  Grid, 
  ExternalLink,
  Search,
  Network,
  Workflow,
  Brain
} from 'lucide-react';
import MathMarkdown from './MathMarkdown';

// Preset colors mapped to standard theme styles and categories
const PRESET_COLORS = {
  '1': { border: '#38bdf8', bg: 'rgba(56, 189, 248, 0.08)', label: 'Study/Review' }, // Blue
  '2': { border: '#fb923c', bg: 'rgba(251, 146, 60, 0.08)', label: 'Formula/Axiom' }, // Orange
  '3': { border: '#a78bfa', bg: 'rgba(167, 139, 250, 0.08)', label: 'Concept/Topic' }, // Purple
  '4': { border: '#34d399', bg: 'rgba(52, 211, 153, 0.08)', label: 'Fact/Solved' }, // Green
  '5': { border: '#f87171', bg: 'rgba(248, 113, 113, 0.08)', label: 'Problem/Question' }, // Red
  '6': { border: '#a2a1a8', bg: 'rgba(162, 161, 168, 0.08)', label: 'General/Draft' }  // Grey
};

// Helper to prevent React Flow from capturing pointer/mouse events inside inputs and buttons
const stopEventPropagation = (e) => {
  e.stopPropagation();
};

// ── CUSTOM TEXT CARD NODE ──
const TextCardNode = ({ data, id }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(data.title || '');
  const [text, setText] = useState(data.text || '');
  const [colorIdx, setColorIdx] = useState(data.color || '3');
  const [showColorDropdown, setShowColorDropdown] = useState(false);

  const [revealed, setRevealed] = useState(false);
  const studyMode = data.studyMode || false;

  useEffect(() => {
    if (!studyMode) {
      setRevealed(false);
    }
  }, [studyMode]);

  useEffect(() => {
    if (data.title !== undefined) setTitle(data.title);
    if (data.text !== undefined) setText(data.text);
    if (data.color !== undefined) setColorIdx(data.color);
  }, [data.title, data.text, data.color]);

  const colorStyle = PRESET_COLORS[colorIdx] || PRESET_COLORS['3'];
  const shape = data.shape || 'rectangle';
  const shapeClass = shape === 'circle' ? 'shape-circle' : shape === 'rhombus' ? 'shape-rhombus' : '';
  const isShape = shape === 'circle' || shape === 'rhombus';

  const handleSave = () => {
    setIsEditing(false);
    data.onUpdate(id, { title, text, color: colorIdx });
  };

  const handleColorChange = (idx) => {
    setColorIdx(idx);
    data.onUpdate(id, { color: idx });
  };

  const shapeStyle = {
    '--node-border-color': colorStyle.border,
    '--node-bg': `linear-gradient(135deg, var(--color-surface), ${colorStyle.bg})`,
    '--node-shadow-color': colorStyle.bg,
    cursor: 'pointer'
  };

  return (
    <div 
      className={`canvas-card-node ${shapeClass}`}
      onDoubleClick={(e) => { e.stopPropagation(); setIsEditing(true); }}
      style={shapeStyle}
    >
      {/* React Flow Handles */}
      <Handle type="target" position={Position.Left} style={{ background: colorStyle.border }} />
      <Handle type="source" position={Position.Right} style={{ background: colorStyle.border }} />
      <Handle type="target" position={Position.Top} style={{ background: colorStyle.border }} />
      <Handle type="source" position={Position.Bottom} style={{ background: colorStyle.border }} />

      {!isShape && (
        <>
          <div className="canvas-node-header">
            {isEditing ? (
              <input 
                type="text" 
                value={title} 
                onChange={(e) => setTitle(e.target.value)}
                onPointerDown={stopEventPropagation}
                onMouseDown={stopEventPropagation}
                className="canvas-node-title-input nodrag"
                style={{ borderBottom: `1px solid ${colorStyle.border}` }}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span className="canvas-node-title" style={{ color: colorStyle.border }}>{title}</span>
                <span className="canvas-node-badge" style={{ 
                  fontSize: '8px', 
                  fontWeight: '600',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  padding: '1px 5px', 
                  borderRadius: '4px',
                  width: 'fit-content',
                  backgroundColor: colorStyle.bg, 
                  color: colorStyle.border, 
                  border: `1px solid ${colorStyle.border}`,
                  marginTop: '2px'
                }}>
                  {colorStyle.label}
                </span>
              </div>
            )}

            <div className="canvas-node-actions nodrag">
              {isEditing ? (
                <button 
                  className="canvas-node-btn" 
                  onClick={(e) => { e.stopPropagation(); handleSave(); }} 
                  onPointerDown={stopEventPropagation}
                  onMouseDown={stopEventPropagation}
                  title="Save changes"
                >
                  <Check size={12} />
                </button>
              ) : (
                <button 
                  className="canvas-node-btn" 
                  onClick={(e) => { e.stopPropagation(); setIsEditing(true); }} 
                  onPointerDown={stopEventPropagation}
                  onMouseDown={stopEventPropagation}
                  title="Edit text"
                >
                  <Edit size={12} />
                </button>
              )}
              <button 
                className="canvas-node-btn hover-danger" 
                onClick={(e) => { e.stopPropagation(); data.onDelete(id); }} 
                onPointerDown={stopEventPropagation}
                onMouseDown={stopEventPropagation}
                title="Delete node"
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>

          <div className="canvas-node-content">
            {isEditing ? (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onPointerDown={stopEventPropagation}
                onMouseDown={stopEventPropagation}
                className="canvas-node-textarea nodrag"
                placeholder="Type markdown / LaTeX here..."
              />
            ) : studyMode && !revealed ? (
              <div 
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '16px 0',
                  minHeight: '60px',
                  cursor: 'pointer',
                  background: 'var(--color-surface-offset)',
                  borderRadius: '6px',
                  border: `1px dashed ${colorStyle.border}`
                }}
                onClick={() => setRevealed(true)}
              >
                <span style={{ fontSize: '16px' }}>❓</span>
                <span style={{ fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.05em', color: colorStyle.border, fontWeight: 'bold' }}>
                  Click to Reveal
                </span>
              </div>
            ) : (
              <div style={{ padding: '4px 0', minHeight: '60px' }}>
                <MathMarkdown text={text || '*Double click edit to add content*'} />
              </div>
            )}
          </div>

          {isEditing && (
            <div className="canvas-color-picker-container nodrag" style={{ position: 'relative', marginTop: '10px' }}>
              <label style={{ fontSize: '9px', color: 'var(--color-text-faint)', display: 'block', marginBottom: '4px' }}>
                Card Category:
              </label>
              <div 
                onClick={(e) => { e.stopPropagation(); setShowColorDropdown(!showColorDropdown); }}
                onPointerDown={stopEventPropagation}
                onMouseDown={stopEventPropagation}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  background: 'var(--color-surface-offset)',
                  border: `1px solid ${colorStyle.border}`,
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ backgroundColor: colorStyle.border, width: '8px', height: '8px', borderRadius: '50%' }} />
                  <span style={{ fontSize: '11px', fontWeight: '500' }}>{colorStyle.label}</span>
                </div>
                <span style={{ fontSize: '8px', color: 'var(--color-text-faint)' }}>▼</span>
              </div>

              {showColorDropdown && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  marginTop: '4px',
                  background: 'var(--color-surface-dynamic)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid var(--color-border-strong)',
                  borderRadius: '6px',
                  zIndex: 9999,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                  maxHeight: '150px',
                  overflowY: 'auto'
                }}>
                  {Object.keys(PRESET_COLORS).map((idx) => (
                    <div
                      key={idx}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleColorChange(idx);
                        setShowColorDropdown(false);
                      }}
                      onPointerDown={stopEventPropagation}
                      onMouseDown={stopEventPropagation}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 10px',
                        cursor: 'pointer',
                        fontSize: '11px',
                        color: 'var(--color-text)',
                        background: colorIdx === idx ? 'rgba(255,255,255,0.06)' : 'transparent',
                        borderBottom: '1px solid var(--color-divider)'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = colorIdx === idx ? 'rgba(255,255,255,0.06)' : 'transparent'}
                    >
                      <div style={{ backgroundColor: PRESET_COLORS[idx].border, width: '8px', height: '8px', borderRadius: '50%' }} />
                      <span>{PRESET_COLORS[idx].label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {isShape && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          textAlign: 'center',
          overflow: 'hidden',
          fontSize: '11px',
          color: 'var(--color-text)',
          padding: '10px'
        }}>
          {studyMode && !revealed ? (
            <div 
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                cursor: 'pointer',
                width: '100%',
                height: '100%'
              }}
              onClick={() => setRevealed(true)}
            >
              <span style={{ fontSize: '18px' }}>❓</span>
              <span style={{ fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.05em', color: colorStyle.border, fontWeight: 'bold' }}>
                Reveal
              </span>
            </div>
          ) : (
            <MathMarkdown text={text || '(Click edit to add content)'} />
          )}
        </div>
      )}

      {/* Floating popup editor container above shape nodes when editing */}
      {isEditing && isShape && (
        <div 
          className="glass-card nodrag" 
          onPointerDown={stopEventPropagation}
          onMouseDown={stopEventPropagation}
          onClick={stopEventPropagation}
          style={{
            position: 'absolute',
            bottom: '115%',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '280px',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border-strong)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-xl), 0 0 20px rgba(0,0,0,0.15)',
            padding: '14px',
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            pointerEvents: 'all'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-divider)', paddingBottom: '6px' }}>
            <span style={{ fontSize: '10px', fontWeight: 'bold', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Edit Shape Content
            </span>
            <span style={{ fontSize: '9px', fontWeight: '600', color: colorStyle.border, textTransform: 'uppercase' }}>
              {shape}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '9px', color: 'var(--color-text-muted)' }}>Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onPointerDown={stopEventPropagation}
              onMouseDown={stopEventPropagation}
              placeholder="Enter title..."
              style={{
                padding: '6px 8px',
                fontSize: '11px',
                background: 'var(--color-surface-offset)',
                border: '1px solid var(--color-border)',
                borderRadius: '4px',
                color: 'var(--color-text)',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '9px', color: 'var(--color-text-muted)' }}>Content / Formula</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPointerDown={stopEventPropagation}
              onMouseDown={stopEventPropagation}
              placeholder="Type text or LaTeX..."
              style={{
                padding: '8px',
                fontSize: '11px',
                background: 'var(--color-surface-offset)',
                border: '1px solid var(--color-border)',
                borderRadius: '4px',
                color: 'var(--color-text)',
                outline: 'none',
                resize: 'none',
                height: '70px',
                fontFamily: 'inherit',
                lineHeight: '1.4'
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              {Object.keys(PRESET_COLORS).map((idx) => (
                <button
                  key={idx}
                  onClick={(e) => { e.stopPropagation(); setColorIdx(idx); }}
                  onPointerDown={stopEventPropagation}
                  onMouseDown={stopEventPropagation}
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    background: PRESET_COLORS[idx].border,
                    border: colorIdx === idx ? '2px solid var(--color-text)' : '1px solid transparent',
                    cursor: 'pointer',
                    padding: 0
                  }}
                  title={PRESET_COLORS[idx].label}
                />
              ))}
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={(e) => { e.stopPropagation(); setIsEditing(false); }}
                onPointerDown={stopEventPropagation}
                onMouseDown={stopEventPropagation}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-error)',
                  fontSize: '11px',
                  fontWeight: 'bold',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); handleSave(); }}
                onPointerDown={stopEventPropagation}
                onMouseDown={stopEventPropagation}
                style={{
                  background: 'var(--color-primary)',
                  border: 'none',
                  borderRadius: '4px',
                  color: 'white',
                  fontSize: '11px',
                  fontWeight: 'bold',
                  padding: '4px 10px',
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-glow)'
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Read Mode Floating Header & Actions sibling - outside the shape container */}
      {!isEditing && isShape && (
        <div className="canvas-node-floating-header nodrag" style={{
          position: 'absolute',
          bottom: '105%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '180px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '4px',
          zIndex: 10,
          pointerEvents: 'all'
        }}>
          <span style={{ fontSize: '11px', fontWeight: 'bold', color: colorStyle.border, textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}>
            {title}
          </span>
          <span style={{ 
            fontSize: '8px', 
            fontWeight: '600',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            padding: '2px 6px', 
            borderRadius: '4px',
            backgroundColor: colorStyle.bg, 
            color: colorStyle.border, 
            border: `1px solid ${colorStyle.border}`,
            boxShadow: '0 2px 6px rgba(0,0,0,0.4)'
          }}>
            {colorStyle.label}
          </span>
          <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
            <button 
              style={{
                background: 'var(--color-surface-dynamic)',
                border: `1px solid ${colorStyle.border}`,
                color: 'var(--color-text)',
                borderRadius: '4px',
                width: '24px',
                height: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
                transition: 'all 0.2s'
              }}
              onClick={(e) => { e.stopPropagation(); setIsEditing(true); }} 
              onPointerDown={stopEventPropagation}
              onMouseDown={stopEventPropagation}
              title="Edit text"
            >
              <Edit size={12} />
            </button>
            <button 
              style={{
                background: 'var(--color-surface-dynamic)',
                border: `1px solid ${colorStyle.border}`,
                color: 'var(--color-text)',
                borderRadius: '4px',
                width: '24px',
                height: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
                transition: 'all 0.2s'
              }}
              className="hover-danger"
              onClick={(e) => { e.stopPropagation(); data.onDelete && data.onDelete(id); }} 
              onPointerDown={stopEventPropagation}
              onMouseDown={stopEventPropagation}
              title="Delete node"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Study Mode: Self-Testing Recall Rating Panel */}
      {studyMode && revealed && !isEditing && (
        <div className="canvas-shape-toolbar glass-card nodrag" style={{
          position: 'absolute',
          top: '105%',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '4px 8px',
          borderRadius: '12px',
          background: 'var(--color-surface-dynamic)',
          border: '1px solid var(--color-border)',
          zIndex: 99999,
          boxShadow: '0 4px 10px rgba(0,0,0,0.4)',
          pointerEvents: 'all'
        }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleColorChange('5'); // Red category (Needs Review)
              setRevealed(false);
            }}
            onPointerDown={stopEventPropagation}
            onMouseDown={stopEventPropagation}
            style={{
              background: '#ef4444',
              border: 'none',
              borderRadius: '4px',
              color: 'white',
              fontSize: '9px',
              padding: '3px 8px',
              cursor: 'pointer',
              fontWeight: 'bold',
              transition: 'transform 0.1s'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
          >
            Needs Review
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleColorChange('4'); // Green category (Mastered)
              setRevealed(false);
            }}
            onPointerDown={stopEventPropagation}
            onMouseDown={stopEventPropagation}
            style={{
              background: '#22c55e',
              border: 'none',
              borderRadius: '4px',
              color: 'white',
              fontSize: '9px',
              padding: '3px 8px',
              cursor: 'pointer',
              fontWeight: 'bold',
              transition: 'transform 0.1s'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
          >
            Mastered
          </button>
        </div>
      )}
    </div>
  );
};

// ── CUSTOM FILE / NOTE EMBED NODE ──
const FileCardNode = ({ data, id }) => {
  const colorStyle = PRESET_COLORS[data.color || '1'];

  return (
    <div 
      className="canvas-card-node"
      style={{
        borderColor: colorStyle.border,
        background: `linear-gradient(135deg, var(--color-surface), ${colorStyle.bg})`,
        boxShadow: `0 4px 20px -4px ${colorStyle.bg}`
      }}
    >
      <Handle type="target" position={Position.Left} style={{ background: colorStyle.border }} />
      <Handle type="source" position={Position.Right} style={{ background: colorStyle.border }} />
      <Handle type="target" position={Position.Top} style={{ background: colorStyle.border }} />
      <Handle type="source" position={Position.Bottom} style={{ background: colorStyle.border }} />

      <div className="canvas-node-header">
        <span className="canvas-node-title" style={{ color: colorStyle.border, display: 'flex', alignItems: 'center', gap: '4px' }}>
          <FileText size={11} />
          {data.title || 'Note Link'}
        </span>
        <div className="canvas-node-actions nodrag">
          <button 
            className="canvas-node-btn" 
            onClick={() => data.onSelectChapter && data.onSelectChapter(data.chapterNum)} 
            title="Open Notes Document"
          >
            <ExternalLink size={12} />
          </button>
          <button className="canvas-node-btn hover-danger" onClick={() => data.onDelete(id)} title="Delete node">
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div className="canvas-node-content" style={{ fontSize: '11px', color: 'var(--color-text-muted)', lineHeight: '1.4' }}>
        <MathMarkdown text={data.text || '*Embedded chapter notes*'} />
      </div>
    </div>
  );
};

// ── CUSTOM VISUAL GROUP CONTAINER NODE ──
// ── CUSTOM VISUAL GROUP CONTAINER NODE ──
const GroupCardNode = ({ data, id, selected }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [label, setLabel] = useState(data.label || 'Group Category');
  const [colorIdx, setColorIdx] = useState(data.color || '3');

  const colorStyle = PRESET_COLORS[colorIdx] || PRESET_COLORS['3'];

  useEffect(() => {
    if (data.color) {
      setColorIdx(data.color);
    }
  }, [data.color]);

  const handleSave = () => {
    setIsEditing(false);
    data.onUpdate(id, { label, color: colorIdx });
  };

  const handleColorChange = (idx) => {
    setColorIdx(idx);
    data.onUpdate(id, { label, color: idx });
  };

  return (
    <>
      <NodeResizer 
        color={colorStyle.border} 
        minWidth={150} 
        minHeight={100} 
        isVisible={selected} 
      />
      <div 
        className="canvas-group-node"
        style={{
          border: `2px dashed ${colorStyle.border}`,
          background: `${colorStyle.bg.replace('0.08', '0.015')}`
        }}
      >
        <div 
          className="canvas-group-label nodrag"
          style={{
            borderColor: colorStyle.border,
            background: 'var(--color-surface)',
            color: 'var(--color-text)',
            pointerEvents: 'all'
          }}
        >
          {isEditing ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input 
                type="text" 
                value={label} 
                onChange={(e) => setLabel(e.target.value)}
                onBlur={handleSave}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                className="canvas-group-input"
                style={{ width: '120px' }}
                autoFocus
              />
              <div style={{ display: 'flex', gap: '3px', marginRight: '4px' }}>
                {Object.keys(PRESET_COLORS).map((idx) => (
                  <button
                    key={idx}
                    onClick={() => handleColorChange(idx)}
                    style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: PRESET_COLORS[idx].border,
                      border: colorIdx === idx ? '1px solid white' : 'none',
                      cursor: 'pointer',
                      padding: 0
                    }}
                    title={PRESET_COLORS[idx].label}
                  />
                ))}
              </div>
              <button 
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-success)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center'
                }}
                onClick={handleSave}
              >
                <Check size={10} />
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontWeight: '800' }}>{label}</span>
              <button 
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-text-faint)',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center'
                }}
                onClick={() => setIsEditing(true)}
              >
                <Edit size={10} />
              </button>
              <button 
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-error)',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center'
                }}
                onClick={() => data.onDelete(id)}
              >
                <Trash2 size={10} />
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

// ── CUSTOM CONNECTION EDGE WITH INSERTION POINT ──
const CustomEdge = ({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data
}) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetPosition,
    targetX,
    targetY,
  });

  const [showMenu, setShowMenu] = useState(false);
  const arrowMarkerId = `canvas-arrow-${id}`;

  const handleInsert = (shape) => {
    setShowMenu(false);
    if (data && data.onInsertNode) {
      data.onInsertNode(id, source, target, labelX, labelY, shape);
    }
  };

  const handleDelete = () => {
    setShowMenu(false);
    if (data && data.onDeleteEdge) {
      data.onDeleteEdge(id);
    }
  };

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        interactionWidth={24}
        className="canvas-edge-hit-area"
        style={{
          stroke: 'transparent',
          strokeWidth: 1,
          opacity: 0,
        }}
      />
      <EdgeLabelRenderer>
        <>
          <svg className="canvas-connection-overlay" aria-hidden="true">
            <defs>
              <marker
                id={arrowMarkerId}
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="var(--color-text-faint, #ffffff)" />
              </marker>
            </defs>
            <path
              d={edgePath}
              className="canvas-connection-path"
              markerEnd={`url(#${arrowMarkerId})`}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
              zIndex: 2
            }}
            className="nodrag nopan"
          >
            {showMenu ? (
              <div className="canvas-edge-menu glass-card">
                <button onClick={() => handleInsert('rectangle')} title="Insert Note Card">
                  + Card
                </button>
                <button onClick={() => handleInsert('circle')} title="Insert Concept Circle">
                  + Circle
                </button>
                <button onClick={() => handleInsert('rhombus')} title="Insert Rhombus">
                  + Rhombus
                </button>
                <button onClick={handleDelete} className="delete" title="Delete Connection Line">
                  🗑 Delete
                </button>
                <button onClick={() => setShowMenu(false)} className="close">
                  × Cancel
                </button>
              </div>
            ) : (
              <button 
                className="canvas-edge-add-btn"
                onClick={() => setShowMenu(true)}
                title="Insert node midstream"
              >
                +
              </button>
            )}
          </div>
        </>
      </EdgeLabelRenderer>
    </>
  );
};


// Register custom nodes & edges with React Flow
const nodeTypes = {
  textNode: TextCardNode,
  fileNode: FileCardNode,
  groupNode: GroupCardNode
};

const edgeTypes = {
  customEdge: CustomEdge
};

export default function CanvasView({ activeBookId, activeBookTitle, chapters, onSelectChapter }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [gridType, setGridType] = useState('dots'); // 'dots' | 'lines' | 'none'

  const [activeCanvasId, setActiveCanvasId] = useState('global');
  const [studyMode, setStudyMode] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [paletteSelectedIndex, setPaletteSelectedIndex] = useState(0);

  const templates = React.useMemo(() => [
    { id: 'mindmap', title: 'Concept Mind Map', description: 'Core topic connected to cardinal sub-branches.' },
    { id: 'derivation', title: 'Formula Derivation Chain', description: 'Sequential axioms and decision/validation diamonds.' },
    { id: 'recall', title: 'Active Recall Grid', description: 'Self-testing layout with standard probability theorem cards.' }
  ], []);

  const filteredTemplates = React.useMemo(() => {
    return templates.filter(t => 
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.description.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [templates, searchQuery]);

  // Refs and callbacks to handle child node dragging inside group nodes
  const groupDragStartPosRef = React.useRef({ x: 0, y: 0 });
  const childInitialPositionsRef = React.useRef([]);

  const handleNodeDragStart = useCallback((event, node) => {
    if (node.type === 'groupNode') {
      groupDragStartPosRef.current = { x: node.position.x, y: node.position.y };
      
      const width = node.width || 450;
      const height = node.height || 320;
      
      const groupBounds = {
        left: node.position.x,
        right: node.position.x + width,
        top: node.position.y,
        bottom: node.position.y + height,
      };

      const children = nodes.filter(n => {
        if (n.id === node.id || n.type === 'groupNode') return false;
        const nx = n.position.x;
        const ny = n.position.y;
        return (
          nx >= groupBounds.left &&
          nx <= groupBounds.right &&
          ny >= groupBounds.top &&
          ny <= groupBounds.bottom
        );
      });

      childInitialPositionsRef.current = children.map(c => ({
        id: c.id,
        x: c.position.x,
        y: c.position.y
      }));
    } else {
      childInitialPositionsRef.current = [];
    }
  }, [nodes]);

  const handleNodeDrag = useCallback((event, node) => {
    if (node.type === 'groupNode' && childInitialPositionsRef.current.length > 0) {
      const dx = node.position.x - groupDragStartPosRef.current.x;
      const dy = node.position.y - groupDragStartPosRef.current.y;

      setNodes((nds) =>
        nds.map((n) => {
          const matchedChild = childInitialPositionsRef.current.find(c => c.id === n.id);
          if (matchedChild) {
            return {
              ...n,
              position: {
                x: matchedChild.x + dx,
                y: matchedChild.y + dy
              }
            };
          }
          return n;
        })
      );
    }
  }, [setNodes]);

  // Node Updates Callbacks
  const handleUpdateNodeData = useCallback((nodeId, updatedData) => {
    setNodes((nds) => 
      nds.map((node) => {
        if (node.id === nodeId) {
          return {
            ...node,
            data: { ...node.data, ...updatedData }
          };
        }
        return node;
      })
    );
  }, [setNodes]);

  const handleDeleteNode = useCallback((nodeId) => {
    setNodes((nds) => nds.filter((node) => node.id !== nodeId));
    setEdges((eds) => eds.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
  }, [setNodes, setEdges]);

  const handleDeleteEdge = useCallback((edgeId) => {
    setEdges((eds) => eds.filter((edge) => edge.id !== edgeId));
  }, [setEdges]);

  const handleEdgesDelete = useCallback((deletedEdges) => {
    const deletedIds = new Set(deletedEdges.map((edge) => edge.id));
    setEdges((eds) => eds.filter((edge) => !deletedIds.has(edge.id)));
  }, [setEdges]);

  // Insert node directly on connection line (splitting edge into two edges with flow preservation)
  const handleInsertNodeMidstream = useCallback((edgeId, sourceId, targetId, x, y, shape) => {
    const newNodeId = `node-${Date.now()}`;
    
    const newNode = {
      id: newNodeId,
      type: 'textNode',
      position: { x: x - 100, y: y - 75 },
      data: {
        title: shape === 'rhombus' ? 'Decision' : shape === 'circle' ? 'Concept' : 'Study Card',
        text: shape === 'rhombus' ? '### Checkpoint\nDetail branch options.' : shape === 'circle' ? '### Concept Formula\nNew definition detail.' : '### Study Card\nDetail topic here.',
        color: shape === 'rhombus' ? '2' : shape === 'circle' ? '4' : '3',
        shape,
        onUpdate: handleUpdateNodeData,
        onDelete: handleDeleteNode
      },
      width: shape === 'rectangle' ? 260 : 150,
      height: shape === 'rectangle' ? undefined : 150
    };

    setNodes((nds) => [...nds, newNode]);
    setEdges((eds) => {
      const filtered = eds.filter((e) => e.id !== edgeId);
      return [
        ...filtered,
        {
          id: `edge-split-1-${Date.now()}`,
          source: sourceId,
          target: newNodeId,
          type: 'customEdge',
          data: { onInsertNode: handleInsertNodeMidstream, onDeleteEdge: handleDeleteEdge },
          style: { stroke: 'var(--color-text-faint, #ffffff)', strokeWidth: 2 },
          markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--color-text-faint, #ffffff)', width: 15, height: 15 }
        },
        {
          id: `edge-split-2-${Date.now()}`,
          source: newNodeId,
          target: targetId,
          type: 'customEdge',
          data: { onInsertNode: handleInsertNodeMidstream, onDeleteEdge: handleDeleteEdge },
          style: { stroke: 'var(--color-text-faint, #ffffff)', strokeWidth: 2 },
          markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--color-text-faint, #ffffff)', width: 15, height: 15 }
        }
      ];
    });
  }, [setNodes, setEdges, handleUpdateNodeData, handleDeleteNode]);

  // Group multiple selected nodes together (drawing a group card surrounding them)
  const handleGroupSelection = useCallback(() => {
    const selectedNodes = nodes.filter(n => n.selected && n.type !== 'groupNode');
    if (selectedNodes.length < 2) return;

    let minX = Infinity, minY = Infinity;
    let maxX = -Infinity, maxY = -Infinity;

    selectedNodes.forEach(n => {
      const x = n.position.x;
      const y = n.position.y;
      const w = n.measured?.width || n.width || 260;
      const h = n.measured?.height || n.height || 150;

      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + w > maxX) maxX = x + w;
      if (y + h > maxY) maxY = y + h;
    });

    const padding = 30;
    const groupX = minX - padding;
    const groupY = minY - padding;
    const groupW = (maxX - minX) + padding * 2;
    const groupH = (maxY - minY) + padding * 2;

    const newGroup = {
      id: `node-${Date.now()}`,
      type: 'groupNode',
      position: { x: groupX, y: groupY },
      data: {
        label: 'New Group',
        color: '3',
        onUpdate: handleUpdateNodeData,
        onDelete: handleDeleteNode
      },
      width: groupW,
      height: groupH
    };

    // Prepend group node to nodes array to make sure it renders underneath the cards
    setNodes((nds) => [newGroup, ...nds.map(n => ({ ...n, selected: false }))]);
  }, [nodes, handleUpdateNodeData, handleDeleteNode, setNodes]);

  // Template injector to prebuild canvas charts/maps
  const injectTemplate = useCallback((templateName) => {
    let newNodes = [];
    let newEdges = [];
    const now = Date.now();

    // Calculate vertical offset to append template below existing nodes
    let offsetY = 0;
    if (nodes.length > 0) {
      let maxY = -Infinity;
      nodes.forEach(n => {
        const y = n.position.y;
        const h = n.measured?.height || n.height || 150;
        if (y + h > maxY) maxY = y + h;
      });
      offsetY = maxY + 100; // 100px gap
    }

    if (templateName === 'mindmap') {
      const centerId = `node-${now}-center`;
      newNodes.push({
        id: centerId,
        type: 'textNode',
        position: { x: 400, y: 250 + offsetY },
        data: {
          title: 'Core Concept',
          text: '### Core Theory\nSummarize the main mathematical or statistical principle here.',
          color: '3',
          shape: 'circle',
          onUpdate: handleUpdateNodeData,
          onDelete: handleDeleteNode
        },
        width: 160,
        height: 160
      });

      const positions = [
        { x: 150, y: 250 + offsetY, label: 'Sub-Topic A', text: '### Definition\nKey axioms and introductory points.' },
        { x: 650, y: 250 + offsetY, label: 'Sub-Topic B', text: '### Formulas\nCore mathematical equations and variables.' },
        { x: 400, y: 50 + offsetY, label: 'Sub-Topic C', text: '### Examples\nPractical problems and applications.' },
        { x: 400, y: 450 + offsetY, label: 'Sub-Topic D', text: '### Exercises\nPractice questions to test understanding.' }
      ];

      positions.forEach((p, idx) => {
        const leafId = `node-${now}-leaf-${idx}`;
        newNodes.push({
          id: leafId,
          type: 'textNode',
          position: { x: p.x, y: p.y },
          data: {
            title: p.label,
            text: p.text,
            color: '1',
            shape: 'rectangle',
            onUpdate: handleUpdateNodeData,
            onDelete: handleDeleteNode
          },
          width: 200
        });

        newEdges.push({
          id: `edge-${now}-${idx}`,
          source: centerId,
          target: leafId,
          type: 'customEdge',
          data: {
            onInsertNode: handleInsertNodeMidstream,
            onDeleteEdge: handleDeleteEdge
          }
        });
      });

    } else if (templateName === 'derivation') {
      const axiomId = `node-${now}-axiom`;
      const checkId = `node-${now}-check`;
      const formulaId = `node-${now}-formula`;

      newNodes.push({
        id: axiomId,
        type: 'textNode',
        position: { x: 100, y: 200 + offsetY },
        data: {
          title: 'Initial Axioms',
          text: '### Given Assumptions\nList the mathematical definitions and preconditions.',
          color: '1',
          shape: 'rectangle',
          onUpdate: handleUpdateNodeData,
          onDelete: handleDeleteNode
        },
        width: 220
      });

      newNodes.push({
        id: checkId,
        type: 'textNode',
        position: { x: 400, y: 200 + offsetY },
        data: {
          title: 'Validate Step',
          text: '### Checkpoint\nDoes the theorem satisfy general boundary conditions?',
          color: '2',
          shape: 'rhombus',
          onUpdate: handleUpdateNodeData,
          onDelete: handleDeleteNode
        },
        width: 160,
        height: 160
      });

      newNodes.push({
        id: formulaId,
        type: 'textNode',
        position: { x: 650, y: 200 + offsetY },
        data: {
          title: 'Derived Formula',
          text: '### Theorem Statement\n$$\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}$$',
          color: '4',
          shape: 'circle',
          onUpdate: handleUpdateNodeData,
          onDelete: handleDeleteNode
        },
        width: 160,
        height: 160
      });

      newEdges.push({
        id: `edge-${now}-1`,
        source: axiomId,
        target: checkId,
        type: 'customEdge',
        data: {
          onInsertNode: handleInsertNodeMidstream,
          onDeleteEdge: handleDeleteEdge
        }
      });

      newEdges.push({
        id: `edge-${now}-2`,
        source: checkId,
        target: formulaId,
        type: 'customEdge',
        data: {
          onInsertNode: handleInsertNodeMidstream,
          onDeleteEdge: handleDeleteEdge
        }
      });

    } else if (templateName === 'recall') {
      const concepts = [
        { title: 'Bayes Theorem', text: '### Bayes Formula\n$$P(A|B) = \\frac{P(B|A)P(A)}{P(B)}$$', color: '3' },
        { title: 'Central Limit Theorem', text: '### CLT Statement\nAs $n \\to \\infty$, the sample mean converges to a Normal distribution.', color: '4' },
        { title: 'Law of Large Numbers', text: '### LLN Statement\nSample average converges to the expected value almost surely (strong) or in probability (weak).', color: '1' },
        { title: 'Markov Inequality', text: '### Bound Statement\nFor a non-negative random variable $X$:\n$$P(X \\ge a) \\le \\frac{E[X]}{a}$$', color: '5' }
      ];

      concepts.forEach((c, idx) => {
        const nodeId = `node-${now}-recall-${idx}`;
        const row = Math.floor(idx / 2);
        const col = idx % 2;

        newNodes.push({
          id: nodeId,
          type: 'textNode',
          position: { x: 150 + col * 360, y: 100 + row * 240 + offsetY },
          data: {
            title: c.title,
            text: c.text,
            color: c.color,
            shape: 'rectangle',
            onUpdate: handleUpdateNodeData,
            onDelete: handleDeleteNode
          },
          width: 290,
          height: undefined
        });
      });
    }

    setNodes((prevNodes) => [...prevNodes, ...newNodes]);
    setEdges((prevEdges) => [...prevEdges, ...newEdges]);
  }, [nodes, handleUpdateNodeData, handleDeleteNode, handleInsertNodeMidstream, handleDeleteEdge, setNodes, setEdges]);

  // Global keydown listeners for whiteboard actions (Ctrl+G to group, Ctrl+Shift+G to ungroup, Ctrl+K for templates picker)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const activeEl = document.activeElement;
      
      // If the Command Palette is open, handle its navigation shortcuts first (even if typing in the search input)
      if (showCommandPalette) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setPaletteSelectedIndex(prev => (prev + 1) % filteredTemplates.length);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setPaletteSelectedIndex(prev => (prev - 1 + filteredTemplates.length) % filteredTemplates.length);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (filteredTemplates[paletteSelectedIndex]) {
            injectTemplate(filteredTemplates[paletteSelectedIndex].id);
            setShowCommandPalette(false);
            setSearchQuery('');
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setShowCommandPalette(false);
        }
        return;
      }

      // Bypass shortcut checks if typing inside an active editor input
      if (
        activeEl && 
        (activeEl.tagName === 'INPUT' || 
         activeEl.tagName === 'TEXTAREA' || 
         activeEl.isContentEditable)
      ) {
        return;
      }

      const isCtrlCmd = e.ctrlKey || e.metaKey;

      // Ctrl+K: Trigger Command Palette modal
      if (isCtrlCmd && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette(prev => !prev);
        setSearchQuery('');
        setPaletteSelectedIndex(0);
        return;
      }

      if (isCtrlCmd && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          // Ctrl+Shift+G: Ungroup selected group
          const selectedGroup = nodes.find(n => n.selected && n.type === 'groupNode');
          if (selectedGroup) {
            handleDeleteNode(selectedGroup.id);
          }
        } else {
          // Ctrl+G: Group selected elements
          handleGroupSelection();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [nodes, showCommandPalette, filteredTemplates, paletteSelectedIndex, handleGroupSelection, handleDeleteNode, injectTemplate]);



  const handleSelectChapter = useCallback((chapterNum) => {
    setActiveCanvasId(`chapter-${chapterNum}`);
  }, []);

  // Load canvas data from localStorage
  useEffect(() => {
    const saved = localStorage.getItem(`canvas_v2_${activeBookId}_${activeCanvasId}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Inject update and delete callback handlers back into node data objects
        const hydratedNodes = (parsed.nodes || []).map(node => {
          const isRect = node.type === 'textNode' && (!node.data.shape || node.data.shape === 'rectangle');
          return {
            ...node,
            height: isRect ? undefined : node.height,
            data: {
              ...node.data,
              onUpdate: handleUpdateNodeData,
              onDelete: handleDeleteNode,
              onSelectChapter: handleSelectChapter
            }
          };
        });
        
        // Hydrate saved edges with custom Edge type and insert midstream handlers
        const hydratedEdges = (parsed.edges || []).map(edge => ({
          ...edge,
          type: 'customEdge',
          data: {
            onInsertNode: handleInsertNodeMidstream,
            onDeleteEdge: handleDeleteEdge
          }
        }));
        
        setNodes(hydratedNodes);
        setEdges(hydratedEdges);
      } catch (e) {
        console.error('Failed to load canvas data from localStorage', e);
      }
    } else {
      // If no canvas exists for chapter view, start fresh; if global, spawn initial chapter nodes roadmap
      if (activeCanvasId !== 'global') {
        setNodes([]);
        setEdges([]);
        return;
      }

      const initialNodes = [
        {
          id: 'welcome',
          type: 'textNode',
          position: { x: 380, y: 30 },
          data: { 
            title: 'Active Study Canvas', 
            text: `# Knowledge & Chapter Roadmap\n\nVisual map of your textbook chapters and study cards.\n* **Click** any chapter card to open notes & flashcards.\n* **Double-click** anywhere to add a study note card.`,
            color: '3',
            onUpdate: handleUpdateNodeData,
            onDelete: handleDeleteNode
          },
          width: 340
        }
      ];
      
      const initialEdges = [];
      
      if (chapters && chapters.length > 0) {
        chapters.forEach((ch, idx) => {
          const row = Math.floor(idx / 3);
          const rawCol = idx % 3;
          // Serpentine S-curve: even rows left-to-right, odd rows right-to-left so edges never cross cards
          const col = row % 2 === 0 ? rawCol : 2 - rawCol;
          const chapterSummary = ch.desc && ch.desc.trim()
            ? ch.desc.trim()
            : ch.pages
              ? `Pages ${ch.pages} • Open chapter notes & flashcards.`
              : 'Open chapter notes, formulas & active recall cards.';

          initialNodes.push({
            id: `chapter-node-${ch.num}`,
            type: 'fileNode',
            position: { x: 80 + col * 340, y: 260 + row * 210 },
            data: { 
              title: `Chapter ${ch.num}: ${ch.title}`, 
              chapterNum: ch.num,
              text: chapterSummary,
              color: '1',
              onUpdate: handleUpdateNodeData,
              onDelete: handleDeleteNode,
              onSelectChapter: handleSelectChapter
            },
            width: 280
          });
          
          if (idx > 0) {
            initialEdges.push({
              id: `edge-ch-${idx}`,
              source: `chapter-node-${chapters[idx-1].num}`,
              target: `chapter-node-${ch.num}`,
              type: 'customEdge',
              selectable: true,
              deletable: true,
              data: {
                onInsertNode: handleInsertNodeMidstream,
                onDeleteEdge: handleDeleteEdge
              },
              animated: true,
              style: { stroke: 'var(--color-primary, #8b5cf6)', strokeWidth: 2 },
              markerEnd: {
                type: MarkerType.ArrowClosed,
                color: 'var(--color-primary, #8b5cf6)',
                width: 15,
                height: 15
              }
            });
          }
        });
      }
      
      setNodes(initialNodes);
      setEdges(initialEdges);
    }
  }, [activeBookId, activeCanvasId, chapters, handleSelectChapter, handleUpdateNodeData, handleDeleteNode, handleInsertNodeMidstream, handleDeleteEdge]);

  // Autosave canvas state to localStorage when nodes or edges change
  useEffect(() => {
    if (nodes.length === 0) return;
    try {
      // Strip dynamic callbacks before stringifying to keep clean JSON Canvas data
      const cleanNodes = nodes.map(({ data, ...node }) => {
        const { onUpdate, onDelete, onSelectChapter, ...cleanData } = data;
        return { ...node, data: cleanData };
      });
      
      localStorage.setItem(`canvas_v2_${activeBookId}_${activeCanvasId}`, JSON.stringify({
        nodes: cleanNodes,
        edges
      }));
    } catch (e) {
      console.error('Failed to autosave canvas to localStorage', e);
    }
  }, [nodes, edges, activeBookId, activeCanvasId]);

  // Connect two nodes
  const onConnect = useCallback((params) => {
    const newEdge = {
      ...params,
      id: `edge-${Date.now()}`,
      type: 'customEdge',
      selectable: true,
      deletable: true,
      data: {
        onInsertNode: handleInsertNodeMidstream,
        onDeleteEdge: handleDeleteEdge
      },
      style: { stroke: 'var(--color-text-faint, #ffffff)', strokeWidth: 2 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: 'var(--color-text-faint, #ffffff)',
        width: 15,
        height: 15
      }
    };
    setEdges((previousEdges) => [...previousEdges, newEdge]);
  }, [setEdges, handleInsertNodeMidstream, handleDeleteEdge]);


  // Toolbar Operations
  const handleAddTextCard = () => {
    const id = `node-${Date.now()}`;
    const newNode = {
      id,
      type: 'textNode',
      position: { x: 200 + Math.random() * 50, y: 150 + Math.random() * 50 },
      data: {
        title: 'New Study Card',
        text: '### Study Card\nDouble click to edit and add study notes here.',
        color: '3',
        shape: 'rectangle',
        onUpdate: handleUpdateNodeData,
        onDelete: handleDeleteNode
      },
      width: 260
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const handleAddCircle = () => {
    const id = `node-${Date.now()}`;
    const newNode = {
      id,
      type: 'textNode',
      position: { x: 200 + Math.random() * 50, y: 150 + Math.random() * 50 },
      data: {
        title: 'Concept',
        text: '### Formula\n$E=mc^2$',
        color: '4',
        shape: 'circle',
        onUpdate: handleUpdateNodeData,
        onDelete: handleDeleteNode
      },
      width: 140,
      height: 140
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const handleAddRhombus = () => {
    const id = `node-${Date.now()}`;
    const newNode = {
      id,
      type: 'textNode',
      position: { x: 200 + Math.random() * 50, y: 150 + Math.random() * 50 },
      data: {
        title: 'Decision',
        text: '### Checkpoint\nValidate state.',
        color: '2',
        shape: 'rhombus',
        onUpdate: handleUpdateNodeData,
        onDelete: handleDeleteNode
      },
      width: 150,
      height: 150
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const handleAddGroupFrame = () => {
    const id = `node-${Date.now()}`;
    const newNode = {
      id,
      type: 'groupNode',
      position: { x: 150, y: 100 },
      data: {
        label: 'Subject Grouping',
        color: '3',
        onUpdate: handleUpdateNodeData,
        onDelete: handleDeleteNode
      },
      width: 450,
      height: 320
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const toggleGrid = () => {
    setGridType(prev => prev === 'dots' ? 'lines' : prev === 'lines' ? 'none' : 'dots');
  };

  const nodesWithMode = React.useMemo(() => {
    return nodes.map(node => ({
      ...node,
      data: {
        ...node.data,
        studyMode
      }
    }));
  }, [nodes, studyMode]);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {/* Navigation Breadcrumb Bar */}
      <div 
        style={{
          position: 'absolute',
          top: '16px',
          left: '290px',
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: 'var(--color-surface-glass)',
          backdropFilter: 'blur(12px)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-md)',
          padding: '5px 12px',
          fontSize: '11px',
          boxShadow: 'var(--shadow-sm)',
          pointerEvents: 'all'
        }}
        className="nodrag nopan"
      >
        <span style={{ color: 'var(--color-text-muted)' }}>{activeBookTitle || 'Book Roadmap'}</span>
        <span style={{ color: 'var(--color-text-faint)' }}>/</span>
        {activeCanvasId === 'global' ? (
          <span style={{ fontWeight: 'bold', color: 'var(--color-text)' }}>Global Roadmap</span>
        ) : (
          <>
            <span style={{ color: 'var(--color-text-muted)', cursor: 'pointer' }} onClick={() => setActiveCanvasId('global')}>Global Roadmap</span>
            <span style={{ color: 'var(--color-text-faint)' }}>/</span>
            <span style={{ fontWeight: 'bold', color: 'var(--color-text)' }}>
              {activeCanvasId.replace('chapter-', 'Chapter ')} Notes
            </span>
            <button
              onClick={() => setActiveCanvasId('global')}
              style={{
                background: 'rgba(167, 139, 250, 0.15)',
                border: 'none',
                color: 'var(--color-primary)',
                padding: '2px 8px',
                borderRadius: 'var(--radius-full)',
                cursor: 'pointer',
                fontWeight: 'bold',
                fontSize: '10px',
                marginLeft: '4px',
                transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(167, 139, 250, 0.25)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(167, 139, 250, 0.15)'}
            >
              ← Back
            </button>
          </>
        )}
        <div style={{ width: '1px', height: '12px', background: 'var(--color-divider)', margin: '0 4px' }} />
        <button
          onClick={() => setShowCommandPalette(true)}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--color-text-muted)',
            cursor: 'pointer',
            fontSize: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: 0
          }}
          title="Open Templates Menu (Ctrl+K)"
        >
          <Grid size={11} />
          <span>Templates <kbd style={{ background: 'var(--color-divider)', padding: '1px 3px', borderRadius: '3px', fontSize: '8px' }}>Ctrl+K</kbd></span>
        </button>
      </div>

      <ReactFlow
        nodes={nodesWithMode}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onEdgesDelete={handleEdgesDelete}
        onNodeDragStart={handleNodeDragStart}
        onNodeDrag={handleNodeDrag}
        deleteKeyCode={['Backspace', 'Delete']}
        defaultEdgeOptions={{ selectable: true, deletable: true }}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
      >
        {gridType !== 'none' && (
          <Background 
            variant={gridType} 
            color="var(--color-divider)" 
            gap={20} 
            size={1.5} 
          />
        )}
        <Controls showInteractive={false} />
        
        {/* Float Control Panel */}
        <Panel position="bottom-center" className="canvas-control-panel glass-card">
          <button className="canvas-panel-btn" onClick={handleAddTextCard} title="Add Text Study Card">
            <Plus size={14} />
            <span>Card</span>
          </button>
          <button className="canvas-panel-btn" onClick={handleAddCircle} title="Add Circle Node">
            <Plus size={14} />
            <span>Circle</span>
          </button>
          <button className="canvas-panel-btn" onClick={handleAddRhombus} title="Add Rhombus Node">
            <Plus size={14} />
            <span>Rhombus</span>
          </button>
          <button className="canvas-panel-btn" onClick={handleAddGroupFrame} title="Add Group Bounding Box">
            <Plus size={14} />
            <span>Group</span>
          </button>
          {nodes.filter(n => n.selected && n.type !== 'groupNode').length >= 2 && (
            <button 
              className="canvas-panel-btn group-selected-highlight" 
              onClick={handleGroupSelection} 
              title="Group Selected Cards (Ctrl+G)"
              style={{
                background: 'var(--color-primary)',
                color: 'white',
                border: 'none',
                boxShadow: '0 0 10px rgba(167, 139, 250, 0.4)'
              }}
            >
              <Grid size={14} />
              <span>Group Selected</span>
            </button>
          )}
          <button 
            className="canvas-panel-btn" 
            onClick={() => setStudyMode(!studyMode)} 
            title={studyMode ? "Switch to Build Mode" : "Switch to Study Mode (Active Recall)"}
            style={{
              background: studyMode ? 'rgba(52, 211, 153, 0.15)' : 'transparent',
              borderColor: studyMode ? '#34d399' : 'var(--color-border)',
              color: studyMode ? '#34d399' : 'var(--color-text)',
              fontWeight: studyMode ? 'bold' : 'normal'
            }}
          >
            <span>{studyMode ? '🎓 Study: ON' : '🎓 Study Mode'}</span>
          </button>
          <button className="canvas-panel-btn" onClick={toggleGrid} title="Toggle grid dots/lines">
            <Plus size={14} />
            <span>Grid: {gridType.toUpperCase()}</span>
          </button>
        </Panel>
      </ReactFlow>

      {/* Templates Command Palette Modal (Ctrl+K) */}
      {showCommandPalette && (
        <div 
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(10, 10, 15, 0.75)',
            backdropFilter: 'blur(16px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          onClick={() => setShowCommandPalette(false)}
        >
          <div 
            style={{
              width: '800px',
              background: 'var(--color-surface-glass)',
              border: '1px solid var(--color-border-strong)',
              borderRadius: 'var(--radius-2xl)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 0 40px rgba(167, 139, 250, 0.1)',
              padding: '24px',
              color: 'var(--color-text)',
              pointerEvents: 'all'
            }}
            onClick={(e) => e.stopPropagation()}
            className="nodrag nopan"
          >
            {/* Search and Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Brain size={20} color="var(--color-primary)" />
                <span style={{ fontWeight: '800', fontSize: '16px', letterSpacing: '0.02em' }}>Whiteboard Templates Library</span>
              </div>
              <span style={{ fontSize: '10px', color: 'var(--color-text-faint)' }}>
                Press <kbd style={{ background: 'var(--color-surface-offset)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--color-border)' }}>ESC</kbd> to close
              </span>
            </div>
            
            <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginBottom: '20px' }}>
              Inject prebuilt study charts, mind maps, and active recall flows instantly.
            </p>

            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '12px', 
              marginBottom: '24px', 
              background: 'var(--color-surface-offset)', 
              border: '1px solid var(--color-border)', 
              borderRadius: 'var(--radius-lg)', 
              padding: '10px 16px' 
            }}>
              <Search size={16} color="var(--color-text-muted)" />
              <input
                type="text"
                placeholder="Search templates by title or layout style..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--color-text)',
                  fontSize: '13px'
                }}
                autoFocus
              />
            </div>
            
            {/* Template Grid Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
              {filteredTemplates.map((t, idx) => {
                const isSelected = paletteSelectedIndex === idx;
                
                // Color configuration per template card
                let accentColor = 'var(--color-primary)';
                let categoryLabel = 'MIND MAP';
                let cardIcon = <Network size={14} color="white" />;
                let svgDiagram = null;

                if (t.id === 'mindmap') {
                  accentColor = '#a78bfa'; // Purple
                  categoryLabel = 'MIND MAP';
                  cardIcon = <Network size={14} color="white" />;
                  svgDiagram = (
                    <svg width="100%" height="80" viewBox="0 0 160 80" style={{ opacity: 0.85 }}>
                      <line x1="80" y1="40" x2="30" y2="40" stroke="#a78bfa" strokeWidth="1.5" strokeDasharray="3,3" />
                      <line x1="80" y1="40" x2="130" y2="40" stroke="#a78bfa" strokeWidth="1.5" strokeDasharray="3,3" />
                      <line x1="80" y1="40" x2="80" y2="15" stroke="#a78bfa" strokeWidth="1.5" strokeDasharray="3,3" />
                      <line x1="80" y1="40" x2="80" y2="65" stroke="#a78bfa" strokeWidth="1.5" strokeDasharray="3,3" />
                      <circle cx="80" cy="40" r="10" fill="#a78bfa" opacity="0.2" />
                      <circle cx="80" cy="40" r="6" fill="#a78bfa" />
                      <circle cx="30" cy="40" r="4" fill="var(--color-text)" opacity="0.7" />
                      <circle cx="130" cy="40" r="4" fill="var(--color-text)" opacity="0.7" />
                      <circle cx="80" cy="15" r="4" fill="var(--color-text)" opacity="0.7" />
                      <circle cx="80" cy="65" r="4" fill="var(--color-text)" opacity="0.7" />
                    </svg>
                  );
                } else if (t.id === 'derivation') {
                  accentColor = '#fb923c'; // Orange
                  categoryLabel = 'FLOWCHART';
                  cardIcon = <Workflow size={14} color="white" />;
                  svgDiagram = (
                    <svg width="100%" height="80" viewBox="0 0 160 80" style={{ opacity: 0.85 }}>
                      <line x1="45" y1="40" x2="70" y2="40" stroke="#fb923c" strokeWidth="1.5" />
                      <line x1="95" y1="40" x2="120" y2="40" stroke="#34d399" strokeWidth="1.5" />
                      <path d="M 66 37 L 72 40 L 66 43 Z" fill="#fb923c" />
                      <path d="M 116 37 L 122 40 L 116 43 Z" fill="#34d399" />
                      <rect x="15" y="32" width="26" height="16" rx="2" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
                      <path d="M 82 28 L 94 40 L 82 52 L 70 40 Z" fill="none" stroke="#fb923c" strokeWidth="1.5" />
                      <circle cx="132" cy="40" r="9" fill="none" stroke="#34d399" strokeWidth="1.5" />
                    </svg>
                  );
                } else if (t.id === 'recall') {
                  accentColor = '#f87171'; // Red
                  categoryLabel = 'STUDY DECK';
                  cardIcon = <Grid size={14} color="white" />;
                  svgDiagram = (
                    <svg width="100%" height="80" viewBox="0 0 160 80" style={{ opacity: 0.85 }}>
                      <circle cx="50" cy="25" r="8" fill="none" stroke="#f87171" strokeWidth="1.5" />
                      <circle cx="110" cy="25" r="8" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
                      <circle cx="50" cy="55" r="8" fill="none" stroke="#a78bfa" strokeWidth="1.5" />
                      <circle cx="110" cy="55" r="8" fill="none" stroke="#34d399" strokeWidth="1.5" />
                      <text x="47" y="28" fill="#f87171" fontSize="8" fontWeight="bold">?</text>
                      <text x="107" y="28" fill="#38bdf8" fontSize="8" fontWeight="bold">?</text>
                      <text x="47" y="58" fill="#a78bfa" fontSize="8" fontWeight="bold">?</text>
                      <text x="107" y="58" fill="#34d399" fontSize="8" fontWeight="bold">?</text>
                    </svg>
                  );
                }

                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      injectTemplate(t.id);
                      setShowCommandPalette(false);
                      setSearchQuery('');
                    }}
                    onMouseEnter={() => setPaletteSelectedIndex(idx)}
                    style={{
                      border: isSelected ? `2px solid ${accentColor}` : '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-xl)',
                      background: 'var(--color-surface)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      overflow: 'hidden',
                      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                      transform: isSelected ? 'scale(1.03) translateY(-4px)' : 'scale(1)',
                      boxShadow: isSelected ? `0 12px 24px -8px ${accentColor}40` : 'var(--shadow-sm)'
                    }}
                  >
                    {/* SVG Diagram Preview Section */}
                    <div style={{
                      background: 'rgba(0,0,0,0.4)',
                      padding: '16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderBottom: '1px solid var(--color-border)',
                      height: '90px'
                    }}>
                      {svgDiagram}
                    </div>

                    {/* Metadata Details */}
                    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <div style={{
                          background: accentColor,
                          borderRadius: '6px',
                          width: '24px',
                          height: '24px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: `0 2px 6px ${accentColor}50`
                        }}>
                          {cardIcon}
                        </div>
                        <span style={{
                          fontSize: '8px',
                          fontWeight: '800',
                          letterSpacing: '0.06em',
                          color: accentColor
                        }}>
                          {categoryLabel}
                        </span>
                      </div>

                      <h3 style={{
                        fontSize: '13px',
                        fontWeight: '800',
                        color: 'var(--color-text)',
                        margin: 0
                      }}>
                        {t.title}
                      </h3>

                      <p style={{
                        fontSize: '11px',
                        color: 'var(--color-text-muted)',
                        margin: 0,
                        lineHeight: '1.4',
                        flex: 1
                      }}>
                        {t.description}
                      </p>

                      <button
                        style={{
                          background: isSelected ? accentColor : 'var(--color-surface-offset)',
                          color: isSelected ? 'white' : 'var(--color-text-muted)',
                          border: isSelected ? 'none' : '1px solid var(--color-border)',
                          borderRadius: 'var(--radius-lg)',
                          padding: '6px 12px',
                          fontSize: '11px',
                          fontWeight: 'bold',
                          cursor: 'pointer',
                          marginTop: '8px',
                          transition: 'all 0.2s',
                          width: '100%',
                          textAlign: 'center'
                        }}
                      >
                        Load Layout
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredTemplates.length === 0 && (
                <div style={{ gridColumn: 'span 3', padding: '40px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                  No templates found matching "{searchQuery}"
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
