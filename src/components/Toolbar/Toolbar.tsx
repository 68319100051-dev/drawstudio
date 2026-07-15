import React, { useRef, useState, useEffect } from 'react';
import styles from './Toolbar.module.css';
import { useStore, type ToolType } from '../../store/useStore';
import {
  MousePointer2, Pencil, Eraser, Highlighter,
  Square, Circle, Triangle, Minus, ArrowRight,
  Type, Image as ImageIcon, SprayCan, PenTool, Brush, Sparkles, PaintBucket,
  Pipette, Star, Hexagon
} from 'lucide-react';

interface ToolDef { id: ToolType; icon: React.ReactNode; label: string; key?: string; }

interface ToolGroup {
  type: 'single' | 'dropdown';
  id: string;
  tools: ToolDef[];
}

const TOOL_GROUPS: ToolGroup[] = [
  {
    type: 'single',
    id: 'select',
    tools: [
      { id: 'select', icon: <MousePointer2 size={19} />, label: 'Select', key: 'V' },
    ],
  },
  {
    type: 'dropdown',
    id: 'brush',
    tools: [
      { id: 'pencil',        icon: <Pencil size={19} />,        label: 'Pencil',      key: 'B' },
      { id: 'dip-pen',       icon: <PenTool size={19} />,       label: 'Dip Pen (Hard)' },
      { id: 'digital-pen',   icon: <PenTool size={19} />,       label: 'Digital Pen' },
      { id: 'airbrush',      icon: <SprayCan size={19} />,      label: 'Airbrush' },
      { id: 'marker',        icon: <Highlighter size={19} />,   label: 'Marker' },
      { id: 'watercolor',    icon: <Brush size={19} />,         label: 'Watercolor' },
      { id: 'crayon',        icon: <Pencil size={19} />,        label: 'Crayon' },
      { id: 'flat-brush',    icon: <Minus size={19} />,         label: 'Flat Brush' },
      { id: 'highlighter',   icon: <Highlighter size={19} />,   label: 'Highlighter', key: 'H' },
      { id: 'spray',         icon: <SprayCan size={19} />,      label: 'Spray',       key: 'S' },
      { id: 'calligraphy',   icon: <PenTool size={19} />,       label: 'Calligraphy', key: 'C' },
      { id: 'circle-brush',  icon: <Brush size={19} />,         label: 'Circle Brush' },
      { id: 'pattern-brush', icon: <Sparkles size={19} />,      label: 'Pattern Brush' },
      { id: 'eraser',        icon: <Eraser size={19} />,        label: 'Eraser',      key: 'E' },
    ],
  },
  {
    type: 'dropdown',
    id: 'shape',
    tools: [
      { id: 'rectangle', icon: <Square size={19} />,     label: 'Rectangle', key: 'M' },
      { id: 'circle',    icon: <Circle size={19} />,     label: 'Ellipse',   key: 'U' },
      { id: 'triangle',  icon: <Triangle size={19} />,   label: 'Triangle',  key: 'G' },
      { id: 'line',      icon: <Minus size={19} />,      label: 'Line',      key: 'L' },
      { id: 'arrow',     icon: <ArrowRight size={19} />, label: 'Arrow',     key: 'A' },
      { id: 'star',      icon: <Star size={19} />,       label: 'Star' },
      { id: 'polygon',   icon: <Hexagon size={19} />,    label: 'Polygon' },
    ],
  },
  {
    type: 'single',
    id: 'text',
    tools: [
      { id: 'text', icon: <Type size={19} />, label: 'Text', key: 'T' },
    ],
  },
  {
    type: 'single',
    id: 'fill',
    tools: [
      { id: 'fill', icon: <PaintBucket size={19} />, label: 'Fill Color', key: 'F' },
    ],
  },
  {
    type: 'single',
    id: 'eyedropper',
    tools: [
      { id: 'eyedropper', icon: <Pipette size={19} />, label: 'Eyedropper', key: 'I' },
    ],
  },
];

const BrushPreview: React.FC<{ type: ToolType; color: string }> = ({ type, color }) => {
  if (['select', 'text', 'rectangle', 'circle', 'triangle', 'line', 'arrow', 'fill', 'eyedropper', 'star', 'polygon'].includes(type)) return null;

  const path = "M 5 20 Q 20 5, 35 20 T 65 20 T 95 20";
  
  let strokeWidth = 3;
  let strokeDasharray = "none";
  let opacity = 1;
  let filter = "none";
  let strokeLinecap: "round" | "butt" | "square" = "round";

  switch (type) {
    case 'pencil': strokeWidth = 2; break;
    case 'dip-pen': strokeWidth = 1.5; strokeLinecap = 'round'; break;
    case 'digital-pen': strokeWidth = 3; strokeLinecap = 'square'; break;
    case 'airbrush': strokeWidth = 12; opacity = 0.3; filter = "url(#blur)"; break;
    case 'marker': strokeWidth = 8; opacity = 0.6; strokeLinecap = 'square'; break;
    case 'watercolor': strokeWidth = 10; opacity = 0.4; filter = "url(#blur-light)"; break;
    case 'crayon': strokeWidth = 4; strokeDasharray = "2 4"; break;
    case 'flat-brush': strokeWidth = 12; strokeLinecap = 'square'; break;
    case 'highlighter': strokeWidth = 10; opacity = 0.4; strokeLinecap = 'square'; break;
    case 'spray': strokeWidth = 8; strokeDasharray = "1 6"; strokeLinecap = 'round'; break;
    case 'calligraphy': strokeWidth = 6; strokeLinecap = 'square'; break;
    case 'circle-brush': strokeWidth = 8; strokeLinecap = 'round'; break;
    case 'pattern-brush': strokeWidth = 5; strokeDasharray = "5 5"; break;
    case 'eraser': strokeWidth = 6; strokeLinecap = 'square'; color = '#ef4444'; break;
    default: return null;
  }

  return (
    <svg width="80" height="40" viewBox="0 0 100 40" style={{ flexShrink: 0, marginLeft: 'auto', overflow: 'visible' }}>
      <defs>
        <filter id="blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id="blur-light" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>
      <path 
        d={path} 
        fill="none" 
        stroke={color} 
        strokeWidth={strokeWidth} 
        strokeDasharray={strokeDasharray} 
        strokeLinecap={strokeLinecap} 
        strokeLinejoin="round"
        opacity={opacity}
        filter={filter}
      />
    </svg>
  );
};

export const Toolbar: React.FC = () => {
  const { activeTool, setActiveTool, brushColor } = useStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tooltip, setTooltip] = useState<{ label: string; key?: string } | null>(null);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    window.dispatchEvent(new CustomEvent('app:insert-image', { detail: { file } }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className={styles.toolbar} ref={toolbarRef}>
      {TOOL_GROUPS.map((group, gi) => {
        if (group.type === 'single') {
          const tool = group.tools[0];
          return (
            <React.Fragment key={group.id}>
              {gi > 0 && <div className={styles.divider} />}
              <div className={styles.btnWrapper}
                onMouseEnter={() => setTooltip({ label: tool.label, key: tool.key })}
                onMouseLeave={() => setTooltip(null)}>
                <button
                  id={`tool-${tool.id}`}
                  className={`${styles.toolBtn} ${activeTool === tool.id ? styles.active : ''}`}
                  onClick={() => { setActiveTool(tool.id); setOpenDropdown(null); }}
                >
                  {tool.icon}
                </button>
                {tooltip?.label === tool.label && !openDropdown && (
                  <div className={styles.tooltip}>
                    {tool.label}
                    {tool.key && <span className={styles.tooltipKey}>{tool.key}</span>}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        } else {
          const activeToolInGroup = group.tools.find(t => t.id === activeTool);
          const currentTool = activeToolInGroup || group.tools[0];
          const isGroupActive = !!activeToolInGroup;

          return (
            <React.Fragment key={group.id}>
              {gi > 0 && <div className={styles.divider} />}
              <div className={styles.btnWrapper}
                onMouseEnter={() => setTooltip({ label: currentTool.label, key: currentTool.key })}
                onMouseLeave={() => setTooltip(null)}>
                
                <button
                  id={`tool-group-${group.id}`}
                  className={`${styles.toolBtn} ${isGroupActive ? styles.active : ''}`}
                  onClick={() => {
                    setActiveTool(currentTool.id);
                    setOpenDropdown(openDropdown === group.id ? null : group.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setOpenDropdown(openDropdown === group.id ? null : group.id);
                  }}
                >
                  {currentTool.icon}
                  <div className={styles.dropdownIndicator} />
                </button>

                {openDropdown === group.id && (
                  <div className={styles.flyoutMenu}>
                    {group.tools.map(tool => (
                      <button key={tool.id}
                        className={`${styles.flyoutBtn} ${activeTool === tool.id ? styles.flyoutActive : ''}`}
                        onClick={() => {
                          setActiveTool(tool.id);
                          setOpenDropdown(null);
                          setTooltip(null);
                        }}
                      >
                        {tool.icon}
                        <span style={{ minWidth: group.id === 'brush' ? '110px' : 'auto' }}>{tool.label}</span>
                        {group.id === 'brush' && <BrushPreview type={tool.id} color={brushColor} />}
                        {tool.key && group.id !== 'brush' && <kbd>{tool.key}</kbd>}
                      </button>
                    ))}
                  </div>
                )}

                {tooltip?.label === currentTool.label && !openDropdown && (
                  <div className={styles.tooltip}>
                    {currentTool.label}
                    {currentTool.key && <span className={styles.tooltipKey}>{currentTool.key}</span>}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        }
      })}

      <div className={styles.divider} />

      <div className={styles.btnWrapper}
        onMouseEnter={() => setTooltip({ label: 'Insert Image' })}
        onMouseLeave={() => setTooltip(null)}>
        <button className={styles.toolBtn} onClick={() => fileInputRef.current?.click()}>
          <ImageIcon size={19} />
        </button>
        {tooltip?.label === 'Insert Image' && !openDropdown && (
          <div className={styles.tooltip}>Insert Image</div>
        )}
      </div>

      <input type="file" accept="image/*" style={{ display: 'none' }}
        ref={fileInputRef} onChange={handleImageUpload} />
    </div>
  );
};
