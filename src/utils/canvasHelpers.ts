import { fabric } from 'fabric';

export const hexToRgba = (hex: string, alpha: number): string => {
  if (hex.length === 4) hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
};

export const snapPoint = (
  x: number, 
  y: number, 
  snapToGrid: boolean, 
  gridSize: number
): { x: number; y: number } => {
  if (!snapToGrid) return { x, y };
  return {
    x: Math.round(x / gridSize) * gridSize,
    y: Math.round(y / gridSize) * gridSize,
  };
};

export const getSvgPathFromStroke = (stroke: number[][]): string => {
  if (!stroke.length) return "";
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ["M", ...stroke[0], "Q"]
  );
  d.push("Z");
  return d.join(" ");
};

export const createBrush = (
  canvas: fabric.Canvas,
  tool: string,
  brushSize: number,
  brushColor: string,
  brushOpacity: number,
  color: string
): fabric.BaseBrush => {
  let b: fabric.BaseBrush = new fabric.PencilBrush(canvas);
  b.width = brushSize;
  b.color = color;

  switch (tool) {
    case 'eraser':
      b.width = brushSize * 2;
      b.color = '#ffffff';
      break;
    case 'highlighter':
      b.width = brushSize * 4;
      b.color = hexToRgba(brushColor, 0.4);
      b.strokeLineCap = 'square';
      break;
    case 'digital-pen':
      b.strokeLineCap = 'square';
      b.strokeLineJoin = 'miter';
      break;
    case 'marker':
      b.strokeLineCap = 'square';
      b.color = hexToRgba(brushColor, Math.min(brushOpacity / 100, 0.5));
      break;
    case 'flat-brush':
      b.width = brushSize * 3;
      b.strokeLineCap = 'square';
      break;
    case 'watercolor':
      b.color = hexToRgba(brushColor, Math.min(brushOpacity / 100, 0.3));
      b.strokeLineCap = 'round';
      b.shadow = new fabric.Shadow({
        blur: brushSize * 1.5,
        offsetX: 0,
        offsetY: 0,
        affectStroke: true,
        color: color,
      });
      break;
    case 'crayon':
      b = new (fabric as any).SprayBrush(canvas);
      b.width = brushSize * 1.5;
      b.color = color;
      (b as any).density = 10;
      (b as any).dotWidth = Math.max(1, brushSize / 4);
      (b as any).dotWidthVariance = Math.max(1, brushSize / 4);
      break;
    case 'airbrush':
      b = new (fabric as any).SprayBrush(canvas);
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
      break;
    case 'spray':
      b = new (fabric as any).SprayBrush(canvas);
      b.width = brushSize * 2;
      b.color = color;
      (b as any).density = 25;
      (b as any).dotWidth = 2;
      (b as any).dotWidthVariance = 3;
      break;
    case 'circle-brush':
      b = new (fabric as any).CircleBrush(canvas);
      b.width = brushSize;
      b.color = color;
      break;
    case 'pattern-brush':
      b.strokeDashArray = [brushSize / 2, brushSize];
      b.strokeLineCap = 'round';
      break;
    case 'calligraphy':
      b.strokeLineCap = 'square';
      b.strokeLineJoin = 'miter';
      b.shadow = new fabric.Shadow({
        blur: 0,
        offsetX: brushSize / 3,
        offsetY: brushSize / 3,
        color: color,
      });
      break;
  }

  return b;
};

export const createShape = (
  tool: string,
  base: any,
  pointer: { x: number; y: number },
  rectRadius: number,
  starPoints: number,
  polygonSides: number
): fabric.Object | null => {
  switch (tool) {
    case 'rectangle':
      return new fabric.Rect({ ...base, width: 1, height: 1, rx: rectRadius, ry: rectRadius });
    case 'circle':
      return new fabric.Ellipse({ ...base, rx: 1, ry: 1, originX: 'center', originY: 'center' });
    case 'triangle':
      return new fabric.Triangle({ ...base, width: 1, height: 1 });
    case 'line':
      return new fabric.Line([pointer.x, pointer.y, pointer.x, pointer.y], { ...base, fill: undefined });
    case 'arrow':
      return new fabric.Line([pointer.x, pointer.y, pointer.x, pointer.y], { ...base, fill: undefined });
    case 'star': {
      const points: { x: number; y: number }[] = [];
      const outerR = 1;
      const innerR = 0.5;
      for (let i = 0; i < starPoints * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = (Math.PI * i) / starPoints - Math.PI / 2;
        points.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
      }
      const polygon = new fabric.Polygon(points, {
        ...base, left: pointer.x, top: pointer.y, width: 2, height: 2,
      } as any);
      polygon.set({ originX: 'center', originY: 'center' });
      return polygon;
    }
    case 'polygon': {
      const points: { x: number; y: number }[] = [];
      const r = 1;
      for (let i = 0; i < polygonSides; i++) {
        const angle = (2 * Math.PI * i) / polygonSides - Math.PI / 2;
        points.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
      }
      const polygon = new fabric.Polygon(points, {
        ...base, left: pointer.x, top: pointer.y, width: 2, height: 2,
      } as any);
      polygon.set({ originX: 'center', originY: 'center' });
      return polygon;
    }
    default:
      return null;
  }
};

export const SHAPE_TOOLS = ['rectangle', 'circle', 'triangle', 'line', 'arrow', 'star', 'polygon'];
export const FREEHAND_TOOLS = ['dip-pen'];
export const BRUSH_TOOLS = [
  'pencil', 'highlighter', 'spray', 'circle-brush', 'pattern-brush', 'calligraphy',
  'digital-pen', 'airbrush', 'watercolor', 'marker', 'crayon', 'flat-brush'
];
