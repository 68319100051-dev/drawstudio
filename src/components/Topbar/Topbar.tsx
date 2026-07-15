import React, { useState, useRef } from 'react';
import styles from './Topbar.module.css';
import { useStore } from '../../store/useStore';
import { Sun, Moon, Download, Undo, Redo, Keyboard, Grid3X3, FileDown, Upload, Maximize, Save, Trash2, Magnet } from 'lucide-react';
import { clearProject } from '../../utils/localPersistence';

const SHORTCUTS = [
  { key: 'V', action: 'Select' },
  { key: 'B', action: 'Pencil' },
  { key: 'H', action: 'Highlighter' },
  { key: 'E', action: 'Eraser' },
  { key: 'M', action: 'Rectangle' },
  { key: 'U', action: 'Ellipse' },
  { key: 'G', action: 'Triangle' },
  { key: 'L', action: 'Line' },
  { key: 'A', action: 'Arrow' },
  { key: 'T', action: 'Text' },
  { key: 'F', action: 'Fill Color' },
  { key: 'Ctrl+C', action: 'Copy' },
  { key: 'Ctrl+V', action: 'Paste' },
  { key: 'Ctrl+D', action: 'Duplicate' },
  { key: 'Ctrl+A', action: 'Select All' },
  { key: 'Ctrl+Z', action: 'Undo' },
  { key: 'Ctrl+Shift+Z', action: 'Redo' },
  { key: 'Ctrl+G', action: 'Toggle Grid' },
  { key: 'Delete', action: 'Delete Selected' },
  { key: 'Scroll', action: 'Zoom In/Out' },
  { key: 'Space+Drag', action: 'Pan Canvas' },
  { key: 'Ctrl+0', action: 'Reset Zoom' },
];

export const Topbar: React.FC = () => {
  const {
    theme, toggleTheme, undo, redo, history, historyIndex,
    showGrid, toggleShowGrid, canvasWidth, canvasHeight, setCanvasSize,
    autoSaveEnabled, toggleAutoSave, lastSavedAt,
    smartGuides, toggleSmartGuides,
  } = useStore();
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showResize, setShowResize] = useState(false);
  const [resizeW, setResizeW] = useState(canvasWidth);
  const [resizeH, setResizeH] = useState(canvasHeight);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const formatTime = (timestamp: number | null) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  const handleManualSave = async () => {
    window.dispatchEvent(new CustomEvent('app:save'));
  };

  const handleClearSaved = async () => {
    if (confirm('Clear all saved data? This cannot be undone.')) {
      await clearProject();
      window.location.reload();
    }
  };

  const handleExportPNG = () => window.dispatchEvent(new CustomEvent('app:export'));
  const handleExportSVG = () => window.dispatchEvent(new CustomEvent('app:export-svg'));
  const handleExportSelected = (format: string = 'png') => window.dispatchEvent(new CustomEvent('app:export-selected', { detail: { format } }));
  const handleExportPDF = () => window.dispatchEvent(new CustomEvent('app:export-pdf'));

  const handleLoad = () => fileInputRef.current?.click();
  const onFileLoad = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const data = ev.target?.result;
      if (typeof data === 'string') {
        window.dispatchEvent(new CustomEvent('app:load', { detail: { json: data } }));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResize = () => {
    setCanvasSize(resizeW, resizeH);
    window.dispatchEvent(new CustomEvent('app:canvas-resize', { detail: { width: resizeW, height: resizeH } }));
    setShowResize(false);
  };

  return (
    <>
      <div className={styles.topbar}>
        <div className={styles.logo}>
          <span className={styles.logoDot} />
          DrawStudio
        </div>

        <div className={styles.centerMenu}>
          <button className={styles.iconBtn} onClick={undo} disabled={!canUndo}
            style={{ opacity: canUndo ? 1 : 0.35 }} title="Undo (Ctrl+Z)">
            <Undo size={17} />
          </button>
          <button className={styles.iconBtn} onClick={redo} disabled={!canRedo}
            style={{ opacity: canRedo ? 1 : 0.35 }} title="Redo (Ctrl+Shift+Z)">
            <Redo size={17} />
          </button>
          <div className={styles.divider} />
          <button className={`${styles.iconBtn} ${showGrid ? styles.activeBtn : ''}`} onClick={toggleShowGrid}
            title="Toggle Grid (Ctrl+G)">
            <Grid3X3 size={17} />
          </button>
          <button className={`${styles.iconBtn} ${smartGuides ? styles.activeBtn : ''}`} onClick={toggleSmartGuides}
            title="Toggle Smart Guides">
            <Magnet size={17} />
          </button>
          <button className={styles.iconBtn} onClick={() => { setResizeW(canvasWidth); setResizeH(canvasHeight); setShowResize(true); }}
            title="Resize Canvas">
            <Maximize size={17} />
          </button>
        </div>

        <div className={styles.rightMenu}>
          <button className={styles.iconBtn} onClick={() => setShowShortcuts(true)} title="Keyboard Shortcuts">
            <Keyboard size={18} />
          </button>
          <button className={styles.iconBtn} onClick={handleManualSave} title="Save Project to Browser">
            <Save size={15} />
          </button>
          <button className={styles.iconBtn} onClick={handleExportPNG} title="Export as PNG">
            <Download size={15} />
          </button>
          <button className={styles.iconBtn} onClick={handleLoad} title="Load Project from File">
            <Upload size={15} />
          </button>
          <input ref={fileInputRef} type="file" accept=".json" style={{ display: 'none' }} onChange={onFileLoad} />
          <button className={`${styles.iconBtn} ${autoSaveEnabled ? styles.activeBtn : ''}`} 
            onClick={toggleAutoSave} 
            title={`Auto-save: ${autoSaveEnabled ? 'ON' : 'OFF'}`}>
            <span style={{ fontSize: 11, fontWeight: 600 }}>AS</span>
          </button>
          {lastSavedAt && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
              Saved {formatTime(lastSavedAt)}
            </span>
          )}
          <button className={styles.iconBtn} onClick={handleClearSaved} title="Clear Saved Data">
            <Trash2 size={14} />
          </button>
          <div className={styles.exportGroup}>
            <button className={styles.actionBtn} onClick={handleExportPNG} title="Export all as PNG">
              <FileDown size={15} /> PNG
            </button>
            <button className={styles.actionBtn} onClick={handleExportSVG} style={{ marginLeft: 4 }} title="Export all as SVG">
              <FileDown size={15} /> SVG
            </button>
            <button className={styles.actionBtn} onClick={() => handleExportSelected('png')} style={{ marginLeft: 4 }} title="Export selected only">
              <FileDown size={15} /> Sel
            </button>
            <button className={styles.actionBtn} onClick={handleExportPDF} style={{ marginLeft: 4 }} title="Export as PDF">
              <FileDown size={15} /> PDF
            </button>
          </div>
          <button onClick={toggleTheme} className={styles.iconBtn} title="Toggle Theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </div>

      {showShortcuts && (
        <div className={styles.overlay} onClick={() => setShowShortcuts(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <span>⌨️ Keyboard Shortcuts</span>
              <button className={styles.iconBtn} onClick={() => setShowShortcuts(false)}>✕</button>
            </div>
            <div className={styles.shortcutGrid}>
              {SHORTCUTS.map(s => (
                <div key={s.key} className={styles.shortcutRow}>
                  <kbd className={styles.kbd}>{s.key}</kbd>
                  <span>{s.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showResize && (
        <div className={styles.overlay} onClick={() => setShowResize(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ minWidth: 300 }}>
            <div className={styles.modalHeader}>
              <span>📐 Resize Canvas</span>
              <button className={styles.iconBtn} onClick={() => setShowResize(false)}>✕</button>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
              <label style={{ fontSize: 13, color: 'var(--text-muted)', minWidth: 60 }}>Width</label>
              <input type="number" value={resizeW} min={100} max={4000}
                onChange={e => setResizeW(parseInt(e.target.value) || 100)}
                style={{ flex: 1, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-app)', color: 'var(--text-main)', fontSize: 13 }} />
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>px</span>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
              <label style={{ fontSize: 13, color: 'var(--text-muted)', minWidth: 60 }}>Height</label>
              <input type="number" value={resizeH} min={100} max={4000}
                onChange={e => setResizeH(parseInt(e.target.value) || 100)}
                style={{ flex: 1, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-app)', color: 'var(--text-main)', fontSize: 13 }} />
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>px</span>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className={styles.iconBtn} onClick={() => setShowResize(false)} style={{ padding: '6px 14px', fontSize: 13, border: '1px solid var(--border-color)', borderRadius: 8 }}>Cancel</button>
              <button className={styles.actionBtn} onClick={handleResize} style={{ padding: '6px 14px', fontSize: 13 }}>Apply</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
