// The vault itself: three chambers, their palettes, and everything that
// lives in them — sun keys, tide gems, wraith patrols and the way out.

import {
  cellIndex, deadEnds, distanceField, farthestCell, generateMaze,
  seededRandom, shortestPath,
} from "./maze.js";

export const CHAMBERS = [
  {
    name: "Chamber I · The Drowned Steps",
    cols: 21, rows: 15, wraiths: 2, gems: 12, parSeconds: 150,
    palette: {
      floorA: "#12303e", floorB: "#0e2836", wall: "#2b6f79", wallTop: "#57b8ad",
      wallShade: "#17424e", glow: "#ffd166", accent: "#7ef0d4", paper: "#f4e7c3",
      panel: "#0b2030", ink: "#eaf6f2",
    },
  },
  {
    name: "Chamber II · The Violet Deep",
    cols: 25, rows: 17, wraiths: 3, gems: 16, parSeconds: 210,
    palette: {
      floorA: "#241a3e", floorB: "#1c1433", wall: "#5b4396", wallTop: "#a78bfa",
      wallShade: "#33235e", glow: "#ffb4d9", accent: "#c4b5fd", paper: "#f3e8ff",
      panel: "#170f2e", ink: "#f1eaff",
    },
  },
  {
    name: "Chamber III · The Ember Heart",
    cols: 29, rows: 19, wraiths: 4, gems: 20, parSeconds: 280,
    palette: {
      floorA: "#331a14", floorB: "#291310", wall: "#8a4a2b", wallTop: "#f0a35e",
      wallShade: "#4d2716", glow: "#ffe08a", accent: "#ffb37e", paper: "#ffedd5",
      panel: "#241009", ink: "#fff3e4",
    },
  },
];

export const KEYS_PER_CHAMBER = 3;
export const START_HEARTS = 3;
export const HINTS_PER_RUN = 3;

// Spread n hiding places far apart: repeatedly take the cell whose
// corridor distance to everything already chosen is largest.
function spreadCells(maze, candidates, count, anchors) {
  const fields = anchors.map((a) => distanceField(maze, a));
  const chosen = [];
  const pool = candidates.slice();
  while (chosen.length < count && pool.length > 0) {
    let bestAt = 0;
    let bestScore = -1;
    pool.forEach((cell, at) => {
      const i = cellIndex(maze, cell.x, cell.y);
      const score = Math.min(...fields.map((f) => f[i]));
      if (score > bestScore) {
        bestScore = score;
        bestAt = at;
      }
    });
    const [cell] = pool.splice(bestAt, 1);
    chosen.push(cell);
    fields.push(distanceField(maze, cell));
  }
  return chosen;
}

// One wraith patrol: a corridor route between two distant cells, walked
// forth and back. The route is honest maze path, never through a wall.
function makeWraith(maze, random, taken) {
  const ends = deadEnds(maze).filter((c) => !taken.has(cellIndex(maze, c.x, c.y)));
  const a = ends[Math.floor(random() * ends.length)] || { x: maze.cols - 1, y: 0 };
  const b = farthestCell(maze, a, taken).cell;
  const route = shortestPath(maze, a, b);
  taken.add(cellIndex(maze, a.x, a.y));
  taken.add(cellIndex(maze, b.x, b.y));
  return {
    route,
    step: Math.floor(random() * Math.max(1, route.length)),
    direction: 1,
    progress: random(),
    speed: 1.55 + random() * 0.5, // cells per second
    hue: random(),
  };
}

export function wraithCell(wraith) {
  return wraith.route[Math.min(wraith.step, wraith.route.length - 1)];
}

// Smooth pixel-space position (in cell units) along the patrol route.
export function wraithPosition(wraith) {
  const here = wraith.route[wraith.step];
  const nextStep = wraith.step + wraith.direction;
  const next = wraith.route[Math.max(0, Math.min(wraith.route.length - 1, nextStep))];
  return {
    x: here.x + (next.x - here.x) * wraith.progress,
    y: here.y + (next.y - here.y) * wraith.progress,
  };
}

export function advanceWraith(wraith, dt) {
  if (wraith.route.length < 2) return;
  wraith.progress += dt * wraith.speed;
  while (wraith.progress >= 1) {
    wraith.progress -= 1;
    wraith.step += wraith.direction;
    if (wraith.step >= wraith.route.length - 1) {
      wraith.step = wraith.route.length - 1;
      wraith.direction = -1;
    } else if (wraith.step <= 0) {
      wraith.step = 0;
      wraith.direction = 1;
    }
  }
}

// Build one chamber: maze, start, way out, keys, gems and wraiths.
export function buildChamber(levelIndex, seed) {
  const spec = CHAMBERS[levelIndex];
  const maze = generateMaze(spec.cols, spec.rows, seed + levelIndex * 7919);
  const random = seededRandom(seed * 31 + levelIndex * 104729 + 17);
  const start = { x: 0, y: spec.rows - 1 };
  const exit = farthestCell(maze, start).cell;

  const hiding = deadEnds(maze).filter(
    (c) => !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y),
  );
  const keys = spreadCells(maze, hiding, KEYS_PER_CHAMBER, [start, exit])
    .map((cell) => ({ ...cell, taken: false }));
  const keyCells = new Set(keys.map((k) => cellIndex(maze, k.x, k.y)));
  const gemSpots = hiding.filter((c) => !keyCells.has(cellIndex(maze, c.x, c.y)));
  // Shuffle gem spots with the seeded stream, then take what we need.
  for (let i = gemSpots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [gemSpots[i], gemSpots[j]] = [gemSpots[j], gemSpots[i]];
  }
  const gems = gemSpots.slice(0, spec.gems).map((cell) => ({ ...cell, taken: false }));

  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, exit.x, exit.y), ...keyCells]);
  const wraiths = [];
  for (let i = 0; i < spec.wraiths; i++) wraiths.push(makeWraith(maze, random, taken));

  return {
    spec, maze, start, exit, keys, gems, wraiths,
    solution: shortestPath(maze, start, exit),
  };
}

// Fresh run state. The map "fills as you go": `visited` is every cell the
// keeper has stood in, and the minimap paints exactly that set.
export function newRun(seed) {
  return {
    seed,
    level: 0,
    chamber: buildChamber(0, seed),
    player: { cell: null, from: null, to: null, progress: 0, facing: 1 },
    visited: new Set(),
    trail: [],
    hearts: START_HEARTS,
    score: 0,
    gemsFound: 0,
    keysFound: 0,
    moves: 0,
    seconds: 0,
    chamberSeconds: 0,
    chamberMoves: 0,
    hintsLeft: HINTS_PER_RUN,
    hintPath: null,
    hintUntil: 0,
    invulnerableUntil: 0,
    message: "",
    messageUntil: 0,
    finished: false,
    won: false,
  };
}

export function enterChamber(run, levelIndex) {
  run.level = levelIndex;
  run.chamber = buildChamber(levelIndex, run.seed);
  const start = run.chamber.start;
  run.player = { cell: { ...start }, from: { ...start }, to: { ...start }, progress: 0, facing: 1 };
  run.visited = new Set([cellIndex(run.chamber.maze, start.x, start.y)]);
  run.trail = [{ ...start }];
  run.keysFound = 0;
  run.chamberSeconds = 0;
  run.chamberMoves = 0;
  run.hintPath = null;
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
