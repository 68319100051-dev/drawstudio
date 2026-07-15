export const debounce = <T extends (...args: any[]) => any>(
  func: T,
  wait: number
): ((...args: Parameters<T>) => void) & { cancel: () => void } => {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  
  const debounced = (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
  
  debounced.cancel = () => {
    if (timeout) clearTimeout(timeout);
  };
  
  return debounced;
};

export const throttle = <T extends (...args: any[]) => any>(
  func: T,
  limit: number
): ((...args: Parameters<T>) => void) => {
  let inThrottle = false;
  
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => { inThrottle = false; }, limit);
    }
  };
};

export const compressCanvasJSON = (json: string): string => {
  try {
    const parsed = JSON.parse(json);
    // Remove default/empty values to reduce size
    const compress = (obj: any): any => {
      if (Array.isArray(obj)) {
        return obj.map(compress);
      }
      if (obj && typeof obj === 'object') {
        const compressed: any = {};
        for (const [key, value] of Object.entries(obj)) {
          // Skip default values
          if (key === 'visible' && value === true) continue;
          if (key === 'selectable' && value === true) continue;
          if (key === 'evented' && value === true) continue;
          if (key === 'hasControls' && value === true) continue;
          if (key === 'hasBorders' && value === true) continue;
          if (key === 'padding' && value === 5) continue;
          if (key === 'cornerSize' && value === 10) continue;
          if (key === 'transparentCorners' && value === false) continue;
          if (key === 'strokeUniform' && value === true) continue;
          if (value === null || value === undefined) continue;
          if (typeof value === 'string' && value === '') continue;
          compressed[key] = compress(value);
        }
        return compressed;
      }
      return obj;
    };
    return JSON.stringify(compress(parsed));
  } catch {
    return json;
  }
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
