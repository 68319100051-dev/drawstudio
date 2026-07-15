import React, { useState, useRef, useCallback, useEffect } from 'react';
import styles from './PropertiesPanel.module.css';
import { useStore } from '../../store/useStore';
import { fabric } from 'fabric';
import {
  Layers, SlidersHorizontal, Eye, EyeOff, Lock, Unlock, Plus, Trash2,
  AlignLeft, AlignCenterHorizontal, AlignRight,
  ArrowUpToLine, ArrowDownToLine, ArrowUp, ArrowDown,
  Group, Ungroup, Bold, Italic, Underline, History, ChevronDown,
  Copy, Merge, LayersIcon
} from 'lucide-react';

const COLOR_PRESETS = [
  '#0f172a', '#ffffff', '#ef4444', '#f97316',
  '#eab308', '#22c55e', '#3b82f6', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f59e0b',
];

const FONTS = ['Inter, sans-serif', 'Arial', 'Georgia', 'Courier New', 'Times New Roman', 'Verdana', 'Impact'];

export const PropertiesPanel: React.FC = () => {
  const brushSize = useStore(s => s.brushSize);
  const setBrushSize = useStore(s => s.setBrushSize);
  const brushColor = useStore(s => s.brushColor);
  const setBrushColor = useStore(s => s.setBrushColor);
  const brushOpacity = useStore(s => s.brushOpacity);
  const setBrushOpacity = useStore(s => s.setBrushOpacity);
  const layers = useStore(s => s.layers);
  const activeLayerId = useStore(s => s.activeLayerId);
  const setActiveLayer = useStore(s => s.setActiveLayer);
  const addLayer = useStore(s => s.addLayer);
  const deleteLayer = useStore(s => s.deleteLayer);
  const toggleLayerVisibility = useStore(s => s.toggleLayerVisibility);
  const toggleLayerLock = useStore(s => s.toggleLayerLock);
  const duplicateLayer = useStore(s => s.duplicateLayer);
  const mergeLayerDown = useStore(s => s.mergeLayerDown);
  const flattenAllLayers = useStore(s => s.flattenAllLayers);
  const rectRadius = useStore(s => s.rectRadius);
  const setRectRadius = useStore(s => s.setRectRadius);
  const starPoints = useStore(s => s.starPoints);
  const setStarPoints = useStore(s => s.setStarPoints);
  const polygonSides = useStore(s => s.polygonSides);
  const setPolygonSides = useStore(s => s.setPolygonSides);
  const fontSize = useStore(s => s.fontSize);
  const setFontSize = useStore(s => s.setFontSize);
  const textAlign = useStore(s => s.textAlign);
  const setTextAlign = useStore(s => s.setTextAlign);
  const symmetryMode = useStore(s => s.symmetryMode);
  const setSymmetryMode = useStore(s => s.setSymmetryMode);
  const activeTool = useStore(s => s.activeTool);
  const history = useStore(s => s.history);
  const historyIndex = useStore(s => s.historyIndex);
  const [showHistory, setShowHistory] = useState(false);
  const [thumbnails, setThumbnails] = useState<Map<number, string>>(new Map());
  const thumbCanvasRef = useRef<fabric.Canvas | null>(null);
  const generatingRef = useRef(false);
  const [selectedProps, setSelectedProps] = useState<{
    x: number; y: number; width: number; height: number;
    rotation: number; opacity: number;
    fill: string; stroke: string; strokeWidth: number;
  } | null>(null);

  const emit = (type: string, detail?: any) =>
    window.dispatchEvent(new CustomEvent(type, { detail }));

  useEffect(() => {
    const onSelect = (e: Event) => {
      const ce = e as CustomEvent;
      setSelectedProps(ce.detail || null);
    };
    window.addEventListener('app:object-selected', onSelect);
    return () => window.removeEventListener('app:object-selected', onSelect);
  }, []);

  const generateThumbnails = useCallback(async () => {
    if (generatingRef.current || history.length === 0) return;
    generatingRef.current = true;

    // Create offscreen canvas for rendering
    const canvasEl = document.createElement('canvas');
    canvasEl.width = 80;
    canvasEl.height = 50;
    document.body.appendChild(canvasEl);
    
    const thumbCanvas = new fabric.Canvas(canvasEl, {
      backgroundColor: '#ffffff',
      selection: false,
      width: 80,
      height: 50,
    });
    thumbCanvasRef.current = thumbCanvas;

    const newThumbnails = new Map<number, string>();

    // Generate thumbnails for last 10 states or all if less
    const startIdx = Math.max(0, history.length - 10);
    for (let i = startIdx; i < history.length; i++) {
      try {
        const json = history[i];
        if (!json) continue;
        await new Promise<void>((resolve) => {
          thumbCanvas.loadFromJSON(json, () => {
            thumbCanvas.renderAll();
            // Scale to fit thumbnail
            const scale = Math.min(80 / (useStore.getState().canvasWidth || 1280), 50 / (useStore.getState().canvasHeight || 720));
            thumbCanvas.setZoom(scale);
            thumbCanvas.setWidth(80);
            thumbCanvas.setHeight(50);
            thumbCanvas.renderAll();
            newThumbnails.set(i, thumbCanvas.toDataURL({ format: 'png', quality: 0.5, multiplier: 1 }));
            resolve();
          });
        });
      } catch (err) {
        console.error('Failed to generate thumbnail:', err);
      }
    }

    thumbCanvas.dispose();
    if (canvasEl.parentNode) {
      canvasEl.parentNode.removeChild(canvasEl);
    }
    thumbCanvasRef.current = null;
    setThumbnails(newThumbnails);
    generatingRef.current = false;
  }, [history]);

  useEffect(() => {
    if (showHistory && history.length > 0) {
      generateThumbnails();
    }
  }, [showHistory, history.length, generateThumbnails]);

  return (
    <div className={styles.sidebar}>
      {/* Properties Section */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <SlidersHorizontal size={15} />
          <span>Properties</span>
        </div>

        {/* Color */}
        <div className={styles.controlGroup}>
          <div className={styles.controlLabel}>Color</div>
          <div className={styles.colorRow}>
            <label className={styles.colorSwatch} style={{ background: brushColor }}>
              <input
                type="color"
                value={brushColor}
                onChange={(e) => setBrushColor(e.target.value)}
                className={styles.hiddenColorInput}
              />
            </label>
            <span className={styles.colorHex}>{brushColor.toUpperCase()}</span>
          </div>
          <div className={styles.colorPresets}>
            {COLOR_PRESETS.map(c => (
              <button
                key={c}
                className={`${styles.presetSwatch} ${brushColor === c ? styles.presetActive : ''}`}
                style={{ background: c }}
                onClick={() => setBrushColor(c)}
                title={c}
              />
            ))}
          </div>
        </div>

        {/* Size */}
        <div className={styles.controlGroup}>
          <div className={styles.controlLabelRow}>
            <span className={styles.controlLabel}>Size</span>
            <span className={styles.controlValue}>{brushSize}px</span>
          </div>
          <input
            type="range" min="1" max="100" value={brushSize}
            onChange={(e) => setBrushSize(parseInt(e.target.value))}
            className={styles.slider}
          />
        </div>

        {/* Opacity */}
        <div className={styles.controlGroup}>
          <div className={styles.controlLabelRow}>
            <span className={styles.controlLabel}>Opacity</span>
            <span className={styles.controlValue}>{brushOpacity}%</span>
          </div>
          <input
            type="range" min="1" max="100" value={brushOpacity}
            onChange={(e) => setBrushOpacity(parseInt(e.target.value))}
            className={styles.slider}
          />
        </div>

        {/* Rect Radius */}
        {activeTool === 'rectangle' && (
          <div className={styles.controlGroup}>
            <div className={styles.controlLabelRow}>
              <span className={styles.controlLabel}>Corner Radius</span>
              <span className={styles.controlValue}>{rectRadius}px</span>
            </div>
            <input
              type="range" min="0" max="100" value={rectRadius}
              onChange={(e) => setRectRadius(parseInt(e.target.value))}
              className={styles.slider}
            />
          </div>
        )}

        {/* Star Points */}
        {activeTool === 'star' && (
          <div className={styles.controlGroup}>
            <div className={styles.controlLabelRow}>
              <span className={styles.controlLabel}>Points</span>
              <span className={styles.controlValue}>{starPoints}</span>
            </div>
            <input
              type="range" min="3" max="20" value={starPoints}
              onChange={(e) => setStarPoints(parseInt(e.target.value))}
              className={styles.slider}
            />
          </div>
        )}

        {/* Polygon Sides */}
        {activeTool === 'polygon' && (
          <div className={styles.controlGroup}>
            <div className={styles.controlLabelRow}>
              <span className={styles.controlLabel}>Sides</span>
              <span className={styles.controlValue}>{polygonSides}</span>
            </div>
            <input
              type="range" min="3" max="20" value={polygonSides}
              onChange={(e) => setPolygonSides(parseInt(e.target.value))}
              className={styles.slider}
            />
          </div>
        )}

        {/* Symmetry */}
        <div className={styles.controlGroup}>
          <div className={styles.controlLabel}>Symmetry</div>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['none', 'horizontal', 'vertical', 'quad'] as const).map(mode => (
              <button key={mode} className={`${styles.smallBtn} ${symmetryMode === mode ? styles.smallBtnActive : ''}`}
                onClick={() => setSymmetryMode(mode)}>
                {mode === 'none' ? 'Off' : mode === 'horizontal' ? 'Hor' : mode === 'vertical' ? 'Ver' : 'Quad'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Transform Section */}
      {selectedProps && (
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <span>Transform</span>
          </div>
          <div className={styles.propGrid}>
            <div className={styles.propField}>
              <label className={styles.propLabel}>X</label>
              <input className={styles.propInput} type="number" value={selectedProps.x}
                onChange={e => emit('app:object-modify', { prop: 'x', value: e.target.value })} />
            </div>
            <div className={styles.propField}>
              <label className={styles.propLabel}>Y</label>
              <input className={styles.propInput} type="number" value={selectedProps.y}
                onChange={e => emit('app:object-modify', { prop: 'y', value: e.target.value })} />
            </div>
            <div className={styles.propField}>
              <label className={styles.propLabel}>W</label>
              <input className={styles.propInput} type="number" value={selectedProps.width}
                onChange={e => emit('app:object-modify', { prop: 'width', value: e.target.value })} />
            </div>
            <div className={styles.propField}>
              <label className={styles.propLabel}>H</label>
              <input className={styles.propInput} type="number" value={selectedProps.height}
                onChange={e => emit('app:object-modify', { prop: 'height', value: e.target.value })} />
            </div>
            <div className={styles.propField}>
              <label className={styles.propLabel}>Rot</label>
              <input className={styles.propInput} type="number" value={selectedProps.rotation}
                onChange={e => emit('app:object-modify', { prop: 'rotation', value: e.target.value })} />
            </div>
            <div className={styles.propField}>
              <label className={styles.propLabel}>Op</label>
              <input className={styles.propInput} type="number" min={0} max={100} value={selectedProps.opacity}
                onChange={e => emit('app:object-modify', { prop: 'opacity', value: e.target.value })} />
            </div>
          </div>
          <div className={styles.propGrid} style={{ marginTop: 8 }}>
            <div className={styles.propField}>
              <label className={styles.propLabel}>Fill</label>
              <input className={styles.propInput} type="color" value={selectedProps.fill}
                onChange={e => emit('app:object-modify', { prop: 'fill', value: e.target.value })} />
            </div>
            <div className={styles.propField}>
              <label className={styles.propLabel}>Stroke</label>
              <input className={styles.propInput} type="color" value={selectedProps.stroke}
                onChange={e => emit('app:object-modify', { prop: 'stroke', value: e.target.value })} />
            </div>
            <div className={styles.propField}>
              <label className={styles.propLabel}>SW</label>
              <input className={styles.propInput} type="number" min={0} max={100} value={selectedProps.strokeWidth}
                onChange={e => emit('app:object-modify', { prop: 'strokeWidth', value: e.target.value })} />
            </div>
          </div>
        </div>
      )}

      {/* Object Actions Section */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <span>Object Actions</span>
        </div>

        <div className={styles.controlGroup}>
          <div className={styles.controlLabel}>Align</div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className={styles.iconActionBtn} onClick={() => emit('app:align-left')} title="Align Left">
              <AlignLeft size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:align-center-h')} title="Align Center H">
              <AlignCenterHorizontal size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:align-right')} title="Align Right">
              <AlignRight size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:align-top')} title="Align Top">
              <ArrowUp size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:align-center-v')} title="Align Center V">
              <ArrowDownToLine size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:align-bottom')} title="Align Bottom">
              <ArrowDown size={14} />
            </button>
          </div>
        </div>

        <div className={styles.controlGroup}>
          <div className={styles.controlLabel}>Order</div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className={styles.iconActionBtn} onClick={() => emit('app:bring-front')} title="Bring to Front">
              <ArrowUpToLine size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:bring-forward')} title="Bring Forward">
              <ArrowUp size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:send-backward')} title="Send Backward">
              <ArrowDown size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:send-back')} title="Send to Back">
              <ArrowDownToLine size={14} />
            </button>
          </div>
        </div>

        <div className={styles.controlGroup}>
          <div className={styles.controlLabel}>Group</div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className={styles.iconActionBtn} onClick={() => emit('app:group')} title="Group (Ctrl+G)">
              <Group size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:ungroup')} title="Ungroup">
              <Ungroup size={14} />
            </button>
          </div>
        </div>

        <div className={styles.controlGroup}>
          <button className={styles.textActionBtn} onClick={() => emit('app:lock-object')}>
            <Lock size={13} /> Lock / Unlock Object
          </button>
        </div>
      </div>

      {/* Text Formatting Section */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <span>Text Format</span>
        </div>
        <div className={styles.controlGroup}>
          <div className={styles.controlLabelRow}>
            <span className={styles.controlLabel}>Size</span>
            <span className={styles.controlValue}>{fontSize}px</span>
          </div>
          <input type="range" min="8" max="200" value={fontSize}
            onChange={(e) => { const s = parseInt(e.target.value); setFontSize(s); emit('app:text-size', { size: s }); }}
            className={styles.slider} />
        </div>
        <div className={styles.controlGroup}>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className={`${styles.iconActionBtn} ${textAlign === 'left' ? styles.smallBtnActive : ''}`} onClick={() => { setTextAlign('left'); emit('app:text-align', { align: 'left' }); }} title="Align Left">
              <AlignLeft size={14} />
            </button>
            <button className={`${styles.iconActionBtn} ${textAlign === 'center' ? styles.smallBtnActive : ''}`} onClick={() => { setTextAlign('center'); emit('app:text-align', { align: 'center' }); }} title="Align Center">
              <AlignCenterHorizontal size={14} />
            </button>
            <button className={`${styles.iconActionBtn} ${textAlign === 'right' ? styles.smallBtnActive : ''}`} onClick={() => { setTextAlign('right'); emit('app:text-align', { align: 'right' }); }} title="Align Right">
              <AlignRight size={14} />
            </button>
          </div>
        </div>
        <div className={styles.controlGroup}>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className={styles.iconActionBtn} onClick={() => emit('app:text-bold')} title="Bold">
              <Bold size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:text-italic')} title="Italic">
              <Italic size={14} />
            </button>
            <button className={styles.iconActionBtn} onClick={() => emit('app:text-underline')} title="Underline">
              <Underline size={14} />
            </button>
          </div>
          <select className={styles.selectInput} onChange={(e) => emit('app:text-font', { font: e.target.value })}>
            {FONTS.map(f => <option key={f} value={f} style={{ fontFamily: f }}>{f.split(',')[0]}</option>)}
          </select>
        </div>
      </div>

      {/* History Section */}
      <div className={styles.section}>
        <div className={styles.sectionHeader} style={{ cursor: 'pointer' }} onClick={() => setShowHistory(!showHistory)}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <History size={15} />
            <span>History</span>
            <span className={styles.layerCount}>{historyIndex + 1}/{history.length}</span>
          </div>
          <ChevronDown size={15} style={{ transform: showHistory ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s' }} />
        </div>
        {showHistory && (
          <div style={{ maxHeight: 200, overflowY: 'auto' }}>
            {history.map((_, i) => (
              <div 
                key={i} 
                className={`${styles.historyItem} ${i === historyIndex ? styles.historyActive : ''} ${i > historyIndex ? styles.historyFuture : ''}`}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', cursor: 'pointer' }}
                onClick={() => {
                  useStore.setState({ historyIndex: i });
                }}
              >
                {thumbnails.has(i) ? (
                  <img 
                    src={thumbnails.get(i)} 
                    alt={`Step ${i + 1}`}
                    style={{ width: 40, height: 25, objectFit: 'contain', borderRadius: 3, border: '1px solid var(--border-color)', background: '#fff' }}
                  />
                ) : (
                  <div style={{ width: 40, height: 25, borderRadius: 3, border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: 'var(--text-muted)' }}>
                    ...
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 11, color: i <= historyIndex ? 'var(--text-main)' : 'var(--text-muted)' }}>Step {i + 1}</span>
                  {i === historyIndex && <span style={{ fontSize: 9, color: 'var(--accent)' }}>Current</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Layers Section */}
      <div className={styles.section} style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className={styles.sectionHeader}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={15} />
            <span>Layers</span>
            <span className={styles.layerCount}>{layers.length}</span>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className={styles.iconBtn} onClick={addLayer} title="Add Layer">
              <Plus size={15} />
            </button>
          </div>
        </div>

        <div className={styles.layersList}>
          {[...layers].reverse().map((layer) => (
            <div
              key={layer.id}
              className={`${styles.layerItem} ${activeLayerId === layer.id ? styles.active : ''} ${!layer.visible ? styles.hidden : ''}`}
              onClick={() => setActiveLayer(layer.id)}
            >
              <div className={styles.layerActions}>
                <button
                  className={styles.layerActionBtn}
                  onClick={(e) => { e.stopPropagation(); toggleLayerVisibility(layer.id); }}
                  title={layer.visible ? 'Hide layer' : 'Show layer'}
                >
                  {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
                <button
                  className={styles.layerActionBtn}
                  onClick={(e) => { e.stopPropagation(); toggleLayerLock(layer.id); }}
                  title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                >
                  {layer.locked ? <Lock size={13} /> : <Unlock size={13} />}
                </button>
              </div>

              <div className={styles.layerThumb}>
                <div className={styles.layerThumbInner} />
              </div>

              <span className={styles.layerName}>{layer.name}</span>

              <div style={{ display: 'flex', gap: 2, marginLeft: 'auto' }}>
                <button
                  className={styles.layerActionBtn}
                  onClick={(e) => { e.stopPropagation(); duplicateLayer(layer.id); }}
                  title="Duplicate layer"
                >
                  <Copy size={12} />
                </button>
                <button
                  className={styles.layerActionBtn}
                  style={{ opacity: layers.length > 1 && layers.indexOf(layer) < layers.length - 1 ? 1 : 0.25 }}
                  onClick={(e) => { e.stopPropagation(); if (layers.length > 1) mergeLayerDown(layer.id); }}
                  disabled={layers.length <= 1 || layers.indexOf(layer) >= layers.length - 1}
                  title="Merge down"
                >
                  <Merge size={12} />
                </button>
                <button
                  className={styles.layerActionBtn}
                  style={{ opacity: layers.length > 1 ? 1 : 0.25 }}
                  onClick={(e) => { e.stopPropagation(); if (layers.length > 1) deleteLayer(layer.id); }}
                  disabled={layers.length <= 1}
                  title="Delete layer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>

        {layers.length > 1 && (
          <div style={{ padding: '8px', borderTop: '1px solid var(--border-color)' }}>
            <button className={styles.textActionBtn} onClick={flattenAllLayers} style={{ width: '100%', justifyContent: 'center' }}>
              <LayersIcon size={13} /> Flatten All Layers
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
