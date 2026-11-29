export const WORLD = { width: 8000, height: 6000 };

const ROOM_MARGIN = 100;
const MIN_RECT_SIDE = 400;

export function rectangleFromMeters(lengthM, widthM) {
  const length = Math.round(Number(lengthM) * 1000);
  const width = Math.round(Number(widthM) * 1000);
  if (!Number.isFinite(length) || !Number.isFinite(width) ||
      length < MIN_RECT_SIDE || length > WORLD.width - 2 * ROOM_MARGIN ||
      width < MIN_RECT_SIDE || width > WORLD.height - 2 * ROOM_MARGIN) {
    throw new Error('矩形长须在 0.4–7.8 米、宽须在 0.4–5.8 米之间。');
  }
  const x = Math.round((WORLD.width - length) / 2);
  const y = Math.round((WORLD.height - width) / 2);
  return [
    { x, y }, { x: x + length, y },
    { x: x + length, y: y + width }, { x, y: y + width }
  ];
}

export function resizeRectangleCorner(points, cornerIndex, position) {
  if (points.length !== 4 || !Number.isInteger(cornerIndex) || cornerIndex < 0 || cornerIndex > 3) {
    throw new Error('无法调整无效矩形。');
  }
  const opposite = points[(cornerIndex + 2) % 4];
  const xSign = cornerIndex === 0 || cornerIndex === 3 ? -1 : 1;
  const ySign = cornerIndex === 0 || cornerIndex === 1 ? -1 : 1;
  const clamp = (value, fixed, sign, max) => sign < 0
    ? Math.min(fixed - MIN_RECT_SIDE, Math.max(ROOM_MARGIN, value))
    : Math.max(fixed + MIN_RECT_SIDE, Math.min(max - ROOM_MARGIN, value));
  const x = clamp(position.x, opposite.x, xSign, WORLD.width);
  const y = clamp(position.y, opposite.y, ySign, WORLD.height);
  const left = Math.min(x, opposite.x), right = Math.max(x, opposite.x);
  const top = Math.min(y, opposite.y), bottom = Math.max(y, opposite.y);
  return [
    { x: left, y: top }, { x: right, y: top },
    { x: right, y: bottom }, { x: left, y: bottom }
  ];
}

export function polygonArea(points) {
  if (points.length < 3) return 0;
  return Math.abs(points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + p.x * q.y - q.x * p.y;
  }, 0)) / 2;
}

function cross(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a, b, p) {
  return Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) &&
    Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y);
}

function segmentsMeet(a, b, c, d) {
  const u = cross(a, b, c), v = cross(a, b, d);
  const w = cross(c, d, a), z = cross(c, d, b);
  if (u === 0 && onSegment(a, b, c)) return true;
  if (v === 0 && onSegment(a, b, d)) return true;
  if (w === 0 && onSegment(c, d, a)) return true;
  if (z === 0 && onSegment(c, d, b)) return true;
  return ((u > 0) !== (v > 0)) && ((w > 0) !== (z > 0));
}

export function validateRoom(points) {
  if (points.length < 3) return '至少需要 3 个墙角点。';
  if (points.length > 24) return '最多支持 24 个墙角点。';
  if (points.some(p => !Number.isInteger(p.x) || !Number.isInteger(p.y) ||
      p.x < 0 || p.y < 0 || p.x > WORLD.width || p.y > WORLD.height)) {
    return '房间轮廓超出画布范围。';
  }
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (a.x === b.x && a.y === b.y) return '有重复墙角点，请移动或删除。';
    for (let j = i + 1; j < points.length; j++) {
      if (j === i + 1 || (i === 0 && j === points.length - 1)) continue;
      if (segmentsMeet(a, b, points[j], points[(j + 1) % points.length])) {
        return '墙线相交或重叠，请调整房间轮廓。';
      }
    }
  }
  if (polygonArea(points) < 100000) return '房间面积过小，请重新绘制。';
  return null;
}

// Sutherland–Hodgman: clip a room polygon against one rectangular board.
function clipEdge(poly, inside, intersect) {
  const result = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const inA = inside(a), inB = inside(b);
    if (inA && inB) result.push(b);
    else if (inA && !inB) result.push(intersect(a, b));
    else if (!inA && inB) result.push(intersect(a, b), b);
  }
  return result;
}

export function clippedArea(points, rect) {
  let poly = points;
  const x1 = rect.x, y1 = rect.y, x2 = x1 + rect.w, y2 = y1 + rect.h;
  const boundaries = [
    [p => p.x >= x1, (a, b) => ({ x: x1, y: a.y + (b.y - a.y) * (x1 - a.x) / (b.x - a.x) })],
    [p => p.x <= x2, (a, b) => ({ x: x2, y: a.y + (b.y - a.y) * (x2 - a.x) / (b.x - a.x) })],
    [p => p.y >= y1, (a, b) => ({ x: a.x + (b.x - a.x) * (y1 - a.y) / (b.y - a.y), y: y1 })],
    [p => p.y <= y2, (a, b) => ({ x: a.x + (b.x - a.x) * (y2 - a.y) / (b.y - a.y), y: y2 })]
  ];
  for (const [inside, intersect] of boundaries) {
    if (poly.length === 0) return 0;
    poly = clipEdge(poly, inside, intersect);
  }
  return polygonArea(poly);
}

export function makeLayout(points, length, width, pattern, direction) {
  const error = validateRoom(points);
  if (error) throw new Error(error);
  if (!Number.isInteger(length) || !Number.isInteger(width) ||
      length < 300 || length > 3000 || width < 80 || width > 1000) {
    throw new Error('板长须在 300–3000 mm，板宽须在 80–1000 mm。');
  }
  const minX = Math.min(...points.map(p => p.x));
  const maxX = Math.max(...points.map(p => p.x));
  const minY = Math.min(...points.map(p => p.y));
  const maxY = Math.max(...points.map(p => p.y));
  const horizontal = direction === 'horizontal';
  const runMin = horizontal ? minX : minY;
  const runMax = horizontal ? maxX : maxY;
  const bandMin = horizontal ? minY : minX;
  const bandMax = horizontal ? maxY : maxX;
  const panels = [];
  const firstBand = Math.floor(bandMin / width);
  const lastBand = Math.ceil(bandMax / width);
  const offsets = { straight: 0, half: 2, third: 3 };
  if (!(pattern in offsets)) throw new Error('未知铺装方式。');
  for (let band = firstBand; band < lastBand; band++) {
    const shift = pattern === 'straight' ? 0 :
      pattern === 'half' ? (band % 2) * length / 2 : (band % 3) * length / 3;
    const start = Math.floor((runMin - shift) / length) - 1;
    const end = Math.ceil((runMax - shift) / length) + 1;
    for (let col = start; col < end; col++) {
      const run = col * length + shift;
      const rect = horizontal
        ? { x: run, y: band * width, w: length, h: width }
        : { x: band * width, y: run, w: width, h: length };
      const area = clippedArea(points, rect);
      if (area > 0.01) panels.push({ ...rect, cut: area < length * width - 0.01, band });
      if (panels.length > 7000) throw new Error('板块数量过多，请增大地板尺寸。');
    }
  }
  return {
    panels,
    areaM2: polygonArea(points) / 1000000,
    clippedCount: panels.filter(p => p.cut).length,
    direction
  };
}
