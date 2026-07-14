import React, { useCallback, useState, useEffect } from 'react';
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  Panel,
  MarkerType,
  Handle,
  Position,
  getBezierPath,
  EdgeLabelRenderer,
  BaseEdge
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { 
  Plus, 
  Trash2, 
  Edit, 
  Check, 
  FileText, 
  Grid, 
  ExternalLink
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

// ── CUSTOM TEXT CARD NODE ──
const TextCardNode = ({ data, id }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(data.title || 'Note Card');
  const [text, setText] = useState(data.text || '');
  const [colorIdx, setColorIdx] = useState(data.color || '3');
  const [showColorDropdown, setShowColorDropdown] = useState(false);

  const colorStyle = PRESET_COLORS[colorIdx] || PRESET_COLORS['3'];
  const shape = data.shape || 'rectangle';
  const shapeClass = shape === 'circle' ? 'shape-circle' : shape === 'rhombus' ? 'shape-rhombus' : '';

  const handleSave = () => {
    setIsEditing(false);
    data.onUpdate(id, { title, text, color: colorIdx });
  };

  const handleColorChange = (idx) => {
    setColorIdx(idx);
    data.onUpdate(id, { title, text, color: idx });
  };

  return (
    <div 
      className={`canvas-card-node ${shapeClass}`}
      style={{
        borderColor: colorStyle.border,
        background: `var(--color-surface)`
      }}
    >
      {/* React Flow Handles */}
      <Handle type="target" position={Position.Left} style={{ background: colorStyle.border }} />
      <Handle type="source" position={Position.Right} style={{ background: colorStyle.border }} />
      <Handle type="target" position={Position.Top} style={{ background: colorStyle.border }} />
      <Handle type="source" position={Position.Bottom} style={{ background: colorStyle.border }} />

      <div className="canvas-node-header">
        {isEditing ? (
          <input 
            type="text" 
            value={title} 
            onChange={(e) => setTitle(e.target.value)}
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
            <button className="canvas-node-btn" onClick={handleSave} title="Save changes">
              <Check size={12} />
            </button>
          ) : (
            <button className="canvas-node-btn" onClick={() => setIsEditing(true)} title="Edit text">
              <Edit size={12} />
            </button>
          )}
          <button className="canvas-node-btn hover-danger" onClick={() => data.onDelete(id)} title="Delete node">
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div className="canvas-node-content">
        {isEditing ? (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="canvas-node-textarea nodrag"
            placeholder="Type markdown / LaTeX here..."
          />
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
            onClick={() => setShowColorDropdown(!showColorDropdown)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              borderRadius: '6px',
              background: 'var(--color-surface-offset)',
              border: `1px solid ${colorStyle.border}`,
              cursor: 'pointer',
              fontSize: '11px',
              color: 'var(--color-text)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ backgroundColor: colorStyle.border, width: '8px', height: '8px', borderRadius: '50%' }} />
              <span>{colorStyle.label}</span>
            </div>
            <span style={{ fontSize: '8px', opacity: 0.6 }}>▼</span>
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
                  onClick={() => {
                    handleColorChange(idx);
                    setShowColorDropdown(false);
                  }}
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
        background: `var(--color-surface)`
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
const GroupCardNode = ({ data, id }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [label, setLabel] = useState(data.label || 'Group Category');

  const handleSave = () => {
    setIsEditing(false);
    data.onUpdate(id, { label });
  };

  return (
    <div className="canvas-group-node">
      <div className="canvas-group-label">
        {isEditing ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input 
              type="text" 
              value={label} 
              onChange={(e) => setLabel(e.target.value)}
              className="canvas-group-input nodrag"
            />
            <button className="canvas-group-btn nodrag" onClick={handleSave}>
              <Check size={10} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>{label}</span>
            <button className="canvas-group-btn nodrag" onClick={() => setIsEditing(true)}>
              <Edit size={10} />
            </button>
            <button className="canvas-group-btn nodrag hover-danger" onClick={() => data.onDelete(id)}>
              <Trash2 size={10} />
            </button>
          </div>
        )}
      </div>
    </div>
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
  style = {},
  markerEnd,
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

  const handleInsert = (shape) => {
    setShowMenu(false);
    if (data && data.onInsertNode) {
      data.onInsertNode(id, source, target, labelX, labelY, shape);
    }
  };

  console.log('CustomEdge Render:', { id, sourceX, sourceY, targetX, targetY, edgePath, labelX, labelY, markerEnd });

  const markerUrl = typeof markerEnd === 'string'
    ? markerEnd
    : (markerEnd && markerEnd.id)
      ? `url(#${markerEnd.id})`
      : undefined;

  return (
    <>
      <path
        id={id}
        style={{
          stroke: '#a991ff',
          strokeWidth: 2,
          fill: 'none',
          ...style
        }}
        className="react-flow__edge-path"
        d={edgePath}
        markerEnd={markerUrl}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
            zIndex: 1000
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
      height: shape === 'rectangle' ? 150 : 150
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
          data: { onInsertNode: handleInsertNodeMidstream },
          style: { stroke: 'var(--color-primary)', strokeWidth: 1.5 },
          markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--color-primary)', width: 15, height: 15 }
        },
        {
          id: `edge-split-2-${Date.now()}`,
          source: newNodeId,
          target: targetId,
          type: 'customEdge',
          data: { onInsertNode: handleInsertNodeMidstream },
          style: { stroke: 'var(--color-primary)', strokeWidth: 1.5 },
          markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--color-primary)', width: 15, height: 15 }
        }
      ];
    });
  }, [setNodes, setEdges, handleUpdateNodeData, handleDeleteNode]);

  // Load canvas data from localStorage
  useEffect(() => {
    const saved = localStorage.getItem(`canvas_${activeBookId}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Inject update and delete callback handlers back into node data objects
        const hydratedNodes = (parsed.nodes || []).map(node => ({
          ...node,
          data: {
            ...node.data,
            onUpdate: handleUpdateNodeData,
            onDelete: handleDeleteNode,
            onSelectChapter
          }
        }));
        
        // Hydrate saved edges with custom Edge type and insert midstream handlers
        const hydratedEdges = (parsed.edges || []).map(edge => ({
          ...edge,
          type: 'customEdge',
          data: {
            onInsertNode: handleInsertNodeMidstream
          }
        }));
        
        setNodes(hydratedNodes);
        setEdges(hydratedEdges);
      } catch (e) {
        console.error('Failed to load canvas data from localStorage', e);
      }
    } else {
      // If no canvas exists, generate a beautiful visual roadmap of the book's chapters
      const initialNodes = [
        {
          id: 'welcome',
          type: 'textNode',
          position: { x: 300, y: 50 },
          data: { 
            title: 'Active Study Canvas', 
            text: `# Infinite Study Canvas\n\nUse this canvas to visually organize chapters, links, and study cards.\n* **Double-click** anywhere to spawn a new text card.\n* Connect notes together by dragging handles.\n* Save occurs automatically.`,
            color: '3',
            onUpdate: handleUpdateNodeData,
            onDelete: handleDeleteNode
          },
          width: 340,
          height: 180
        }
      ];
      
      const initialEdges = [];
      
      if (chapters && chapters.length > 0) {
        chapters.forEach((ch, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          initialNodes.push({
            id: `chapter-node-${ch.num}`,
            type: 'fileNode',
            position: { x: 100 + col * 320, y: 280 + row * 200 },
            data: { 
              title: `Chapter ${ch.num}: ${ch.title}`, 
              chapterNum: ch.num,
              text: `Notes document and active recall concepts for this chapter. Click details to open.`,
              color: '1',
              onUpdate: handleUpdateNodeData,
              onDelete: handleDeleteNode,
              onSelectChapter
            },
            width: 280,
            height: 140
          });
          
          if (idx > 0) {
            initialEdges.push({
              id: `edge-ch-${idx}`,
              source: `chapter-node-${chapters[idx-1].num}`,
              target: `chapter-node-${ch.num}`,
              type: 'customEdge',
              data: {
                onInsertNode: handleInsertNodeMidstream
              },
              animated: true,
              style: { stroke: 'var(--color-primary)' },
              markerEnd: {
                type: MarkerType.ArrowClosed,
                color: 'var(--color-primary)',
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
  }, [activeBookId, chapters, onSelectChapter, handleInsertNodeMidstream]);

  // Autosave canvas state to localStorage when nodes or edges change
  useEffect(() => {
    if (nodes.length === 0) return;
    try {
      // Strip dynamic callbacks before stringifying to keep clean JSON Canvas data
      const cleanNodes = nodes.map(({ data, ...node }) => {
        const { onUpdate, onDelete, onSelectChapter, ...cleanData } = data;
        return { ...node, data: cleanData };
      });
      
      localStorage.setItem(`canvas_${activeBookId}`, JSON.stringify({
        nodes: cleanNodes,
        edges
      }));
    } catch (e) {
      console.error('Failed to autosave canvas to localStorage', e);
    }
  }, [nodes, edges, activeBookId]);

  // Connect two nodes
  const onConnect = useCallback((params) => {
    const newEdge = {
      ...params,
      id: `edge-${Date.now()}`,
      type: 'customEdge',
      data: {
        onInsertNode: handleInsertNodeMidstream
      },
      style: { stroke: 'var(--color-primary)', strokeWidth: 1.5 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: 'var(--color-primary)',
        width: 15,
        height: 15
      }
    };
    setEdges((eds) => addEdge(newEdge, eds));
  }, [setEdges, handleInsertNodeMidstream]);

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
      width: 260,
      height: 150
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
        onUpdate: handleUpdateNodeData,
        onDelete: handleDeleteNode
      },
      style: { width: 450, height: 320 }
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const toggleGrid = () => {
    setGridType(prev => prev === 'dots' ? 'lines' : prev === 'lines' ? 'none' : 'dots');
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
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
        <Panel position="top-right" className="canvas-control-panel glass-card">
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
          <button className="canvas-panel-btn" onClick={toggleGrid} title="Toggle grid dots/lines">
            <Plus size={14} />
            <span>Grid: {gridType.toUpperCase()}</span>
          </button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
