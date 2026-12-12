// Maze generation and pathfinding for Lumen Vault.
// A maze is a grid of cells; each cell stores its four walls as a bitmask
// (1 north, 2 east, 4 south, 8 west). Generation is a seeded recursive
// backtracker with a few extra walls knocked through so the vault has
// loops to escape a wraith by, not only dead ends.

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: NORTH, opposite: SOUTH, name: "north" },
  { dx: 1, dy: 0, wall: EAST, opposite: WEST, name: "east" },
  { dx: 0, dy: 1, wall: SOUTH, opposite: NORTH, name: "south" },
  { dx: -1, dy: 0, wall: WEST, opposite: EAST, name: "west" },
];

// Small deterministic PRNG so a seed always builds the same chamber.
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function insideMaze(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

// Open neighbours of a cell: the cells reachable without crossing a wall.
export function openNeighbours(maze, x, y) {
  const walls = maze.walls[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!(walls & dir.wall) && insideMaze(maze, nx, ny)) {
      out.push({ x: nx, y: ny, dir });
    }
  }
  return out;
}

export function canStep(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (!insideMaze(maze, nx, ny)) return false;
  return (maze.walls[cellIndex(maze, x, y)] & dir.wall) === 0;
}

// Breadth-first distances from one cell to every reachable cell.
export function distanceField(maze, start) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[cellIndex(maze, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (dist[i] === -1) {
        dist[i] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest open path between two cells, as a list of cells (start first).
export function shortestPath(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [{ ...from }];
  const prev = new Map();
  const seen = new Set([cellIndex(maze, from.x, from.y)]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (seen.has(i)) continue;
      seen.add(i);
      prev.set(i, cell);
      if (next.x === to.x && next.y === to.y) {
        const path = [{ x: to.x, y: to.y }];
        let cursor = cell;
        while (cursor) {
          path.unshift({ x: cursor.x, y: cursor.y });
          cursor = prev.get(cellIndex(maze, cursor.x, cursor.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return [];
}

// The reachable cell farthest (by corridor distance) from a start cell.
export function farthestCell(maze, start, banned = new Set()) {
  const dist = distanceField(maze, start);
  let best = start;
  let bestDist = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const i = cellIndex(maze, x, y);
      if (dist[i] > bestDist && !banned.has(i)) {
        bestDist = dist[i];
        best = { x, y };
      }
    }
  }
  return { cell: best, distance: bestDist };
}

// Cells with three walls: the natural hiding places for gems and keys.
export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[cellIndex(maze, x, y)];
      const count = [NORTH, EAST, SOUTH, WEST].filter((w) => walls & w).length;
      if (count === 3) out.push({ x, y });
    }
  }
  return out;
}

export function generateMaze(cols, rows, seed, loopChance = 0.09) {
  const random = seededRandom(seed);
  const walls = new Array(cols * rows).fill(NORTH | EAST | SOUTH | WEST);
  const maze = { cols, rows, walls, seed };
  const visited = new Array(cols * rows).fill(false);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[cellIndex(maze, 0, rows - 1)] = true;

  // Carve a perfect maze with an explicit stack (no recursion limit).
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return insideMaze(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    walls[cellIndex(maze, cell.x, cell.y)] &= ~dir.wall;
    walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
    visited[cellIndex(maze, nx, ny)] = true;
    stack.push({ x: nx, y: ny });
  }

  // Knock through a few interior walls: loops make chases fair and give
  // the timed run more than one honest route to the way out.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const dir of [DIRS[1], DIRS[2]]) { // east and south neighbours
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (!insideMaze(maze, nx, ny)) continue;
        const i = cellIndex(maze, x, y);
        if ((walls[i] & dir.wall) && random() < loopChance) {
          walls[i] &= ~dir.wall;
          walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
        }
      }
    }
  }
  return maze;
}

// A stable 0..1 hash per cell, for stone speckle and torch placement.
export function cellHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
