import React, { useEffect, useRef, useState, useCallback } from 'react';
import { fabric } from 'fabric';
import styles from './Minimap.module.css';
import { useStore } from '../../store/useStore';
import { Map, Ruler } from 'lucide-react';

interface MinimapProps {
  fabricCanvas: fabric.Canvas | null;
}

export const Minimap: React.FC<MinimapProps> = ({ fabricCanvas }) => {
  const canvasWidth = useStore(s => s.canvasWidth);
  const canvasHeight = useStore(s => s.canvasHeight);
  const [showMinimap, setShowMinimap] = useState(true);
  const [showRulers, setShowRulers] = useState(false);
  const [viewport, setViewport] = useState({ left: 0, top: 0, width: 1280, height: 720 });
  const minimapRef = useRef<HTMLDivElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const hRulerRef = useRef<HTMLCanvasElement>(null);
  const vRulerRef = useRef<HTMLCanvasElement>(null);
  const isDrawingMinimap = useRef(false);
  const isDragging = useRef(false);

  // Update viewport indicator
  const updateViewport = useCallback(() => {
    if (!fabricCanvas || !showMinimap) return;
    
    const vpt = fabricCanvas.viewportTransform;
    if (!vpt) return;
    
    const zoom = fabricCanvas.getZoom();
    const viewLeft = -vpt[4] / zoom;
    const viewTop = -vpt[5] / zoom;
    const viewWidth = (fabricCanvas.getWidth() || window.innerWidth) / zoom;
    const viewHeight = (fabricCanvas.getHeight() || window.innerHeight) / zoom;
    
    setViewport({
      left: Math.max(0, viewLeft),
      top: Math.max(0, viewTop),
      width: Math.min(canvasWidth, viewWidth),
      height: Math.min(canvasHeight, viewHeight),
    });
  }, [fabricCanvas, showMinimap, canvasWidth, canvasHeight]);

  // Draw rulers
  const drawRulers = useCallback(() => {
    if (!showRulers) return;
    
    // Horizontal ruler
    if (hRulerRef.current) {
      const ctx = hRulerRef.current.getContext('2d');
      if (!ctx) return;
      
      const width = hRulerRef.current.width;
      const height = hRulerRef.current.height;
      
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = 'var(--bg-secondary)';
      ctx.fillRect(0, 0, width, height);
      
      ctx.strokeStyle = 'var(--border-color)';
      ctx.fillStyle = 'var(--text-muted)';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      
      const zoom = fabricCanvas?.getZoom() || 1;
      const vpt = fabricCanvas?.viewportTransform || [1, 0, 0, 1, 0, 0];
      const panX = vpt[4];
      
      const step = zoom >= 2 ? 25 : zoom >= 1 ? 50 : 100;
      const start = Math.floor((-panX / zoom) / step) * step;
      const end = start + (width / zoom) + step;
      
      for (let x = start; x <= end; x += step) {
        const screenX = x * zoom + panX;
        if (screenX < 0 || screenX > width) continue;
        
        ctx.beginPath();
        ctx.moveTo(screenX, height);
        ctx.lineTo(screenX, height - 10);
        ctx.stroke();
        
        ctx.fillText(String(Math.round(x)), screenX, height - 14);
      }
      
      const minorStep = step / 5;
      for (let x = start; x <= end; x += minorStep) {
        const screenX = x * zoom + panX;
        if (screenX < 0 || screenX > width) continue;
        
        ctx.beginPath();
        ctx.moveTo(screenX, height);
        ctx.lineTo(screenX, height - 4);
        ctx.stroke();
      }
    }
    
    // Vertical ruler
    if (vRulerRef.current) {
      const ctx = vRulerRef.current.getContext('2d');
      if (!ctx) return;
      
      const width = vRulerRef.current.width;
      const height = vRulerRef.current.height;
      
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = 'var(--bg-secondary)';
      ctx.fillRect(0, 0, width, height);
      
      ctx.strokeStyle = 'var(--border-color)';
      ctx.fillStyle = 'var(--text-muted)';
      ctx.font = '9px monospace';
      ctx.textAlign = 'right';
      
      const zoom = fabricCanvas?.getZoom() || 1;
      const vpt = fabricCanvas?.viewportTransform || [1, 0, 0, 1, 0, 0];
      const panY = vpt[5];
      
      const step = zoom >= 2 ? 25 : zoom >= 1 ? 50 : 100;
      const start = Math.floor((-panY / zoom) / step) * step;
      const end = start + (height / zoom) + step;
      
      for (let y = start; y <= end; y += step) {
        const screenY = y * zoom + panY;
        if (screenY < 0 || screenY > height) continue;
        
        ctx.beginPath();
        ctx.moveTo(width, screenY);
        ctx.lineTo(width - 10, screenY);
        ctx.stroke();
        
        ctx.save();
        ctx.translate(width - 14, screenY + 3);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(String(Math.round(y)), 0, 0);
        ctx.restore();
      }
      
      const minorStep = step / 5;
      for (let y = start; y <= end; y += minorStep) {
        const screenY = y * zoom + panY;
        if (screenY < 0 || screenY > height) continue;
        
        ctx.beginPath();
        ctx.moveTo(width, screenY);
        ctx.lineTo(width - 4, screenY);
        ctx.stroke();
      }
    }
  }, [fabricCanvas, showRulers]);

  // Draw minimap thumbnail
  const drawMinimap = useCallback(() => {
    if (!fabricCanvas || !minimapCanvasRef.current || !showMinimap) return;
    if (isDrawingMinimap.current) return;
    isDrawingMinimap.current = true;
    const mc = minimapCanvasRef.current;
    const rect = mc.parentElement?.getBoundingClientRect();
    if (!rect) { isDrawingMinimap.current = false; return; }
    const dpr = window.devicePixelRatio || 1;
    const w = rect.width;
    const h = rect.height;
    mc.width = w * dpr;
    mc.height = h * dpr;
    const ctx = mc.getContext('2d');
    if (!ctx) { isDrawingMinimap.current = false; return; }
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / canvasWidth, h / canvasHeight);
    const offX = (w - canvasWidth * scale) / 2;
    const offY = (h - canvasHeight * scale) / 2;
    ctx.drawImage((fabricCanvas as any).lowerCanvasEl, offX, offY, canvasWidth * scale, canvasHeight * scale);
    isDrawingMinimap.current = false;
  }, [fabricCanvas, showMinimap, canvasWidth, canvasHeight]);

  // Listen to canvas changes
  useEffect(() => {
    if (!fabricCanvas) return;
    
    const onRender = () => {
      updateViewport();
      drawRulers();
      drawMinimap();
    };
    
    fabricCanvas.on('after:render', onRender);
    fabricCanvas.on('canvas:resize', onRender);
    
    updateViewport();
    drawRulers();
    drawMinimap();
    
    return () => {
      fabricCanvas.off('after:render', onRender);
      fabricCanvas.off('canvas:resize', onRender);
    };
  }, [fabricCanvas, updateViewport, drawRulers, drawMinimap]);

  // Pan main canvas to the point on minimap
  const panTo = useCallback((clientX: number, clientY: number) => {
    if (!fabricCanvas || !minimapRef.current) return;
    const rect = minimapRef.current.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width * canvasWidth;
    const y = (clientY - rect.top) / rect.height * canvasHeight;
    const zoom = fabricCanvas.getZoom();
    const vpt = fabricCanvas.viewportTransform;
    if (!vpt) return;
    vpt[4] = -x * zoom + fabricCanvas.getWidth() / 2;
    vpt[5] = -y * zoom + fabricCanvas.getHeight() / 2;
    fabricCanvas.requestRenderAll();
    updateViewport();
  }, [fabricCanvas, canvasWidth, canvasHeight, updateViewport]);

  // Handle minimap mousedown to start drag navigation
  const onMinimapMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    isDragging.current = true;
    panTo(e.clientX, e.clientY);
  };

  // Window-level move/up for smooth dragging outside minimap bounds
  useEffect(() => {
    if (!showMinimap) return;
    const onMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      e.preventDefault();
      panTo(e.clientX, e.clientY);
    };
    const onUp = () => { isDragging.current = false; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [showMinimap, panTo]);

  // Calculate viewport indicator style
  const viewportStyle = {
    left: `${(viewport.left / canvasWidth) * 100}%`,
    top: `${(viewport.top / canvasHeight) * 100}%`,
    width: `${(viewport.width / canvasWidth) * 100}%`,
    height: `${(viewport.height / canvasHeight) * 100}%`,
  };

  return (
    <>
      {/* Minimap Toggle */}
      <button 
        className={`${styles.minimapToggle} ${showMinimap ? styles.active : ''}`}
        onClick={() => setShowMinimap(!showMinimap)}
        title={showMinimap ? 'Hide Minimap' : 'Show Minimap'}
      >
        <Map size={16} />
      </button>
      
      {/* Ruler Toggle */}
      <button 
        className={`${styles.rulerToggle} ${showRulers ? styles.active : ''}`}
        onClick={() => setShowRulers(!showRulers)}
        title={showRulers ? 'Hide Rulers' : 'Show Rulers'}
      >
        <Ruler size={12} />
      </button>
      
      {/* Rulers */}
      {showRulers && (
        <>
          <div className={styles.rulerCorner}>px</div>
          <canvas ref={hRulerRef} className={`${styles.ruler} ${styles.rulerHorizontal}`} width={800} height={24} />
          <canvas ref={vRulerRef} className={`${styles.ruler} ${styles.rulerVertical}`} width={32} height={600} />
        </>
      )}
      
      {/* Minimap */}
      {showMinimap && (
        <div 
          ref={minimapRef} 
          className={styles.minimap}
          onMouseDown={onMinimapMouseDown}
          title="Drag to navigate"
        >
          <canvas ref={minimapCanvasRef} className={styles.minimapCanvas} />
          <div className={styles.viewportIndicator} style={viewportStyle} />
        </div>
      )}
    </>
  );
};
