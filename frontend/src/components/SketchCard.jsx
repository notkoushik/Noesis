import { useState, useEffect, useRef, useCallback } from 'react';
import { Palette, Trash2, Edit2, Eraser, Download, Undo, Redo, Highlighter, ZoomIn, ZoomOut } from 'lucide-react';

const COLORS = [
  { name: 'Primary', value: 'var(--color-primary)' },
  { name: 'Secondary', value: 'var(--color-purple)' },
  { name: 'Error', value: 'var(--color-error)' },
  { name: 'Success', value: 'var(--color-success)' }
];

const hexToRgba = (hex, alpha) => {
  const cleanHex = hex.replace('#', '');
  const r = parseInt(cleanHex.substring(0, 2), 16) || 0;
  const g = parseInt(cleanHex.substring(2, 4), 16) || 0;
  const b = parseInt(cleanHex.substring(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export default function SketchCard({ savedDrawing, onDrawingChange, activeChapterNum }) {
  const [tool, setTool] = useState('pen'); // 'pen', 'highlighter', or 'eraser'
  const [brushColor, setBrushColor] = useState('var(--color-primary)');
  const [brushSize, setBrushSize] = useState(3);
  const [zoom, setZoom] = useState(1.0); // Smooth Zoom state
  const [isSpacePressed, setIsSpacePressed] = useState(false); // Space bar panning state
  const [isPanning, setIsPanning] = useState(false); // Active drag panning state

  // States to avoid accessing refs during render
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const canvasRef = useRef(null);
  const wrapperRef = useRef(null); // Ref to outer scrollable container
  const isDrawingRef = useRef(false);
  const lastX = useRef(0);
  const lastY = useRef(0);

  // Pan interaction position caches
  const isPanningRef = useRef(false);
  const panStartX = useRef(0);
  const panStartY = useRef(0);
  const panStartLeft = useRef(0);
  const panStartTop = useRef(0);

  // Keyboard spacebar listener for panning toggle
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpacePressed(true);
      }
    };

    const handleKeyUp = (e) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Undo/Redo history lists (base64 PNG states)
  const historyRef = useRef([]);
  const historyIndexRef = useRef(-1);

  const loadSavedImage = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!savedDrawing) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const img = new Image();
    img.onload = () => {
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
    img.src = savedDrawing;
  }, [savedDrawing]);

  const drawState = (dataUrl) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0);
    };
    img.src = dataUrl;
  };

  const zoomAtCenter = useCallback((zoomIn) => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const zoomFactor = 1.2;
    let nextZoom = zoom;
    if (zoomIn) {
      nextZoom = Math.min(3.0, zoom * zoomFactor);
    } else {
      nextZoom = Math.max(0.5, zoom / zoomFactor);
    }

    if (nextZoom === zoom) return;

    const rect = wrapper.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const contentX = (centerX + wrapper.scrollLeft) / zoom;
    const contentY = (centerY + wrapper.scrollTop) / zoom;

    setZoom(nextZoom);

    requestAnimationFrame(() => {
      wrapper.scrollLeft = contentX * nextZoom - centerX;
      wrapper.scrollTop = contentY * nextZoom - centerY;
    });
  }, [zoom]);

  // Handle active wheel zooming centered at the mouse cursor
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const handleWheel = (e) => {
      e.preventDefault();

      const zoomFactor = 1.05;
      let nextZoom = zoom;
      if (e.deltaY < 0) {
        nextZoom = Math.min(3.0, zoom * zoomFactor);
      } else {
        nextZoom = Math.max(0.5, zoom / zoomFactor);
      }

      if (nextZoom === zoom) return;

      const rect = wrapper.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const contentX = (cursorX + wrapper.scrollLeft) / zoom;
      const contentY = (cursorY + wrapper.scrollTop) / zoom;

      setZoom(nextZoom);

      requestAnimationFrame(() => {
        wrapper.scrollLeft = contentX * nextZoom - cursorX;
        wrapper.scrollTop = contentY * nextZoom - cursorY;
      });
    };

    wrapper.addEventListener('wheel', handleWheel, { passive: false });
    return () => wrapper.removeEventListener('wheel', handleWheel);
  }, [zoom]);

  // Handle ResizeObserver and canvas initialization
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const parentWidth = entry.contentRect.width;
        const parentHeight = entry.contentRect.height;
        const logicalWidth = Math.max(550, parentWidth);
        const logicalHeight = parentHeight || 280;

        if (parentWidth > 0 && logicalHeight > 0 && (canvas.width !== logicalWidth || canvas.height !== logicalHeight)) {
          const tempCanvas = document.createElement('canvas');
          tempCanvas.width = canvas.width;
          tempCanvas.height = canvas.height;
          const tempCtx = tempCanvas.getContext('2d');
          if (canvas.width > 0 && canvas.height > 0) {
            tempCtx.drawImage(canvas, 0, 0);
          }

          canvas.width = logicalWidth;
          canvas.height = logicalHeight;

          const ctx = canvas.getContext('2d');
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          if (tempCanvas.width > 0 && tempCanvas.height > 0) {
            ctx.drawImage(tempCanvas, 0, 0);
          } else {
            loadSavedImage();
          }
        }
      }
    });

    if (wrapperRef.current) {
      resizeObserver.observe(wrapperRef.current);
    }
    return () => resizeObserver.disconnect();
  }, [savedDrawing, activeChapterNum, loadSavedImage]);

  // Load saved drawing URL back to Canvas on mount/prop change
  useEffect(() => {
    historyRef.current = savedDrawing ? [savedDrawing] : [];
    historyIndexRef.current = savedDrawing ? 0 : -1;
    Promise.resolve().then(() => {
      setCanUndo(savedDrawing ? true : false);
      setCanRedo(false);
    });
    loadSavedImage();
  }, [activeChapterNum, savedDrawing, loadSavedImage]);

  const resolveColor = (colorStr) => {
    if (colorStr && colorStr.startsWith('var(')) {
      const varName = colorStr.replace('var(', '').replace(')', '').trim();
      let resolved = '';
      if (canvasRef.current) {
        resolved = window.getComputedStyle(canvasRef.current).getPropertyValue(varName).trim();
      }
      if (!resolved) {
        resolved = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
      }
      if (!resolved) {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const fallbacks = {
          '--color-primary': isDark ? '#38bdf8' : '#0e7278',
          '--color-purple': isDark ? '#c084fc' : '#7033a8',
          '--color-error': isDark ? '#f43f5e' : '#ad266e',
          '--color-success': isDark ? '#4ade80' : '#387b36',
          '--color-text': isDark ? '#f1f5f9' : '#1e1c16'
        };
        resolved = fallbacks[varName] || '#000000';
      }
      return resolved;
    }
    return colorStr;
  };

  // Handle pointer down (mouse, touch, or stylus pen)
  const handlePointerDown = (e) => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    // Check if middle click (button === 1) OR left click (button === 0) with Space bar pressed
    const shouldPan = e.button === 1 || (e.button === 0 && isSpacePressed);

    if (shouldPan) {
      e.preventDefault();
      setIsPanning(true);
      isPanningRef.current = true;
      panStartX.current = e.clientX;
      panStartY.current = e.clientY;
      panStartLeft.current = wrapper.scrollLeft;
      panStartTop.current = wrapper.scrollTop;
      canvas.setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0) return; // Only draw on left click
    canvas.setPointerCapture(e.pointerId);
    
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    lastX.current = (e.clientX - rect.left) * scaleX;
    lastY.current = (e.clientY - rect.top) * scaleY;
    isDrawingRef.current = true;
  };

  // Handle drawing movement
  const handlePointerMove = (e) => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    if (isPanningRef.current) {
      const dx = e.clientX - panStartX.current;
      const dy = e.clientY - panStartY.current;
      wrapper.scrollLeft = panStartLeft.current - dx;
      wrapper.scrollTop = panStartTop.current - dy;
      return;
    }

    if (!isDrawingRef.current) return;
    
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const currX = (e.clientX - rect.left) * scaleX;
    const currY = (e.clientY - rect.top) * scaleY;

    ctx.beginPath();
    ctx.moveTo(lastX.current, lastY.current);
    ctx.lineTo(currX, currY);
    
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = brushSize * 4;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      if (tool === 'highlighter') {
        const baseColor = resolveColor(brushColor);
        ctx.strokeStyle = baseColor.startsWith('#')
          ? hexToRgba(baseColor, 0.35)
          : baseColor.replace('rgb', 'rgba').replace(')', ', 0.35)');
        ctx.lineWidth = brushSize * 3;
      } else {
        ctx.strokeStyle = resolveColor(brushColor);
        ctx.lineWidth = brushSize;
      }
    }
    
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over'; // restore
    
    lastX.current = currX;
    lastY.current = currY;
  };

  // End drawing trace and save state to parent
  const handlePointerUp = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.releasePointerCapture(e.pointerId);

    if (isPanningRef.current) {
      setIsPanning(false);
      isPanningRef.current = false;
      return;
    }

    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    const dataUrl = canvas.toDataURL('image/png');
    
    // Save to history stack
    const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    nextHistory.push(dataUrl);
    if (nextHistory.length > 30) nextHistory.shift();
    historyRef.current = nextHistory;
    historyIndexRef.current = nextHistory.length - 1;

    setCanUndo(true);
    setCanRedo(false);

    onDrawingChange(dataUrl);
  };

  const handleUndo = () => {
    if (historyIndexRef.current > 0) {
      historyIndexRef.current -= 1;
      const dataUrl = historyRef.current[historyIndexRef.current];
      drawState(dataUrl);
      onDrawingChange(dataUrl);
      
      setCanUndo(true);
      setCanRedo(true);
    } else if (historyIndexRef.current === 0) {
      historyIndexRef.current = -1;
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      onDrawingChange('');
      
      setCanUndo(false);
      setCanRedo(true);
    }
  };

  const handleRedo = () => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyIndexRef.current += 1;
      const dataUrl = historyRef.current[historyIndexRef.current];
      drawState(dataUrl);
      onDrawingChange(dataUrl);
      
      setCanUndo(true);
      setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
    }
  };

  const handleClear = () => {
    if (!confirm('Are you sure you want to clear the sketchpad?')) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    historyRef.current = [];
    historyIndexRef.current = -1;
    setCanUndo(false);
    setCanRedo(false);
    onDrawingChange('');
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width;
    exportCanvas.height = canvas.height;
    const exportCtx = exportCanvas.getContext('2d');
    
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    exportCtx.fillStyle = isDark ? '#0a0e17' : '#f4f3ee';
    exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    exportCtx.drawImage(canvas, 0, 0);
    
    const dataUrl = exportCanvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `sketch_chapter_${activeChapterNum || 'notes'}.png`;
    link.href = dataUrl;
    link.click();
  };

  return (
    <div className="note-card glass-effect animate-in" style={{ animationDelay: '300ms' }}>
      <div className="note-card-header" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <div className="note-card-icon" style={{ background: 'var(--color-primary-highlight)', color: 'var(--color-primary)' }}>
            <Palette size={16} />
          </div>
          <span className="note-card-title">Handwritten Sketches & Stylus Notes</span>
          <span className="note-card-hint">Draw formulas or graphs</span>
        </div>
        
        {/* Draw settings */}
        <div className="sketch-settings-wrap" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* History (Undo / Redo) */}
          <div className="sketch-tools-container" style={{ marginRight: '4px' }}>
            <button 
              onClick={handleUndo} 
              className="btn-sketch-tool" 
              title="Undo drawing"
              disabled={!canUndo}
              style={{ padding: '6px 8px', opacity: !canUndo ? 0.35 : 1 }}
            >
              <Undo size={14} />
            </button>
            <button 
              onClick={handleRedo} 
              className="btn-sketch-tool" 
              title="Redo drawing"
              disabled={!canRedo}
              style={{ padding: '6px 8px', opacity: !canRedo ? 0.35 : 1 }}
            >
              <Redo size={14} />
            </button>
          </div>

          {/* Zoom controls */}
          <div className="sketch-tools-container" style={{ display: 'flex', alignItems: 'center', gap: '2px', marginRight: '4px' }}>
            <button 
              type="button"
              onClick={() => zoomAtCenter(false)} 
              className="btn-sketch-tool" 
              title="Zoom out"
              style={{ padding: '4px 6px', height: '28px', display: 'flex', alignItems: 'center' }}
            >
              <ZoomOut size={13} />
            </button>
            <span style={{ fontSize: '10px', fontWeight: 700, minWidth: '32px', textAlign: 'center', color: 'var(--color-text-muted)', userSelect: 'none' }}>
              {Math.round(zoom * 100)}%
            </span>
            <button 
              type="button"
              onClick={() => zoomAtCenter(true)} 
              className="btn-sketch-tool" 
              title="Zoom in"
              style={{ padding: '4px 6px', height: '28px', display: 'flex', alignItems: 'center' }}
            >
              <ZoomIn size={13} />
            </button>
          </div>

          {/* Tools */}
          <div className="sketch-tools-container">
            <button 
              onClick={() => setTool('pen')}
              className={`btn-sketch-tool ${tool === 'pen' ? 'active' : ''}`}
              title="Pen tool"
            >
              <Edit2 size={14} />
            </button>
            <button 
              onClick={() => setTool('highlighter')}
              className={`btn-sketch-tool ${tool === 'highlighter' ? 'active' : ''}`}
              title="Highlighter brush"
            >
              <Highlighter size={14} />
            </button>
            <button 
              onClick={() => setTool('eraser')}
              className={`btn-sketch-tool ${tool === 'eraser' ? 'active' : ''}`}
              title="Eraser tool"
            >
              <Eraser size={14} />
            </button>
          </div>

          {/* Color Palettes (Only show when using drawing brush) */}
          {(tool === 'pen' || tool === 'highlighter') && (
            <div className="sketch-colors-container">
              {COLORS.map(c => (
                <button
                  key={c.name}
                  onClick={() => setBrushColor(c.value)}
                  className="btn-sketch-color"
                  style={{
                    background: c.value,
                    border: brushColor === c.value ? '2px solid var(--color-text)' : '1px solid var(--color-border)',
                    transform: brushColor === c.value ? 'scale(1.15)' : 'none'
                  }}
                  title={c.name}
                />
              ))}
            </div>
          )}

          {/* Brush thickness slider */}
          <div className="sketch-slider-container">
            <span className="sketch-slider-label">Size</span>
            <input 
              type="range"
              min="1"
              max="10"
              value={brushSize}
              onChange={(e) => setBrushSize(parseInt(e.target.value))}
              className="sketch-slider-input"
            />
          </div>

          {/* Actions */}
          <button className="btn-sketch-tool" onClick={handleDownload} title="Export sketch as PNG" style={{ padding: '6px 8px' }}>
            <Download size={14} />
          </button>
          
          <button className="btn-concept-action delete btn-sketch-clear" onClick={handleClear} title="Clear Sketchpad">
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* Drawing Pad Canvas Container */}
      <div 
        ref={wrapperRef}
        className="sketch-canvas-wrap" 
        style={{ 
          overflow: 'auto', 
          position: 'relative', 
          width: '100%', 
          height: '100%', 
          minHeight: '280px',
          cursor: isPanning ? 'grabbing' : (isSpacePressed ? 'grab' : 'default')
        }}
      >
        <div style={{
          width: `${canvasRef.current ? canvasRef.current.width * zoom : 600}px`,
          height: `${canvasRef.current ? canvasRef.current.height * zoom : 280}px`,
          position: 'relative'
        }}>
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="sketch-canvas"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
              transition: 'transform 0.1s ease',
              display: 'block',
              cursor: isPanning ? 'grabbing' : (isSpacePressed ? 'grab' : (tool === 'eraser' ? 'cell' : 'crosshair'))
            }}
          />
        </div>
      </div>
    </div>
  );
}
