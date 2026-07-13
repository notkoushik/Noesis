import React, { useEffect, useRef, useState } from 'react';
import { Settings, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import CanvasView from './CanvasView';

export default function GraphView({ 
  bookGraph, 
  onSelectConcept, 
  activeConceptId,
  activeBookId,
  activeBookTitle,
  chapters,
  onSelectChapter
}) {
  const [viewMode, setViewMode] = useState('canvas'); // 'canvas' | 'graph'
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  // Graph custom physics configuration (state for user controls)
  const [gravityStrength, setGravityStrength] = useState(0.008);
  const [repulsionStrength, setRepulsionStrength] = useState(180);
  const [linkDistance, setLinkDistance] = useState(140);
  const [searchQuery, setSearchQuery] = useState('');
  const [showHud, setShowHud] = useState(true);

  // Internal physics engine states
  const simulationRef = useRef({
    nodes: [],
    edges: [],
    zoom: 1,
    panX: 0,
    panY: 0,
    dragNode: null,
    isPanning: false,
    startX: 0,
    startY: 0
  });

  const nodes = bookGraph?.nodes || [];
  const edges = bookGraph?.edges || [];

  // Re-initialize physics nodes when graph data changes
  useEffect(() => {
    const sim = simulationRef.current;
    
    // Create mapping to keep coordinates of existing nodes
    const nodeCoords = new Map(sim.nodes.map(n => [n.id, { x: n.x, y: n.y, vx: n.vx, vy: n.vy }]));

    const width = containerRef.current?.clientWidth || 800;
    const height = containerRef.current?.clientHeight || 600;

    // Initialize nodes
    sim.nodes = nodes.map(n => {
      const prev = nodeCoords.get(n.id);
      
      // Calculate how many backlinks/connections this node has to size it
      const connectionCount = edges.filter(e => e.source_id === n.id || e.target_id === n.id).length;
      const radius = 5 + Math.min(10, connectionCount * 1.5);

      return {
        id: n.id,
        title: n.title || 'Untitled',
        chapterNum: n.chapterNum || n.chapter_num || 1,
        color: getColorForChapter(n.chapterNum || n.chapter_num || 1),
        radius,
        x: prev?.x ?? (width / 2 + (Math.random() - 0.5) * 150),
        y: prev?.y ?? (height / 2 + (Math.random() - 0.5) * 150),
        vx: prev?.vx ?? 0,
        vy: prev?.vy ?? 0,
        isDragging: false
      };
    });

    sim.edges = edges.map(e => ({
      source_id: e.source_id,
      target_id: e.target_id,
      relation: e.relation
    }));

  }, [nodes, edges]);

  // Color mapping helper
  function getColorForChapter(num) {
    const colors = [
      '#38bdf8', // Blue
      '#818cf8', // Indigo
      '#a78bfa', // Purple
      '#fbbf24', // Yellow
      '#fb923c', // Orange
      '#f87171', // Red
      '#34d399', // Green
      '#2dd4bf', // Teal
    ];
    return colors[num % colors.length];
  }

  // The Physics loop and Drawing engine
  useEffect(() => {
    let animFrameId;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const runFrame = () => {
      const sim = simulationRef.current;
      const width = canvas.width;
      const height = canvas.height;

      // --- 1. PHYSICS UPDATE ---
      const friction = 0.85;
      const nodeMap = new Map(sim.nodes.map(n => [n.id, n]));

      // Link attraction forces
      sim.edges.forEach(edge => {
        const source = nodeMap.get(edge.source_id);
        const target = nodeMap.get(edge.target_id);
        if (source && target) {
          const dx = target.x - source.x;
          const dy = target.y - source.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          
          // Pull force proportional to distance difference
          const diff = dist - linkDistance;
          const k = 0.04; 
          const fx = k * diff * (dx / dist);
          const fy = k * diff * (dy / dist);

          if (!source.isDragging) { source.vx += fx; source.vy += fy; }
          if (!target.isDragging) { target.vx -= fx; target.vy -= fy; }
        }
      });

      // Node repulsion forces (charge)
      for (let i = 0; i < sim.nodes.length; i++) {
        const n1 = sim.nodes[i];
        for (let j = i + 1; j < sim.nodes.length; j++) {
          const n2 = sim.nodes[j];
          const dx = n2.x - n1.x;
          const dy = n2.y - n1.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;

          // Push nodes apart if they are close
          if (dist < 200) {
            const force = (repulsionStrength * 10) / (dist * dist);
            const fx = force * (dx / dist);
            const fy = force * (dy / dist);

            if (!n1.isDragging) { n1.vx -= fx; n1.vy -= fy; }
            if (!n2.isDragging) { n2.vx += fx; n2.vy += fy; }
          }
        }
      }

      // Center gravity forces and update positions
      const centerX = width / 2;
      const centerY = height / 2;
      sim.nodes.forEach(node => {
        if (!node.isDragging) {
          // Pull toward screen center
          node.vx += (centerX - node.x) * gravityStrength;
          node.vy += (centerY - node.y) * gravityStrength;

          // Apply velocities & dampening friction
          node.vx *= friction;
          node.vy *= friction;
          node.x += node.vx;
          node.y += node.vy;
        }
      });

      // --- 2. DRAW GRAPH ---
      ctx.clearRect(0, 0, width, height);

      // Save context for pan and zoom operations
      ctx.save();
      ctx.translate(sim.panX, sim.panY);
      ctx.scale(sim.zoom, sim.zoom);

      // Draw Connections (Edges)
      ctx.lineWidth = 1;
      sim.edges.forEach(edge => {
        const source = nodeMap.get(edge.source_id);
        const target = nodeMap.get(edge.target_id);
        if (source && target) {
          ctx.beginPath();
          ctx.moveTo(source.x, source.y);
          ctx.lineTo(target.x, target.y);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)'; // Slate 400 faint
          ctx.stroke();
        }
      });

      // Draw Nodes
      sim.nodes.forEach(node => {
        const isMatched = searchQuery ? node.title.toLowerCase().includes(searchQuery.toLowerCase()) : true;
        const isActive = node.id === activeConceptId;

        // Draw node body
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, 2 * Math.PI);
        ctx.fillStyle = isMatched ? node.color : 'rgba(100, 116, 139, 0.2)';
        ctx.fill();

        // Highlighting active concept
        if (isActive) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 4, 0, 2 * Math.PI);
          ctx.strokeStyle = 'var(--color-primary)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Draw node title label
        if (sim.zoom > 0.6) {
          ctx.font = `500 ${node.radius * 0.8 + 8}px 'Plus Jakarta Sans', sans-serif`;
          ctx.fillStyle = isMatched ? 'var(--color-text)' : 'var(--color-text-faint)';
          ctx.textAlign = 'center';
          ctx.fillText(node.title, node.x, node.y + node.radius + 14);
        }
      });

      ctx.restore();

      animFrameId = requestAnimationFrame(runFrame);
    };

    // Make sure size is correct
    const handleResize = () => {
      if (!canvas || !containerRef.current) return;
      canvas.width = containerRef.current.clientWidth;
      canvas.height = containerRef.current.clientHeight;
    };
    
    handleResize();
    window.addEventListener('resize', handleResize);

    runFrame();

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [gravityStrength, repulsionStrength, linkDistance, searchQuery, activeConceptId]);

  // Handle zooming using buttons or mouse wheel
  const handleZoom = (factor) => {
    const sim = simulationRef.current;
    sim.zoom = Math.max(0.2, Math.min(3, sim.zoom * factor));
  };

  const handleResetZoom = () => {
    const sim = simulationRef.current;
    sim.zoom = 1;
    sim.panX = 0;
    sim.panY = 0;
  };

  // Mouse Handlers for Pan and Drag
  const handleMouseDown = (e) => {
    const sim = simulationRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    // Convert screen coordinates back to graph canvas coordinates taking zoom/pan into account
    const graphX = (clientX - sim.panX) / sim.zoom;
    const graphY = (clientY - sim.panY) / sim.zoom;

    // Check if clicked a node
    let clickedNode = null;
    for (let i = 0; i < sim.nodes.length; i++) {
      const node = sim.nodes[i];
      const dist = Math.sqrt((node.x - graphX) ** 2 + (node.y - graphY) ** 2);
      if (dist < node.radius + 10) {
        clickedNode = node;
        break;
      }
    }

    if (clickedNode) {
      const now = Date.now();
      const clickInterval = now - (clickedNode.lastClickTime || 0);
      if (clickInterval < 300) {
        // Double click detected - navigate to concept note
        const conceptNode = nodes.find(n => n.id === clickedNode.id);
        if (conceptNode && onSelectConcept) {
          onSelectConcept(conceptNode);
        }
        clickedNode.lastClickTime = 0;
      } else {
        clickedNode.lastClickTime = now;
      }

      sim.dragNode = clickedNode;
      clickedNode.isDragging = true;
    } else {
      // Start panning the entire board
      sim.isPanning = true;
      sim.startX = e.clientX - sim.panX;
      sim.startY = e.clientY - sim.panY;
    }
  };

  const handleMouseMove = (e) => {
    const sim = simulationRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (sim.dragNode) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.clientX - rect.left;
      const clientY = e.clientY - rect.top;

      // Update dragging node position
      sim.dragNode.x = (clientX - sim.panX) / sim.zoom;
      sim.dragNode.y = (clientY - sim.panY) / sim.zoom;
      sim.dragNode.vx = 0;
      sim.dragNode.vy = 0;
    } else if (sim.isPanning) {
      sim.panX = e.clientX - sim.startX;
      sim.panY = e.clientY - sim.startY;
    }
  };

  const handleMouseUp = (e) => {
    const sim = simulationRef.current;
    
    if (sim.dragNode) {
      sim.dragNode.isDragging = false;
      sim.dragNode = null;
    }
    sim.isPanning = false;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.05 : 0.95;
    handleZoom(factor);
  };

  return (
    <div ref={containerRef} className="graph-container" style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
      
      {/* Toggle mode panel */}
      <div 
        style={{ 
          position: 'absolute', 
          top: 16, 
          left: 16, 
          zIndex: 100, 
          display: 'flex', 
          background: 'var(--color-surface-2)', 
          border: '1px solid var(--color-border)', 
          borderRadius: 'var(--radius-md)', 
          padding: '3px',
          boxShadow: 'var(--shadow-md)',
          backdropFilter: 'blur(8px)',
          gap: '4px'
        }}
      >
        <button
          onClick={() => setViewMode('canvas')}
          style={{
            padding: '5px 12px',
            fontSize: '11px',
            fontWeight: 700,
            borderRadius: 'var(--radius-sm)',
            background: viewMode === 'canvas' ? 'var(--color-primary)' : 'transparent',
            color: viewMode === 'canvas' ? 'white' : 'var(--color-text-muted)',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
        >
          Study Canvas
        </button>
        <button
          onClick={() => setViewMode('graph')}
          style={{
            padding: '5px 12px',
            fontSize: '11px',
            fontWeight: 700,
            borderRadius: 'var(--radius-sm)',
            background: viewMode === 'graph' ? 'var(--color-primary)' : 'transparent',
            color: viewMode === 'graph' ? 'white' : 'var(--color-text-muted)',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
        >
          Connection Graph
        </button>
      </div>

      {viewMode === 'canvas' ? (
        <CanvasView 
          activeBookId={activeBookId}
          activeBookTitle={activeBookTitle}
          chapters={chapters}
          onSelectChapter={onSelectChapter}
        />
      ) : (
        <>
          <canvas
            ref={canvasRef}
            className="graph-canvas"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
          />

          {/* Interactive Controls Overlay */}
          <button 
            className="btn-icon" 
            style={{ position: 'absolute', top: 16, right: 16, zIndex: 12, background: 'var(--color-surface-2)', border: '1px solid var(--color-border)', borderRadius: '50%', width: '32px', height: '32px' }}
            onClick={() => setShowHud(!showHud)}
            title="Toggle Graph Settings"
          >
            <Settings size={16} />
          </button>

          {showHud && (
            <div className="graph-hud">
              <div className="graph-hud-title">Graph Display</div>
              <div className="graph-hud-controls">
                
                <div className="graph-control-row">
                  <input
                    type="text"
                    placeholder="Highlight notes..."
                    style={{ padding: '6px', fontSize: '12px', border: '1px solid var(--color-border)', background: 'var(--color-bg)', color: 'var(--color-text)', borderRadius: '4px', outline: 'none' }}
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                  />
                </div>

                <div className="graph-control-row">
                  <span className="graph-control-label">Repulsion ({repulsionStrength})</span>
                  <input
                    type="range"
                    min="30"
                    max="300"
                    className="graph-control-slider"
                    value={repulsionStrength}
                    onChange={e => setRepulsionStrength(parseInt(e.target.value))}
                  />
                </div>

                <div className="graph-control-row">
                  <span className="graph-control-label">Connection Distance ({linkDistance}px)</span>
                  <input
                    type="range"
                    min="40"
                    max="200"
                    className="graph-control-slider"
                    value={linkDistance}
                    onChange={e => setLinkDistance(parseInt(e.target.value))}
                  />
                </div>

                <div className="graph-control-row">
                  <span className="graph-control-label">Gravity Force</span>
                  <input
                    type="range"
                    min="5"
                    max="50"
                    className="graph-control-slider"
                    value={gravityStrength * 1000}
                    onChange={e => setGravityStrength(parseFloat(e.target.value) / 1000)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                  <button className="btn-icon" onClick={() => handleZoom(1.15)} title="Zoom In">
                    <ZoomIn size={14} />
                  </button>
                  <button className="btn-icon" onClick={() => handleZoom(0.85)} title="Zoom Out">
                    <ZoomOut size={14} />
                  </button>
                  <button className="btn-icon" onClick={handleResetZoom} title="Reset Position">
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
