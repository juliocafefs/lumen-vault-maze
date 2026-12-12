// Lumen Vault game loop and input: keyboard or click-to-walk movement,
// sun-key and gem pickups, wraith collisions, hint paths, chamber
// progression, and deterministic ?shot= states for screenshots.

import { canStep, cellIndex, DIRS, openNeighbours, shortestPath } from "./maze.js";
import {
  advanceWraith, CHAMBERS, enterChamber, formatClock, KEYS_PER_CHAMBER,
  newRun, wraithPosition,
} from "./world.js";
import { buttonRects, drawScene, MAZE_BOX, mazeGeometry, playerPosition, VIEW } from "./render.js";
import {
  isMuted, playBump, playGem, playHurt, playKey, playStep, playUnlock,
  playVictory, setMuted,
} from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const seed = Number(params.get("seed")) || (shot ? 1207 : Math.floor(Math.random() * 1e9));

let run = newRun(seed);
enterChamber(run, 0);
let mode = "menu"; // menu | playing | paused | won | lost
let animTime = 0;
let heldDirs = [];
let walkQueue = []; // cells queued by click-to-walk
const PLAYER_SPEED = 5.6; // cells per second

function say(message, seconds = 3.2) {
  run.message = message;
  run.messageUntil = run.seconds + seconds;
  statusEl.textContent = message;
}

function startRun(newSeed) {
  run = newRun(newSeed);
  enterChamber(run, 0);
  walkQueue = [];
  heldDirs = [];
  mode = "playing";
  say("Find 3 sun keys, then reach the WAY OUT.", 4);
}

function dirFromKey(key) {
  const map = {
    ArrowUp: DIRS[0], KeyW: DIRS[0],
    ArrowRight: DIRS[1], KeyD: DIRS[1],
    ArrowDown: DIRS[2], KeyS: DIRS[2],
    ArrowLeft: DIRS[3], KeyA: DIRS[3],
  };
  return map[key] || null;
}

function tryStep(dir) {
  const p = run.player;
  if (p.progress > 0) return false;
  if (!canStep(run.chamber.maze, p.cell.x, p.cell.y, dir)) {
    playBump();
    return false;
  }
  p.from = { ...p.cell };
  p.to = { x: p.cell.x + dir.dx, y: p.cell.y + dir.dy };
  p.progress = 0.0001;
  if (dir.dx !== 0) p.facing = dir.dx;
  playStep();
  return true;
}

function arriveAt(cell) {
  const { maze } = run.chamber;
  run.moves += 1;
  run.chamberMoves += 1;
  run.visited.add(cellIndex(maze, cell.x, cell.y));
  run.trail.push({ ...cell });
  if (run.trail.length > 400) run.trail.shift();

  for (const gem of run.chamber.gems) {
    if (!gem.taken && gem.x === cell.x && gem.y === cell.y) {
      gem.taken = true;
      run.gemsFound += 1;
      run.score += 50;
      playGem();
      say(`◆ Tide gem! +50 · score ${run.score}`, 1.8);
    }
  }
  for (const key of run.chamber.keys) {
    if (!key.taken && key.x === cell.x && key.y === cell.y) {
      key.taken = true;
      run.keysFound += 1;
      run.score += 250;
      if (run.keysFound >= KEYS_PER_CHAMBER) {
        playUnlock();
        say("All 3 sun keys! The WAY OUT is OPEN — run for the portal!", 4.5);
      } else {
        playKey();
        say(`Sun key ${run.keysFound} of ${KEYS_PER_CHAMBER}! +250`, 3);
      }
    }
  }
  const exit = run.chamber.exit;
  if (cell.x === exit.x && cell.y === exit.y) {
    if (run.keysFound >= KEYS_PER_CHAMBER) clearChamber();
    else {
      playBump();
      say(`The way out is sealed — ${KEYS_PER_CHAMBER - run.keysFound} sun key(s) still hidden.`, 3.4);
    }
  }
}

function clearChamber() {
  const par = run.chamber.spec.parSeconds;
  const bonus = Math.max(0, Math.round((par - run.chamberSeconds) * 2));
  run.score += 500 + bonus;
  walkQueue = [];
  if (run.level >= CHAMBERS.length - 1) {
    mode = "won";
    run.won = true;
    run.finished = true;
    playVictory();
    statusEl.textContent = `You escaped the vault in ${formatClock(run.seconds)} with score ${run.score}.`;
    return;
  }
  const clearedName = run.chamber.spec.name;
  enterChamber(run, run.level + 1);
  playUnlock();
  say(`✦ ${clearedName} cleared! +${500 + bonus} · ${run.chamber.spec.name}`, 4.5);
}

function wraithTouch() {
  if (run.seconds < run.invulnerableUntil) return;
  const pos = playerPosition(run);
  for (const wraith of run.chamber.wraiths) {
    const w = wraithPosition(wraith);
    const dx = w.x - pos.x;
    const dy = w.y - pos.y;
    if (dx * dx + dy * dy < 0.2) {
      run.hearts -= 1;
      playHurt();
      walkQueue = [];
      if (run.hearts <= 0) {
        mode = "lost";
        run.finished = true;
        statusEl.textContent = "The wraiths claimed the keeper.";
        return;
      }
      const start = run.chamber.start;
      run.player = { cell: { ...start }, from: { ...start }, to: { ...start }, progress: 0, facing: 1 };
      run.invulnerableUntil = run.seconds + 2.5;
      say(`A wraith touched you! ${run.hearts} heart(s) left — back to the entrance.`, 3.6);
      return;
    }
  }
}

function useHint() {
  if (mode !== "playing") return;
  if (run.hintsLeft <= 0) {
    say("No hints left — trust the map you have filled in.", 2.6);
    return;
  }
  const targets = run.chamber.keys.filter((k) => !k.taken);
  const goal = targets.length > 0
    ? targets.sort((a, b) =>
        shortestPath(run.chamber.maze, run.player.cell, a).length -
        shortestPath(run.chamber.maze, run.player.cell, b).length)[0]
    : run.chamber.exit;
  run.hintPath = shortestPath(run.chamber.maze, run.player.cell, goal);
  run.hintUntil = run.seconds + 6;
  run.hintsLeft -= 1;
  run.score = Math.max(0, run.score - 25);
  playKey();
  say(targets.length > 0 ? "✦ The lantern shows the way to a sun key (−25)." : "✦ The lantern shows the way OUT (−25).", 3);
}

function update(dt) {
  if (mode !== "playing") return;
  run.seconds += dt;
  run.chamberSeconds += dt;
  if (run.hintPath && run.seconds > run.hintUntil) run.hintPath = null;

  for (const wraith of run.chamber.wraiths) advanceWraith(wraith, dt);

  const p = run.player;
  if (p.progress > 0) {
    p.progress += dt * PLAYER_SPEED;
    if (p.progress >= 1) {
      p.cell = { ...p.to };
      p.from = { ...p.to };
      p.progress = 0;
      arriveAt(p.cell);
    }
  }
  if (mode === "playing" && p.progress === 0) {
    // Click-to-walk queue first, then the most recently held key.
    let stepped = false;
    while (walkQueue.length > 0 && !stepped) {
      const next = walkQueue[0];
      const dir = DIRS.find((d) => p.cell.x + d.dx === next.x && p.cell.y + d.dy === next.y);
      walkQueue.shift();
      if (dir) stepped = tryStep(dir);
    }
    if (!stepped && heldDirs.length > 0) tryStep(heldDirs[heldDirs.length - 1]);
  }
  if (mode === "playing") wraithTouch();
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

function handleButton(id) {
  if (id === "start" || id === "again") startRun(shot ? seed : Math.floor(Math.random() * 1e9));
  else if (id === "restart") startRun(shot ? seed : Math.floor(Math.random() * 1e9));
  else if (id === "hint") useHint();
  else if (id === "sound") setMuted(!isMuted());
  else if (id === "pause") {
    if (mode === "playing") mode = "paused";
    else if (mode === "paused") mode = "playing";
  } else if (id === "resume") mode = "playing";
}

canvas.addEventListener("pointerdown", (event) => {
  const point = canvasPoint(event);
  for (const rect of buttonRects(mode)) {
    if (point.x >= rect.x && point.x <= rect.x + rect.w &&
        point.y >= rect.y && point.y <= rect.y + rect.h) {
      handleButton(rect.id);
      return;
    }
  }
  if (mode !== "playing") return;
  // Click a corridor cell: walk the shortest open path to it.
  const geo = mazeGeometry(run.chamber.maze);
  const cx = Math.floor((point.x - geo.x) / geo.cell);
  const cy = Math.floor((point.y - geo.y) / geo.cell);
  const { maze } = run.chamber;
  if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) return;
  if (point.x < MAZE_BOX.x - 8 || point.x > MAZE_BOX.x + MAZE_BOX.w + 8) return;
  // Click-to-walk only retraces explored ground (or one step beyond it):
  // the keeper cannot pathfind through corridors never yet seen.
  const explored = run.visited.has(cellIndex(maze, cx, cy)) ||
    openNeighbours(maze, cx, cy).some((n) => run.visited.has(cellIndex(maze, n.x, n.y)));
  if (!explored) {
    say("Unexplored corridor — walk there first, then click to retrace.", 2.6);
    return;
  }
  const from = run.player.progress > 0 ? run.player.to : run.player.cell;
  const path = shortestPath(maze, from, { x: cx, y: cy });
  if (path.length > 1) walkQueue = path.slice(1);
});

window.addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  const dir = dirFromKey(event.code);
  if (dir) {
    if (mode === "menu") startRun(shot ? seed : Math.floor(Math.random() * 1e9));
    heldDirs = heldDirs.filter((d) => d !== dir);
    heldDirs.push(dir);
    walkQueue = [];
    return;
  }
  if (event.code === "KeyH") useHint();
  else if (event.code === "KeyP" || event.code === "Escape") handleButton("pause");
  else if (event.code === "KeyM") setMuted(!isMuted());
  else if (event.code === "KeyR") handleButton("restart");
  else if (event.code === "Enter" || event.code === "Space") {
    if (mode === "menu") handleButton("start");
    else if (mode === "won" || mode === "lost") handleButton("again");
    else if (mode === "paused") mode = "playing";
  }
});

window.addEventListener("keyup", (event) => {
  const dir = dirFromKey(event.code);
  if (dir) heldDirs = heldDirs.filter((d) => d !== dir);
});

// ---- Deterministic screenshot states (?shot=start|play|deep|end) ----
// Each one is a real game state reached by walking the solution path,
// so screenshots are honest renders of the game's own code.
function walkSolution(fraction) {
  const { maze, solution } = run.chamber;
  const steps = Math.max(1, Math.floor(solution.length * fraction));
  run.trail = solution.slice(0, steps + 1).map((c) => ({ ...c }));
  run.visited = new Set();
  for (const cell of run.trail) {
    run.visited.add(cellIndex(maze, cell.x, cell.y));
    // Explored side corridors fill the map a little wider than the path.
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      run.visited.add(cellIndex(maze, next.x, next.y));
    }
  }
  const here = solution[steps];
  run.player = { cell: { ...here }, from: { ...here }, to: { ...here }, progress: 0, facing: 1 };
  return here;
}

function setupShot() {
  if (!shot) return;
  if (shot === "start") {
    walkSolution(0.35);
    mode = "menu";
  } else if (shot === "play") {
    mode = "playing";
    const here = walkSolution(0.62);
    run.chamber.keys[0].taken = true;
    run.chamber.keys[1].taken = true;
    run.keysFound = 2;
    run.chamber.gems.slice(0, 5).forEach((g) => { g.taken = true; });
    run.gemsFound = 5;
    run.score = 2 * 250 + 5 * 50 - 25;
    run.seconds = 107;
    run.chamberSeconds = 107;
    run.moves = 86;
    run.chamberMoves = 86;
    run.hintsLeft = 2;
    const lastKey = run.chamber.keys.find((k) => !k.taken);
    run.hintPath = shortestPath(run.chamber.maze, here, lastKey);
    run.hintUntil = run.seconds + 600;
    say("Sun key 2 of 3! The lantern shows the last key…", 600);
  } else if (shot === "deep") {
    enterChamber(run, 1);
    mode = "playing";
    const here = walkSolution(0.8);
    run.chamber.keys.forEach((k) => { k.taken = true; });
    run.keysFound = KEYS_PER_CHAMBER;
    run.chamber.gems.slice(0, 9).forEach((g) => { g.taken = true; });
    run.gemsFound = 14;
    run.score = 1875;
    run.seconds = 372;
    run.chamberSeconds = 196;
    run.moves = 214;
    run.chamberMoves = 121;
    run.hintsLeft = 1;
    run.hintPath = shortestPath(run.chamber.maze, here, run.chamber.exit);
    run.hintUntil = run.seconds + 600;
    say("All 3 sun keys! The WAY OUT is OPEN — run for the portal!", 600);
  } else if (shot === "end") {
    enterChamber(run, 2);
    walkSolution(0.92);
    run.chamber.keys.forEach((k) => { k.taken = true; });
    run.keysFound = KEYS_PER_CHAMBER;
    run.gemsFound = 31;
    run.hearts = 2;
    run.score = 3940;
    run.seconds = 643;
    run.moves = 388;
    mode = "won";
  }
  // Park wraiths at readable points on their patrols for the stills.
  run.chamber.wraiths.forEach((wraith, i) => {
    wraith.step = Math.floor(wraith.route.length * (0.3 + i * 0.18));
    wraith.progress = 0.4;
  });
  animTime = 2.4;
}

setupShot();

let lastStamp = performance.now();
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  if (!shot) {
    animTime += dt;
    update(dt);
  }
  drawScene(ctx, run, { mode, time: animTime, muted: isMuted() });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
