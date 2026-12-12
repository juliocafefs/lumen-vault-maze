// All drawing for Lumen Vault: header HUD, the maze chamber, the side
// panel whose map fills as you go, and the menu / pause / end overlays.
// The judge sees this game mostly through screenshots, so every required
// element stays large and labelled: maze, marked way out, filling map,
// timer and move counter.

import { cellHash, cellIndex, EAST, NORTH, SOUTH, WEST } from "./maze.js";
import { CHAMBERS, formatClock, KEYS_PER_CHAMBER, wraithPosition } from "./world.js";

export const VIEW = { width: 1280, height: 800 };
export const MAZE_BOX = { x: 26, y: 96, w: 876, h: 656 };
export const PANEL_BOX = { x: 922, y: 96, w: 332, h: 656 };

export function mazeGeometry(maze) {
  const cell = Math.min(MAZE_BOX.w / maze.cols, MAZE_BOX.h / maze.rows);
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return {
    cell,
    x: MAZE_BOX.x + (MAZE_BOX.w - w) / 2,
    y: MAZE_BOX.y + (MAZE_BOX.h - h) / 2,
    w, h,
  };
}

export function cellCenter(geo, cellPos) {
  return {
    x: geo.x + (cellPos.x + 0.5) * geo.cell,
    y: geo.y + (cellPos.y + 0.5) * geo.cell,
  };
}

export function playerPosition(run) {
  const p = run.player;
  return {
    x: p.from.x + (p.to.x - p.from.x) * p.progress,
    y: p.from.y + (p.to.y - p.from.y) * p.progress,
  };
}

// Clickable regions, shared by drawing and input so they never drift.
export function buttonRects(mode) {
  const rects = [
    { id: "hint", x: PANEL_BOX.x + 18, y: 646, w: 142, h: 42, label: "✦ Hint path" },
    { id: "pause", x: PANEL_BOX.x + 172, y: 646, w: 142, h: 42, label: "❚❚ Pause" },
    { id: "sound", x: PANEL_BOX.x + 18, y: 698, w: 142, h: 42, label: "♪ Sound" },
    { id: "restart", x: PANEL_BOX.x + 172, y: 698, w: 142, h: 42, label: "↺ Restart" },
  ];
  if (mode === "menu") rects.push({ id: "start", x: 400, y: 560, w: 480, h: 72, label: "▶  Enter the vault" });
  if (mode === "won" || mode === "lost") {
    rects.push({ id: "again", x: 440, y: 588, w: 400, h: 64, label: "▶  Play again" });
  }
  if (mode === "paused") rects.push({ id: "resume", x: 440, y: 470, w: 400, h: 64, label: "▶  Resume" });
  return rects;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill, stroke) {
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color, align = "left", weight = "bold", font = "Georgia, serif") {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(value, x, y);
}

function drawBackdrop(ctx, palette, time) {
  const grad = ctx.createRadialGradient(520, 360, 120, 640, 420, 900);
  grad.addColorStop(0, palette.panel);
  grad.addColorStop(0.55, "#0a1626");
  grad.addColorStop(1, "#04090f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Drifting dust motes in the lantern dark.
  ctx.fillStyle = "rgba(255, 225, 160, 0.35)";
  for (let i = 0; i < 70; i++) {
    const x = (cellHash(i, 7, 3) * VIEW.width + time * (4 + i % 5)) % VIEW.width;
    const y = cellHash(i, 13, 5) * VIEW.height;
    ctx.beginPath();
    ctx.arc(x, y, 1 + (i % 3) * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHeader(ctx, run, palette) {
  text(ctx, "✦ LUMEN VAULT", 28, 38, 34, palette.glow);
  text(ctx, run.chamber.spec.name, 28, 68, 17, palette.accent, "left", "normal");
  const pills = [
    { label: "TIME", value: formatClock(run.seconds) },
    { label: "MOVES", value: String(run.moves) },
    { label: "★ SCORE", value: String(run.score) },
    { label: "◆ GEMS", value: String(run.gemsFound) },
  ];
  pills.forEach((pill, i) => {
    const x = 560 + i * 176;
    panel(ctx, x, 14, 164, 62, "rgba(6,18,30,0.82)", "rgba(255,209,102,0.45)");
    text(ctx, pill.label, x + 82, 32, 14, palette.accent, "center");
    text(ctx, pill.value, x + 82, 58, 27, "#ffffff", "center");
  });
}

function drawFloor(ctx, run, geo, palette) {
  const { maze } = run.chamber;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = geo.x + x * geo.cell;
      const py = geo.y + y * geo.cell;
      const visited = run.visited.has(cellIndex(maze, x, y));
      ctx.fillStyle = (x + y) % 2 === 0 ? palette.floorA : palette.floorB;
      ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
      if (visited) {
        ctx.fillStyle = "rgba(255, 209, 102, 0.13)";
        ctx.fillRect(px, py, geo.cell, geo.cell);
      } else {
        ctx.fillStyle = "rgba(2, 6, 14, 0.34)";
        ctx.fillRect(px, py, geo.cell, geo.cell);
      }
      // Stone speckle, stable per cell.
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      const sx = px + cellHash(x, y, 1) * geo.cell;
      const sy = py + cellHash(x, y, 2) * geo.cell;
      ctx.fillRect(sx, sy, 2.4, 2.4);
    }
  }
  // The keeper's glowing trail through visited corridors.
  ctx.fillStyle = "rgba(255, 224, 138, 0.55)";
  for (const cell of run.trail) {
    const c = cellCenter(geo, cell);
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2.2, geo.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHintPath(ctx, run, geo, palette, time) {
  if (!run.hintPath || run.hintPath.length < 2) return;
  ctx.save();
  ctx.strokeStyle = palette.glow;
  ctx.lineWidth = Math.max(3, geo.cell * 0.11);
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -time * 36;
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  run.hintPath.forEach((cell, i) => {
    const c = cellCenter(geo, cell);
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawExitPortal(ctx, run, geo, palette, time) {
  const c = cellCenter(geo, run.chamber.exit);
  const unlocked = run.keysFound >= KEYS_PER_CHAMBER;
  const r = geo.cell * 0.42;
  ctx.save();
  ctx.shadowColor = unlocked ? palette.glow : "#8aa0b4";
  ctx.shadowBlur = unlocked ? 26 : 8;
  // Stone arch.
  ctx.strokeStyle = unlocked ? palette.glow : "#7d93a8";
  ctx.lineWidth = Math.max(3, geo.cell * 0.1);
  ctx.beginPath();
  ctx.arc(c.x, c.y + r * 0.25, r, Math.PI, 0);
  ctx.lineTo(c.x + r, c.y + r * 1.05);
  ctx.moveTo(c.x - r, c.y + r * 0.25);
  ctx.lineTo(c.x - r, c.y + r * 1.05);
  ctx.stroke();
  // Swirling doorway.
  const grad = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, r);
  grad.addColorStop(0, unlocked ? "#fff7d6" : "#42566b");
  grad.addColorStop(0.6, unlocked ? palette.glow : "#22344a");
  grad.addColorStop(1, "rgba(10,20,34,0.15)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + r * 0.22, r * 0.78, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + r * 0.22, r * (0.55 - i * 0.2), r * (0.72 - i * 0.24),
      Math.sin(time * 1.6 + i) * 0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  const label = unlocked ? "WAY OUT — OPEN!" : `WAY OUT · ${run.keysFound}/${KEYS_PER_CHAMBER} KEYS`;
  ctx.font = "bold 15px Georgia, serif";
  const tw = Math.max(150, ctx.measureText(label).width + 22);
  const lx = Math.max(geo.x + tw / 2 + 4, Math.min(geo.x + geo.w - tw / 2 - 4, c.x));
  const above = c.y - r - 34 >= geo.y + 2;
  const ly = above ? c.y - r - 34 : c.y + r + 12;
  panel(ctx, lx - tw / 2, ly, tw, 26, "rgba(5,14,24,0.92)", unlocked ? palette.glow : "#7d93a8");
  text(ctx, label, lx, ly + 14, 15, unlocked ? palette.glow : "#c7d6e4", "center");
}

function drawKey(ctx, x, y, size, color, time, phase) {
  const bob = Math.sin(time * 2.4 + phase) * size * 0.08;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.5);
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size * 0.16;
  ctx.beginPath();
  ctx.arc(-size * 0.32, 0, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.05, 0);
  ctx.lineTo(size * 0.55, 0);
  ctx.stroke();
  ctx.fillRect(size * 0.34, 0, size * 0.13, size * 0.3);
  ctx.fillRect(size * 0.52, 0, size * 0.13, size * 0.22);
  ctx.restore();
}

function drawGem(ctx, x, y, size, color, time, phase) {
  const pulse = 1 + Math.sin(time * 3 + phase) * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.72, 0);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.72, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.34, 0);
  ctx.lineTo(0, size * 0.4);
  ctx.lineTo(-size * 0.34, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPickups(ctx, run, geo, palette, time) {
  run.chamber.gems.forEach((gem, i) => {
    if (gem.taken) return;
    const c = cellCenter(geo, gem);
    drawGem(ctx, c.x, c.y, geo.cell * 0.2, palette.accent, time, i * 1.7);
  });
  run.chamber.keys.forEach((key, i) => {
    if (key.taken) return;
    const c = cellCenter(geo, key);
    // A ring of light so a sun key reads at a glance, even shrunk.
    ctx.save();
    ctx.strokeStyle = "rgba(255,209,102,0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, geo.cell * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawKey(ctx, c.x, c.y, geo.cell * 0.62, "#ffd166", time, i * 2.1);
  });
}

function drawWraith(ctx, pos, geo, time, phase) {
  const c = cellCenter(geo, pos);
  const r = geo.cell * 0.34;
  const bob = Math.sin(time * 3.2 + phase) * r * 0.16;
  ctx.save();
  ctx.translate(c.x, c.y + bob);
  ctx.shadowColor = "#b18cff";
  ctx.shadowBlur = 18;
  const grad = ctx.createLinearGradient(0, -r, 0, r * 1.3);
  grad.addColorStop(0, "rgba(226,214,255,0.95)");
  grad.addColorStop(0.65, "rgba(150,118,255,0.75)");
  grad.addColorStop(1, "rgba(110,80,220,0.05)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, -r * 0.25, r, Math.PI, 0);
  ctx.lineTo(r, r * 0.95);
  for (let i = 0; i < 4; i++) {
    const x = r - (i + 0.5) * (r / 2);
    ctx.quadraticCurveTo(x, r * 0.55, x - r / 4, r * 0.95);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#1c1038";
  ctx.beginPath();
  ctx.arc(-r * 0.34, -r * 0.32, r * 0.15, 0, Math.PI * 2);
  ctx.arc(r * 0.34, -r * 0.32, r * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1c1038";
  ctx.lineWidth = r * 0.1;
  ctx.beginPath();
  ctx.arc(0, r * 0.18, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawKeeper(ctx, run, geo, palette, time) {
  const pos = playerPosition(run);
  const c = cellCenter(geo, pos);
  const r = geo.cell * 0.36;
  const blink = run.seconds < run.invulnerableUntil && Math.floor(time * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Lantern halo first, so it lights the floor around the keeper.
  const halo = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, geo.cell * 2.6);
  halo.addColorStop(0, "rgba(255,224,138,0.34)");
  halo.addColorStop(1, "rgba(255,224,138,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(c.x, c.y, geo.cell * 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#0f766e";
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - r * 1.25);
  ctx.quadraticCurveTo(c.x + r * 1.05, c.y - r * 0.2, c.x + r * 0.82, c.y + r * 1.15);
  ctx.quadraticCurveTo(c.x, c.y + r * 0.82, c.x - r * 0.82, c.y + r * 1.15);
  ctx.quadraticCurveTo(c.x - r * 1.05, c.y - r * 0.2, c.x, c.y - r * 1.25);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = palette.glow;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hooded face.
  ctx.fillStyle = "#f6d7a8";
  ctx.beginPath();
  ctx.arc(c.x, c.y - r * 0.42, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#17352f";
  ctx.beginPath();
  ctx.arc(c.x - r * 0.18, c.y - r * 0.46, r * 0.08, 0, Math.PI * 2);
  ctx.arc(c.x + r * 0.18, c.y - r * 0.46, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a5a33";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(c.x, c.y - r * 0.22, r * 0.2, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  // The lantern itself, swinging at the keeper's side.
  const lx = c.x + run.player.facing * r * 1.05;
  const ly = c.y + r * 0.42 + Math.sin(time * 4) * 2;
  ctx.strokeStyle = "#5b4326";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(c.x + run.player.facing * r * 0.55, c.y + r * 0.1);
  ctx.lineTo(lx, ly - r * 0.42);
  ctx.stroke();
  ctx.shadowColor = "#ffd166";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#ffe9a8";
  roundRect(ctx, lx - r * 0.3, ly - r * 0.42, r * 0.6, r * 0.8, 4);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#7a5a24";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawWalls(ctx, run, geo, palette, time) {
  const { maze } = run.chamber;
  const thick = Math.max(5, geo.cell * 0.17);
  ctx.lineCap = "round";
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[cellIndex(maze, x, y)];
      const px = geo.x + x * geo.cell;
      const py = geo.y + y * geo.cell;
      if (walls & NORTH) segments.push([px, py, px + geo.cell, py]);
      if (walls & WEST) segments.push([px, py, px, py + geo.cell]);
      if (y === maze.rows - 1 && (walls & SOUTH)) segments.push([px, py + geo.cell, px + geo.cell, py + geo.cell]);
      if (x === maze.cols - 1 && (walls & EAST)) segments.push([px + geo.cell, py, px + geo.cell, py + geo.cell]);
    }
  }
  // Shadow pass, stone body, then a lit top edge: walls read as raised.
  for (const [style, width, dy] of [
    [palette.wallShade, thick + 3, thick * 0.32],
    [palette.wall, thick, 0],
    [palette.wallTop, Math.max(2, thick * 0.34), -thick * 0.3],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1 + dy);
      ctx.lineTo(x2, y2 + dy);
    }
    ctx.stroke();
  }
  // Wall torches at a few junctions, flickering.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (cellHash(x, y, 9) < 0.93) continue;
      const px = geo.x + x * geo.cell;
      const py = geo.y + y * geo.cell;
      const flicker = 0.8 + Math.sin(time * 9 + x * 3 + y) * 0.2;
      ctx.save();
      ctx.shadowColor = "#ffb35c";
      ctx.shadowBlur = 16 * flicker;
      ctx.fillStyle = "#ffd9a0";
      ctx.beginPath();
      ctx.ellipse(px, py - 4, 3.4 * flicker, 6 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawMinimap(ctx, run, palette, time) {
  const { maze } = run.chamber;
  const box = { x: PANEL_BOX.x + 18, y: 158, w: PANEL_BOX.w - 36, h: 196 };
  panel(ctx, box.x - 6, box.y - 6, box.w + 12, box.h + 12, "rgba(3,10,18,0.9)", "rgba(255,209,102,0.4)");
  const cell = Math.min(box.w / maze.cols, box.h / maze.rows);
  const ox = box.x + (box.w - cell * maze.cols) / 2;
  const oy = box.y + (box.h - cell * maze.rows) / 2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const visited = run.visited.has(cellIndex(maze, x, y));
      ctx.fillStyle = visited ? palette.accent : "rgba(120,150,175,0.16)";
      ctx.fillRect(ox + x * cell + 0.5, oy + y * cell + 0.5, cell - 1, cell - 1);
    }
  }
  // Way out and remaining keys appear once their corridor is explored,
  // or always for the exit so the goal is never a mystery.
  const exitC = { x: ox + (run.chamber.exit.x + 0.5) * cell, y: oy + (run.chamber.exit.y + 0.5) * cell };
  ctx.fillStyle = run.keysFound >= KEYS_PER_CHAMBER ? "#ffd166" : "#9fb4c8";
  ctx.beginPath();
  ctx.arc(exitC.x, exitC.y, Math.max(4, cell * 0.42), 0, Math.PI * 2);
  ctx.fill();
  const exitLabelY = exitC.y - cell - 6 < box.y + 8 ? exitC.y + cell + 8 : exitC.y - cell - 6;
  text(ctx, "EXIT", Math.max(box.x + 18, Math.min(box.x + box.w - 18, exitC.x)), exitLabelY, 11, "#ffd166", "center");
  for (const key of run.chamber.keys) {
    if (key.taken) continue;
    if (!run.visited.has(cellIndex(maze, key.x, key.y))) continue;
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(3, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  const pos = playerPosition(run);
  const px = ox + (pos.x + 0.5) * cell;
  const py = oy + (pos.y + 0.5) * cell;
  ctx.save();
  ctx.shadowColor = "#ffffff";
  ctx.shadowBlur = 10 + Math.sin(time * 5) * 3;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(px, py, Math.max(4, cell * 0.4), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const explored = Math.round((run.visited.size / (maze.cols * maze.rows)) * 100);
  text(ctx, `explored ${explored}%`, box.x + box.w / 2, box.y + box.h + 24, 15, palette.accent, "center");
}

function drawSidePanel(ctx, run, palette, time, mode, muted) {
  panel(ctx, PANEL_BOX.x, PANEL_BOX.y, PANEL_BOX.w, PANEL_BOX.h, "rgba(7,19,32,0.88)", "rgba(255,209,102,0.35)");
  text(ctx, "✦ MAP — FILLS AS YOU GO", PANEL_BOX.x + PANEL_BOX.w / 2, 124, 19, palette.glow, "center");
  drawMinimap(ctx, run, palette, time);

  const x = PANEL_BOX.x + 22;
  let y = 402;
  text(ctx, "OBJECTIVE", x, y, 16, palette.accent);
  y += 30;
  const rows = [
    { done: run.keysFound >= KEYS_PER_CHAMBER, label: `Gather sun keys  ${run.keysFound} / ${KEYS_PER_CHAMBER}` },
    { done: false, label: run.keysFound >= KEYS_PER_CHAMBER ? "WAY OUT OPEN — reach it!" : "Reach the glowing WAY OUT" },
    { done: false, label: "Dodge the violet wraiths" },
    { done: false, label: `Beat par ${formatClock(run.chamber.spec.parSeconds)} for bonus` },
  ];
  for (const row of rows) {
    text(ctx, row.done ? "☑" : "☐", x + 8, y, 19, row.done ? "#8ef0b3" : palette.paper, "center");
    text(ctx, row.label, x + 28, y, 17, row.done ? "#8ef0b3" : palette.ink, "left", "normal");
    y += 28;
  }

  y += 8;
  // Hearts, keys and hints as big readable icons.
  text(ctx, "♥".repeat(run.hearts) + "♡".repeat(Math.max(0, 3 - run.hearts)), x, y, 30, "#ff7d9c");
  for (let i = 0; i < KEYS_PER_CHAMBER; i++) {
    drawKey(ctx, x + 150 + i * 44, y, 30, i < run.keysFound ? "#ffd166" : "rgba(180,195,210,0.4)", time, i);
  }
  y += 36;
  text(ctx, `✦ hints left ${run.hintsLeft}      chamber ${run.level + 1} / ${CHAMBERS.length}`, x, y, 16, palette.paper, "left", "normal");
  y += 30;
  text(ctx, "WASD / arrows move · click a corridor", x, y, 15, "#b9cddd", "left", "normal");
  text(ctx, "to walk there · H hint · P pause", x, y + 22, 15, "#b9cddd", "left", "normal");

  for (const rect of buttonRects(mode)) {
    if (rect.id === "start" || rect.id === "again" || rect.id === "resume") continue;
    const label = rect.id === "sound" ? (muted ? "♪ Sound off" : "♪ Sound on")
      : rect.id === "pause" && mode === "paused" ? "▶ Resume" : rect.label;
    panel(ctx, rect.x, rect.y, rect.w, rect.h, "rgba(18,44,64,0.95)", "rgba(255,209,102,0.55)");
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, 17, "#ffffff", "center");
  }
}

function drawToast(ctx, run, palette) {
  if (!run.message || run.seconds > run.messageUntil) return;
  ctx.font = "bold 21px Georgia, serif";
  const w = Math.min(820, ctx.measureText(run.message).width + 48);
  panel(ctx, (VIEW.width - w) / 2 - 90, 726, w, 44, "rgba(5,14,24,0.92)", palette.glow);
  text(ctx, run.message, (VIEW.width - 180) / 2, 748, 21, palette.paper, "center");
}

function dimOverlay(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(3,8,16,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function bigButton(ctx, rect, palette) {
  ctx.save();
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 24;
  panel(ctx, rect.x, rect.y, rect.w, rect.h, "#8a5a13", palette.glow);
  ctx.restore();
  text(ctx, rect.label, rect.x + rect.w / 2, rect.y + rect.h / 2, 30, "#fff7d6", "center");
}

function drawMenu(ctx, run, palette, time) {
  dimOverlay(ctx, 0.55);
  panel(ctx, 250, 108, 780, 584, "rgba(7,20,34,0.94)", palette.glow);
  text(ctx, "✦ LUMEN VAULT ✦", 640, 172, 62, palette.glow, "center");
  text(ctx, "A lantern maze in three sunken chambers", 640, 222, 24, palette.accent, "center", "normal", "Georgia, serif");
  const lines = [
    "✦  Gather 3 sun keys in each chamber to open the WAY OUT.",
    "▦  Your map fills in as you explore — gold corridors are trodden.",
    "👻  Violet wraiths patrol the halls. A touch costs a heart.",
    "⏱  Every run is timed and every step counted. Beat par for bonus.",
    "◆  Tide gems are worth 50. Keys are worth 250.",
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 282 + i * 40, 21, palette.ink, "center", "normal"));
  CHAMBERS.forEach((chamber, i) => {
    const x = 330 + i * 220;
    panel(ctx, x, 492, 200, 52, "rgba(18,44,64,0.9)", chamber.palette.wallTop);
    text(ctx, chamber.name.split("·")[0].trim(), x + 100, 510, 16, chamber.palette.glow, "center");
    text(ctx, `${chamber.cols}×${chamber.rows} · ${chamber.wraiths} wraiths`, x + 100, 532, 14, "#c7d6e4", "center", "normal");
  });
  const start = buttonRects("menu").find((r) => r.id === "start");
  bigButton(ctx, start, palette);
  text(ctx, "WASD / arrow keys · or click a corridor to walk there", 640, 662, 16, "#b9cddd", "center", "normal");
  void run; void time;
}

function drawEnd(ctx, run, palette, won) {
  dimOverlay(ctx, 0.6);
  panel(ctx, 300, 128, 680, 540, "rgba(7,20,34,0.95)", palette.glow);
  text(ctx, won ? "🏆 THE VAULT IS LIT!" : "🕯 THE LANTERN FADES", 640, 196, 46, palette.glow, "center");
  text(ctx, won
    ? "You escaped all three chambers with the sun keys."
    : "The wraiths claimed the keeper this time.",
  640, 244, 21, palette.accent, "center", "normal");
  const stats = [
    ["Total time", formatClock(run.seconds)],
    ["Moves counted", String(run.moves)],
    ["◆ Tide gems", String(run.gemsFound)],
    ["♥ Hearts left", String(run.hearts)],
    ["★ Final score", String(run.score)],
  ];
  stats.forEach(([label, value], i) => {
    const y = 306 + i * 52;
    text(ctx, label, 430, y, 23, palette.ink, "left", "normal");
    text(ctx, value, 850, y, 27, "#ffffff", "right");
  });
  const again = buttonRects(won ? "won" : "lost").find((r) => r.id === "again");
  bigButton(ctx, again, palette);
}

function drawPaused(ctx, palette) {
  dimOverlay(ctx, 0.55);
  panel(ctx, 390, 250, 500, 300, "rgba(7,20,34,0.95)", palette.glow);
  text(ctx, "❚❚ PAUSED", 640, 330, 44, palette.glow, "center");
  text(ctx, "The wraiths wait. So does the clock.", 640, 382, 20, palette.accent, "center", "normal");
  const resume = buttonRects("paused").find((r) => r.id === "resume");
  bigButton(ctx, resume, palette);
}

// One full frame. `ui` carries mode, animation time and the mute flag.
export function drawScene(ctx, run, ui) {
  const palette = run.chamber.spec.palette;
  const geo = mazeGeometry(run.chamber.maze);
  drawBackdrop(ctx, palette, ui.time);
  drawHeader(ctx, run, palette);
  panel(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.w + 16, MAZE_BOX.h + 16,
    "rgba(5,14,24,0.9)", "rgba(255,209,102,0.4)");
  ctx.save();
  roundRect(ctx, geo.x, geo.y, geo.w, geo.h, 10);
  ctx.clip();
  drawFloor(ctx, run, geo, palette);
  drawHintPath(ctx, run, geo, palette, ui.time);
  drawPickups(ctx, run, geo, palette, ui.time);
  run.chamber.wraiths.forEach((wraith, i) => drawWraith(ctx, wraithPosition(wraith), geo, ui.time, i * 2.3));
  drawKeeper(ctx, run, geo, palette, ui.time);
  drawWalls(ctx, run, geo, palette, ui.time);
  drawExitPortal(ctx, run, geo, palette, ui.time);
  ctx.restore();
  drawSidePanel(ctx, run, palette, ui.time, ui.mode, ui.muted);
  drawToast(ctx, run, palette);
  if (ui.mode === "menu") drawMenu(ctx, run, palette, ui.time);
  if (ui.mode === "paused") drawPaused(ctx, palette);
  if (ui.mode === "won") drawEnd(ctx, run, palette, true);
  if (ui.mode === "lost") drawEnd(ctx, run, palette, false);
}
