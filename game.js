'use strict';

function neighbors(tile, size) {
  const row = Math.floor(tile / size);
  const col = tile % size;
  const result = [];
  if (row > 0) result.push(tile - size);
  if (row < size - 1) result.push(tile + size);
  if (col > 0) result.push(tile - 1);
  if (col < size - 1) result.push(tile + 1);
  return result;
}

function makePuzzle(size, random = Math.random) {
  let solution = Array.from({ length: size * size }, (_, tile) => {
    const row = Math.floor(tile / size);
    const col = tile % size;
    return row * size + (row % 2 ? size - 1 - col : col);
  });
  // Reconnect an endpoint to a nearby tile and reverse the affected segment.
  // Each move preserves a continuous path that covers every tile exactly once.
  for (let move = 0; move < size * size * 12; move++) {
    if (random() < 0.5) solution.reverse();
    const choices = neighbors(solution[0], size).filter(tile => tile !== solution[1]);
    const pivot = solution.indexOf(choices[Math.floor(random() * choices.length)]);
    solution = solution.slice(0, pivot).reverse().concat(solution.slice(pivot));
  }
  // Between size and 2 * size numbers (up to 14 on a 7 × 7 board). The first and
  // last tiles of the solution are always numbered; the rest land at random.
  const count = size + Math.floor(random() * (size + 1));
  const interior = Array.from({ length: solution.length - 2 }, (_, index) => index + 1);
  for (let index = interior.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [interior[index], interior[swap]] = [interior[swap], interior[index]];
  }
  const stops = [0, ...interior.slice(0, count - 2).sort((a, b) => a - b), solution.length - 1];
  const clues = new Map(stops.map((stop, index) => [solution[stop], index + 1]));
  // Some puzzles get walls. A wall only goes between neighbors the solution never
  // steps between, so the puzzle always stays solvable.
  const used = new Set(solution.slice(1).map((tile, index) => edge(tile, solution[index])));
  const open = [];
  for (let tile = 0; tile < size * size; tile++) {
    for (const next of neighbors(tile, size)) {
      if (next > tile && !used.has(edge(tile, next))) open.push(edge(tile, next));
    }
  }
  const wallCount = random() < 0.4 ? 0 : size - 1 + Math.floor(random() * (size + 2));
  const walls = new Set();
  while (walls.size < Math.min(wallCount, open.length)) {
    walls.add(open[Math.floor(random() * open.length)]);
  }
  return { clues, walls, solution };
}

function edge(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function advance(path, tile, { clues, walls }, size) {
  const existing = path.indexOf(tile);
  if (existing !== -1) return path.slice(0, existing + 1);
  const clue = clues.get(tile);
  if (!path.length) return clue === 1 ? [tile] : path;
  if (!neighbors(path.at(-1), size).includes(tile)) return path;
  if (walls.has(edge(path.at(-1), tile))) return path;
  if (clue !== undefined) {
    const visited = path.filter(cell => clues.has(cell)).length;
    if (clue !== visited + 1) return path;
    if (clue === clues.size && path.length !== size * size - 1) return path;
  }
  return [...path, tile];
}

const board = document.querySelector('#board');
const sizeSelect = document.querySelector('#size');
const status = document.querySelector('#status');
const timer = document.querySelector('#timer');
const backtrackCount = document.querySelector('#backtracks');
const undo = document.querySelector('#undo');
const reset = document.querySelector('#reset');
const line = document.querySelector('#line polyline');
const wallPath = document.querySelector('#line .walls');
let size, puzzle, path, tiles, pointer;

let startedAt = null;
let finishedAt = null;
let backtracks = 0;

function renderTime() {
  const seconds = startedAt === null ? 0 : Math.floor(((finishedAt ?? performance.now()) - startedAt) / 1000);
  timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function resetAttempt() {
  path = [];
  startedAt = finishedAt = null;
  backtracks = 0;
  board.classList.remove('solved');
}

function updatePath(next) {
  if (finishedAt !== null || next === path) return;
  const now = performance.now();
  startedAt ??= now;
  backtracks += Math.max(0, path.length - next.length);
  path = next;
  if (path.length === tiles.length) {
    finishedAt = now;
    board.classList.add('solved');
  }
  render();
}

function render() {
  const visited = new Set(path);
  const bounds = board.getBoundingClientRect();
  tiles.forEach((tile, index) => tile.classList.toggle('visited', visited.has(index)));
  line.setAttribute('points', path.map(index => {
    const rect = tiles[index].getBoundingClientRect();
    return [rect.left - bounds.left + rect.width / 2, rect.top - bounds.top + rect.height / 2].join(',');
  }).join(' '));
  // Draw each wall as a bar in the gap between its two tiles.
  wallPath.setAttribute('d', [...puzzle.walls].map(key => {
    const [a, b] = key.split('-').map(Number);
    const ra = tiles[a].getBoundingClientRect();
    const rb = tiles[b].getBoundingClientRect();
    if (b === a + 1) {
      const x = (ra.right + rb.left) / 2 - bounds.left;
      return `M${x},${ra.top - bounds.top}V${ra.bottom - bounds.top}`;
    }
    const y = (ra.bottom + rb.top) / 2 - bounds.top;
    return `M${ra.left - bounds.left},${y}H${ra.right - bounds.left}`;
  }).join(''));
  status.textContent = path.length === tiles.length
    ? 'Puzzle complete!'
    : `${path.length} / ${tiles.length} tiles`;
  backtrackCount.textContent = backtracks;
  renderTime();
  undo.disabled = path.length === 0 || finishedAt !== null;
  reset.disabled = startedAt === null;
}

function newPuzzle() {
  size = Number(sizeSelect.value);
  puzzle = makePuzzle(size);
  const { clues, walls } = puzzle;
  resetAttempt();
  tiles?.forEach(tile => tile.remove());
  board.style.setProperty('--size', size);
  tiles = Array.from({ length: size * size }, (_, index) => {
    const tile = document.createElement('button');
    const clue = clues.get(index);
    const row = Math.floor(index / size) + 1;
    const col = index % size + 1;
    tile.type = 'button';
    tile.dataset.tile = index;
    tile.style.setProperty('--wave-delay', `${(row + col - 2) * 55}ms`);
    tile.tabIndex = clue === 1 ? 0 : -1;
    const blocked = [[index - size, 'above'], [index + size, 'below'], [index - 1, 'left'], [index + 1, 'right']]
      .filter(([next]) => walls.has(edge(index, next)) && neighbors(index, size).includes(next))
      .map(([, side]) => side);
    const wallText = blocked.length ? `, wall ${blocked.join(' and ')}` : '';
    tile.setAttribute('aria-label', `Row ${row}, column ${col}${clue ? ', number ' + clue : ''}${wallText}`);
    if (clue) {
      const label = document.createElement('span');
      label.textContent = clue;
      tile.append(label);
    }
    board.append(tile);
    return tile;
  });
  render();
}

function select(tile) {
  updatePath(advance(path, tile, puzzle, size));
}

board.addEventListener('focusin', event => {
  if (!event.target.matches('[data-tile]')) return;
  tiles.forEach(tile => { tile.tabIndex = tile === event.target ? 0 : -1; });
});
board.addEventListener('keydown', event => {
  if (!event.target.matches('[data-tile]')) return;
  const tile = Number(event.target.dataset.tile);
  const offset = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (offset === undefined) return;
  event.preventDefault();
  if (neighbors(tile, size).includes(tile + offset)) tiles[tile + offset].focus();
});
board.addEventListener('click', event => {
  const tile = event.target.closest('[data-tile]');
  if (tile && event.detail === 0) select(Number(tile.dataset.tile));
});
board.addEventListener('pointerdown', event => {
  const tile = event.target.closest('[data-tile]');
  if (!tile || event.button !== 0 || pointer) return;
  pointer = { id: event.pointerId, tile };
  board.setPointerCapture(event.pointerId);
  select(Number(tile.dataset.tile));
});
board.addEventListener('pointermove', event => {
  if (event.pointerId !== pointer?.id) return;
  const tile = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-tile]');
  if (tile && tile !== pointer.tile) {
    pointer.tile = tile;
    select(Number(tile.dataset.tile));
  }
});
board.addEventListener('lostpointercapture', () => { pointer = undefined; });
undo.addEventListener('click', () => updatePath(path.slice(0, -1)));
reset.addEventListener('click', () => { resetAttempt(); render(); });
document.querySelector('#new').addEventListener('click', newPuzzle);
sizeSelect.addEventListener('change', newPuzzle);
new ResizeObserver(render).observe(board);
newPuzzle();
setInterval(() => {
  if (startedAt !== null && finishedAt === null) renderTime();
}, 250);
