import { create } from 'zustand';
import { saveSettings, loadSettings } from '../utils/localPersistence';

export type ToolType = 'select' | 'dip-pen' | 'digital-pen' | 'airbrush' | 'watercolor' | 'marker' | 'crayon' | 'flat-brush' | 'pencil' | 'eraser' | 'highlighter' | 'spray' | 'circle-brush' | 'pattern-brush' | 'calligraphy' | 'rectangle' | 'circle' | 'triangle' | 'line' | 'arrow' | 'text' | 'fill' | 'eyedropper' | 'star' | 'polygon';

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

interface AppState {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  
  autoSaveEnabled: boolean;
  toggleAutoSave: () => void;
  lastSavedAt: number | null;
  setLastSavedAt: (time: number | null) => void;
  loadSavedSettings: () => Promise<void>;
  
  activeTool: ToolType;
  setActiveTool: (tool: ToolType) => void;
  
  brushSize: number;
  setBrushSize: (size: number) => void;
  
  brushColor: string;
  setBrushColor: (color: string) => void;
  
  brushOpacity: number;
  setBrushOpacity: (opacity: number) => void;

  stabilizerLevel: number;
  setStabilizerLevel: (level: number) => void;

  symmetryMode: 'none' | 'horizontal' | 'vertical' | 'quad';
  setSymmetryMode: (mode: 'none' | 'horizontal' | 'vertical' | 'quad') => void;

  speedOpacity: boolean;
  setSpeedOpacity: (v: boolean) => void;

  // Grid & Snap
  showGrid: boolean;
  toggleShowGrid: () => void;
  snapToGrid: boolean;
  toggleSnapToGrid: () => void;
  gridSize: number;
  setGridSize: (size: number) => void;
  smartGuides: boolean;
  toggleSmartGuides: () => void;

  // Canvas size
  canvasWidth: number;
  canvasHeight: number;
  setCanvasSize: (width: number, height: number) => void;

  // Clipboard
  clipboard: string | null;
  setClipboard: (json: string | null) => void;

  // Shape options
  rectRadius: number;
  setRectRadius: (r: number) => void;
  starPoints: number;
  setStarPoints: (n: number) => void;
  polygonSides: number;
  setPolygonSides: (n: number) => void;

  // Text options
  fontSize: number;
  setFontSize: (n: number) => void;
  textAlign: 'left' | 'center' | 'right';
  setTextAlign: (a: 'left' | 'center' | 'right') => void;

  // History State
  history: string[];
  historyIndex: number;
  pushHistory: (stateJson: string) => void;
  undo: () => void;
  redo: () => void;

  // Layer State
  layers: Layer[];
  activeLayerId: string | null;
  addLayer: () => void;
  deleteLayer: (id: string) => void;
  toggleLayerVisibility: (id: string) => void;
  toggleLayerLock: (id: string) => void;
  setLayerOpacity: (id: string, opacity: number) => void;
  setActiveLayer: (id: string) => void;
  reorderLayers: (layers: Layer[]) => void;
  duplicateLayer: (id: string) => void;
  mergeLayerDown: (id: string) => void;
  flattenAllLayers: () => void;
}

export const useStore = create<AppState>((set) => ({
  theme: 'light',
  toggleTheme: () => set((state) => {
    const newTheme = state.theme === 'light' ? 'dark' : 'light';
    saveSettings({ theme: newTheme });
    return { theme: newTheme };
  }),
  
  autoSaveEnabled: true,
  toggleAutoSave: () => set((state) => ({ autoSaveEnabled: !state.autoSaveEnabled })),
  lastSavedAt: null,
  setLastSavedAt: (time) => set({ lastSavedAt: time }),
  
  loadSavedSettings: async () => {
    const settings = await loadSettings();
    if (settings) {
      set({
        theme: settings.theme || 'light',
        brushSize: settings.brushSize || 5,
        brushColor: settings.brushColor || '#0f172a',
        brushOpacity: settings.brushOpacity || 100,
        gridSize: settings.gridSize || 20,
      });
    }
  },
  
  activeTool: 'pencil',
  setActiveTool: (tool) => set({ activeTool: tool }),
  
  brushSize: 5,
  setBrushSize: (size) => set({ brushSize: size }),
  
  brushColor: '#0f172a',
  setBrushColor: (color) => set({ brushColor: color }),
  
  brushOpacity: 100,
  setBrushOpacity: (opacity) => set({ brushOpacity: opacity }),

  stabilizerLevel: 0,
  setStabilizerLevel: (level) => set({ stabilizerLevel: level }),

  symmetryMode: 'none',
  setSymmetryMode: (mode) => set({ symmetryMode: mode }),

  speedOpacity: false,
  setSpeedOpacity: (v) => set({ speedOpacity: v }),

  showGrid: false,
  toggleShowGrid: () => set((state) => ({ showGrid: !state.showGrid })),
  snapToGrid: false,
  toggleSnapToGrid: () => set((state) => ({ snapToGrid: !state.snapToGrid })),
  gridSize: 20,
  setGridSize: (size) => set({ gridSize: size }),

  smartGuides: true,
  toggleSmartGuides: () => set((state) => ({ smartGuides: !state.smartGuides })),

  canvasWidth: 1280,
  canvasHeight: 720,
  setCanvasSize: (width, height) => set({ canvasWidth: width, canvasHeight: height }),

  clipboard: null,
  setClipboard: (json) => set({ clipboard: json }),

  rectRadius: 0,
  setRectRadius: (r) => set({ rectRadius: r }),
  starPoints: 5,
  setStarPoints: (n) => set({ starPoints: n }),
  polygonSides: 6,
  setPolygonSides: (n) => set({ polygonSides: n }),

  fontSize: 32,
  setFontSize: (n) => set({ fontSize: n }),
  textAlign: 'left',
  setTextAlign: (a) => set({ textAlign: a }),

  history: [],
  historyIndex: -1,
  pushHistory: (stateJson) => set((state) => {
    const newHistory = state.history.slice(0, state.historyIndex + 1);
    newHistory.push(stateJson);
    if (newHistory.length > 100) {
      newHistory.shift();
    }
    return {
      history: newHistory,
      historyIndex: newHistory.length - 1,
    };
  }),
  undo: () => set((state) => ({
    historyIndex: Math.max(0, state.historyIndex - 1),
  })),
  redo: () => set((state) => ({
    historyIndex: Math.min(state.history.length - 1, state.historyIndex + 1),
  })),

  layers: [{ id: 'layer-1', name: 'Layer 1', visible: true, locked: false, opacity: 100 }],
  activeLayerId: 'layer-1',
  
  addLayer: () => set((state) => {
    const newLayerId = `layer-${Date.now()}`;
    const newLayer = { id: newLayerId, name: `Layer ${state.layers.length + 1}`, visible: true, locked: false, opacity: 100 };
    return {
      layers: [newLayer, ...state.layers],
      activeLayerId: newLayerId,
    };
  }),
  
  deleteLayer: (id) => set((state) => {
    if (state.layers.length <= 1) return state;
    const newLayers = state.layers.filter(l => l.id !== id);
    return {
      layers: newLayers,
      activeLayerId: state.activeLayerId === id ? newLayers[0].id : state.activeLayerId,
    };
  }),
  
  toggleLayerVisibility: (id) => set((state) => ({
    layers: state.layers.map(l => l.id === id ? { ...l, visible: !l.visible } : l),
  })),
  
  toggleLayerLock: (id) => set((state) => ({
    layers: state.layers.map(l => l.id === id ? { ...l, locked: !l.locked } : l),
  })),

  setLayerOpacity: (id, opacity) => set((state) => ({
    layers: state.layers.map(l => l.id === id ? { ...l, opacity } : l),
  })),
  
  setActiveLayer: (id) => set({ activeLayerId: id }),
  
  reorderLayers: (layers) => set({ layers }),

  duplicateLayer: (id) => set((state) => {
    const layerIndex = state.layers.findIndex(l => l.id === id);
    if (layerIndex === -1) return state;
    const sourceLayer = state.layers[layerIndex];
    const newLayerId = `layer-${Date.now()}`;
    const newLayer = {
      id: newLayerId,
      name: `${sourceLayer.name} (copy)`,
      visible: true,
      locked: false,
      opacity: sourceLayer.opacity,
    };
    const newLayers = [...state.layers];
    newLayers.splice(layerIndex, 0, newLayer);
    window.dispatchEvent(new CustomEvent('app:duplicate-layer', {
      detail: { sourceLayerId: id, newLayerId }
    }));
    return {
      layers: newLayers,
      activeLayerId: newLayerId,
    };
  }),

  mergeLayerDown: (id) => set((state) => {
    const layerIndex = state.layers.findIndex(l => l.id === id);
    if (layerIndex === -1 || layerIndex >= state.layers.length - 1) return state;
    const topLayer = state.layers[layerIndex];
    const bottomLayer = state.layers[layerIndex + 1];
    window.dispatchEvent(new CustomEvent('app:merge-layers', {
      detail: { topLayerId: topLayer.id, bottomLayerId: bottomLayer.id }
    }));
    const newLayers = state.layers.filter(l => l.id !== topLayer.id);
    return {
      layers: newLayers,
      activeLayerId: bottomLayer.id,
    };
  }),

  flattenAllLayers: () => set((state) => {
    if (state.layers.length <= 1) return state;
    const newLayerId = `layer-${Date.now()}`;
    window.dispatchEvent(new CustomEvent('app:flatten-layers', {
      detail: { layerId: newLayerId }
    }));
    return {
      layers: [{ id: newLayerId, name: 'Flattened', visible: true, locked: false, opacity: 100 }],
      activeLayerId: newLayerId,
    };
  }),
}));
