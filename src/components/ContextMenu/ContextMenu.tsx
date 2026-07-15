import React, { useEffect, useRef } from 'react';
import styles from './ContextMenu.module.css';
import {
  Copy, ClipboardPaste, Trash2, CornerDownRight,
  ArrowUpToLine, ArrowDownToLine, Group, Ungroup, Lock,
  Scan
} from 'lucide-react';

interface ContextMenuProps {
  x: number;
  y: number;
  hasSelection: boolean;
  hasClipboard: boolean;
  onClose: () => void;
}

const emit = (type: string, detail?: any) =>
  window.dispatchEvent(new CustomEvent(type, { detail }));

const ITEMS: { label: string; icon: React.ReactNode; event: string; requireSelection?: boolean; requireClipboard?: boolean; divider?: boolean }[] = [
  { label: 'Copy', icon: <Copy size={14} />, event: 'app:copy', requireSelection: true },
  { label: 'Paste', icon: <ClipboardPaste size={14} />, event: 'app:paste', requireClipboard: true },
  { label: 'Duplicate', icon: <CornerDownRight size={14} />, event: 'app:duplicate', requireSelection: true },
  { label: 'Delete', icon: <Trash2 size={14} />, event: 'app:delete-active-object', requireSelection: true },
  { label: '', icon: null, event: '', divider: true },
  { label: 'Bring to Front', icon: <ArrowUpToLine size={14} />, event: 'app:bring-front', requireSelection: true },
  { label: 'Send to Back', icon: <ArrowDownToLine size={14} />, event: 'app:send-back', requireSelection: true },
  { label: '', icon: null, event: '', divider: true },
  { label: 'Group', icon: <Group size={14} />, event: 'app:group', requireSelection: true },
  { label: 'Ungroup', icon: <Ungroup size={14} />, event: 'app:ungroup', requireSelection: true },
  { label: '', icon: null, event: '', divider: true },
  { label: 'Lock', icon: <Lock size={14} />, event: 'app:lock-object', requireSelection: true },
  { label: '', icon: null, event: '', divider: true },
  { label: 'Select All', icon: <Scan size={14} />, event: 'app:select-all' },
];

export const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, hasSelection, hasClipboard, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const menuX = Math.min(x, window.innerWidth - 180);
  const menuY = Math.min(y, window.innerHeight - 320);

  return (
    <div ref={ref} className={styles.menu} style={{ left: menuX, top: menuY }}>
      {ITEMS.map((item, i) => {
        if (item.divider) return <div key={i} className={styles.divider} />;
        if (item.requireSelection && !hasSelection) return null;
        if (item.requireClipboard && !hasClipboard) return null;
        return (
          <button key={i} className={styles.item} onClick={() => { emit(item.event); onClose(); }}>
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};
