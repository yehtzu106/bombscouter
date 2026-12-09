/**
 * BOMBSCOUTER — Core Game Engine & CSP Solvability Verifier
 * Nhom 1: Vu Nhat Minh · Yeh Tzu | GVHD: Phan Tran Minh Khue
 *
 * Pure JS module (works both in Android WebView/Browser and Node.js unit tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BombScouterEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CELL_EMPTY = 0;
  const CELL_SAFE = 1;
  const CELL_EXPLODED = 2;

  const MODE_NORMAL = 'normal';
  const MODE_COUNTDOWN = 'countdown';

  const STATUS_PLAYING = 'PLAYING';
  const STATUS_GOOD_ENDING = 'GOOD_ENDING';
  const STATUS_BAD_ENDING = 'BAD_ENDING';

  const STAGES = [
    {
      id: 1,
      name: 'STAGE 1',
      subtitle: 'TRẠM GÁC TIỀN TIÊU',
      size: 3,
      bombs: 2,
      countdownSec: 90,
      maxShapeSize: 3,
    },
    {
      id: 2,
      name: 'STAGE 2',
      subtitle: 'VÀNH ĐAI MÌN ĐÊM',
      size: 6,
      bombs: 6,
      countdownSec: 105,
      maxShapeSize: 4,
    },
    {
      id: 3,
      name: 'STAGE 3',
      subtitle: 'THÀNH TRÌ ĐỊCH',
      size: 9,
      bombs: 15,
      countdownSec: 120,
      maxShapeSize: 5,
    },
  ];

  // Polyomino library: each cell is [dr, dc] normalized to (0, 0) top-left bounding box.
  const SHAPES = [
    { id: 'DOT_1', cells: [[0, 0]], weightByStage: [34, 18, 12] },
    { id: 'H_2', cells: [[0, 0], [0, 1]], weightByStage: [26, 20, 14] },
    { id: 'V_2', cells: [[0, 0], [1, 0]], weightByStage: [26, 20, 14] },
    { id: 'L3_BR', cells: [[0, 0], [1, 0], [1, 1]], weightByStage: [8, 12, 10] },
    { id: 'L3_BL', cells: [[0, 1], [1, 0], [1, 1]], weightByStage: [8, 12, 10] },
    { id: 'L3_TR', cells: [[0, 0], [0, 1], [1, 0]], weightByStage: [8, 12, 10] },
    { id: 'L3_TL', cells: [[0, 0], [0, 1], [1, 1]], weightByStage: [8, 12, 10] },
    { id: 'H_3', cells: [[0, 0], [0, 1], [0, 2]], weightByStage: [5, 11, 12] },
    { id: 'V_3', cells: [[0, 0], [1, 0], [2, 0]], weightByStage: [5, 11, 12] },
    { id: 'SQ_2x2', cells: [[0, 0], [0, 1], [1, 0], [1, 1]], weightByStage: [0, 10, 12] },
    { id: 'T4_U', cells: [[0, 1], [1, 0], [1, 1], [1, 2]], weightByStage: [0, 6, 9] },
    { id: 'T4_D', cells: [[0, 0], [0, 1], [0, 2], [1, 1]], weightByStage: [0, 6, 9] },
    { id: 'L4_A', cells: [[0, 0], [1, 0], [2, 0], [2, 1]], weightByStage: [0, 5, 8] },
    { id: 'J4_A', cells: [[0, 1], [1, 1], [2, 0], [2, 1]], weightByStage: [0, 5, 8] },
    { id: 'S4_H', cells: [[0, 1], [0, 2], [1, 0], [1, 1]], weightByStage: [0, 4, 7] },
    { id: 'Z4_H', cells: [[0, 0], [0, 1], [1, 1], [1, 2]], weightByStage: [0, 4, 7] },
    { id: 'H_4', cells: [[0, 0], [0, 1], [0, 2], [0, 3]], weightByStage: [0, 3, 7] },
    { id: 'V_4', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], weightByStage: [0, 3, 7] },
    { id: 'PLUS_5', cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], weightByStage: [0, 0, 4] },
  ];

  function getShapeBounds(cells) {
    let maxR = 0;
    let maxC = 0;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i][0] > maxR) maxR = cells[i][0];
      if (cells[i][1] > maxC) maxC = cells[i][1];
    }
    return { rows: maxR + 1, cols: maxC + 1 };
  }

  function cloneShape(shape, uid) {
    const bounds = getShapeBounds(shape.cells);
    return {
      uid: uid,
      id: shape.id,
      cells: shape.cells.map(function (pair) {
        return [pair[0], pair[1]];
      }),
      rows: bounds.rows,
      cols: bounds.cols,
    };
  }

  function cellKey(r, c, size) {
    return r * size + c;
  }

  function getNeighbors(r, c, size) {
    const list = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          list.push([nr, nc]);
        }
      }
    }
    return list;
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  /**
   * Lightweight Minesweeper CSP Solvability Evaluator (< 10ms budget, NFR-04).
   * Starting from the revealed first-placement cells, runs single-cell and
   * coupled-subset constraint propagation to measure deterministic solvability
   * without random 50/50 guessing.
   */
  function evaluateBoardCSP(size, bombSet, initialSafeKeys) {
    const totalCells = size * size;
    const totalBombs = bombSet.size;
    const knownSafe = new Set(initialSafeKeys);
    const knownBombs = new Set();

    // Precompute neighbor indices & true clue counts
    const neighborIdx = new Array(totalCells);
    const trueClue = new Int8Array(totalCells);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const idx = r * size + c;
        const nbs = getNeighbors(r, c, size);
        const arr = [];
        let bCount = 0;
        for (let i = 0; i < nbs.length; i++) {
          const nIdx = nbs[i][0] * size + nbs[i][1];
          arr.push(nIdx);
          if (bombSet.has(nIdx)) bCount++;
        }
        neighborIdx[idx] = arr;
        trueClue[idx] = bCount;
      }
    }

    let progress = true;
    let iterations = 0;
    const maxIterations = totalCells * 2;

    while (progress && iterations < maxIterations) {
      progress = false;
      iterations++;

      const constraints = [];

      // 1) Single-cell constraint propagation
      knownSafe.forEach(function (idx) {
        const nbs = neighborIdx[idx];
        let remBombs = trueClue[idx];
        const unknowns = [];
        for (let i = 0; i < nbs.length; i++) {
          const nIdx = nbs[i];
          if (knownBombs.has(nIdx)) {
            remBombs--;
          } else if (!knownSafe.has(nIdx)) {
            unknowns.push(nIdx);
          }
        }
        if (unknowns.length === 0) return;

        if (remBombs === 0) {
          for (let i = 0; i < unknowns.length; i++) {
            if (!knownSafe.has(unknowns[i])) {
              knownSafe.add(unknowns[i]);
              progress = true;
            }
          }
        } else if (remBombs === unknowns.length) {
          for (let i = 0; i < unknowns.length; i++) {
            if (!knownBombs.has(unknowns[i])) {
              knownBombs.add(unknowns[i]);
              progress = true;
            }
          }
        } else {
          constraints.push({ vars: unknowns, bombs: remBombs });
        }
      });

      if (progress) continue;

      // 2) Coupled subset CSP deduction: if vars(A) is subset of vars(B)
      for (let i = 0; i < constraints.length && !progress; i++) {
        const a = constraints[i];
        for (let j = 0; j < constraints.length && !progress; j++) {
          if (i === j) continue;
          const b = constraints[j];
          if (a.vars.length >= b.vars.length) continue;

          // Check if a.vars subset of b.vars
          let isSubset = true;
          for (let k = 0; k < a.vars.length; k++) {
            if (b.vars.indexOf(a.vars[k]) === -1) {
              isSubset = false;
              break;
            }
          }
          if (!isSubset) continue;

          const diffVars = [];
          for (let k = 0; k < b.vars.length; k++) {
            if (a.vars.indexOf(b.vars[k]) === -1) {
              diffVars.push(b.vars[k]);
            }
          }
          const diffBombs = b.bombs - a.bombs;

          if (diffBombs === 0) {
            for (let k = 0; k < diffVars.length; k++) {
              if (!knownSafe.has(diffVars[k])) {
                knownSafe.add(diffVars[k]);
                progress = true;
              }
            }
          } else if (diffBombs === diffVars.length) {
            for (let k = 0; k < diffVars.length; k++) {
              if (!knownBombs.has(diffVars[k])) {
                knownBombs.add(diffVars[k]);
                progress = true;
              }
            }
          }
        }
      }

      if (progress) continue;

      // 3) Global remaining bomb count rule
      const remainingBombs = totalBombs - knownBombs.size;
      const allUnknown = [];
      for (let idx = 0; idx < totalCells; idx++) {
        if (!knownSafe.has(idx) && !knownBombs.has(idx)) {
          allUnknown.push(idx);
        }
      }
      if (allUnknown.length > 0) {
        if (remainingBombs === 0) {
          for (let i = 0; i < allUnknown.length; i++) {
            knownSafe.add(allUnknown[i]);
          }
          progress = true;
        } else if (remainingBombs === allUnknown.length) {
          for (let i = 0; i < allUnknown.length; i++) {
            knownBombs.add(allUnknown[i]);
          }
          progress = true;
        }
      }
    }

    const totalSafe = totalCells - totalBombs;
    const safeDeductionRatio = totalSafe > 0 ? knownSafe.size / totalSafe : 1;
    const totalDeductionRatio = (knownSafe.size + knownBombs.size) / totalCells;
    const deducedBeyondStart = knownSafe.size > initialSafeKeys.size || knownBombs.size > 0;

    return {
      safeDeductionRatio: safeDeductionRatio,
      totalDeductionRatio: totalDeductionRatio,
      deducedBeyondStart: deducedBeyondStart,
      fullySolvable: knownSafe.size === totalSafe,
    };
  }

  /**
   * Generate a bomb layout avoiding initialSafeKeys and verified by CSP within < 10ms.
   */
  function generateBombLayoutWithCSP(size, bombCount, initialSafeKeys, rng) {
    const rand = rng || Math.random;
    const start = nowMs();
    const budgetMs = 9.5; // Strict < 10ms budget (NFR-04)
    const maxAttempts = 48;

    const totalCells = size * size;
    const candidates = [];
    for (let idx = 0; idx < totalCells; idx++) {
      if (!initialSafeKeys.has(idx)) {
        candidates.push(idx);
      }
    }

    // Clamp bombCount just in case an oversized opening block left fewer cells
    const actualBombCount = Math.min(bombCount, candidates.length);

    // Prefer opening clue stability: also compute ring-1 neighbor set of opening cells
    const openingRing = new Set();
    initialSafeKeys.forEach(function (idx) {
      const r = Math.floor(idx / size);
      const c = idx % size;
      const nbs = getNeighbors(r, c, size);
      for (let i = 0; i < nbs.length; i++) {
        const nIdx = nbs[i][0] * size + nbs[i][1];
        if (!initialSafeKeys.has(nIdx)) openingRing.add(nIdx);
      }
    });

    const outerCandidates = candidates.filter(function (idx) {
      return !openingRing.has(idx);
    });

    let bestBombSet = null;
    let bestScore = -1;
    let bestResult = null;
    let attempts = 0;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      attempts++;
      const bombSet = new Set();

      // Half the attempts prefer keeping at least one opening cell clear (0-clue anchor)
      // when board size allows, dramatically boosting logical CSP solvability!
      const useClearAnchor = attempt % 2 === 0 && outerCandidates.length >= actualBombCount;
      const pool = (useClearAnchor ? outerCandidates : candidates).slice();

      // Partial Fisher-Yates shuffle
      for (let i = 0; i < actualBombCount; i++) {
        const j = i + Math.floor(rand() * (pool.length - i));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
        bombSet.add(pool[i]);
      }

      const csp = evaluateBoardCSP(size, bombSet, initialSafeKeys);
      const score =
        csp.safeDeductionRatio * 0.7 +
        csp.totalDeductionRatio * 0.25 +
        (csp.deducedBeyondStart ? 0.05 : 0);

      if (score > bestScore) {
        bestScore = score;
        bestBombSet = bombSet;
        bestResult = csp;
      }

      if (csp.fullySolvable || score >= 0.88) {
        break;
      }
      if (nowMs() - start >= budgetMs) {
        break;
      }
    }

    const elapsedMs = Math.max(0.1, Math.round((nowMs() - start) * 10) / 10);

    return {
      bombSet: bestBombSet || new Set(),
      cspReport: {
        verified: Boolean(bestResult && (bestResult.fullySolvable || bestScore >= 0.6)),
        fullySolvable: Boolean(bestResult && bestResult.fullySolvable),
        score: Math.round((bestScore > 0 ? bestScore : 0) * 100),
        attempts: attempts,
        elapsedMs: elapsedMs,
      },
    };
  }

  function BombScouterGame(options) {
    const opts = options || {};
    this.rng = opts.rng || Math.random;
    this.nextUid = 1;
    this.nextBlockId = 1;
    this.startNewGame(opts.stageId || 1, opts.mode || MODE_NORMAL);
  }

  BombScouterGame.prototype.startNewGame = function (stageId, mode) {
    const stage = STAGES.find(function (s) {
      return s.id === stageId;
    }) || STAGES[0];

    this.stageId = stage.id;
    this.stage = stage;
    this.size = stage.size;
    this.totalBombs = stage.bombs;
    this.mode = mode === MODE_COUNTDOWN ? MODE_COUNTDOWN : MODE_NORMAL;

    this.status = STATUS_PLAYING;
    this.endReason = null;
    this.bombsGenerated = false;
    this.moveCount = 0;
    this.score = 0;
    this.combo = 0;
    this.explodedBombs = 0;
    this.safeCellsPlaced = 0;
    this.occupiedCells = 0;
    this.trayResets = 0;
    this.elapsedSeconds = 0;
    this.remainingSeconds = this.mode === MODE_COUNTDOWN ? stage.countdownSec : 0;
    this.cspReport = { verified: false, fullySolvable: false, score: 0, attempts: 0, elapsedMs: 0 };

    this.grid = [];
    for (let r = 0; r < this.size; r++) {
      const row = [];
      for (let c = 0; c < this.size; c++) {
        row.push({
          state: CELL_EMPTY,
          hasBomb: false,
          neighborBombs: 0,
          flagged: false,
          blockId: 0,
        });
      }
      this.grid.push(row);
    }

    this.tray = [null, null, null];
    this.refillTray();
  };

  BombScouterGame.prototype.getTotalSafeCells = function () {
    return this.size * this.size - this.totalBombs;
  };

  /**
   * README Health Formula:
   * Mang (%) = (Tong so bom - So bom da no) / Tong so bom * 100
   */
  BombScouterGame.prototype.getHealthPercent = function () {
    if (this.totalBombs <= 0) return 100;
    const remaining = Math.max(0, this.totalBombs - this.explodedBombs);
    return Math.round((remaining / this.totalBombs) * 100);
  };

  BombScouterGame.prototype.getExplodedPercent = function () {
    if (this.totalBombs <= 0) return 0;
    return Math.round((this.explodedBombs / this.totalBombs) * 100);
  };

  BombScouterGame.prototype.isWithinGoodEndingThreshold = function () {
    // Exact integer check for explodedRatio <= 20% (exploded / total <= 1/5)
    return this.explodedBombs * 5 <= this.totalBombs;
  };

  BombScouterGame.prototype.canPlaceBlockAt = function (block, baseR, baseC, safeOnly) {
    if (!block || !block.cells) return false;
    for (let i = 0; i < block.cells.length; i++) {
      const r = baseR + block.cells[i][0];
      const c = baseC + block.cells[i][1];
      if (r < 0 || r >= this.size || c < 0 || c >= this.size) return false;
      const cell = this.grid[r][c];
      if (cell.state !== CELL_EMPTY) return false;
      if (safeOnly && this.bombsGenerated && cell.hasBomb) return false;
    }
    return true;
  };

  BombScouterGame.prototype.canBlockFitAnywhere = function (block, safeOnly) {
    if (!block) return false;
    const maxR = this.size - block.rows;
    const maxC = this.size - block.cols;
    for (let r = 0; r <= maxR; r++) {
      for (let c = 0; c <= maxC; c++) {
        if (this.canPlaceBlockAt(block, r, c, safeOnly)) {
          return true;
        }
      }
    }
    return false;
  };

  BombScouterGame.prototype.getStageWeightedShapes = function () {
    const stageIdx = Math.max(0, Math.min(2, this.stageId - 1));
    const list = [];
    for (let i = 0; i < SHAPES.length; i++) {
      const w = SHAPES[i].weightByStage[stageIdx];
      if (w > 0) {
        list.push({ shape: SHAPES[i], weight: w });
      }
    }
    return list;
  };

  BombScouterGame.prototype.pickRandomShape = function (requireSafeFit, requireAnyFit) {
    const weighted = this.getStageWeightedShapes();
    let eligible = weighted;

    if (requireSafeFit) {
      const safeFiltered = weighted.filter((item) => {
        const probe = cloneShape(item.shape, 0);
        return this.canBlockFitAnywhere(probe, true);
      });
      if (safeFiltered.length > 0) {
        eligible = safeFiltered;
      }
    }

    if (requireAnyFit && eligible === weighted) {
      const anyFiltered = weighted.filter((item) => {
        const probe = cloneShape(item.shape, 0);
        return this.canBlockFitAnywhere(probe, false);
      });
      if (anyFiltered.length > 0) {
        eligible = anyFiltered;
      }
    }

    let totalWeight = 0;
    for (let i = 0; i < eligible.length; i++) {
      totalWeight += eligible[i].weight;
    }
    let roll = this.rng() * totalWeight;
    for (let i = 0; i < eligible.length; i++) {
      roll -= eligible[i].weight;
      if (roll <= 0) {
        return cloneShape(eligible[i].shape, this.nextUid++);
      }
    }
    return cloneShape(eligible[eligible.length - 1].shape, this.nextUid++);
  };

  BombScouterGame.prototype.refillTray = function () {
    // Ensure at least 1 slot fits safely when safe cells remain, so logic players
    // are never forced onto a bomb purely by RNG.
    const remainingSafe = this.getTotalSafeCells() - this.safeCellsPlaced;
    const mustEnsureSafe = this.bombsGenerated && remainingSafe > 0;

    for (let i = 0; i < 3; i++) {
      this.tray[i] = this.pickRandomShape(false, false);
    }

    if (mustEnsureSafe) {
      const hasSafeFit = this.tray.some((b) => this.canBlockFitAnywhere(b, true));
      if (!hasSafeFit) {
        const slot = Math.floor(this.rng() * 3);
        this.tray[slot] = this.pickRandomShape(true, true);
      }
    } else {
      const hasAnyFit = this.tray.some((b) => this.canBlockFitAnywhere(b, false));
      if (!hasAnyFit) {
        const slot = Math.floor(this.rng() * 3);
        this.tray[slot] = this.pickRandomShape(false, true);
      }
    }
  };

  /**
   * FR-09 Deadlock Auto-Reset:
   * Only when NO remaining block in the tray can fit into the remaining board
   * (or safe pockets when safe cells remain), reset the remaining tray slots
   * until a valid fitting block is provided. No manual reset button exists.
   */
  BombScouterGame.prototype.checkAndResolveDeadlock = function () {
    if (this.status !== STATUS_PLAYING) return false;
    const activeIndices = [];
    for (let i = 0; i < 3; i++) {
      if (this.tray[i] !== null) activeIndices.push(i);
    }
    if (activeIndices.length === 0) return false;

    const remainingSafe = this.getTotalSafeCells() - this.safeCellsPlaced;
    const requireSafe = this.bombsGenerated && remainingSafe > 0;

    const anyFitsBoard = activeIndices.some((idx) =>
      this.canBlockFitAnywhere(this.tray[idx], false)
    );
    const anyFitsSafe = requireSafe
      ? activeIndices.some((idx) => this.canBlockFitAnywhere(this.tray[idx], true))
      : anyFitsBoard;

    if (anyFitsBoard && anyFitsSafe) {
      return false;
    }

    // Auto-reset all remaining slots in the tray until at least one fits cleanly
    this.trayResets++;
    for (let k = 0; k < activeIndices.length; k++) {
      const idx = activeIndices[k];
      this.tray[idx] = this.pickRandomShape(requireSafe && k === 0, true);
    }
    return true;
  };

  BombScouterGame.prototype.countAdjacentBombs = function (r, c) {
    const nbs = getNeighbors(r, c, this.size);
    let count = 0;
    for (let i = 0; i < nbs.length; i++) {
      if (this.grid[nbs[i][0]][nbs[i][1]].hasBomb) {
        count++;
      }
    }
    return count;
  };

  BombScouterGame.prototype.toggleFlag = function (r, c) {
    if (this.status !== STATUS_PLAYING) return false;
    if (r < 0 || r >= this.size || c < 0 || c >= this.size) return false;
    const cell = this.grid[r][c];
    if (cell.state !== CELL_EMPTY) return false;
    cell.flagged = !cell.flagged;
    return true;
  };

  /**
   * Place tray block at (baseR, baseC).
   * Returns a detailed event object for animations, SFX, haptics, and UI updates.
   */
  BombScouterGame.prototype.placeBlock = function (trayIndex, baseR, baseC) {
    if (this.status !== STATUS_PLAYING) {
      return { ok: false, reason: 'GAME_ENDED' };
    }
    if (trayIndex < 0 || trayIndex > 2 || !this.tray[trayIndex]) {
      return { ok: false, reason: 'EMPTY_SLOT' };
    }

    const block = this.tray[trayIndex];
    if (!this.canPlaceBlockAt(block, baseR, baseC, false)) {
      return { ok: false, reason: 'INVALID_POSITION' };
    }

    const placedCoords = block.cells.map(function (pair) {
      return [baseR + pair[0], baseC + pair[1]];
    });

    // FR-08 + NFR-04: First block is ALWAYS bomb-free; generate CSP-verified bombs now
    if (!this.bombsGenerated) {
      const safeKeys = new Set();
      for (let i = 0; i < placedCoords.length; i++) {
        safeKeys.add(cellKey(placedCoords[i][0], placedCoords[i][1], this.size));
      }
      const generated = generateBombLayoutWithCSP(
        this.size,
        this.totalBombs,
        safeKeys,
        this.rng
      );
      this.totalBombs = generated.bombSet.size;
      this.cspReport = generated.cspReport;
      generated.bombSet.forEach((idx) => {
        const br = Math.floor(idx / this.size);
        const bc = idx % this.size;
        this.grid[br][bc].hasBomb = true;
      });
      this.bombsGenerated = true;
    }

    const blockId = this.nextBlockId++;
    const explodedCoords = [];
    const safeCoords = [];

    for (let i = 0; i < placedCoords.length; i++) {
      const r = placedCoords[i][0];
      const c = placedCoords[i][1];
      const cell = this.grid[r][c];
      cell.flagged = false;
      cell.blockId = blockId;
      this.occupiedCells++;

      if (cell.hasBomb) {
        // FR-03: Bomb detonates immediately, marks cell as EXPLODED ("Da no")
        cell.state = CELL_EXPLODED;
        cell.neighborBombs = 0;
        this.explodedBombs++;
        explodedCoords.push([r, c]);
      } else {
        // FR-02: Display 8-neighbor bomb count in every safe cell of the block
        cell.state = CELL_SAFE;
        cell.neighborBombs = this.countAdjacentBombs(r, c);
        this.safeCellsPlaced++;
        safeCoords.push([r, c, cell.neighborBombs]);
      }
    }

    this.moveCount++;
    this.tray[trayIndex] = null;

    // Scoring: +20 per safe cell, +10 per consecutive safe combo (resets on bomb hit)
    const basePoints = safeCoords.length * 20;
    let comboCount = 0;
    let comboPoints = 0;
    if (explodedCoords.length === 0) {
      this.combo++;
      if (this.combo >= 2) {
        comboCount = this.combo - 1;
        comboPoints = comboCount * 10;
      }
    } else {
      this.combo = 0;
    }
    const pointsGained = basePoints + comboPoints;
    this.score += pointsGained;

    // Evaluate end conditions (FR-10, FR-11, US-03, README)
    this.evaluateEndState();

    let trayRefilled = false;
    let trayAutoReset = false;

    if (this.status === STATUS_PLAYING) {
      const allEmpty = this.tray[0] === null && this.tray[1] === null && this.tray[2] === null;
      if (allEmpty) {
        this.refillTray();
        trayRefilled = true;
      } else {
        trayAutoReset = this.checkAndResolveDeadlock();
      }
    }

    return {
      ok: true,
      blockId: blockId,
      placedCoords: placedCoords,
      safeCoords: safeCoords,
      explodedCoords: explodedCoords,
      trayRefilled: trayRefilled,
      trayAutoReset: trayAutoReset,
      status: this.status,
      endReason: this.endReason,
      healthPercent: this.getHealthPercent(),
      explodedPercent: this.getExplodedPercent(),
      score: this.score,
      pointsGained: pointsGained,
      basePoints: basePoints,
      comboPoints: comboPoints,
      comboCount: comboCount,
      combo: this.combo,
    };
  };

  BombScouterGame.prototype.evaluateEndState = function () {
    if (this.status !== STATUS_PLAYING) return;

    // 1. Health reached 0% (all bombs exploded)
    if (this.totalBombs > 0 && this.explodedBombs >= this.totalBombs) {
      this.status = STATUS_BAD_ENDING;
      this.endReason = 'ZERO_HP';
      return;
    }

    // 2. Countdown timer expired
    if (this.mode === MODE_COUNTDOWN && this.remainingSeconds <= 0) {
      this.status = STATUS_BAD_ENDING;
      this.endReason = 'TIMEOUT';
      return;
    }

    // 3. All safe cells covered OR entire board filled
    const totalCells = this.size * this.size;
    const totalSafe = this.getTotalSafeCells();
    if (this.safeCellsPlaced >= totalSafe || this.occupiedCells >= totalCells) {
      if (this.isWithinGoodEndingThreshold()) {
        this.status = STATUS_GOOD_ENDING;
        this.endReason = 'VICTORY';
      } else {
        this.status = STATUS_BAD_ENDING;
        this.endReason = 'HEAVY_CASUALTIES';
      }
    }
  };

  BombScouterGame.prototype.tick = function (deltaSec) {
    if (this.status !== STATUS_PLAYING) return false;
    if (deltaSec <= 0) return false;

    this.elapsedSeconds += deltaSec;
    if (this.mode === MODE_COUNTDOWN) {
      this.remainingSeconds = Math.max(0, this.remainingSeconds - deltaSec);
      if (this.remainingSeconds <= 0) {
        this.evaluateEndState();
        return true; // status changed to BAD_ENDING
      }
    }
    return false;
  };

  BombScouterGame.prototype.serialize = function () {
    return JSON.stringify({
      v: 1,
      stageId: this.stageId,
      mode: this.mode,
      status: this.status,
      endReason: this.endReason,
      bombsGenerated: this.bombsGenerated,
      totalBombs: this.totalBombs,
      moveCount: this.moveCount,
      score: this.score,
      combo: this.combo,
      explodedBombs: this.explodedBombs,
      safeCellsPlaced: this.safeCellsPlaced,
      occupiedCells: this.occupiedCells,
      trayResets: this.trayResets,
      elapsedSeconds: this.elapsedSeconds,
      remainingSeconds: this.remainingSeconds,
      cspReport: this.cspReport,
      nextUid: this.nextUid,
      nextBlockId: this.nextBlockId,
      grid: this.grid,
      tray: this.tray,
    });
  };

  BombScouterGame.deserialize = function (jsonStr, rng) {
    const data = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!data || data.v !== 1 || !Array.isArray(data.grid)) {
      throw new Error('Invalid saved game payload');
    }
    const game = new BombScouterGame({
      stageId: data.stageId,
      mode: data.mode,
      rng: rng,
    });
    game.status = data.status;
    game.endReason = data.endReason || null;
    game.bombsGenerated = Boolean(data.bombsGenerated);
    game.totalBombs = data.totalBombs;
    game.moveCount = data.moveCount || 0;
    game.score = data.score || 0;
    game.combo = data.combo || 0;
    game.explodedBombs = data.explodedBombs || 0;
    game.safeCellsPlaced = data.safeCellsPlaced || 0;
    game.occupiedCells = data.occupiedCells || 0;
    game.trayResets = data.trayResets || 0;
    game.elapsedSeconds = data.elapsedSeconds || 0;
    game.remainingSeconds = data.remainingSeconds || 0;
    game.cspReport = data.cspReport || game.cspReport;
    game.nextUid = data.nextUid || 100;
    game.nextBlockId = data.nextBlockId || 100;
    game.grid = data.grid;
    game.tray = data.tray;
    return game;
  };

  return {
    CELL_EMPTY: CELL_EMPTY,
    CELL_SAFE: CELL_SAFE,
    CELL_EXPLODED: CELL_EXPLODED,
    MODE_NORMAL: MODE_NORMAL,
    MODE_COUNTDOWN: MODE_COUNTDOWN,
    STATUS_PLAYING: STATUS_PLAYING,
    STATUS_GOOD_ENDING: STATUS_GOOD_ENDING,
    STATUS_BAD_ENDING: STATUS_BAD_ENDING,
    STAGES: STAGES,
    SHAPES: SHAPES,
    evaluateBoardCSP: evaluateBoardCSP,
    generateBombLayoutWithCSP: generateBombLayoutWithCSP,
    BombScouterGame: BombScouterGame,
  };
});
