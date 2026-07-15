import React, { useEffect, useRef, useState, useCallback } from 'react';
import { fabric } from 'fabric';
import styles from './CanvasWorkspace.module.css';
import { useStore } from '../../store/useStore';
import { getStroke } from 'perfect-freehand';
import { saveProject, loadProject, saveSettings, type SavedProject } from '../../utils/localPersistence';
import { Minimap } from '../Minimap/Minimap';
import { ContextMenu } from '../ContextMenu/ContextMenu';
import { getSvgPathFromStroke, SHAPE_TOOLS, FREEHAND_TOOLS, BRUSH_TOOLS } from '../../utils/canvasHelpers';

declare module 'fabric' {
  namespace fabric {
    interface Object {
      layerId?: string;
    }
    interface IGroupOptions {
      layerId?: string;
    }
  }
}

export const CanvasWorkspace: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [fabricCanvas, setFabricCanvas] = useState<fabric.Canvas | null>(null);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [toolModeKey, setToolModeKey] = useState(0);

  const isHistoryRestoring = useRef(false);
  const skipHistoryLoad = useRef(false);

  // Shape drawing state
  const isDrawingShape = useRef(false);
  const shapeStart = useRef<{ x: number; y: number } | null>(null);
  const activeShape = useRef<fabric.Object | null>(null);

  // Freehand state
  const freehandPoints = useRef<number[][]>([]);
  const freehandOverlayRef = useRef<HTMLCanvasElement>(null);

  // Lasso state
  const isLassoSelection = useRef(false);

  // Pan state
  const isPanning = useRef(false);
  const spaceDown = useRef(false);
  const lastPan = useRef<{ x: number; y: number } | null>(null);

  // Context menu state
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);

  // RAF throttle for renderAll
  const rafId = useRef<number>(0);

  // Store refs to our event handlers so we can remove them precisely
  const mouseDownHandler = useRef<((o: fabric.IEvent) => void) | null>(null);
  const mouseMoveHandler = useRef<((o: fabric.IEvent) => void) | null>(null);
  const mouseUpHandler = useRef<((o: fabric.IEvent) => void) | null>(null);

  const {
    activeTool, brushSize, brushColor, brushOpacity,
    history, historyIndex, pushHistory,
    layers, activeLayerId, setActiveTool,
    gridSize, snapToGrid, showGrid, canvasWidth, canvasHeight,
    clipboard, setClipboard,
    symmetryMode,
    rectRadius, starPoints, polygonSides, fontSize, textAlign,
    autoSaveEnabled, setLastSavedAt, loadSavedSettings,
    smartGuides,
  } = useStore();

  // ── Helpers ──────────────────────────────────────────────────────
  const hexToRgba = useCallback((hex: string, alpha: number) => {
    if (hex.length === 4) hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }, []);

  const throttledRender = useCallback((fc: fabric.Canvas) => {
    if (rafId.current) cancelAnimationFrame(rafId.current);
    rafId.current = requestAnimationFrame(() => {
      fc.renderAll();
    });
  }, []);

  const snapPoint = useCallback((x: number, y: number): { x: number; y: number } => {
    if (!snapToGrid) return { x, y };
    return {
      x: Math.round(x / gridSize) * gridSize,
      y: Math.round(y / gridSize) * gridSize,
    };
  }, [snapToGrid, gridSize]);

  const saveToHistory = useCallback((fc: fabric.Canvas) => {
    if (isHistoryRestoring.current || isDrawingShape.current) return;
    skipHistoryLoad.current = true;
    const json = JSON.stringify(fc.toJSON(['layerId']));
    pushHistory(json);
  }, [pushHistory]);

  const zoomToFit = useCallback(() => {
    if (!fabricCanvas) return;
    const objs = fabricCanvas.getObjects();
    if (objs.length === 0) {
      fabricCanvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      setZoomLevel(100);
      return;
    }
    const bounds = objs.reduce((acc, obj) => {
      const r = obj.getBoundingRect();
      return {
        minX: Math.min(acc.minX, r.left),
        minY: Math.min(acc.minY, r.top),
        maxX: Math.max(acc.maxX, r.left + r.width),
        maxY: Math.max(acc.maxY, r.top + r.height),
      };
    }, { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
    const padding = 40;
    const objW = bounds.maxX - bounds.minX + padding * 2;
    const objH = bounds.maxY - bounds.minY + padding * 2;
    const canvasW = fabricCanvas.getWidth();
    const canvasH = fabricCanvas.getHeight();
    const zoom = Math.min(canvasW / objW, canvasH / objH, 5);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    fabricCanvas.setViewportTransform([zoom, 0, 0, zoom, -cx * zoom + canvasW / 2, -cy * zoom + canvasH / 2]);
    setZoomLevel(Math.round(zoom * 100));
  }, [fabricCanvas]);

  const zoomToSelection = useCallback(() => {
    if (!fabricCanvas) return;
    const obj = fabricCanvas.getActiveObject();
    if (!obj) { zoomToFit(); return; }
    const r = obj.getBoundingRect();
    const padding = 20;
    const objW = r.width + padding * 2;
    const objH = r.height + padding * 2;
    const canvasW = fabricCanvas.getWidth();
    const canvasH = fabricCanvas.getHeight();
    const zoom = Math.min(canvasW / objW, canvasH / objH, 10);
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    fabricCanvas.setViewportTransform([zoom, 0, 0, zoom, -cx * zoom + canvasW / 2, -cy * zoom + canvasH / 2]);
    setZoomLevel(Math.round(zoom * 100));
  }, [fabricCanvas, zoomToFit]);

  // ── Initialize Canvas ──────────────────────────────────────────
  useEffect(() => {
    if (!canvasRef.current) return;

    const fc = new fabric.Canvas(canvasRef.current, {
      width: 1280,
      height: 720,
      backgroundColor: '#ffffff',
      isDrawingMode: false,
      selection: true,
      preserveObjectStacking: true,
      stopContextMenu: false,
    });

    setFabricCanvas(fc);

    // Transform controls styling
    fabric.Object.prototype.set({
      transparentCorners: false,
      cornerColor: '#6366f1',
      cornerStrokeColor: '#6366f1',
      cornerSize: 10,
      cornerStyle: 'circle',
      borderColor: '#6366f1',
      borderScaleFactor: 1.5,
      padding: 5,
    });

    // Load saved project asynchronously (don't block canvas setup)
    const cancelled = { current: false };
    (async () => {
      try {
        await loadSavedSettings();
        if (cancelled.current) return;
        
        const savedProject = await loadProject();
        if (cancelled.current) return;
        if (savedProject) {
          isHistoryRestoring.current = true;
          fc.loadFromJSON(savedProject.canvas, () => {
            if (cancelled.current) return;
            fc.renderAll();
            isHistoryRestoring.current = false;
            setLastSavedAt(savedProject.savedAt);
            pushHistory(JSON.stringify(fc.toJSON(['layerId'])));
            setToolModeKey(k => k + 1);
          });
          // Update canvas dimensions from saved project
          if (savedProject.canvasWidth && savedProject.canvasHeight) {
            const { setCanvasSize } = useStore.getState();
            setCanvasSize(savedProject.canvasWidth, savedProject.canvasHeight);
            fc.setDimensions({ width: savedProject.canvasWidth, height: savedProject.canvasHeight });
          }
        } else {
          skipHistoryLoad.current = true;
          pushHistory(JSON.stringify(fc.toJSON(['layerId'])));
        }
      } catch (err) {
        if (cancelled.current) return;
        console.error('Failed to load saved project:', err);
        skipHistoryLoad.current = true;
        pushHistory(JSON.stringify(fc.toJSON(['layerId'])));
      }
    })();

    return () => {
      cancelled.current = true;
      isHistoryRestoring.current = false;
      fc.dispose();
    };
  }, []);

  // ── Scroll Wheel Zoom + Space+Drag Pan ─────────────────────────
  useEffect(() => {
    if (!fabricCanvas || !containerRef.current) return;
    const container = containerRef.current;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      let zoom = fabricCanvas.getZoom();
      zoom = Math.max(0.05, Math.min(20, zoom * (1 - e.deltaY * 0.001)));
      const canvasEl = fabricCanvas.getElement();
      const canvasRect = canvasEl.getBoundingClientRect();
      fabricCanvas.zoomToPoint(new fabric.Point(e.clientX - canvasRect.left, e.clientY - canvasRect.top), zoom);
      setZoomLevel(Math.round(zoom * 100));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement).isContentEditable) return;
      if (e.code === 'Space') {
        spaceDown.current = true;
        container.style.cursor = 'grab';
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        fabricCanvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
        setZoomLevel(100);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '1') {
        e.preventDefault();
        zoomToFit();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '2') {
        e.preventDefault();
        zoomToSelection();
      }
      // Arrow key nudge
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const activeObj = fabricCanvas.getActiveObject();
        if (!activeObj) return;
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowUp') activeObj.set('top', (activeObj.top || 0) - step);
        if (e.key === 'ArrowDown') activeObj.set('top', (activeObj.top || 0) + step);
        if (e.key === 'ArrowLeft') activeObj.set('left', (activeObj.left || 0) - step);
        if (e.key === 'ArrowRight') activeObj.set('left', (activeObj.left || 0) + step);
        activeObj.setCoords();
        fabricCanvas.renderAll();
        if (isHistoryRestoring.current || isDrawingShape.current) return;
        const json = JSON.stringify(fabricCanvas.toJSON(['layerId']));
        useStore.getState().pushHistory(json);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDown.current = false;
        isPanning.current = false;
        lastPan.current = null;
        container.style.cursor = '';
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (spaceDown.current) {
        isPanning.current = true;
        lastPan.current = { x: e.clientX, y: e.clientY };
        container.style.cursor = 'grabbing';
        fabricCanvas.selection = false;
      }
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!isPanning.current || !lastPan.current) return;
      const vpt = fabricCanvas.viewportTransform;
      if (!vpt) return;
      vpt[4] += e.clientX - lastPan.current.x;
      vpt[5] += e.clientY - lastPan.current.y;
      fabricCanvas.requestRenderAll();
      lastPan.current = { x: e.clientX, y: e.clientY };
    };
    const onMouseUp = () => {
      if (isPanning.current) {
        isPanning.current = false;
        lastPan.current = null;
        container.style.cursor = spaceDown.current ? 'grab' : '';
        fabricCanvas.selection = true;
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      setCtxMenu({ x: e.clientX, y: e.clientY });
    };
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('mousedown', onMouseDown);
    container.addEventListener('mousemove', onMouseMove);
    container.addEventListener('mouseup', onMouseUp);
    container.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('mousedown', onMouseDown);
      container.removeEventListener('mousemove', onMouseMove);
      container.removeEventListener('mouseup', onMouseUp);
      container.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [fabricCanvas, zoomToFit, zoomToSelection]);

  // ── Image Upload / Delete / Export / Copy / Paste ─────────────
  const activeLayerIdRef = useRef(activeLayerId);
  const layersRef = useRef(layers);
  const clipboardRef = useRef(clipboard);
  const canvasWidthRef = useRef(canvasWidth);
  const canvasHeightRef = useRef(canvasHeight);
  activeLayerIdRef.current = activeLayerId;
  layersRef.current = layers;
  clipboardRef.current = clipboard;
  canvasWidthRef.current = canvasWidth;
  canvasHeightRef.current = canvasHeight;

  useEffect(() => {
    if (!fabricCanvas) return;
    const currentContainer = containerRef.current;
    if (!currentContainer) return;

    const insertImage = (file: File) => {
      if (!file.type.startsWith('image/')) return;
      const activeLayer = layersRef.current.find(l => l.id === activeLayerIdRef.current);
      if (activeLayer && (!activeLayer.visible || activeLayer.locked)) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const data = ev.target?.result;
        if (typeof data !== 'string') return;
        fabric.Image.fromURL(data, (img) => {
          if (!img || !(fabricCanvas as any).lowerCanvasEl?.parentNode) return;
          (img as any).set('layerId', activeLayerIdRef.current);
          const w = img.width || 100;
          const h = img.height || 100;
          const maxDim = 600;
          if (w > maxDim || h > maxDim)
            img.scale(Math.min(maxDim / w, maxDim / h));
          img.set({ left: 80, top: 80 });
          fabricCanvas.add(img);
          fabricCanvas.setActiveObject(img);
          setActiveTool('select');
        });
      };
      reader.onerror = () => {
        console.error('Failed to read image file');
      };
      reader.readAsDataURL(file);
    };

    const onCustom = (e: Event) => {
      const ce = e as CustomEvent;
      switch (ce.type) {
        case 'app:insert-image': {
          if (ce.detail?.file) insertImage(ce.detail.file);
          break;
        }
        case 'app:delete-active-object': {
          const objs = fabricCanvas.getActiveObjects();
          objs.forEach(obj => {
            const layer = layersRef.current.find(l => l.id === obj.get('layerId'));
            if (!layer?.locked) fabricCanvas.remove(obj);
          });
          fabricCanvas.discardActiveObject();
          fabricCanvas.renderAll();
          break;
        }
        case 'app:copy': {
          const activeObj = fabricCanvas.getActiveObject();
          if (activeObj) {
            const json = JSON.stringify(activeObj.toJSON(['layerId']));
            setClipboard(json);
          }
          break;
        }
        case 'app:paste': {
          if (!clipboardRef.current) break;
          const json = JSON.parse(clipboardRef.current);
          (fabric.util as any).enlivenObjects([json], (objects: fabric.Object[]) => {
            if (!(fabricCanvas as any).lowerCanvasEl?.parentNode) return;
            objects.forEach((obj) => {
              obj.set({
                left: (obj.left || 0) + 20,
                top: (obj.top || 0) + 20,
                layerId: activeLayerIdRef.current ?? undefined,
              });
              fabricCanvas.add(obj);
              fabricCanvas.setActiveObject(obj);
            });
            fabricCanvas.renderAll();
          });
          break;
        }
        case 'app:duplicate': {
          const activeObj = fabricCanvas.getActiveObject();
          if (!activeObj) break;
          const json = JSON.stringify(activeObj.toJSON(['layerId']));
          const parsed = JSON.parse(json);
          (fabric.util as any).enlivenObjects([parsed], (objects: fabric.Object[]) => {
            if (!(fabricCanvas as any).lowerCanvasEl?.parentNode) return;
            objects.forEach((obj) => {
              obj.set({
                left: (obj.left || 0) + 20,
                top: (obj.top || 0) + 20,
                layerId: activeLayerIdRef.current ?? undefined,
              });
              fabricCanvas.add(obj);
              fabricCanvas.setActiveObject(obj);
            });
            fabricCanvas.renderAll();
          });
          break;
        }
        case 'app:select-all': {
          const objs = fabricCanvas.getObjects().filter((obj) => {
            const layerId = obj.get('layerId');
            const layer = layersRef.current.find(l => l.id === layerId);
            return layer && layer.visible && !layer.locked;
          });
          if (objs.length === 0) break;
          const sel = new fabric.ActiveSelection(objs, { canvas: fabricCanvas });
          fabricCanvas.setActiveObject(sel);
          fabricCanvas.renderAll();
          break;
        }
        case 'app:align-left':
        case 'app:align-center-h':
        case 'app:align-right':
        case 'app:align-top':
        case 'app:align-center-v':
        case 'app:align-bottom': {
          const active = fabricCanvas.getActiveObject();
          if (!active || active.type === 'activeSelection') {
            const sel = fabricCanvas.getActiveObject();
            if (sel && sel.type === 'activeSelection') {
              const objs = (sel as fabric.ActiveSelection).getObjects();
              const b = sel.getBoundingRect();
              objs.forEach(obj => {
                const objBound = obj.getBoundingRect();
                if (ce.type === 'app:align-left') obj.set('left', (obj.left ?? 0) + (b.left - objBound.left));
                else if (ce.type === 'app:align-center-h') obj.set('left', (obj.left ?? 0) + (b.left + b.width / 2 - objBound.left - objBound.width / 2));
                else if (ce.type === 'app:align-right') obj.set('left', (obj.left ?? 0) + (b.left + b.width - objBound.left - objBound.width));
                else if (ce.type === 'app:align-top') obj.set('top', (obj.top ?? 0) + (b.top - objBound.top));
                else if (ce.type === 'app:align-center-v') obj.set('top', (obj.top ?? 0) + (b.top + b.height / 2 - objBound.top - objBound.height / 2));
                else if (ce.type === 'app:align-bottom') obj.set('top', (obj.top ?? 0) + (b.top + b.height - objBound.top - objBound.height));
                obj.setCoords();
              });
            }
          } else {
            fabricCanvas.getObjects().forEach(obj => {
              const objBound = obj.getBoundingRect();
              if (ce.type === 'app:align-left') obj.set('left', (obj.left ?? 0) + (0 - objBound.left));
              else if (ce.type === 'app:align-center-h') obj.set('left', (obj.left ?? 0) + (canvasWidthRef.current / 2 - objBound.left - objBound.width / 2));
              else if (ce.type === 'app:align-right') obj.set('left', (obj.left ?? 0) + (canvasWidthRef.current - objBound.left - objBound.width));
              else if (ce.type === 'app:align-top') obj.set('top', (obj.top ?? 0) + (0 - objBound.top));
              else if (ce.type === 'app:align-center-v') obj.set('top', (obj.top ?? 0) + (canvasHeightRef.current / 2 - objBound.top - objBound.height / 2));
              else if (ce.type === 'app:align-bottom') obj.set('top', (obj.top ?? 0) + (canvasHeightRef.current - objBound.top - objBound.height));
              obj.setCoords();
            });
          }
          fabricCanvas.renderAll();
          break;
        }

        case 'app:bring-front': {
          const a = fabricCanvas.getActiveObject();
          if (a) { fabricCanvas.bringToFront(a); fabricCanvas.renderAll(); }
          break;
        }
        case 'app:send-back': {
          const a = fabricCanvas.getActiveObject();
          if (a) { fabricCanvas.sendToBack(a); fabricCanvas.renderAll(); }
          break;
        }
        case 'app:bring-forward': {
          const a = fabricCanvas.getActiveObject();
          if (a) { fabricCanvas.bringForward(a); fabricCanvas.renderAll(); }
          break;
        }
        case 'app:send-backward': {
          const a = fabricCanvas.getActiveObject();
          if (a) { fabricCanvas.sendBackwards(a); fabricCanvas.renderAll(); }
          break;
        }

        case 'app:group': {
          const sel = fabricCanvas.getActiveObject();
          if (sel && sel.type === 'activeSelection') {
            const group = (sel as any).toGroup();
            (group as any).set('layerId', activeLayerIdRef.current);
            fabricCanvas.renderAll();
          }
          break;
        }
        case 'app:ungroup': {
          const sel = fabricCanvas.getActiveObject();
          if (sel && sel.type === 'group') {
            (sel as fabric.Group).toActiveSelection();
            fabricCanvas.renderAll();
          }
          break;
        }

        case 'app:lock-object': {
          const a = fabricCanvas.getActiveObject();
          if (a) {
            const isLocked = a.selectable === false;
            a.set({ selectable: isLocked, evented: isLocked, lockMovementX: !isLocked, lockMovementY: !isLocked });
            fabricCanvas.discardActiveObject();
            fabricCanvas.renderAll();
          }
          break;
        }

        case 'app:duplicate-layer': {
          const { sourceLayerId, newLayerId } = ce.detail;
          const objectsToClone = fabricCanvas.getObjects().filter(obj => obj.get('layerId') === sourceLayerId);
          objectsToClone.forEach(obj => {
            obj.clone((cloned: fabric.Object) => {
              cloned.set('layerId', newLayerId);
              fabricCanvas.add(cloned);
            });
          });
          fabricCanvas.renderAll();
          break;
        }

        case 'app:merge-layers': {
          const { topLayerId, bottomLayerId } = ce.detail;
          const topObjects = fabricCanvas.getObjects().filter(obj => obj.get('layerId') === topLayerId);
          topObjects.forEach(obj => obj.set('layerId', bottomLayerId));
          fabricCanvas.renderAll();
          break;
        }

        case 'app:flatten-layers': {
          const newLayerId = ce.detail?.layerId;
          if (!newLayerId) break;
          fabricCanvas.getObjects().forEach(obj => {
            obj.set('layerId', newLayerId);
          });
          fabricCanvas.renderAll();
          break;
        }

        case 'app:text-bold': {
          const a = fabricCanvas.getActiveObject();
          if (a && (a.type === 'i-text' || a.type === 'textbox')) {
            const isBold = (a as fabric.IText).fontWeight === 'bold';
            (a as fabric.IText).set({ fontWeight: isBold ? 'normal' : 'bold' });
            fabricCanvas.renderAll();
          }
          break;
        }
        case 'app:text-italic': {
          const a = fabricCanvas.getActiveObject();
          if (a && (a.type === 'i-text' || a.type === 'textbox')) {
            const isItalic = (a as fabric.IText).fontStyle === 'italic';
            (a as fabric.IText).set({ fontStyle: isItalic ? 'normal' : 'italic' });
            fabricCanvas.renderAll();
          }
          break;
        }
        case 'app:text-underline': {
          const a = fabricCanvas.getActiveObject();
          if (a && (a.type === 'i-text' || a.type === 'textbox')) {
            (a as fabric.IText).set({ underline: !(a as fabric.IText).underline });
            fabricCanvas.renderAll();
          }
          break;
        }
        case 'app:text-font': {
          const a = fabricCanvas.getActiveObject();
          if (a && (a.type === 'i-text' || a.type === 'textbox') && ce.detail?.font) {
            (a as fabric.IText).set({ fontFamily: ce.detail.font });
            fabricCanvas.renderAll();
          }
          break;
        }
        case 'app:text-align': {
          const a = fabricCanvas.getActiveObject();
          if (a && (a.type === 'i-text' || a.type === 'textbox') && ce.detail?.align) {
            (a as fabric.IText).set({ textAlign: ce.detail.align });
            fabricCanvas.renderAll();
          }
          break;
        }
        case 'app:text-size': {
          const a = fabricCanvas.getActiveObject();
          if (a && (a.type === 'i-text' || a.type === 'textbox') && ce.detail?.size) {
            (a as fabric.IText).set({ fontSize: Math.max(8, parseInt(ce.detail.size)) });
            fabricCanvas.renderAll();
          }
          break;
        }

        case 'app:object-modify': {
          const activeObj = fabricCanvas.getActiveObject();
          if (!activeObj || !ce.detail) break;
          const { prop, value } = ce.detail;
          if (prop === 'x') activeObj.set('left', parseFloat(value));
          else if (prop === 'y') activeObj.set('top', parseFloat(value));
          else if (prop === 'width') {
            const curH = (activeObj.height || 1) * (activeObj.scaleY || 1);
            activeObj.set({ scaleX: parseFloat(value) / (activeObj.width || 1), scaleY: curH / (activeObj.height || 1) });
          } else if (prop === 'height') {
            const curW = (activeObj.width || 1) * (activeObj.scaleX || 1);
            activeObj.set({ scaleY: parseFloat(value) / (activeObj.height || 1), scaleX: curW / (activeObj.width || 1) });
          } else if (prop === 'rotation') activeObj.set('angle', parseFloat(value));
          else if (prop === 'opacity') activeObj.set('opacity', parseFloat(value) / 100);
          else if (prop === 'fill') activeObj.set('fill', value);
          else if (prop === 'stroke') activeObj.set('stroke', value);
          else if (prop === 'strokeWidth') activeObj.set('strokeWidth', parseFloat(value));
          activeObj.setCoords();
          fabricCanvas.renderAll();
          const obj = (activeObj as fabric.ActiveSelection)._objects?.[0] || activeObj;
          window.dispatchEvent(new CustomEvent('app:object-selected', {
            detail: {
              x: Math.round(obj.left || 0),
              y: Math.round(obj.top || 0),
              width: Math.round((obj.width || 0) * (obj.scaleX || 1)),
              height: Math.round((obj.height || 0) * (obj.scaleY || 1)),
              rotation: Math.round(obj.angle || 0),
              scaleX: Math.round((obj.scaleX || 1) * 100) / 100,
              scaleY: Math.round((obj.scaleY || 1) * 100) / 100,
              opacity: Math.round((obj.opacity || 1) * 100),
              fill: (obj as any).fill || '#000000',
              stroke: (obj as any).stroke || 'transparent',
              strokeWidth: Math.round((obj as any).strokeWidth || 0),
            }
          }));
          saveToHistory(fabricCanvas);
          break;
        }

        case 'app:export': {
          const link = document.createElement('a');
          link.download = 'drawing.png';
          link.href = fabricCanvas.toDataURL({ format: 'png', quality: 1 });
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          break;
        }
        case 'app:export-svg': {
          const svg = fabricCanvas.toSVG();
          const blob = new Blob([svg], { type: 'image/svg+xml' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.download = 'drawing.svg';
          link.href = url;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
          break;
        }
        case 'app:export-selected': {
          const activeObj = fabricCanvas.getActiveObject();
          if (!activeObj) break;
          
          // Clone and export only selected objects
          const tempCanvas = new fabric.Canvas(null, {
            width: activeObj.getBoundingRect().width + 20,
            height: activeObj.getBoundingRect().height + 20,
            backgroundColor: 'transparent',
          });
          
          activeObj.clone((cloned: fabric.Object) => {
            cloned.set({
              left: -activeObj.getBoundingRect().left + 10,
              top: -activeObj.getBoundingRect().top + 10,
            });
            tempCanvas.add(cloned);
            tempCanvas.renderAll();
            
            const format = ce.detail?.format || 'png';
            const link = document.createElement('a');
            link.download = `selection.${format}`;
            
            if (format === 'svg') {
              const svg = tempCanvas.toSVG();
              const blob = new Blob([svg], { type: 'image/svg+xml' });
              link.href = URL.createObjectURL(blob);
            } else {
              link.href = tempCanvas.toDataURL({ format: 'png', quality: 1 });
            }
            
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            tempCanvas.dispose();
          });
          break;
        }
        case 'app:export-pdf': {
          const dataUrl = fabricCanvas.toDataURL({ format: 'png', quality: 1, multiplier: 2 });
          const link = document.createElement('a');
          link.download = 'drawing.png';
          link.href = dataUrl;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          break;
        }
        case 'app:save': {
          const json = JSON.stringify({
            canvas: fabricCanvas.toJSON(['layerId']),
            layers: layersRef.current,
            canvasWidth: canvasWidthRef.current,
            canvasHeight: canvasHeightRef.current,
          });
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.download = 'drawing.json';
          link.href = url;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
          break;
        }
        case 'app:load': {
          if (!ce.detail?.json) return;
          const parsed = typeof ce.detail.json === 'string'
            ? JSON.parse(ce.detail.json)
            : ce.detail.json;
          isHistoryRestoring.current = true;
          const loadTimeout = setTimeout(() => {
            isHistoryRestoring.current = false;
          }, 5000);
          fabricCanvas.loadFromJSON(parsed.canvas || parsed, () => {
            clearTimeout(loadTimeout);
            fabricCanvas.renderAll();
            isHistoryRestoring.current = false;
            skipHistoryLoad.current = true;
            pushHistory(JSON.stringify(fabricCanvas.toJSON(['layerId'])));
            setToolModeKey(k => k + 1);
          });
          break;
        }
      }
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.files?.[0]) insertImage(e.dataTransfer.files[0]);
    };
    const onDragOver = (e: DragEvent) => e.preventDefault();

    window.addEventListener('app:insert-image', onCustom);
    window.addEventListener('app:delete-active-object', onCustom);
    window.addEventListener('app:export', onCustom);
    window.addEventListener('app:export-svg', onCustom);
    window.addEventListener('app:export-selected', onCustom);
    window.addEventListener('app:export-pdf', onCustom);
    window.addEventListener('app:copy', onCustom);
    window.addEventListener('app:paste', onCustom);
    window.addEventListener('app:duplicate', onCustom);
    window.addEventListener('app:select-all', onCustom);
    window.addEventListener('app:save', onCustom);
    window.addEventListener('app:load', onCustom);
    window.addEventListener('app:align-left', onCustom);
    window.addEventListener('app:align-center-h', onCustom);
    window.addEventListener('app:align-right', onCustom);
    window.addEventListener('app:align-top', onCustom);
    window.addEventListener('app:align-center-v', onCustom);
    window.addEventListener('app:align-bottom', onCustom);
    window.addEventListener('app:bring-front', onCustom);
    window.addEventListener('app:send-back', onCustom);
    window.addEventListener('app:bring-forward', onCustom);
    window.addEventListener('app:send-backward', onCustom);
    window.addEventListener('app:group', onCustom);
    window.addEventListener('app:ungroup', onCustom);
    window.addEventListener('app:lock-object', onCustom);
    window.addEventListener('app:duplicate-layer', onCustom);
    window.addEventListener('app:merge-layers', onCustom);
    window.addEventListener('app:flatten-layers', onCustom);
    window.addEventListener('app:text-bold', onCustom);
    window.addEventListener('app:text-italic', onCustom);
    window.addEventListener('app:text-underline', onCustom);
    window.addEventListener('app:text-font', onCustom);
    window.addEventListener('app:text-align', onCustom);
    window.addEventListener('app:text-size', onCustom);
    window.addEventListener('app:object-modify', onCustom);
    currentContainer.addEventListener('drop', onDrop);
    currentContainer.addEventListener('dragover', onDragOver);
    return () => {
      window.removeEventListener('app:insert-image', onCustom);
      window.removeEventListener('app:delete-active-object', onCustom);
      window.removeEventListener('app:export', onCustom);
      window.removeEventListener('app:export-svg', onCustom);
      window.removeEventListener('app:export-selected', onCustom);
      window.removeEventListener('app:export-pdf', onCustom);
      window.removeEventListener('app:copy', onCustom);
      window.removeEventListener('app:paste', onCustom);
      window.removeEventListener('app:duplicate', onCustom);
      window.removeEventListener('app:select-all', onCustom);
      window.removeEventListener('app:save', onCustom);
      window.removeEventListener('app:load', onCustom);
      window.removeEventListener('app:align-left', onCustom);
      window.removeEventListener('app:align-center-h', onCustom);
      window.removeEventListener('app:align-right', onCustom);
      window.removeEventListener('app:align-top', onCustom);
      window.removeEventListener('app:align-center-v', onCustom);
      window.removeEventListener('app:align-bottom', onCustom);
      window.removeEventListener('app:bring-front', onCustom);
      window.removeEventListener('app:send-back', onCustom);
      window.removeEventListener('app:bring-forward', onCustom);
      window.removeEventListener('app:send-backward', onCustom);
      window.removeEventListener('app:group', onCustom);
      window.removeEventListener('app:ungroup', onCustom);
      window.removeEventListener('app:lock-object', onCustom);
      window.removeEventListener('app:duplicate-layer', onCustom);
      window.removeEventListener('app:merge-layers', onCustom);
      window.removeEventListener('app:flatten-layers', onCustom);
      window.removeEventListener('app:text-bold', onCustom);
      window.removeEventListener('app:text-italic', onCustom);
      window.removeEventListener('app:text-underline', onCustom);
      window.removeEventListener('app:text-font', onCustom);
      window.removeEventListener('app:text-align', onCustom);
      window.removeEventListener('app:text-size', onCustom);
      window.removeEventListener('app:object-modify', onCustom);
      currentContainer.removeEventListener('drop', onDrop);
      currentContainer.removeEventListener('dragover', onDragOver);
    };
  }, [fabricCanvas]);

  // ── History (push) ─────────────────────────────────────────────
  useEffect(() => {
    if (!fabricCanvas) return;

    const onAdded = (e: fabric.IEvent) => {
      if (isHistoryRestoring.current) return;
      if (e.target && activeLayerId && !(e.target as any).get('layerId'))
        (e.target as any).set('layerId', activeLayerId);
      saveToHistory(fabricCanvas);
    };
    const onModified = () => saveToHistory(fabricCanvas);
    const onRemoved = () => saveToHistory(fabricCanvas);
    const onPath = (e: fabric.IEvent) => {
      if (!isHistoryRestoring.current && (e as any).path)
        (e as any).path.set('layerId', activeLayerId);
    };

    fabricCanvas.on('object:added', onAdded);
    fabricCanvas.on('object:modified', onModified);
    fabricCanvas.on('object:removed', onRemoved);
    fabricCanvas.on('path:created', onPath);
    return () => {
      fabricCanvas.off('object:added', onAdded);
      fabricCanvas.off('object:modified', onModified);
      fabricCanvas.off('object:removed', onRemoved);
      fabricCanvas.off('path:created', onPath);
    };
  }, [fabricCanvas, activeLayerId, saveToHistory]);

  // ── Undo/Redo ─────────────────────────────────────────────────
  useEffect(() => {
    if (!fabricCanvas || historyIndex < 0 || !history.length) return;
    if (skipHistoryLoad.current) { skipHistoryLoad.current = false; return; }
    const json = history[historyIndex];
    if (!json) return;
    isHistoryRestoring.current = true;
    const restoreTimeout = setTimeout(() => {
      isHistoryRestoring.current = false;
    }, 5000);
    try {
      fabricCanvas.loadFromJSON(json, () => {
        clearTimeout(restoreTimeout);
        fabricCanvas.renderAll();
        isHistoryRestoring.current = false;
        setToolModeKey(k => k + 1);
      });
    } catch (err) {
      clearTimeout(restoreTimeout);
      console.error('Failed to restore canvas history:', err);
      isHistoryRestoring.current = false;
    }
  }, [historyIndex, history, fabricCanvas]);

  // ── Selection → Object Properties Panel ────────────────────────
  useEffect(() => {
    if (!fabricCanvas) return;
    const getProps = (obj: fabric.Object) => ({
      x: Math.round((obj.left || 0)),
      y: Math.round((obj.top || 0)),
      width: Math.round((obj.width || 0) * (obj.scaleX || 1)),
      height: Math.round((obj.height || 0) * (obj.scaleY || 1)),
      rotation: Math.round(obj.angle || 0),
      scaleX: Math.round((obj.scaleX || 1) * 100) / 100,
      scaleY: Math.round((obj.scaleY || 1) * 100) / 100,
      opacity: Math.round((obj.opacity || 1) * 100),
      fill: (obj as any).fill || '#000000',
      stroke: (obj as any).stroke || 'transparent',
      strokeWidth: Math.round((obj as any).strokeWidth || 0),
    });
    const onSelected = (e: fabric.IEvent) => {
      if (!e.target) { window.dispatchEvent(new CustomEvent('app:object-selected')); return; }
      const obj = (e.target as fabric.ActiveSelection)._objects?.[0] || e.target;
      window.dispatchEvent(new CustomEvent('app:object-selected', { detail: getProps(obj) }));
    };
    const onCleared = () => window.dispatchEvent(new CustomEvent('app:object-selected'));
    const onModified = (e: fabric.IEvent) => {
      if (!e.target) return;
      const obj = (e.target as fabric.ActiveSelection)._objects?.[0] || e.target;
      window.dispatchEvent(new CustomEvent('app:object-selected', { detail: getProps(obj) }));
    };
    fabricCanvas.on('selection:created', onSelected);
    fabricCanvas.on('selection:updated', onSelected);
    fabricCanvas.on('selection:cleared', onCleared);
    fabricCanvas.on('object:modified', onModified);
    return () => {
      fabricCanvas.off('selection:created', onSelected);
      fabricCanvas.off('selection:updated', onSelected);
      fabricCanvas.off('selection:cleared', onCleared);
      fabricCanvas.off('object:modified', onModified);
    };
  }, [fabricCanvas]);

  // ── Layer Visibility / Lock / Opacity ──────────────────────────
  useEffect(() => {
    if (!fabricCanvas) return;
    let dirty = false;
    fabricCanvas.getObjects().forEach(obj => {
      const layerId = obj.get('layerId');
      const layer = layers.find(l => l.id === layerId);
      if (!layer) return;
      if (obj.visible !== layer.visible) { obj.visible = layer.visible; dirty = true; }
      if (obj.evented !== !layer.locked) { obj.evented = !layer.locked; obj.selectable = !layer.locked; dirty = true; }
      if (obj.opacity !== layer.opacity / 100) { obj.opacity = layer.opacity / 100; dirty = true; }
    });
    if (dirty) fabricCanvas.renderAll();
  }, [layers, fabricCanvas]);

  // ── Smart Guides (snap to objects) ──────────────────────────────
  useEffect(() => {
    if (!fabricCanvas || !smartGuides) return;

    const SNAP_THRESHOLD = 5;
    let guideLines: fabric.Line[] = [];

    const clearGuides = () => {
      guideLines.forEach(line => fabricCanvas.remove(line));
      guideLines = [];
    };

    const onObjectMoving = (e: fabric.IEvent) => {
      if (isHistoryRestoring.current) return;
      clearGuides();

      const movingObj = e.target;
      if (!movingObj) return;

      const movingBounds = movingObj.getBoundingRect();
      const movingCenterX = movingBounds.left + movingBounds.width / 2;
      const movingCenterY = movingBounds.top + movingBounds.height / 2;
      const movingRight = movingBounds.left + movingBounds.width;
      const movingBottom = movingBounds.top + movingBounds.height;

      const objects = fabricCanvas.getObjects().filter(obj => 
        obj !== movingObj && 
        obj.visible && 
        obj.selectable !== false
      );

      let snappedX = false;
      let snappedY = false;

      for (const obj of objects) {
        const bounds = obj.getBoundingRect();
        const centerX = bounds.left + bounds.width / 2;
        const centerY = bounds.top + bounds.height / 2;
        const right = bounds.left + bounds.width;
        const bottom = bounds.top + bounds.height;

        // Vertical alignment (X-axis)
        if (!snappedX) {
          // Left to Left
          if (Math.abs(movingBounds.left - bounds.left) < SNAP_THRESHOLD) {
            movingObj.set('left', bounds.left - (movingBounds.left - (movingObj.left || 0)));
            drawGuide(bounds.left, 0, bounds.left, canvasHeight, '#6366f1');
            snappedX = true;
          }
          // Right to Right
          else if (Math.abs(movingRight - right) < SNAP_THRESHOLD) {
            movingObj.set('left', right - movingBounds.width - (movingBounds.left - (movingObj.left || 0)));
            drawGuide(right, 0, right, canvasHeight, '#6366f1');
            snappedX = true;
          }
          // Left to Right
          else if (Math.abs(movingBounds.left - right) < SNAP_THRESHOLD) {
            movingObj.set('left', right - (movingBounds.left - (movingObj.left || 0)));
            drawGuide(right, 0, right, canvasHeight, '#6366f1');
            snappedX = true;
          }
          // Right to Left
          else if (Math.abs(movingRight - bounds.left) < SNAP_THRESHOLD) {
            movingObj.set('left', bounds.left - movingBounds.width - (movingBounds.left - (movingObj.left || 0)));
            drawGuide(bounds.left, 0, bounds.left, canvasHeight, '#6366f1');
            snappedX = true;
          }
          // Center to Center
          else if (Math.abs(movingCenterX - centerX) < SNAP_THRESHOLD) {
            movingObj.set('left', centerX - movingBounds.width / 2 - (movingBounds.left - (movingObj.left || 0)));
            drawGuide(centerX, 0, centerX, canvasHeight, '#6366f1');
            snappedX = true;
          }
        }

        // Horizontal alignment (Y-axis)
        if (!snappedY) {
          // Top to Top
          if (Math.abs(movingBounds.top - bounds.top) < SNAP_THRESHOLD) {
            movingObj.set('top', bounds.top - (movingBounds.top - (movingObj.top || 0)));
            drawGuide(0, bounds.top, canvasWidth, bounds.top, '#6366f1');
            snappedY = true;
          }
          // Bottom to Bottom
          else if (Math.abs(movingBottom - bottom) < SNAP_THRESHOLD) {
            movingObj.set('top', bottom - movingBounds.height - (movingBounds.top - (movingObj.top || 0)));
            drawGuide(0, bottom, canvasWidth, bottom, '#6366f1');
            snappedY = true;
          }
          // Top to Bottom
          else if (Math.abs(movingBounds.top - bottom) < SNAP_THRESHOLD) {
            movingObj.set('top', bottom - (movingBounds.top - (movingObj.top || 0)));
            drawGuide(0, bottom, canvasWidth, bottom, '#6366f1');
            snappedY = true;
          }
          // Bottom to Top
          else if (Math.abs(movingBottom - bounds.top) < SNAP_THRESHOLD) {
            movingObj.set('top', bounds.top - movingBounds.height - (movingBounds.top - (movingObj.top || 0)));
            drawGuide(0, bounds.top, canvasWidth, bounds.top, '#6366f1');
            snappedY = true;
          }
          // Center to Center
          else if (Math.abs(movingCenterY - centerY) < SNAP_THRESHOLD) {
            movingObj.set('top', centerY - movingBounds.height / 2 - (movingBounds.top - (movingObj.top || 0)));
            drawGuide(0, centerY, canvasWidth, centerY, '#6366f1');
            snappedY = true;
          }
        }
      }

      // Canvas edge snapping
      if (!snappedX) {
        if (Math.abs(movingBounds.left) < SNAP_THRESHOLD) {
          movingObj.set('left', 0 - (movingBounds.left - (movingObj.left || 0)));
          drawGuide(0, 0, 0, canvasHeight, '#22c55e');
        } else if (Math.abs(movingRight - canvasWidth) < SNAP_THRESHOLD) {
          movingObj.set('left', canvasWidth - movingBounds.width - (movingBounds.left - (movingObj.left || 0)));
          drawGuide(canvasWidth, 0, canvasWidth, canvasHeight, '#22c55e');
        } else if (Math.abs(movingCenterX - canvasWidth / 2) < SNAP_THRESHOLD) {
          movingObj.set('left', canvasWidth / 2 - movingBounds.width / 2 - (movingBounds.left - (movingObj.left || 0)));
          drawGuide(canvasWidth / 2, 0, canvasWidth / 2, canvasHeight, '#22c55e');
        }
      }

      if (!snappedY) {
        if (Math.abs(movingBounds.top) < SNAP_THRESHOLD) {
          movingObj.set('top', 0 - (movingBounds.top - (movingObj.top || 0)));
          drawGuide(0, 0, canvasWidth, 0, '#22c55e');
        } else if (Math.abs(movingBottom - canvasHeight) < SNAP_THRESHOLD) {
          movingObj.set('top', canvasHeight - movingBounds.height - (movingBounds.top - (movingObj.top || 0)));
          drawGuide(0, canvasHeight, canvasWidth, canvasHeight, '#22c55e');
        } else if (Math.abs(movingCenterY - canvasHeight / 2) < SNAP_THRESHOLD) {
          movingObj.set('top', canvasHeight / 2 - movingBounds.height / 2 - (movingBounds.top - (movingObj.top || 0)));
          drawGuide(0, canvasHeight / 2, canvasWidth, canvasHeight / 2, '#22c55e');
        }
      }

      fabricCanvas.renderAll();
    };

    const drawGuide = (x1: number, y1: number, x2: number, y2: number, color: string) => {
      const line = new fabric.Line([x1, y1, x2, y2], {
        stroke: color,
        strokeWidth: 1,
        strokeDashArray: [4, 4],
        selectable: false,
        evented: false,
        excludeFromExport: true,
      });
      (line as any).isGuide = true;
      fabricCanvas.add(line);
      fabricCanvas.sendToBack(line);
      guideLines.push(line);
    };

    const onObjectModified = () => {
      clearGuides();
      fabricCanvas.renderAll();
    };

    fabricCanvas.on('object:moving', onObjectMoving);
    fabricCanvas.on('object:modified', onObjectModified);

    return () => {
      fabricCanvas.off('object:moving', onObjectMoving);
      fabricCanvas.off('object:modified', onObjectModified);
      clearGuides();
      try { fabricCanvas.renderAll(); } catch {}
    };
  }, [fabricCanvas, smartGuides, canvasWidth, canvasHeight]);

  // ── Symmetry Mirror Guides ────────────────────────────────
  useEffect(() => {
    if (!fabricCanvas || symmetryMode === 'none') return;
    const drawGuides = () => {
      if (isHistoryRestoring.current) return;
      const ctx = (fabricCanvas as any).contextTop as CanvasRenderingContext2D;
      if (!ctx) return;
      const vpt = fabricCanvas.viewportTransform || [1, 0, 0, 1, 0, 0];
      const zoom = fabricCanvas.getZoom();
      ctx.save();
      ctx.setTransform(vpt[0], vpt[1], vpt[2], vpt[3], vpt[4], vpt[5]);
      ctx.strokeStyle = 'rgba(99,102,241,0.4)';
      ctx.lineWidth = 1 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      if (symmetryMode === 'horizontal' || symmetryMode === 'quad') {
        ctx.beginPath();
        ctx.moveTo(canvasWidth / 2, 0);
        ctx.lineTo(canvasWidth / 2, canvasHeight);
        ctx.stroke();
      }
      if (symmetryMode === 'vertical' || symmetryMode === 'quad') {
        ctx.beginPath();
        ctx.moveTo(0, canvasHeight / 2);
        ctx.lineTo(canvasWidth, canvasHeight / 2);
        ctx.stroke();
      }
      ctx.restore();
    };
    fabricCanvas.on('after:render', drawGuides);
    fabricCanvas.renderAll();
    return () => {
      fabricCanvas.off('after:render', drawGuides);
      fabricCanvas.renderAll();
    };
  }, [fabricCanvas, symmetryMode, canvasWidth, canvasHeight]);

  // ── Grid Overlay ──────────────────────────────────────────
  useEffect(() => {
    if (!fabricCanvas || !showGrid) return;
    const drawGrid = () => {
      if (isHistoryRestoring.current) return;
      const ctx = (fabricCanvas as any).contextTop as CanvasRenderingContext2D;
      if (!ctx) return;
      const vpt = fabricCanvas.viewportTransform || [1, 0, 0, 1, 0, 0];
      const zoom = fabricCanvas.getZoom();
      ctx.save();
      ctx.setTransform(vpt[0], vpt[1], vpt[2], vpt[3], vpt[4], vpt[5]);
      ctx.strokeStyle = 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 1 / zoom;
      for (let x = 0; x <= canvasWidth; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvasHeight);
        ctx.stroke();
      }
      for (let y = 0; y <= canvasHeight; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvasWidth, y);
        ctx.stroke();
      }
      ctx.restore();
    };
    fabricCanvas.on('after:render', drawGrid);
    fabricCanvas.renderAll();
    return () => {
      fabricCanvas.off('after:render', drawGrid);
      fabricCanvas.renderAll();
    };
  }, [fabricCanvas, showGrid, gridSize, canvasWidth, canvasHeight]);

  // ── Canvas Resize ─────────────────────────────────────────
  useEffect(() => {
    if (!fabricCanvas) return;
    const onResize = (e: Event) => {
      const ce = e as CustomEvent;
      const { width, height } = ce.detail;
      fabricCanvas.setDimensions({ width, height });
      fabricCanvas.renderAll();
    };
    window.addEventListener('app:canvas-resize', onResize);
    return () => window.removeEventListener('app:canvas-resize', onResize);
  }, [fabricCanvas]);

  // ── Tool Mode ─────────────────────────────────────────────────
  useEffect(() => {
    if (!fabricCanvas) return;

    // Clean up ghost objects from interrupted shape drawing
    if (isDrawingShape.current && activeShape.current) {
      fabricCanvas.remove(activeShape.current);
      isDrawingShape.current = false;
      activeShape.current = null;
      shapeStart.current = null;
    }

    // Remove ONLY our specific handlers (not all fabric internal ones)
    if (mouseDownHandler.current) fabricCanvas.off('mouse:down', mouseDownHandler.current);
    if (mouseMoveHandler.current) fabricCanvas.off('mouse:move', mouseMoveHandler.current);
    if (mouseUpHandler.current) fabricCanvas.off('mouse:up', mouseUpHandler.current);
    mouseDownHandler.current = null;
    mouseMoveHandler.current = null;
    mouseUpHandler.current = null;

    fabricCanvas.isDrawingMode = false;
    fabricCanvas.selection = true;
    fabricCanvas.defaultCursor = 'default';
    fabricCanvas.hoverCursor = 'move';

    const activeLayer = layers.find(l => l.id === activeLayerId);
    if (activeLayer && (!activeLayer.visible || activeLayer.locked)) {
      fabricCanvas.selection = false;
      return () => {};
    }

    const color = hexToRgba(brushColor, brushOpacity / 100);

    // ── Brush tools ──
    if (BRUSH_TOOLS.includes(activeTool)) {
      fabricCanvas.isDrawingMode = true;

      let b: fabric.BaseBrush = new fabric.PencilBrush(fabricCanvas);
      b.width = brushSize;
      b.color = color;

      if (activeTool === 'highlighter') {
        b.width = brushSize * 4;
        b.color = hexToRgba(brushColor, 0.4);
        b.strokeLineCap = 'square';
      } else if (activeTool === 'digital-pen') {
        b.strokeLineCap = 'square';
        b.strokeLineJoin = 'miter';
      } else if (activeTool === 'marker') {
        b.strokeLineCap = 'square';
        b.color = hexToRgba(brushColor, Math.min(brushOpacity / 100, 0.5));
      } else if (activeTool === 'flat-brush') {
        b.width = brushSize * 3;
        b.strokeLineCap = 'square';
      } else if (activeTool === 'watercolor') {
        b.color = hexToRgba(brushColor, Math.min(brushOpacity / 100, 0.3));
        b.strokeLineCap = 'round';
        b.shadow = new fabric.Shadow({
          blur: brushSize * 1.5,
          offsetX: 0,
          offsetY: 0,
          affectStroke: true,
          color: color,
        });
      } else if (activeTool === 'crayon') {
        const SprayBrush = (fabric as any).SprayBrush;
        if (typeof SprayBrush !== 'function') { b = new fabric.PencilBrush(fabricCanvas); }
        else {
          b = new SprayBrush(fabricCanvas);
          b.width = brushSize * 1.5;
          b.color = color;
          (b as any).density = 10;
          (b as any).dotWidth = Math.max(1, brushSize / 4);
          (b as any).dotWidthVariance = Math.max(1, brushSize / 4);
        }
      } else if (activeTool === 'airbrush') {
        const SprayBrush = (fabric as any).SprayBrush;
        if (typeof SprayBrush !== 'function') { b = new fabric.PencilBrush(fabricCanvas); }
        else {
          b = new SprayBrush(fabricCanvas);
          b.width = brushSize * 4;
          b.color = color;
          (b as any).density = 80;
          (b as any).dotWidth = 1;
          (b as any).dotWidthVariance = 2;
          b.shadow = new fabric.Shadow({
            blur: brushSize,
            offsetX: 0,
            offsetY: 0,
            affectStroke: true,
            color: color,
          });
        }
      } else if (activeTool === 'spray') {
        const SprayBrush = (fabric as any).SprayBrush;
        if (typeof SprayBrush !== 'function') { b = new fabric.PencilBrush(fabricCanvas); }
        else {
          b = new SprayBrush(fabricCanvas);
          b.width = brushSize * 2;
          b.color = color;
          (b as any).density = 25;
          (b as any).dotWidth = 2;
          (b as any).dotWidthVariance = 3;
        }
      } else if (activeTool === 'circle-brush') {
        const CircleBrush = (fabric as any).CircleBrush;
        if (typeof CircleBrush !== 'function') { b = new fabric.PencilBrush(fabricCanvas); }
        else {
          b = new CircleBrush(fabricCanvas);
          b.width = brushSize;
          b.color = color;
        }
      } else if (activeTool === 'pattern-brush') {
        b.strokeDashArray = [brushSize / 2, brushSize];
        b.strokeLineCap = 'round';
      } else if (activeTool === 'calligraphy') {
        b.strokeLineCap = 'square';
        b.strokeLineJoin = 'miter';
        b.shadow = new fabric.Shadow({
          blur: 0,
          offsetX: brushSize / 3,
          offsetY: brushSize / 3,
          color: color,
        });
      }

      fabricCanvas.freeDrawingBrush = b;
    }

    // ── Select tool (with Shift+drag lasso selection) ──
    else if (activeTool === 'select') {
      fabricCanvas.selection = true;
      fabricCanvas.defaultCursor = 'default';
      fabricCanvas.hoverCursor = 'move';

      let shiftDown = false;
      let selectionRect: fabric.Rect | null = null;
      let selectionStart: { x: number; y: number } | null = null;

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Shift') shiftDown = true;
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'Shift') shiftDown = false;
      };

      const onDown = (o: fabric.IEvent) => {
        if (!shiftDown || isPanning.current) return;
        const pointer = fabricCanvas.getPointer(o.e);
        selectionStart = { x: pointer.x, y: pointer.y };
        isLassoSelection.current = true;

        selectionRect = new fabric.Rect({
          left: pointer.x,
          top: pointer.y,
          width: 0,
          height: 0,
          fill: 'rgba(99,102,241,0.1)',
          stroke: '#6366f1',
          strokeWidth: 1,
          strokeDashArray: [5, 3],
          selectable: false,
          evented: false,
        });
        fabricCanvas.add(selectionRect);
        fabricCanvas.renderAll();
      };

      const onMove = (o: fabric.IEvent) => {
        if (!isLassoSelection.current || !selectionRect || !selectionStart) return;
        const pointer = fabricCanvas.getPointer(o.e);
        const left = Math.min(selectionStart.x, pointer.x);
        const top = Math.min(selectionStart.y, pointer.y);
        const width = Math.abs(pointer.x - selectionStart.x);
        const height = Math.abs(pointer.y - selectionStart.y);
        selectionRect.set({ left, top, width, height });
        fabricCanvas.renderAll();
      };

      const onUp = () => {
        if (!isLassoSelection.current || !selectionRect) return;
        isLassoSelection.current = false;

        const selBounds = selectionRect.getBoundingRect();
        fabricCanvas.remove(selectionRect);
        selectionRect = null;
        selectionStart = null;

        // Find objects within selection bounds
        const selectedObjects = fabricCanvas.getObjects().filter(obj => {
          const layerId = obj.get('layerId');
          const layer = layers.find(l => l.id === layerId);
          if (!layer || !layer.visible || layer.locked) return false;
          const objBounds = obj.getBoundingRect();
          return (
            objBounds.left >= selBounds.left &&
            objBounds.top >= selBounds.top &&
            objBounds.left + objBounds.width <= selBounds.left + selBounds.width &&
            objBounds.top + objBounds.height <= selBounds.top + selBounds.height
          );
        });

        if (selectedObjects.length > 0) {
          const sel = new fabric.ActiveSelection(selectedObjects, { canvas: fabricCanvas });
          fabricCanvas.setActiveObject(sel);
        }
        fabricCanvas.renderAll();
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      mouseDownHandler.current = onDown;
      mouseMoveHandler.current = onMove;
      mouseUpHandler.current = onUp;

      fabricCanvas.on('mouse:down', onDown);
      fabricCanvas.on('mouse:move', onMove);
      fabricCanvas.on('mouse:up', onUp);

      // Store cleanup for keyboard events
      const originalCleanup = () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
      (fabricCanvas as any).__lassoCleanup = originalCleanup;
    }

    // ── Text tool ──
    else if (activeTool === 'text') {
      fabricCanvas.selection = false;
      fabricCanvas.defaultCursor = 'text';
      fabricCanvas.hoverCursor = 'text';

      const onDown = (o: fabric.IEvent) => {
        if (o.target?.type === 'i-text' || o.target?.type === 'textbox') {
          fabricCanvas.setActiveObject(o.target);
          (o.target as fabric.IText).enterEditing();
          (o.target as fabric.IText).selectAll();
          return;
        }
        const pointer = fabricCanvas.getPointer(o.e);
        const t = new (fabric as any).Textbox('Type here...', {
          left: pointer.x, top: pointer.y,
          width: 200,
          fill: color,
          fontFamily: 'Inter, sans-serif',
          fontSize: fontSize,
          textAlign: textAlign,
          layerId: activeLayerId,
        } as any);
        fabricCanvas.add(t);
        fabricCanvas.setActiveObject(t);
        t.enterEditing(); t.selectAll();
        setActiveTool('select');
      };
      mouseDownHandler.current = onDown;
      fabricCanvas.on('mouse:down', onDown);
    }

    // ── Fill tool ──
    else if (activeTool === 'fill') {
      fabricCanvas.selection = true;
      fabricCanvas.defaultCursor = 'crosshair';
      fabricCanvas.hoverCursor = 'pointer';

      const onDown = (o: fabric.IEvent) => {
        const target = o.target;
        if (!target) return;
        const layerId = target.get('layerId');
        const layer = layers.find(l => l.id === layerId);
        if (layer?.locked) return;
        target.set({ fill: color });
        fabricCanvas.discardActiveObject();
        fabricCanvas.renderAll();
        setActiveTool('select');
      };
      mouseDownHandler.current = onDown;
      fabricCanvas.on('mouse:down', onDown);
    }

    // ── Eraser tool (drag to erase portion) ──
    else if (activeTool === 'eraser') {
      fabricCanvas.selection = false;
      fabricCanvas.defaultCursor = 'crosshair';
      fabricCanvas.hoverCursor = 'crosshair';

      let isErasing = false;
      let canvasPoints: { x: number; y: number }[] = [];
      const canvasEl = fabricCanvas.getElement();

      const onDomDown = (e: MouseEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        isErasing = true;
        const p = fabricCanvas.getPointer(e);
        canvasPoints = [p];
        const onMove = (ev: MouseEvent) => {
          if (!isErasing) return;
          canvasPoints.push(fabricCanvas.getPointer(ev));
        };
        const onUp = () => {
          if (!isErasing) return;
          isErasing = false;
          canvasEl.removeEventListener('mousemove', onMove);
          canvasEl.removeEventListener('mouseup', onUp);
          if (canvasPoints.length < 3) { canvasPoints = []; return; }
          const raw = canvasPoints.map(p => [p.x, p.y, 0.5]);
          canvasPoints = [];
          const stroke = getStroke(raw, {
            size: brushSize * 2, thinning: 0.3, smoothing: 0.5,
            streamline: 0.4, simulatePressure: true, last: true,
          });
          const pd = getSvgPathFromStroke(stroke);
          if (!pd) return;

          const objects = fabricCanvas.getObjects().filter(obj => {
            const lid = obj.get('layerId');
            const l = layers.find(x => x.id === lid);
            return l && l.visible && !l.locked;
          });
          const hit = new Set<fabric.Object>();
          const step = Math.max(1, Math.floor(raw.length / 15));
          for (let i = 0; i < raw.length; i += step) {
            const px = raw[i][0], py = raw[i][1];
            for (const obj of objects) {
              if (hit.has(obj)) continue;
              const b = obj.getBoundingRect();
              if (px >= b.left && px <= b.left + b.width && py >= b.top && py <= b.top + b.height) hit.add(obj);
            }
          }
          if (hit.size === 0) return;
          for (const obj of hit) {
            const clip = new fabric.Path(pd, { fill: '', strokeWidth: 0, absolutePositioned: true, inverted: true } as any);
            obj.set('clipPath', obj.clipPath ? new fabric.Group([obj.clipPath, clip], { inverted: true }) : clip);
            obj.set('dirty', true);
          }
          fabricCanvas.discardActiveObject();
          fabricCanvas.renderAll();
          saveToHistory(fabricCanvas);
        };
        canvasEl.addEventListener('mousemove', onMove);
        canvasEl.addEventListener('mouseup', onUp);
      };

      canvasEl.addEventListener('mousedown', onDomDown, true);
      const cleanupEraser = () => canvasEl.removeEventListener('mousedown', onDomDown, true);
      (fabricCanvas as any).__eraserCleanup = cleanupEraser;
    }

    // ── Eyedropper tool ──
    else if (activeTool === 'eyedropper') {
      fabricCanvas.selection = false;
      fabricCanvas.defaultCursor = 'crosshair';
      fabricCanvas.hoverCursor = 'crosshair';

      const onDown = (o: fabric.IEvent) => {
        const pointer = fabricCanvas.getPointer(o.e);
        const ctx = fabricCanvas.getContext();
        if (!ctx) return;
        const dprEyed = window.devicePixelRatio || 1;
        const x = pointer.x * dprEyed;
        const y = pointer.y * dprEyed;
        const pixel = ctx.getImageData(x, y, 1, 1).data;
        if (pixel[3] === 0) return;
        const hex = '#' + [pixel[0], pixel[1], pixel[2]].map(v => v.toString(16).padStart(2, '0')).join('');
        useStore.getState().setBrushColor(hex);
        setActiveTool('select');
      };
      mouseDownHandler.current = onDown;
      fabricCanvas.on('mouse:down', onDown);
    }

    // ── Freehand Tools (Tapered Pen) ──
    else if (FREEHAND_TOOLS.includes(activeTool)) {
      fabricCanvas.selection = false;
      fabricCanvas.defaultCursor = 'crosshair';
      fabricCanvas.hoverCursor = 'crosshair';

      let isDown = false;

      const syncOverlaySize = () => {
        const overlay = freehandOverlayRef.current;
        if (!overlay) return;
        const fe = fabricCanvas.getElement();
        overlay.width = fe.width;
        overlay.height = fe.height;
        overlay.style.width = fe.style.width || fe.width + 'px';
        overlay.style.height = fe.style.height || fe.height + 'px';
      };

      const clearOverlay = () => {
        const overlay = freehandOverlayRef.current;
        if (!overlay) return;
        const ctx = overlay.getContext('2d');
        if (!ctx) return;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, overlay.width, overlay.height);
        ctx.restore();
      };

      const renderPreview = () => {
        const overlay = freehandOverlayRef.current;
        if (!overlay) return;
        const ctx = overlay.getContext('2d');
        if (!ctx) return;
        clearOverlay();

        if (!freehandPoints.current.length) return;

        const stroke = getStroke(freehandPoints.current, {
          size: brushSize * 1.5,
          thinning: 0.65,
          smoothing: 0.6,
          streamline: 0.55,
          easing: (t) => t,
          simulatePressure: true,
          last: true,
        });

        const pathData = getSvgPathFromStroke(stroke);
        if (!pathData) return;

        const path2D = new Path2D(pathData);
        const dpr = window.devicePixelRatio || 1;
        ctx.save();

        const vpt = fabricCanvas.viewportTransform || [1, 0, 0, 1, 0, 0];
        ctx.setTransform(vpt[0] * dpr, vpt[1] * dpr, vpt[2] * dpr, vpt[3] * dpr, vpt[4] * dpr, vpt[5] * dpr);

        ctx.fillStyle = color;
        ctx.fill(path2D);
        ctx.restore();
      };

      const getPointerPressure = (o: fabric.IEvent): [number, number, number] => {
        const pointer = fabricCanvas.getPointer(o.e);
        const pressure = (o.e as any).pressure || 0.5;
        return [pointer.x, pointer.y, pressure];
      };

      const onDown = (o: fabric.IEvent) => {
        if (isPanning.current) return;
        isDown = true;
        syncOverlaySize();
        freehandPoints.current = [getPointerPressure(o)];
        renderPreview();
      };

      const onMove = (o: fabric.IEvent) => {
        if (!isDown) return;
        freehandPoints.current.push(getPointerPressure(o));
        renderPreview();
      };

      const onUp = () => {
        if (!isDown || !freehandPoints.current.length) return;
        isDown = false;
        clearOverlay();

        const stroke = getStroke(freehandPoints.current, {
          size: brushSize * 1.5,
          thinning: 0.65,
          smoothing: 0.6,
          streamline: 0.55,
          simulatePressure: true,
          last: true,
        });
        const pathData = getSvgPathFromStroke(stroke);
        if (!pathData) { freehandPoints.current = []; return; }

        const finalPath = new fabric.Path(pathData, {
          fill: color,
          stroke: 'transparent',
          strokeWidth: 0,
          layerId: activeLayerId,
          selectable: true,
          evented: true,
        } as any);

        fabricCanvas.add(finalPath);
        fabricCanvas.renderAll();
        freehandPoints.current = [];
      };

      const onWindowUp = () => {
        if (isDown) onUp();
      };

      mouseDownHandler.current = onDown;
      mouseMoveHandler.current = onMove;
      mouseUpHandler.current = onUp;

      fabricCanvas.on('mouse:down', onDown);
      fabricCanvas.on('mouse:move', onMove);
      fabricCanvas.on('mouse:up', onUp);
      window.addEventListener('mouseup', onWindowUp);

      (fabricCanvas as any).__freehandCleanup = () => {
        window.removeEventListener('mouseup', onWindowUp);
      };
    }

    // ── Shape tools ──
    else if (SHAPE_TOOLS.includes(activeTool)) {
      fabricCanvas.selection = false;
      fabricCanvas.defaultCursor = 'crosshair';
      fabricCanvas.hoverCursor = 'crosshair';

      const onDown = (o: fabric.IEvent) => {
        if ((o.e as any).altKey) return;
        if (isPanning.current) return;
        isDrawingShape.current = true;
        const pointer = fabricCanvas.getPointer(o.e);
        const snapped = snapPoint(pointer.x, pointer.y);
        pointer.x = snapped.x;
        pointer.y = snapped.y;
        shapeStart.current = { x: pointer.x, y: pointer.y };

        const base = {
          left: pointer.x, top: pointer.y,
          fill: 'transparent',
          stroke: color,
          strokeWidth: brushSize,
          layerId: activeLayerId,
          selectable: false,
          evented: false,
          strokeUniform: true,
        };

        if (activeTool === 'rectangle') {
          activeShape.current = new fabric.Rect({ ...base, width: 1, height: 1, rx: rectRadius, ry: rectRadius });
        } else if (activeTool === 'circle') {
          activeShape.current = new fabric.Ellipse({ ...base, rx: 1, ry: 1, originX: 'center', originY: 'center' });
        } else if (activeTool === 'triangle') {
          activeShape.current = new fabric.Triangle({ ...base, width: 1, height: 1 });
        } else if (activeTool === 'line') {
          activeShape.current = new fabric.Line([pointer.x, pointer.y, pointer.x, pointer.y], { ...base, fill: undefined });
        } else if (activeTool === 'arrow') {
          activeShape.current = new fabric.Line([pointer.x, pointer.y, pointer.x, pointer.y], { ...base, fill: undefined });
        } else if (activeTool === 'star') {
          const points: { x: number; y: number }[] = [];
          const outerR = 1;
          const innerR = 0.5;
          for (let i = 0; i < starPoints * 2; i++) {
            const r = i % 2 === 0 ? outerR : innerR;
            const angle = (Math.PI * i) / starPoints - Math.PI / 2;
            points.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
          }
          activeShape.current = new fabric.Polygon(points, {
            ...base, left: pointer.x, top: pointer.y, width: 2, height: 2,
          } as any);
          activeShape.current.set({ originX: 'center', originY: 'center' });
        } else if (activeTool === 'polygon') {
          const points: { x: number; y: number }[] = [];
          const r = 1;
          for (let i = 0; i < polygonSides; i++) {
            const angle = (2 * Math.PI * i) / polygonSides - Math.PI / 2;
            points.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
          }
          activeShape.current = new fabric.Polygon(points, {
            ...base, left: pointer.x, top: pointer.y, width: 2, height: 2,
          } as any);
          activeShape.current.set({ originX: 'center', originY: 'center' });
        }

        if (activeShape.current) {
          fabricCanvas.add(activeShape.current);
          fabricCanvas.renderAll();
        }
      };

      const onMove = (o: fabric.IEvent) => {
        if (!isDrawingShape.current || !activeShape.current || !shapeStart.current) return;
        const pointer = fabricCanvas.getPointer(o.e);
        const snapped = snapPoint(pointer.x, pointer.y);
        pointer.x = snapped.x;
        pointer.y = snapped.y;
        const s = shapeStart.current;
        const w = pointer.x - s.x;
        const h = pointer.y - s.y;

        if (activeTool === 'rectangle') {
          (activeShape.current as fabric.Rect).set({
            left: w < 0 ? pointer.x : s.x,
            top: h < 0 ? pointer.y : s.y,
            width: Math.abs(w),
            height: Math.abs(h),
          });
        } else if (activeTool === 'circle') {
          (activeShape.current as fabric.Ellipse).set({
            left: s.x,
            top: s.y,
            rx: Math.abs(w) / 2,
            ry: Math.abs(h) / 2,
          });
        } else if (activeTool === 'triangle') {
          (activeShape.current as fabric.Triangle).set({
            left: w < 0 ? pointer.x : s.x,
            top: h < 0 ? pointer.y : s.y,
            width: Math.abs(w),
            height: Math.abs(h),
          });
        } else if (activeTool === 'line' || activeTool === 'arrow') {
          (activeShape.current as fabric.Line).set({ x2: pointer.x, y2: pointer.y });
        } else if (activeTool === 'star' || activeTool === 'polygon') {
          const centerX = s.x;
          const centerY = s.y;
          const scaleX = Math.abs(w) / 2;
          const scaleY = Math.abs(h) / 2;
          activeShape.current.set({
            left: centerX,
            top: centerY,
            scaleX: scaleX,
            scaleY: scaleY,
          });
        }

        activeShape.current.setCoords();
        throttledRender(fabricCanvas);
      };

      const onUp = () => {
        if (!isDrawingShape.current || !activeShape.current) return;
        let shape = activeShape.current;
        isDrawingShape.current = false;
        activeShape.current = null;
        shapeStart.current = null;

        shape.set({ selectable: true, evented: true });

        // For arrow: group line + arrowhead together
        if (activeTool === 'arrow') {
          const line = shape as fabric.Line;
          const x1 = line.x1 ?? 0, y1 = line.y1 ?? 0;
          const x2 = line.x2 ?? 0, y2 = line.y2 ?? 0;
          const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
          const headSize = Math.max(brushSize * 4, 14);
          const arrowHead = new fabric.Triangle({
            left: x2,
            top: y2,
            originX: 'center',
            originY: 'center',
            angle: angle + 90,
            width: headSize,
            height: headSize,
            fill: color,
            stroke: color,
            strokeWidth: 0,
            selectable: false,
            evented: false,
          });

          // Suppress history during remove/add to avoid double entries
          isDrawingShape.current = true;
          fabricCanvas.remove(shape);
          const arrowGroup = new fabric.Group([line, arrowHead], {
            layerId: activeLayerId ?? undefined,
            selectable: true,
            evented: true,
          });
          fabricCanvas.add(arrowGroup);
          isDrawingShape.current = false;
          shape = arrowGroup;
        }

        fabricCanvas.setActiveObject(shape);
        fabricCanvas.renderAll();
        // Save shape creation to history (was skipped during drawing)
        saveToHistory(fabricCanvas);
      };

      mouseDownHandler.current = onDown;
      mouseMoveHandler.current = onMove;
      mouseUpHandler.current = onUp;

      fabricCanvas.on('mouse:down', onDown);
      fabricCanvas.on('mouse:move', onMove);
      fabricCanvas.on('mouse:up', onUp);
    }

    return () => {
      // Cleanup: remove handlers
      if (mouseDownHandler.current && fabricCanvas) fabricCanvas.off('mouse:down', mouseDownHandler.current);
      if (mouseMoveHandler.current && fabricCanvas) fabricCanvas.off('mouse:move', mouseMoveHandler.current);
      if (mouseUpHandler.current && fabricCanvas) fabricCanvas.off('mouse:up', mouseUpHandler.current);
      mouseDownHandler.current = null;
      mouseMoveHandler.current = null;
      mouseUpHandler.current = null;

      // Cleanup: lasso keyboard events
      if (fabricCanvas && (fabricCanvas as any).__lassoCleanup) {
        (fabricCanvas as any).__lassoCleanup();
        delete (fabricCanvas as any).__lassoCleanup;
      }

      // Cleanup: freehand window events
      if (fabricCanvas && (fabricCanvas as any).__freehandCleanup) {
        (fabricCanvas as any).__freehandCleanup();
        delete (fabricCanvas as any).__freehandCleanup;
      }

      // Cleanup: eraser DOM events
      if (fabricCanvas && (fabricCanvas as any).__eraserCleanup) {
        (fabricCanvas as any).__eraserCleanup();
        delete (fabricCanvas as any).__eraserCleanup;
      }

      // Reset overlay
      if (freehandOverlayRef.current) {
        const ctx = freehandOverlayRef.current.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, freehandOverlayRef.current.width, freehandOverlayRef.current.height);
      }

      // Cleanup: reset brush state
      if (fabricCanvas) {
        fabricCanvas.freeDrawingBrush = null as any;
        fabricCanvas.isDrawingMode = false;
      }
    };
  }, [fabricCanvas, activeTool, brushSize, brushColor, brushOpacity, layers, activeLayerId, setActiveTool, hexToRgba, throttledRender, snapPoint, rectRadius, starPoints, polygonSides, toolModeKey, saveToHistory]);

  // ── Auto-save ─────────────────────────────────────────────────
  useEffect(() => {
    if (!fabricCanvas || !autoSaveEnabled) return;

    const autoSaveInterval = setInterval(async () => {
      try {
        const projectData: SavedProject = {
          canvas: fabricCanvas.toJSON(['layerId']),
          layers,
          canvasWidth,
          canvasHeight,
          savedAt: Date.now(),
        };
        await saveProject(projectData);
        setLastSavedAt(Date.now());
      } catch (err) {
        console.error('Auto-save failed:', err);
      }
    }, 30000);

    return () => {
      clearInterval(autoSaveInterval);
    };
  }, [fabricCanvas, autoSaveEnabled, layers, canvasWidth, canvasHeight, setLastSavedAt]);

  // ── Save settings on change ───────────────────────────────────
  useEffect(() => {
    if (!fabricCanvas) return;
    const settings = {
      theme: useStore.getState().theme,
      brushSize,
      brushColor,
      brushOpacity,
      gridSize,
    };
    saveSettings(settings);
  }, [fabricCanvas, brushSize, brushColor, brushOpacity, gridSize]);

  return (
    <div className={styles.workspace} ref={containerRef}>
      <div className={styles.canvasContainer}>
        <canvas ref={canvasRef} />
        <canvas ref={freehandOverlayRef} className={styles.freehandOverlay} />
      </div>
      <Minimap fabricCanvas={fabricCanvas} />
      <div className={styles.zoomBadge}>
        <span style={{ fontWeight: 600 }}>{zoomLevel}%</span>
        <span className={styles.zoomHint}>Scroll: zoom · Space+drag: pan · Ctrl+0: reset</span>
        <div className={styles.zoomActions}>
          <button onClick={zoomToFit} title="Zoom to fit (Ctrl+1)" className={styles.zoomBtn}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
          </button>
          <button onClick={zoomToSelection} title="Zoom to selection (Ctrl+2)" className={styles.zoomBtn}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
          </button>
        </div>
      </div>
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          hasSelection={!!fabricCanvas?.getActiveObject()}
          hasClipboard={!!clipboardRef.current}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  );
};
