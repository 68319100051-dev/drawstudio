import { useEffect } from 'react';
import { useStore } from '../store/useStore';

export const useKeyboardShortcuts = () => {
  const { setActiveTool, undo, redo, toggleShowGrid } = useStore();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement).isContentEditable
      ) return;

      // Ctrl/Cmd shortcuts
      if (e.metaKey || e.ctrlKey) {
        if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          e.shiftKey ? redo() : undo();
          return;
        }
        if (e.key === 'y' || e.key === 'Y') { e.preventDefault(); redo(); return; }
        if (e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('app:copy'));
          return;
        }
        if (e.key === 'v' || e.key === 'V') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('app:paste'));
          return;
        }
        if (e.key === 'd' || e.key === 'D') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('app:duplicate'));
          return;
        }
        if (e.key === 'a' || e.key === 'A') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('app:select-all'));
          return;
        }
        if (e.key === 'g' || e.key === 'G') {
          e.preventDefault();
          toggleShowGrid();
          return;
        }
        if (e.key === 's' || e.key === 'S') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('app:save'));
          return;
        }
      }

      // Delete
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('app:delete-active-object'));
        return;
      }

      // Tool shortcuts
      switch (e.key.toLowerCase()) {
        case 'v': setActiveTool('select'); break;
        case 'b': setActiveTool('pencil'); break;
        case 'c': if (!e.metaKey && !e.ctrlKey) setActiveTool('calligraphy'); break;
        case 'h': setActiveTool('highlighter'); break;
        case 's': if (!e.metaKey && !e.ctrlKey) setActiveTool('spray'); break;
        case 'e': setActiveTool('eraser'); break;
        case 'm': setActiveTool('rectangle'); break;
        case 'u': setActiveTool('circle'); break;
        case 'g': if (!e.metaKey && !e.ctrlKey) setActiveTool('triangle'); break;
        case 'l': setActiveTool('line'); break;
        case 'a': if (!e.metaKey && !e.ctrlKey) setActiveTool('arrow'); break;
        case 't': setActiveTool('text'); break;
        case 'f': if (!e.metaKey && !e.ctrlKey) setActiveTool('fill'); break;
        case 'i': if (!e.metaKey && !e.ctrlKey) setActiveTool('eyedropper'); break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setActiveTool, undo, redo, toggleShowGrid]);
};
