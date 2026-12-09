const assert = require('assert');
const Engine = require('../app/src/main/assets/www/engine.js');

const {
  BombScouterGame,
  STAGES,
  CELL_EMPTY,
  CELL_SAFE,
  CELL_EXPLODED,
  MODE_NORMAL,
  MODE_COUNTDOWN,
  STATUS_PLAYING,
  STATUS_GOOD_ENDING,
  STATUS_BAD_ENDING,
} = Engine;

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log('  [PASS] ' + name);
    passed++;
  } catch (err) {
    console.error('  [FAIL] ' + name + ': ' + err.message);
    failed++;
  }
}

function makeDeterministicRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

console.log('=== BOMBSCOUTER Engine & CSP Verification Suite ===');

test('Stages match README specs (3x3, 6x6, 9x9 & 90-120s countdown)', () => {
  assert.strictEqual(STAGES.length, 3);
  assert.strictEqual(STAGES[0].size, 3);
  assert.strictEqual(STAGES[1].size, 6);
  assert.strictEqual(STAGES[2].size, 9);
  assert.ok(STAGES[0].bombs < STAGES[1].bombs && STAGES[1].bombs < STAGES[2].bombs);
  for (const s of STAGES) {
    assert.ok(s.countdownSec >= 90 && s.countdownSec <= 120);
  }
});

test('FR-08: First placed block NEVER detonates a bomb across 90 runs (all stages)', () => {
  for (let stageId = 1; stageId <= 3; stageId++) {
    for (let trial = 0; trial < 30; trial++) {
      const g = new BombScouterGame({ stageId, rng: makeDeterministicRng(stageId * 1000 + trial) });
      const block = g.tray[0];
      assert.ok(block, 'Slot 0 must have a block');
      const res = g.placeBlock(0, 0, 0);
      assert.strictEqual(res.ok, true);
      assert.strictEqual(res.explodedCoords.length, 0, 'First move must never explode');
      assert.strictEqual(g.explodedBombs, 0);
      assert.strictEqual(g.getHealthPercent(), 100);
      assert.strictEqual(g.bombsGenerated, true);
    }
  }
});

test('NFR-04: CSP board generator runs fast (< 15ms) with >= 80% verified pass rate', () => {
  let verifiedCount = 0;
  const totalRuns = 60;
  let maxElapsed = 0;

  for (let i = 0; i < totalRuns; i++) {
    const stageId = (i % 3) + 1;
    const g = new BombScouterGame({ stageId, rng: makeDeterministicRng(500 + i) });
    const res = g.placeBlock(0, 0, 0);
    assert.strictEqual(res.ok, true);
    if (g.cspReport.verified) verifiedCount++;
    if (g.cspReport.elapsedMs > maxElapsed) maxElapsed = g.cspReport.elapsedMs;
  }

  const rate = (verifiedCount / totalRuns) * 100;
  console.log(`    -> CSP verified rate: ${rate.toFixed(1)}% (${verifiedCount}/${totalRuns}), max elapsed: ${maxElapsed}ms`);
  assert.ok(rate >= 80, `Expected >= 80% CSP verified boards, got ${rate.toFixed(1)}%`);
  assert.ok(maxElapsed < 15, `Expected fast CSP generation, got ${maxElapsed}ms`);
});

test('FR-02: Per-cell 8-neighbor bomb counting is exact', () => {
  const g = new BombScouterGame({ stageId: 1 });
  // Manually configure 3x3 board with 2 bombs at (0,1) and (1,1)
  g.bombsGenerated = true;
  g.totalBombs = 2;
  g.grid[0][1].hasBomb = true;
  g.grid[1][1].hasBomb = true;
  g.tray[0] = { uid: 99, id: 'V_2', cells: [[0, 0], [1, 0]], rows: 2, cols: 1 };

  const res = g.placeBlock(0, 0, 0);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(g.grid[0][0].state, CELL_SAFE);
  assert.strictEqual(g.grid[0][0].neighborBombs, 2); // (0,1) & (1,1)
  assert.strictEqual(g.grid[1][0].state, CELL_SAFE);
  assert.strictEqual(g.grid[1][0].neighborBombs, 2); // (0,1) & (1,1)
});

test('FR-03 + US-02: Bomb explosion updates state, reduces HP %, continues play until 0%', () => {
  const g = new BombScouterGame({ stageId: 2 });
  g.bombsGenerated = true;
  g.totalBombs = 5;
  g.grid[0][0].hasBomb = true;
  g.grid[0][1].hasBomb = true;
  g.grid[0][2].hasBomb = true;
  g.grid[0][3].hasBomb = true;
  g.grid[0][4].hasBomb = true;

  // Hit 1 bomb -> 80% HP, game continues
  g.tray[0] = { uid: 1, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 };
  let res = g.placeBlock(0, 0, 0);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.explodedCoords.length, 1);
  assert.strictEqual(g.grid[0][0].state, CELL_EXPLODED);
  assert.strictEqual(g.getHealthPercent(), 80);
  assert.strictEqual(g.status, STATUS_PLAYING);

  // Hit remaining 4 bombs -> 0% HP -> immediate BAD_ENDING (ZERO_HP)
  g.tray[1] = { uid: 2, id: 'H_4', cells: [[0, 0], [0, 1], [0, 2], [0, 3]], rows: 1, cols: 4 };
  res = g.placeBlock(1, 0, 1);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(g.getHealthPercent(), 0);
  assert.strictEqual(g.status, STATUS_BAD_ENDING);
  assert.strictEqual(g.endReason, 'ZERO_HP');
});

test('FR-06 + FR-07: Invalid overlap/OOB rejected; tray refills only when all 3 placed', () => {
  const g = new BombScouterGame({ stageId: 2 });
  g.tray = [
    { uid: 1, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 },
    { uid: 2, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 },
    { uid: 3, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 },
  ];

  // Out of bounds
  assert.strictEqual(g.placeBlock(0, 5, 6).ok, false);

  // Place slot 0 at (0,0)
  const r1 = g.placeBlock(0, 0, 0);
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(r1.trayRefilled, false);
  assert.strictEqual(g.tray[0], null);

  // Overlapping (0,0) must fail
  assert.strictEqual(g.placeBlock(1, 0, 0).ok, false);

  // Place slot 1 at (0,1) -> still no refill
  const r2 = g.placeBlock(1, 0, 1);
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(r2.trayRefilled, false);

  // Place slot 2 at (0,2) -> triggers refill of all 3 slots!
  const r3 = g.placeBlock(2, 0, 2);
  assert.strictEqual(r3.ok, true);
  assert.strictEqual(r3.trayRefilled, true);
  assert.ok(g.tray[0] && g.tray[1] && g.tray[2]);
});

test('FR-09: Deadlock auto-reset replaces unplaceable tray blocks automatically', () => {
  const g = new BombScouterGame({ stageId: 1 });
  g.bombsGenerated = true;
  g.totalBombs = 2;
  // Leave only (2,2) as safe empty, bombs at (2,0) & (2,1), rest occupied
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (r < 2) {
        g.grid[r][c].state = CELL_SAFE;
        g.safeCellsPlaced++;
        g.occupiedCells++;
      }
    }
  }
  g.grid[2][0].hasBomb = true;
  g.grid[2][1].hasBomb = true;
  // Also leave (1,2) open initially so we place into (1,2) and trigger check for (2,2)
  g.grid[1][2].state = CELL_EMPTY;
  g.safeCellsPlaced--;
  g.occupiedCells--;

  g.tray = [
    { uid: 1, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 },
    { uid: 2, id: 'H_3', cells: [[0, 0], [0, 1], [0, 2]], rows: 1, cols: 3 },
    { uid: 3, id: 'V_3', cells: [[0, 0], [1, 0], [2, 0]], rows: 3, cols: 1 },
  ];

  const res = g.placeBlock(0, 1, 2);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.trayAutoReset, true, 'FR-09 must auto-reset unplaceable tray');
  assert.strictEqual(g.trayResets, 1);
  // At least one remaining tray slot must fit in the single safe cell (2,2)
  const canFitSafe = g.tray.some((b) => b && g.canBlockFitAnywhere(b, true));
  assert.strictEqual(canFitSafe, true);
});

test('FR-11: Good Ending (<= 20% bombs exploded) vs Bad Ending (> 20% bombs exploded)', () => {
  // Case A: Stage 2 (6 bombs), 1 exploded (16.7% <= 20%) + all safe covered -> GOOD_ENDING
  const gGood = new BombScouterGame({ stageId: 2 });
  gGood.bombsGenerated = true;
  gGood.totalBombs = 6;
  for (let i = 0; i < 6; i++) gGood.grid[0][i].hasBomb = true;
  // Mark 1 bomb exploded and 29 of 30 safe cells already placed
  gGood.grid[0][0].state = CELL_EXPLODED;
  gGood.explodedBombs = 1;
  gGood.occupiedCells = 1;
  for (let r = 1; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      if (r === 5 && c === 5) continue;
      gGood.grid[r][c].state = CELL_SAFE;
      gGood.safeCellsPlaced++;
      gGood.occupiedCells++;
    }
  }
  gGood.tray[0] = { uid: 10, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 };
  const resGood = gGood.placeBlock(0, 5, 5);
  assert.strictEqual(resGood.status, STATUS_GOOD_ENDING);
  assert.strictEqual(resGood.endReason, 'VICTORY');

  // Case B: Stage 2 (6 bombs), 2 exploded (33.3% > 20%) + all safe covered -> BAD_ENDING (HEAVY_CASUALTIES)
  const gBad = new BombScouterGame({ stageId: 2 });
  gBad.bombsGenerated = true;
  gBad.totalBombs = 6;
  for (let i = 0; i < 6; i++) gBad.grid[0][i].hasBomb = true;
  gBad.grid[0][0].state = CELL_EXPLODED;
  gBad.grid[0][1].state = CELL_EXPLODED;
  gBad.explodedBombs = 2;
  gBad.occupiedCells = 2;
  for (let r = 1; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      if (r === 5 && c === 5) continue;
      gBad.grid[r][c].state = CELL_SAFE;
      gBad.safeCellsPlaced++;
      gBad.occupiedCells++;
    }
  }
  gBad.tray[0] = { uid: 11, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 };
  const resBad = gBad.placeBlock(0, 5, 5);
  assert.strictEqual(resBad.status, STATUS_BAD_ENDING);
  assert.strictEqual(resBad.endReason, 'HEAVY_CASUALTIES');
});

test('FR-12: Countdown mode ends in BAD_ENDING (TIMEOUT) when timer reaches 0', () => {
  const g = new BombScouterGame({ stageId: 1, mode: MODE_COUNTDOWN });
  assert.strictEqual(g.remainingSeconds, 90);
  const endedEarly = g.tick(89.5);
  assert.strictEqual(endedEarly, false);
  assert.strictEqual(g.status, STATUS_PLAYING);

  const endedNow = g.tick(1.0);
  assert.strictEqual(endedNow, true);
  assert.strictEqual(g.status, STATUS_BAD_ENDING);
  assert.strictEqual(g.endReason, 'TIMEOUT');
});

test('NFR-01: Auto-save serialize & deserialize restores exact state in < 100ms', () => {
  const g = new BombScouterGame({ stageId: 3, mode: MODE_COUNTDOWN, rng: makeDeterministicRng(42) });
  g.placeBlock(0, 2, 2);
  g.toggleFlag(0, 0);
  g.tick(12.5);

  const t0 = Date.now();
  const payload = g.serialize();
  const restored = BombScouterGame.deserialize(payload);
  const elapsed = Date.now() - t0;

  assert.ok(elapsed < 100, `Restore took ${elapsed}ms`);
  assert.strictEqual(restored.stageId, 3);
  assert.strictEqual(restored.mode, MODE_COUNTDOWN);
  assert.strictEqual(restored.moveCount, 1);
  assert.strictEqual(restored.grid[0][0].flagged, true);
  assert.strictEqual(restored.remainingSeconds, g.remainingSeconds);
  assert.strictEqual(restored.safeCellsPlaced, g.safeCellsPlaced);
  assert.strictEqual(restored.score, g.score);
  assert.strictEqual(restored.combo, g.combo);
});

test('Scoring: +20 per safe cell, +10 per combo streak, resets combo on bomb & resets score on restart', () => {
  const g = new BombScouterGame({ stageId: 2 });
  g.bombsGenerated = true;
  g.totalBombs = 3;
  g.grid[5][5].hasBomb = true;
  g.grid[5][4].hasBomb = true;
  g.grid[5][3].hasBomb = true;

  // Move 1: 2 safe cells -> +40, combo = 1 (comboCount = 0)
  g.tray[0] = { uid: 1, id: 'H_2', cells: [[0, 0], [0, 1]], rows: 1, cols: 2 };
  const r1 = g.placeBlock(0, 0, 0);
  assert.strictEqual(r1.basePoints, 40);
  assert.strictEqual(r1.comboPoints, 0);
  assert.strictEqual(g.score, 40);

  // Move 2: 1 safe cell -> +20 + 10 (combo 1) = +30 -> total 70
  g.tray[1] = { uid: 2, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 };
  const r2 = g.placeBlock(1, 0, 2);
  assert.strictEqual(r2.basePoints, 20);
  assert.strictEqual(r2.comboPoints, 10);
  assert.strictEqual(g.score, 70);

  // Move 3: 2 safe cells -> +40 + 20 (combo 2) = +60 -> total 130
  g.tray[2] = { uid: 3, id: 'H_2', cells: [[0, 0], [0, 1]], rows: 1, cols: 2 };
  const r3 = g.placeBlock(2, 1, 0);
  assert.strictEqual(r3.basePoints, 40);
  assert.strictEqual(r3.comboPoints, 20);
  assert.strictEqual(g.score, 130);

  // Move 4: hits bomb -> combo resets to 0, no combo bonus
  g.tray[0] = { uid: 4, id: 'DOT_1', cells: [[0, 0]], rows: 1, cols: 1 };
  const r4 = g.placeBlock(0, 5, 5);
  assert.strictEqual(r4.explodedCoords.length, 1);
  assert.strictEqual(g.combo, 0);
  assert.strictEqual(r4.comboPoints, 0);
  assert.strictEqual(g.score, 130);

  // Restart/reset stage -> score & combo reset to 0
  g.startNewGame(2, MODE_NORMAL);
  assert.strictEqual(g.score, 0);
  assert.strictEqual(g.combo, 0);
});

console.log(`\nResult: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
