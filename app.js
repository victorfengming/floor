import { WORLD, makeLayout, polygonArea, rectangleFromMeters, resizeRectangleCorner, validateRoom } from './geometry.js?v=20261129-rect';

const svg = document.querySelector('#plan');
const message = document.querySelector('#message');
const viewport = document.querySelector('#canvasViewport');
const zoomLevels = [1, 1.5, 2, 3];
let zoomIndex = 0;
const state = {
  points: rectangleFromMeters(4.4, 3.2),
  template: 'rectangle', rectangleError: null, drawing: false, dragging: -1,
  pattern: 'half', direction: 'horizontal'
};
const templates = {
  lshape: [
    { x: 1100, y: 1100 }, { x: 5700, y: 1100 },
    { x: 5700, y: 2700 }, { x: 3800, y: 2700 },
    { x: 3800, y: 4500 }, { x: 1100, y: 4500 }
  ]
};
const $ = selector => document.querySelector(selector);
const path = points => points.map(p => `${p.x},${p.y}`).join(' ');
const fmt = n => n.toLocaleString('zh-CN', { maximumFractionDigits: 2 });

function choose(group, value) {
  document.querySelectorAll(`[data-${group}]`).forEach(button => {
    button.classList.toggle('active', button.dataset[group] === value);
  });
}

function pointFromEvent(event) {
  const p = svg.createSVGPoint();
  p.x = event.clientX; p.y = event.clientY;
  const local = p.matrixTransform(svg.getScreenCTM().inverse());
  return {
    x: Math.round(Math.max(0, Math.min(WORLD.width, local.x)) / 100) * 100,
    y: Math.round(Math.max(0, Math.min(WORLD.height, local.y)) / 100) * 100
  };
}

function setZoom(index) {
  zoomIndex = Math.max(0, Math.min(zoomLevels.length - 1, index));
  const zoom = zoomLevels[zoomIndex];
  svg.style.width = `${zoom * 100}%`;
  viewport.classList.toggle('zoomed', zoom > 1);
  $('#zoomValue').textContent = `${zoom * 100}%`;
  $('#zoomOutBtn').disabled = zoomIndex === 0;
  $('#zoomInBtn').disabled = zoomIndex === zoomLevels.length - 1;
  // Keep the room in view when enlarging the drawing on a narrow screen.
  requestAnimationFrame(() => {
    const xs = state.points.map(p => p.x);
    const ys = state.points.map(p => p.y);
    const centerX = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : WORLD.width / 2;
    const centerY = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : WORLD.height / 2;
    viewport.scrollLeft = centerX / WORLD.width * svg.clientWidth - viewport.clientWidth / 2;
    viewport.scrollTop = centerY / WORLD.height * svg.clientHeight - viewport.clientHeight / 2;
    render();
  });
}

function updateControls() {
  const rectangle = state.template === 'rectangle';
  $('#rectangleFields').hidden = !rectangle;
  $('#rectangleNote').hidden = !rectangle;
  $('#finishBtn').disabled = !state.drawing || state.points.length < 3;
  $('#undoBtn').disabled = !state.drawing || state.points.length === 0;
  $('#modeLabel').textContent = state.drawing ? '点击画布添加墙角' : '拖动墙角编辑轮廓';
  $('#roomName').textContent = { rectangle: '矩形房间', lshape: 'L 型房间', custom: '自由房间' }[state.template];
  svg.classList.toggle('drawing', state.drawing);
}

function render() {
  updateControls();
  const points = state.points;
  const polygon = path(points);
  const isFinished = !state.drawing && points.length >= 3;
  const error = isFinished ? state.rectangleError || validateRoom(points) : null;
  let layout = null;
  if (isFinished && !error) {
    try {
      layout = makeLayout(points, Number($('#lengthInput').value), Number($('#widthInput').value),
        state.pattern, state.direction);
    } catch (err) { message.textContent = err.message; }
  }
  if (error) message.textContent = error;
  else if (layout) message.textContent = '';
  else if (state.drawing) message.textContent = '逐点绘制房间轮廓；至少添加 3 个角点后点击“完成绘制”。';
  const grid = `<defs><pattern id="grid" width="500" height="500" patternUnits="userSpaceOnUse"><path d="M 500 0 L 0 0 0 500" fill="none" stroke="#e7ece5" stroke-width="14"/></pattern><clipPath id="roomClip"><polygon points="${polygon}"/></clipPath></defs>`;
  let boards = '';
  if (layout) {
    boards = `<polygon points="${polygon}" fill="#f2e7d5"/>` +
      `<g clip-path="url(#roomClip)">${layout.panels.map(p =>
        `<rect x="${p.x + 6}" y="${p.y + 6}" width="${p.w - 12}" height="${p.h - 12}" rx="9" fill="${p.cut ? '#e8d4b3' : '#d5b387'}" stroke="#ad8a63" stroke-width="6"/>`
      ).join('')}</g>`;
  }
  const outline = points.length > 0 ?
    `<${isFinished ? 'polygon' : 'polyline'} points="${polygon}" fill="${isFinished ? 'none' : 'none'}" stroke="${error ? '#cb6953' : '#3b694d'}" stroke-width="23" stroke-linejoin="round" stroke-linecap="round"/>` : '';
  const screenWidth = svg.getBoundingClientRect().width || 800;
  const radius = Math.max(74, Math.round(7 * WORLD.width / screenWidth));
  const hitRadius = Math.min(650, Math.max(140, Math.round(22 * WORLD.width / screenWidth)));
  const handles = points.map((p, i) => `<g><circle cx="${p.x}" cy="${p.y}" r="${radius}" fill="#fff" stroke="#335d43" stroke-width="20"/><circle class="handle-hit" data-handle="${i}" cx="${p.x}" cy="${p.y}" r="${hitRadius}" fill="transparent"/></g>`).join('');
  const roomArea = points.length > 2 && !error ? fmt(polygonArea(points) / 1000000) : '—';
  svg.innerHTML = `${grid}<rect width="8000" height="6000" fill="url(#grid)"/>${boards}${outline}<g class="handles">${handles}</g>`;
  $('#areaStat').textContent = roomArea;
  $('#panelStat').textContent = layout ? fmt(layout.panels.length) : '—';
  $('#cutStat').textContent = layout ? fmt(layout.clippedCount) : '—';
}

for (const button of document.querySelectorAll('[data-template]')) {
  button.addEventListener('click', () => {
    state.template = button.dataset.template;
    state.drawing = state.template === 'custom';
    state.rectangleError = null;
    if (state.template === 'rectangle') {
      try {
        state.points = rectangleFromMeters($('#roomLengthInput').value, $('#roomWidthInput').value);
      } catch (error) {
        state.rectangleError = error.message;
        state.points = rectangleFromMeters(4.4, 3.2);
      }
    } else {
      state.points = state.drawing ? [] : templates[state.template].map(p => ({ ...p }));
    }
    choose('template', state.template);
    render();
    if (matchMedia('(max-width: 700px)').matches) $('#preview').scrollIntoView({ behavior: 'smooth' });
  });
}
for (const key of ['pattern', 'direction']) {
  for (const button of document.querySelectorAll(`[data-${key}]`)) {
    button.addEventListener('click', () => { state[key] = button.dataset[key]; choose(key, state[key]); render(); });
  }
}
for (const input of [$('#lengthInput'), $('#widthInput')]) input.addEventListener('input', render);
for (const input of [$('#roomLengthInput'), $('#roomWidthInput')]) {
  input.addEventListener('input', () => {
    if (state.template !== 'rectangle') return;
    try {
      state.points = rectangleFromMeters($('#roomLengthInput').value, $('#roomWidthInput').value);
      state.rectangleError = null;
    } catch (error) { state.rectangleError = error.message; }
    render();
  });
}
$('#zoomOutBtn').addEventListener('click', () => setZoom(zoomIndex - 1));
$('#zoomInBtn').addEventListener('click', () => setZoom(zoomIndex + 1));
$('#mobileExportBtn').addEventListener('click', () => $('#exportBtn').click());
$('#finishBtn').addEventListener('click', () => {
  const error = validateRoom(state.points);
  if (error) { message.textContent = error; return; }
  state.drawing = false; render();
});
$('#undoBtn').addEventListener('click', () => { state.points.pop(); render(); });
svg.addEventListener('pointerdown', event => {
  const handle = event.target.closest('[data-handle]');
  if (handle && !state.drawing) {
    state.dragging = Number(handle.dataset.handle);
    svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
});
svg.addEventListener('pointermove', event => {
  if (state.dragging < 0) return;
  const position = pointFromEvent(event);
  if (position.x === state.points[state.dragging].x && position.y === state.points[state.dragging].y) return;
  if (state.template === 'rectangle') {
    state.points = resizeRectangleCorner(state.points, state.dragging, position);
    $('#roomLengthInput').value = ((state.points[1].x - state.points[0].x) / 1000).toFixed(2);
    $('#roomWidthInput').value = ((state.points[3].y - state.points[0].y) / 1000).toFixed(2);
    state.rectangleError = null;
  } else {
    state.points[state.dragging] = position;
  }
  render();
});
function stopDragging() { state.dragging = -1; }
svg.addEventListener('pointerup', stopDragging);
svg.addEventListener('pointercancel', stopDragging);
svg.addEventListener('click', event => {
  if (!state.drawing || event.target.closest('[data-handle]')) return;
  if (state.points.length >= 24) { message.textContent = '最多支持 24 个墙角点。'; return; }
  state.points.push(pointFromEvent(event));
  render();
});
$('#exportBtn').addEventListener('click', () => {
  if (state.drawing || validateRoom(state.points) || $('#panelStat').textContent === '—') {
    message.textContent = '请先完成有效房间绘制与地板参数设置。'; return;
  }
  const copy = svg.cloneNode(true);
  copy.querySelector('.handles')?.remove();
  copy.style.removeProperty('width');
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const blob = new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = '地板铺装预览.svg'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
render();
