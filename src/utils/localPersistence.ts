import localforage from 'localforage';

const DRAWING_DB = localforage.createInstance({
  name: 'DrawStudio',
  storeName: 'projects',
});

const STORAGE_KEY = 'current-project';
const SETTINGS_KEY = 'app-settings';

export interface SavedProject {
  canvas: any;
  layers: any[];
  canvasWidth: number;
  canvasHeight: number;
  savedAt: number;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  brushSize: number;
  brushColor: string;
  brushOpacity: number;
  gridSize: number;
}

export const saveProject = async (project: SavedProject): Promise<void> => {
  try {
    await DRAWING_DB.setItem(STORAGE_KEY, project);
  } catch (err) {
    console.error('Failed to save project:', err);
  }
};

export const loadProject = async (): Promise<SavedProject | null> => {
  try {
    return await DRAWING_DB.getItem<SavedProject>(STORAGE_KEY);
  } catch (err) {
    console.error('Failed to load project:', err);
    return null;
  }
};

export const clearProject = async (): Promise<void> => {
  try {
    await DRAWING_DB.removeItem(STORAGE_KEY);
  } catch (err) {
    console.error('Failed to clear project:', err);
  }
};

let settingsQueue: Promise<void> = Promise.resolve();

export const saveSettings = async (settings: Partial<AppSettings>): Promise<void> => {
  settingsQueue = settingsQueue.then(async () => {
    try {
      const existing = await DRAWING_DB.getItem<AppSettings>(SETTINGS_KEY);
      await DRAWING_DB.setItem(SETTINGS_KEY, { ...existing, ...settings });
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  });
  await settingsQueue;
};

export const loadSettings = async (): Promise<AppSettings | null> => {
  try {
    return await DRAWING_DB.getItem<AppSettings>(SETTINGS_KEY);
  } catch (err) {
    console.error('Failed to load settings:', err);
    return null;
  }
};

export const getLastSavedTime = async (): Promise<number | null> => {
  const project = await loadProject();
  return project?.savedAt ?? null;
};
