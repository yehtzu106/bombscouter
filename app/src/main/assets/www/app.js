/**
 * BOMBSCOUTER — Main UI Controller (Steel-Blue Main Menu + GameBoy Ingame/Events)
 * 60 FPS Canvas Loop, +35dp Touch Offset Drag-and-Drop, Offline Auto-Save (< 100ms).
 */
(function (root) {
  'use strict';

  const Engine = root.BombScouterEngine;
  const AudioFX = root.BombScouterAudio;
  const Art = root.BombScouterArt;
  const PAL = Art.PAL;

  const SAVE_GAME_KEY = 'bombscouter_active_session_v1';
  const SAVE_META_KEY = 'bombscouter_meta_v2';

  const Storage = {
    save: function (key, value) {
      try {
        if (root.AndroidBridge && typeof root.AndroidBridge.saveState === 'function') {
          root.AndroidBridge.saveState(key, value);
        }
      } catch (e) {}
      try {
        root.localStorage.setItem(key, value);
      } catch (e) {}
    },
    load: function (key) {
      try {
        if (root.AndroidBridge && typeof root.AndroidBridge.loadState === 'function') {
          const nativeVal = root.AndroidBridge.loadState(key);
          if (nativeVal) return nativeVal;
        }
      } catch (e) {}
      try {
        return root.localStorage.getItem(key);
      } catch (e) {
        return null;
      }
    },
    remove: function (key) {
      try {
        if (root.AndroidBridge && typeof root.AndroidBridge.removeState === 'function') {
          root.AndroidBridge.removeState(key);
        }
      } catch (e) {}
      try {
        root.localStorage.removeItem(key);
      } catch (e) {}
    },
  };

  const dom = {
    screenMenu: document.getElementById('screenMenu'),
    screenGame: document.getElementById('screenGame'),

    // Main Menu (ONLY Start, Continue, Options)
    btnStart: document.getElementById('btnStart'),
    btnContinue: document.getElementById('btnContinue'),
    btnOptionsMenu: document.getElementById('btnOptionsMenu'),

    // Mode & Stage Select Modal
    modalModeSelect: document.getElementById('modalModeSelect'),
    btnCloseModeX: document.getElementById('btnCloseModeX'),
    modalStageSelector: document.getElementById('modalStageSelector'),
    btnChooseNormal: document.getElementById('btnChooseNormal'),
    btnChooseCountdown: document.getElementById('btnChooseCountdown'),
    countdownChoiceDesc: document.getElementById('countdownChoiceDesc'),

    // Ingame GameBoy HUD
    iconCrown: document.getElementById('iconCrown'),
    iconBombHud: document.getElementById('iconBombHud'),
    hudHeartCanvas: document.getElementById('hudHeartCanvas'),
    hudScoreVal: document.getElementById('hudScoreVal'),
    hudStageLabel: document.getElementById('hudStageLabel'),
    hudModeBadge: document.getElementById('hudModeBadge'),
    hudTimerText: document.getElementById('hudTimerText'),
    hudHpVal: document.getElementById('hudHpVal'),
    hudBombsBox: document.getElementById('hudBombsBox'),
    hudSafeLabel: document.getElementById('hudSafeLabel'),
    countdownBarWrap: document.getElementById('countdownBarWrap'),
    countdownBarFill: document.getElementById('countdownBarFill'),
    tickerBar: document.getElementById('tickerBar'),

    // Board & Events Overlay
    boardStage: document.getElementById('boardStage'),
    boardFrame: document.getElementById('boardFrame'),
    boardCanvas: document.getElementById('boardCanvas'),
    eventBoardOverlay: document.getElementById('eventBoardOverlay'),
    bannerDefeat: document.getElementById('bannerDefeat'),
    bannerVictory: document.getElementById('bannerVictory'),
    defeatViSub: document.getElementById('defeatViSub'),
    victoryViSub: document.getElementById('victoryViSub'),
    iconSkullL: document.getElementById('iconSkullL'),
    iconSkullR: document.getElementById('iconSkullR'),
    iconTrophyV: document.getElementById('iconTrophyV'),
    iconCrownV: document.getElementById('iconCrownV'),
    iconSkullTray: document.getElementById('iconSkullTray'),

    // Recessed Dark Tray Chamber
    traySlotsWrap: document.getElementById('traySlotsWrap'),
    traySlots: [
      document.getElementById('traySlot0'),
      document.getElementById('traySlot1'),
      document.getElementById('traySlot2'),
    ],
    chamberDefeat: document.getElementById('chamberDefeat'),
    chamberVictory: document.getElementById('chamberVictory'),
    btnTryAgain: document.getElementById('btnTryAgain'),
    btnNextLevel: document.getElementById('btnNextLevel'),
    defeatStatsLine: document.getElementById('defeatStatsLine'),
    victoryStatsLine: document.getElementById('victoryStatsLine'),

    // Bottom GameBoy Console Bar
    btnConsoleMenu: document.getElementById('btnConsoleMenu'),
    btnConsolePause: document.getElementById('btnConsolePause'),
    btnStartPausePill: document.getElementById('btnStartPausePill'),
    btnConsoleSfx: document.getElementById('btnConsoleSfx'),
    btnConsoleGear: document.getElementById('btnConsoleGear'),

    // Drag Ghost
    dragGhostCanvas: document.getElementById('dragGhostCanvas'),

    // Modals
    modalPause: document.getElementById('modalPause'),
    btnClosePauseX: document.getElementById('btnClosePauseX'),
    btnResume: document.getElementById('btnResume'),
    btnRestartStage: document.getElementById('btnRestartStage'),
    btnOptionsPause: document.getElementById('btnOptionsPause'),
    btnMenuPause: document.getElementById('btnMenuPause'),

    modalOptions: document.getElementById('modalOptions'),
    btnCloseOptionsX: document.getElementById('btnCloseOptionsX'),
    toggleSfx: document.getElementById('toggleSfx'),
    toggleHaptic: document.getElementById('toggleHaptic'),
    toggleOffset: document.getElementById('toggleOffset'),
    btnClearSave: document.getElementById('btnClearSave'),
    btnCloseOptions: document.getElementById('btnCloseOptions'),

    modalLore: document.getElementById('modalLore'),
    btnCloseLoreX: document.getElementById('btnCloseLoreX'),
    btnCloseLore: document.getElementById('btnCloseLore'),
  };

  const state = {
    view: 'MENU',
    paused: false,
    selectedStageId: 1,
    selectedMode: Engine.MODE_NORMAL,
    game: null,
    meta: {
      sfx: true,
      haptic: true,
      touchOffset: true,
      bestScore: 0,
      clearedStages: {},
    },
    boardPixelSize: 288,
    cellSize: 32,
    particles: [],
    shatterShards: [],
    cellPopAnims: [],
    flashUntilMs: 0,
    lastFrameMs: 0,
    lastCountdownBeepSec: -1,
    tickerTimer: null,
    drag: {
      active: false,
      pointerId: null,
      pointerType: 'touch',
      slotIndex: -1,
      block: null,
      clientX: 0,
      clientY: 0,
      hoverRow: -999,
      hoverCol: -999,
      hoverValid: false,
    },
  };

  // ==================== ANDROID BRIDGE HOOKS ====================
  root.applySafeInsets = function (topDp, bottomDp, leftDp, rightDp) {
    const docStyle = document.documentElement.style;
    docStyle.setProperty('--safe-top', Math.max(0, topDp || 0) + 'px');
    docStyle.setProperty('--safe-bottom', Math.max(0, bottomDp || 0) + 'px');
    docStyle.setProperty('--safe-left', Math.max(0, leftDp || 0) + 'px');
    docStyle.setProperty('--safe-right', Math.max(0, rightDp || 0) + 'px');
    resizeBoardCanvas();
  };

  root.onAppPause = function () {
    if (state.view === 'GAME' && state.game) {
      persistActiveGame();
      if (state.game.status === Engine.STATUS_PLAYING && !state.paused) {
        openPauseModal(false);
      }
    }
  };

  root.onAppResume = function () {
    resizeBoardCanvas();
  };

  root.onAndroidBack = function () {
    if (!dom.modalOptions.classList.contains('hidden')) {
      closeOptionsModal();
      return;
    }
    if (!dom.modalModeSelect.classList.contains('hidden')) {
      closeModeModal();
      return;
    }
    if (!dom.modalLore.classList.contains('hidden')) {
      dom.modalLore.classList.add('hidden');
      return;
    }
    if (!dom.modalPause.classList.contains('hidden')) {
      closePauseModal();
      return;
    }
    if (state.view === 'GAME') {
      if (state.game && state.game.status !== Engine.STATUS_PLAYING) {
        returnToMenu();
      } else {
        openPauseModal(true);
      }
      return;
    }
    exitApplication();
  };

  function setNativeThemeColor(hex) {
    try {
      if (root.AndroidBridge && typeof root.AndroidBridge.setThemeColor === 'function') {
        root.AndroidBridge.setThemeColor(hex);
      }
    } catch (e) {}
  }

  // ==================== METADATA & AUTO-SAVE ====================
  function loadMeta() {
    const raw = Storage.load(SAVE_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        state.meta.sfx = parsed.sfx !== false;
        state.meta.haptic = parsed.haptic !== false;
        state.meta.touchOffset = parsed.touchOffset !== false;
        state.meta.bestScore = parsed.bestScore || 0;
        state.meta.clearedStages = parsed.clearedStages || {};
      } catch (e) {}
    }
    syncSettingsUI();
  }

  function saveMeta() {
    Storage.save(SAVE_META_KEY, JSON.stringify(state.meta));
  }

  function persistActiveGame() {
    if (!state.game) return;
    if (state.game.status === Engine.STATUS_PLAYING) {
      Storage.save(SAVE_GAME_KEY, state.game.serialize());
    } else {
      Storage.remove(SAVE_GAME_KEY);
    }
  }

  function hasSavedSession() {
    const raw = Storage.load(SAVE_GAME_KEY);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      return parsed && parsed.status === Engine.STATUS_PLAYING;
    } catch (e) {
      return false;
    }
  }

  function syncSettingsUI() {
    AudioFX.sfxEnabled = state.meta.sfx;
    AudioFX.hapticEnabled = state.meta.haptic;

    dom.toggleSfx.textContent = state.meta.sfx ? '✓' : '✕';
    dom.toggleSfx.classList.toggle('active', state.meta.sfx);
    dom.toggleSfx.classList.toggle('px-dark', !state.meta.sfx);

    dom.toggleHaptic.textContent = state.meta.haptic ? '✓' : '✕';
    dom.toggleHaptic.classList.toggle('active', state.meta.haptic);
    dom.toggleHaptic.classList.toggle('px-dark', !state.meta.haptic);

    dom.toggleOffset.textContent = state.meta.touchOffset ? '✓' : '✕';
    dom.toggleOffset.classList.toggle('active', state.meta.touchOffset);
    dom.toggleOffset.classList.toggle('px-dark', !state.meta.touchOffset);

    const sfxIcon = state.meta.sfx ? '🔊' : '🔇';
    dom.btnConsoleSfx.textContent = sfxIcon;
  }

  function refreshMenuState() {
    const canContinue = hasSavedSession();
    dom.btnContinue.disabled = !canContinue;
    dom.btnContinue.classList.toggle('px-disabled', !canContinue);
    dom.btnContinue.classList.toggle('px-highlight', canContinue);
  }

  function refreshModeModalUI() {
    const stg = Engine.STAGES.find(function (s) {
      return s.id === state.selectedStageId;
    }) || Engine.STAGES[0];

    dom.modalStageSelector.querySelectorAll('[data-stage]').forEach(function (btn) {
      const id = parseInt(btn.getAttribute('data-stage'), 10);
      btn.classList.toggle('active', id === state.selectedStageId);
      const starEl = document.getElementById('modalStar' + id);
      if (starEl) {
        starEl.textContent = state.meta.clearedStages[id] ? '★' : '';
      }
    });

    dom.countdownChoiceDesc.textContent =
      stg.countdownSec + ' giây · Hành quân áp sát bãi mìn trong đêm';
  }

  function openModeModal() {
    AudioFX.playTap();
    refreshModeModalUI();
    dom.modalModeSelect.classList.remove('hidden');
  }

  function closeModeModal() {
    AudioFX.playTap();
    dom.modalModeSelect.classList.add('hidden');
  }

  // ==================== STATIC PIXEL ICONS INIT ====================
  function drawStaticHudIcons() {
    Art.drawIconCanvas(dom.iconCrown, 'crown', PAL.LIGHTEST, PAL.DARKEST);
    Art.drawIconCanvas(dom.iconBombHud, 'bomb', PAL.LIGHTEST, PAL.CREAM);
    Art.drawIconCanvas(dom.iconSkullL, 'skull', PAL.CREAM, PAL.DARKEST);
    Art.drawIconCanvas(dom.iconSkullR, 'skull', PAL.CREAM, PAL.DARKEST);
    Art.drawIconCanvas(dom.iconSkullTray, 'skull', PAL.CREAM, PAL.DARKEST);
    Art.drawIconCanvas(dom.iconTrophyV, 'trophy', PAL.LIGHTEST, PAL.DARKEST);
    Art.drawIconCanvas(dom.iconCrownV, 'crown', PAL.LIGHTEST, PAL.DARKEST);
  }

  // ==================== NAVIGATION & LIFECYCLE ====================
  function showScreen(target) {
    state.view = target;
    dom.screenMenu.classList.toggle('active', target === 'MENU');
    dom.screenGame.classList.toggle('active', target === 'GAME');

    if (target === 'MENU') {
      document.body.className = 'theme-menu';
      setNativeThemeColor('#16222E');
      refreshMenuState();
    } else {
      document.body.className = 'theme-game';
      setNativeThemeColor('#0F380F');
      resizeBoardCanvas();
    }
  }

  function hideEventState() {
    dom.eventBoardOverlay.classList.add('hidden');
    dom.bannerDefeat.classList.add('hidden');
    dom.bannerVictory.classList.add('hidden');
    dom.chamberDefeat.classList.add('hidden');
    dom.chamberVictory.classList.add('hidden');
    dom.traySlotsWrap.classList.remove('hidden');
  }

  function startStage(stageId, mode) {
    state.selectedStageId = stageId;
    state.selectedMode = mode;
    state.game = new Engine.BombScouterGame({ stageId: stageId, mode: mode });
    state.paused = false;
    state.particles = [];
    state.shatterShards = [];
    state.cellPopAnims = [];
    state.lastCountdownBeepSec = -1;

    dom.modalPause.classList.add('hidden');
    hideEventState();

    showScreen('GAME');
    resizeBoardCanvas();
    renderTray();
    updateHUD();
    setTicker('KHỐI ĐẦU AN TOÀN · CHẠM Ô TRỐNG ĐỂ GẮN CỜ (!)', false);
    persistActiveGame();
  }

  function resumeSavedSession() {
    const raw = Storage.load(SAVE_GAME_KEY);
    if (!raw) {
      startStage(state.selectedStageId, state.selectedMode);
      return;
    }
    try {
      state.game = Engine.BombScouterGame.deserialize(raw);
      state.selectedStageId = state.game.stageId;
      state.selectedMode = state.game.mode;
      state.paused = false;
      state.particles = [];
      state.shatterShards = [];
      state.cellPopAnims = [];

      dom.modalPause.classList.add('hidden');
      hideEventState();
      showScreen('GAME');
      resizeBoardCanvas();
      renderTray();
      updateHUD();
      setTicker('ĐÃ KHÔI PHỤC VÁN ĐẤU TỰ ĐỘNG (< 100MS)', false);
    } catch (e) {
      Storage.remove(SAVE_GAME_KEY);
      startStage(state.selectedStageId, state.selectedMode);
    }
  }

  function returnToMenu() {
    AudioFX.playTap();
    cancelDrag();
    dom.modalPause.classList.add('hidden');
    state.paused = false;
    if (state.game) persistActiveGame();
    showScreen('MENU');
  }

  function exitApplication() {
    AudioFX.playTap();
    cancelDrag();
    dom.modalPause.classList.add('hidden');
    dom.modalOptions.classList.add('hidden');
    state.paused = false;
    if (state.game) persistActiveGame();

    if (root.AndroidBridge && typeof root.AndroidBridge.exitApp === 'function') {
      root.AndroidBridge.exitApp();
    } else {
      // Browser fallback: browsers block window.close(), so return cleanly to Main Menu
      showScreen('MENU');
      try {
        root.close();
      } catch (e) {}
    }
  }

  function openPauseModal(playSound) {
    if (!state.game) return;
    if (state.game.status !== Engine.STATUS_PLAYING) {
      returnToMenu();
      return;
    }
    cancelDrag();
    state.paused = true;
    persistActiveGame();
    dom.modalPause.classList.remove('hidden');
    if (playSound) AudioFX.playTap();
  }

  function closePauseModal() {
    AudioFX.playTap();
    state.paused = false;
    dom.modalPause.classList.add('hidden');
  }

  function openOptionsModal() {
    AudioFX.playTap();
    syncSettingsUI();
    dom.modalOptions.classList.remove('hidden');
  }

  function closeOptionsModal() {
    AudioFX.playTap();
    dom.modalOptions.classList.add('hidden');
  }

  // ==================== SCORE, HUD & TICKER ====================
  function formatTime(secFloat) {
    const total = Math.max(0, Math.ceil(secFloat));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function pad3(n) {
    const v = Math.max(0, Math.floor(n));
    if (v < 10) return '00' + v;
    if (v < 100) return '0' + v;
    return String(v);
  }

  function setTicker(msg, isAlert) {
    dom.tickerBar.textContent = msg;
    dom.tickerBar.classList.toggle('alert', Boolean(isAlert));
    if (state.tickerTimer) clearTimeout(state.tickerTimer);
    if (isAlert) {
      state.tickerTimer = setTimeout(function () {
        dom.tickerBar.classList.remove('alert');
      }, 2400);
    }
  }

  function updateHUD() {
    const g = state.game;
    if (!g) return;

    const score = g.score || 0;
    if (score > state.meta.bestScore) {
      state.meta.bestScore = score;
      saveMeta();
    }

    // Show current run's live score (resets to 0000 on restart / new stage)
    dom.hudScoreVal.textContent = String(score).padStart(4, '0');
    dom.hudStageLabel.textContent = 'STG ' + g.stageId + ' · ' + g.size + '×' + g.size;

    const hp = g.getHealthPercent();
    const isDefeat = g.status === Engine.STATUS_BAD_ENDING;
    Art.drawHudHeartCanvas(dom.hudHeartCanvas, hp, isDefeat);
    dom.hudHpVal.textContent = isDefeat ? '' : hp + '%';

    const remainingBombs = Math.max(0, g.totalBombs - g.explodedBombs);
    dom.hudBombsBox.textContent = pad3(remainingBombs);
    dom.hudSafeLabel.textContent = 'SAFE ' + g.safeCellsPlaced + '/' + g.getTotalSafeCells();

    const labelWrap = dom.hudModeBadge.parentElement;
    if (g.mode === Engine.MODE_COUNTDOWN) {
      dom.hudModeBadge.textContent = '⏱';
      dom.hudModeBadge.classList.remove('hidden');
      dom.hudTimerText.textContent = formatTime(g.remainingSeconds);
      dom.countdownBarWrap.classList.remove('hidden');
      const pct = Math.max(0, Math.min(100, (g.remainingSeconds / g.stage.countdownSec) * 100));
      dom.countdownBarFill.style.width = pct + '%';
      labelWrap.classList.toggle('urgent', g.remainingSeconds <= 15 && g.status === Engine.STATUS_PLAYING);
    } else {
      dom.hudModeBadge.textContent = '';
      dom.hudModeBadge.classList.add('hidden');
      dom.hudTimerText.textContent = formatTime(g.elapsedSeconds);
      dom.countdownBarWrap.classList.add('hidden');
      labelWrap.classList.remove('urgent');
    }
  }

  function renderTray() {
    const g = state.game;
    if (!g) return;
    for (let i = 0; i < 3; i++) {
      const slotEl = dom.traySlots[i];
      const canvas = slotEl.querySelector('canvas');
      const block = g.tray[i];
      slotEl.classList.toggle('empty', !block);
      slotEl.classList.toggle('dragging', state.drag.active && state.drag.slotIndex === i);
      Art.drawMiniTrayBlock(canvas, block);
    }
  }

  // ==================== BOARD SIZING & RENDERING ====================
  function resizeBoardCanvas() {
    if (state.view !== 'GAME' || !state.game) return;
    const stageRect = dom.boardStage.getBoundingClientRect();
    const availW = Math.max(180, stageRect.width - 28);
    const availH = Math.max(180, stageRect.height - 24);
    // Cap board cleanly so HUD & Tray stay prominently legible on tall phones
    const rawSide = Math.floor(Math.min(availW, availH, 340));
    const size = state.game.size;
    const cellSize = Math.max(18, Math.floor(rawSide / size));
    const exactSide = cellSize * size;

    state.cellSize = cellSize;
    state.boardPixelSize = exactSide;

    const canvas = dom.boardCanvas;
    if (canvas.width !== exactSide || canvas.height !== exactSide) {
      canvas.width = exactSide;
      canvas.height = exactSide;
      canvas.style.width = exactSide + 'px';
      canvas.style.height = exactSide + 'px';
    }
  }

  function spawnExplosionParticles(r, c) {
    const cx = (c + 0.5) * state.cellSize;
    const cy = (r + 0.5) * state.cellSize;
    for (let i = 0; i < 18; i++) {
      const ang = (Math.PI * 2 * i) / 18 + Math.random() * 0.35;
      const spd = 48 + Math.random() * 115;
      state.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: Math.max(3, Math.floor(state.cellSize * (0.14 + Math.random() * 0.14))),
        life: 0.45 + Math.random() * 0.25,
        color: i % 2 === 0 ? PAL.CREAM : PAL.LIGHTEST,
      });
    }
  }

  function spawnDefeatShatterShards() {
    const side = state.boardPixelSize;
    state.shatterShards = [];
    for (let i = 0; i < 22; i++) {
      const cx = side * (0.2 + Math.random() * 0.6);
      const cy = side * (0.2 + Math.random() * 0.6);
      const ang = Math.atan2(cy - side / 2, cx - side / 2) + (Math.random() - 0.5) * 0.8;
      const dist = 10 + Math.random() * 28;
      state.shatterShards.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * dist,
        vy: Math.sin(ang) * dist,
        rot: (Math.random() - 0.5) * 0.6,
        size: Math.max(10, Math.floor(state.cellSize * (0.45 + Math.random() * 0.35))),
      });
    }
  }

  function renderBoard(timeMs) {
    const g = state.game;
    if (!g) return;

    const canvas = dom.boardCanvas;
    const ctx = canvas.getContext('2d');
    const cs = state.cellSize;
    const size = g.size;
    const revealAll = g.status !== Engine.STATUS_PLAYING;

    ctx.fillStyle = PAL.DARKEST;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cell = g.grid[r][c];
        const x = c * cs;
        const y = r * cs;

        if (cell.state === Engine.CELL_EMPTY) {
          // Classic GameBoy raised beveled green square (Image 2 mockup!)
          Art.drawBeveledTile(ctx, x, y, cs, {
            bg: PAL.LIGHT,
            hi: PAL.LIGHTEST,
            lo: PAL.DARK,
            border: PAL.DARKEST,
          });

          if (revealAll && cell.hasBomb) {
            if (g.status === Engine.STATUS_GOOD_ENDING) {
              Art.drawSprite8(ctx, Art.SPRITE_FLAG, x, y, cs, {
                '1': PAL.DARKEST,
                '2': PAL.CREAM,
              });
            } else {
              Art.drawSprite8(ctx, Art.SPRITE_BOMB, x, y, cs, {
                '1': PAL.DARKEST,
                '2': PAL.CREAM,
              });
            }
          } else if (cell.flagged) {
            ctx.fillStyle = PAL.DARKEST;
            ctx.fillRect(x + 3, y + 3, cs - 6, cs - 6);
            Art.drawBitmapGlyph(ctx, '!', x, y, cs, PAL.CREAM);
          }
        } else if (cell.state === Engine.CELL_SAFE) {
          // Placed safe cell: unified dark #0F380F background blending seamlessly with all cleared cells
          ctx.fillStyle = PAL.DARKEST;
          ctx.fillRect(x, y, cs, cs);
          ctx.strokeStyle = PAL.DARK;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);

          if (cell.neighborBombs === 0) {
            // Subtle dark-green center pip so cleared 0-bomb cells are cleanly readable
            ctx.fillStyle = PAL.DARK;
            const dot = Math.max(2, Math.floor(cs * 0.1));
            ctx.fillRect(
              Math.floor(x + (cs - dot) / 2),
              Math.floor(y + (cs - dot) / 2),
              dot,
              dot
            );
          } else {
            // Crisp bright GameBoy green (#9BBC0F) pixel numeral on dark cell background
            Art.drawBitmapGlyph(ctx, cell.neighborBombs, x, y, cs, PAL.LIGHTEST);
          }
        } else if (cell.state === Engine.CELL_EXPLODED) {
          // Detonated bomb cell ("Da no")
          ctx.fillStyle = PAL.DARKEST;
          ctx.fillRect(x, y, cs, cs);
          ctx.strokeStyle = PAL.LIGHTEST;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 1.5, y + 1.5, cs - 3, cs - 3);
          Art.drawSprite8(ctx, Art.SPRITE_CRATER, x, y, cs, {
            '1': PAL.CREAM,
            '2': PAL.LIGHTEST,
            '3': PAL.DARK,
          });
        }
      }
    }

    // Brief highlight pop on newly placed block cells
    for (let i = state.cellPopAnims.length - 1; i >= 0; i--) {
      const anim = state.cellPopAnims[i];
      if (timeMs - anim.start > 240) {
        state.cellPopAnims.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = PAL.CREAM;
      ctx.lineWidth = 2;
      ctx.strokeRect(anim.c * cs + 2, anim.r * cs + 2, cs - 4, cs - 4);
    }

    // Blinking 8-bit preview outline during drag (FR-05)
    if (state.drag.active && state.drag.block && state.drag.hoverRow !== -999) {
      const block = state.drag.block;
      const blinkOn = Math.floor(timeMs / 160) % 2 === 0;

      for (let i = 0; i < block.cells.length; i++) {
        const rr = state.drag.hoverRow + block.cells[i][0];
        const cc = state.drag.hoverCol + block.cells[i][1];
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;

        const x = cc * cs;
        const y = rr * cs;

        if (state.drag.hoverValid && g.grid[rr][cc].state !== Engine.CELL_EMPTY) {
          // Soft-overlap cell: resting on already-revealed ground (no score, no re-detonation)
          ctx.fillStyle = blinkOn ? 'rgba(155, 188, 15, 0.30)' : 'rgba(155, 188, 15, 0.16)';
          ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
          const arm = Math.max(4, Math.floor(cs * 0.28));
          const lw = Math.max(2, Math.floor(cs * 0.08));
          ctx.fillStyle = PAL.CREAM;
          ctx.fillRect(x + 2, y + 2, arm, lw);
          ctx.fillRect(x + 2, y + 2, lw, arm);
          ctx.fillRect(x + cs - 2 - arm, y + 2, arm, lw);
          ctx.fillRect(x + cs - 2 - lw, y + 2, lw, arm);
          ctx.fillRect(x + 2, y + cs - 2 - lw, arm, lw);
          ctx.fillRect(x + 2, y + cs - 2 - arm, lw, arm);
          ctx.fillRect(x + cs - 2 - arm, y + cs - 2 - lw, arm, lw);
          ctx.fillRect(x + cs - 2 - lw, y + cs - 2 - arm, lw, arm);
        } else if (state.drag.hoverValid) {
          ctx.fillStyle = blinkOn ? 'rgba(202, 220, 159, 0.42)' : 'rgba(15, 56, 15, 0.25)';
          ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);

          ctx.save();
          ctx.strokeStyle = blinkOn ? PAL.DARKEST : PAL.CREAM;
          ctx.lineWidth = Math.max(2, Math.floor(cs * 0.1));
          ctx.setLineDash([Math.max(4, Math.floor(cs * 0.2)), Math.max(3, Math.floor(cs * 0.12))]);
          ctx.strokeRect(x + 2, y + 2, cs - 4, cs - 4);
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(15, 56, 15, 0.55)';
          ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);
          ctx.strokeStyle = PAL.CREAM;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 5, y + 5);
          ctx.lineTo(x + cs - 5, y + cs - 5);
          ctx.moveTo(x + cs - 5, y + 5);
          ctx.lineTo(x + 5, y + cs - 5);
          ctx.stroke();
        }
      }
    }

    // Event visual FX directly on the GameBoy playfield (Image 2!)
    if (g.status === Engine.STATUS_BAD_ENDING) {
      // Dim & draw shattering pixel tile shards
      ctx.fillStyle = 'rgba(15, 56, 15, 0.42)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < state.shatterShards.length; i++) {
        const sh = state.shatterShards[i];
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        Art.drawBeveledTile(ctx, -sh.size / 2, -sh.size / 2, sh.size, {
          bg: PAL.LIGHT,
          hi: PAL.LIGHTEST,
          lo: PAL.DARK,
          border: PAL.DARKEST,
        });
        ctx.restore();
      }
    } else if (g.status === Engine.STATUS_GOOD_ENDING) {
      ctx.fillStyle = 'rgba(15, 56, 15, 0.25)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      Art.drawFireworks(ctx, canvas.width, canvas.height, timeMs);
    }

    // Explosion particles
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(p.x - p.size / 2), Math.floor(p.y - p.size / 2), p.size, p.size);
    }

    if (timeMs < state.flashUntilMs) {
      ctx.fillStyle = 'rgba(202, 220, 159, 0.5)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  // ==================== DRAG & DROP (+35dp TOUCH OFFSET, NFR-02) ====================
  function getDragVisualCenter(clientX, clientY, block, pointerType) {
    const useOffset = state.meta.touchOffset && pointerType !== 'mouse';
    const liftDp = useOffset ? 35 + Math.round((block.rows * state.cellSize) * 0.45) : 0;
    return { x: clientX, y: clientY - liftDp };
  }

  function updateDragHover(clientX, clientY) {
    const d = state.drag;
    if (!d.active || !d.block) return;
    d.clientX = clientX;
    d.clientY = clientY;

    const center = getDragVisualCenter(clientX, clientY, d.block, d.pointerType);
    const ghostW = dom.dragGhostCanvas.width;
    const ghostH = dom.dragGhostCanvas.height;

    dom.dragGhostCanvas.style.transform =
      'translate3d(' + Math.round(center.x - ghostW / 2) + 'px,' + Math.round(center.y - ghostH / 2) + 'px,0)';

    const rect = dom.boardCanvas.getBoundingClientRect();
    const cs = state.cellSize;
    const blockW = d.block.cols * cs;
    const blockH = d.block.rows * cs;

    const relX = center.x - blockW / 2 - rect.left;
    const relY = center.y - blockH / 2 - rect.top;

    const margin = cs * 1.1;
    if (
      relX < -margin ||
      relY < -margin ||
      relX > rect.width + margin - cs * 0.5 ||
      relY > rect.height + margin - cs * 0.5
    ) {
      d.hoverRow = -999;
      d.hoverCol = -999;
      d.hoverValid = false;
      return;
    }

    const snapCol = Math.round(relX / cs);
    const snapRow = Math.round(relY / cs);

    if (snapRow !== d.hoverRow || snapCol !== d.hoverCol) {
      d.hoverRow = snapRow;
      d.hoverCol = snapCol;
      d.hoverValid = state.game.canPlaceBlockAt(d.block, snapRow, snapCol, false);
      if (d.hoverValid) AudioFX.playSnap();
    }
  }

  function startDrag(slotIndex, ev) {
    if (state.view !== 'GAME' || state.paused || !state.game) return;
    if (state.game.status !== Engine.STATUS_PLAYING) return;
    const block = state.game.tray[slotIndex];
    if (!block) return;

    ev.preventDefault();
    AudioFX.playPickup();

    state.drag.active = true;
    state.drag.pointerId = ev.pointerId;
    state.drag.pointerType = ev.pointerType || 'touch';
    state.drag.slotIndex = slotIndex;
    state.drag.block = block;
    state.drag.hoverRow = -999;
    state.drag.hoverCol = -999;
    state.drag.hoverValid = false;

    Art.drawDragGhostBlock(dom.dragGhostCanvas, block, state.cellSize);
    dom.dragGhostCanvas.classList.remove('hidden');
    renderTray();
    updateDragHover(ev.clientX, ev.clientY);
  }

  function cancelDrag() {
    if (!state.drag.active) return;
    state.drag.active = false;
    state.drag.pointerId = null;
    state.drag.slotIndex = -1;
    state.drag.block = null;
    state.drag.hoverRow = -999;
    state.drag.hoverCol = -999;
    state.drag.hoverValid = false;
    dom.dragGhostCanvas.classList.add('hidden');
    renderTray();
  }

  function finishDrag(ev) {
    const d = state.drag;
    if (!d.active) return;
    if (ev && d.pointerId !== null && ev.pointerId !== d.pointerId) return;

    const slotIndex = d.slotIndex;
    const row = d.hoverRow;
    const col = d.hoverCol;
    const valid = d.hoverValid;

    cancelDrag();

    if (row === -999) return;

    if (!valid) {
      AudioFX.playInvalid();
      setTicker('VỊ TRÍ KHÔNG HỢP LỆ — CHỈ ĐƯỢC LỐ TỐI ĐA 1 Ô LÊN VÙNG ĐÃ MỞ', true);
      return;
    }

    const res = state.game.placeBlock(slotIndex, row, col);
    if (!res.ok) {
      AudioFX.playInvalid();
      return;
    }

    const now = performance.now();
    const popCoords = res.newCoords || res.placedCoords;
    for (let i = 0; i < popCoords.length; i++) {
      state.cellPopAnims.push({
        r: popCoords[i][0],
        c: popCoords[i][1],
        start: now,
      });
    }

    if (res.explodedCoords.length > 0) {
      AudioFX.playExplode();
      state.flashUntilMs = now + 150;
      dom.boardFrame.classList.remove('shake');
      void dom.boardFrame.offsetWidth;
      dom.boardFrame.classList.add('shake');

      for (let i = 0; i < res.explodedCoords.length; i++) {
        spawnExplosionParticles(res.explodedCoords[i][0], res.explodedCoords[i][1]);
      }
      setTicker('💥 BOM NỔ! MẠNG ĐOÀN QUÂN CÒN ' + res.healthPercent + '%', true);
    } else {
      AudioFX.playPlace(res.safeCoords.length);
      if (res.comboCount > 0) {
        setTicker(
          '★ COMBO ×' + res.comboCount + '! +' + res.pointsGained + ' ĐIỂM (+' + res.basePoints + ' Ô · +' + res.comboPoints + ' COMBO)',
          false
        );
      } else if (state.game.moveCount === 1) {
        setTicker(
          '✓ KHỐI ĐẦU AN TOÀN! +' + res.pointsGained + ' ĐIỂM (' + res.safeCoords.length + ' Ô)',
          false
        );
      } else if (res.trayAutoReset) {
        AudioFX.playTrayReset();
        setTicker('↻ TÁI NẠP KHAY KHỐI (FR-09) · +' + res.pointsGained + ' ĐIỂM', true);
      } else if (res.trayRefilled) {
        setTicker('ĐÃ NẠP 3 KHỐI MỚI · +' + res.pointsGained + ' ĐIỂM', false);
      } else {
        setTicker('✓ +' + res.pointsGained + ' ĐIỂM (' + res.safeCoords.length + ' Ô ĐÚNG)', false);
      }
    }

    renderTray();
    updateHUD();
    persistActiveGame();

    if (res.status !== Engine.STATUS_PLAYING) {
      triggerOnBoardEvent();
    }
  }

  // ==================== ON-BOARD GAMEBOY EVENTS (IMAGE 2!) ====================
  function triggerOnBoardEvent() {
    const g = state.game;
    if (!g) return;

    const isVictory = g.status === Engine.STATUS_GOOD_ENDING;
    Storage.remove(SAVE_GAME_KEY);
    updateHUD();

    dom.traySlotsWrap.classList.add('hidden');
    dom.eventBoardOverlay.classList.remove('hidden');

    if (isVictory) {
      state.meta.clearedStages[g.stageId] = true;
      saveMeta();
      AudioFX.playVictory();

      dom.bannerDefeat.classList.add('hidden');
      dom.bannerVictory.classList.remove('hidden');
      dom.chamberDefeat.classList.add('hidden');
      dom.chamberVictory.classList.remove('hidden');

      dom.victoryViSub.textContent =
        g.stageId < 3
          ? 'MẬT MÃ HOÀN TẤT — CHINH PHẠT THÀNH CÔNG'
          : 'HOÀN THÀNH TOÀN BỘ CHIẾN DỊCH!';
      dom.btnNextLevel.textContent =
        g.stageId < 3 ? 'NEXT LEVEL (STG ' + (g.stageId + 1) + ')' : 'PLAY AGAIN (STG 1)';
      dom.victoryStatsLine.textContent =
        'MẠNG ' + g.getHealthPercent() + '% · BOM NỔ ' + g.explodedBombs + '/' + g.totalBombs +
        ' · CSP ' + g.cspReport.elapsedMs + 'ms';
      setTicker('★ MISSION SUCCESSFUL — CHINH PHẠT THÀNH CÔNG!', false);
    } else {
      AudioFX.playAlarm();
      spawnDefeatShatterShards();

      dom.bannerVictory.classList.add('hidden');
      dom.bannerDefeat.classList.remove('hidden');
      dom.chamberVictory.classList.add('hidden');
      dom.chamberDefeat.classList.remove('hidden');

      if (g.endReason === 'ZERO_HP') {
        dom.defeatViSub.textContent = 'TOÀN QUÂN ĐÃ BỊ DIỆT';
      } else if (g.endReason === 'TIMEOUT') {
        dom.defeatViSub.textContent = 'HẾT GIỜ — QUÂN TIÊN PHONG CHẠM BÃI MÌN';
      } else {
        dom.defeatViSub.textContent = 'ĐOÀN QUÂN THIỆT HẠI NẶNG NỀ (>20%)';
      }
      dom.defeatStatsLine.textContent =
        'MẠNG ' + g.getHealthPercent() + '% · BOM NỔ ' + g.explodedBombs + '/' + g.totalBombs +
        ' (' + g.getExplodedPercent() + '%)';
      setTicker('✕ ALL FORCES DESTROYED — ' + dom.defeatViSub.textContent, true);
    }
  }

  // ==================== 60 FPS LOOP ====================
  function frameLoop(nowMs) {
    const dt = state.lastFrameMs ? Math.min(0.1, (nowMs - state.lastFrameMs) / 1000) : 0;
    state.lastFrameMs = nowMs;

    if (state.view === 'GAME' && state.game) {
      if (!state.paused && state.game.status === Engine.STATUS_PLAYING) {
        const timedOut = state.game.tick(dt);
        if (state.game.mode === Engine.MODE_COUNTDOWN) {
          const secLeft = Math.ceil(state.game.remainingSeconds);
          if (secLeft > 0 && secLeft <= 15 && secLeft !== state.lastCountdownBeepSec) {
            state.lastCountdownBeepSec = secLeft;
            AudioFX.playCountdownTick();
          }
        }
        updateHUD();
        if (timedOut) {
          persistActiveGame();
          triggerOnBoardEvent();
        }
      }

      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          state.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
      }

      // Gently drift shatter shards during defeat
      for (let i = 0; i < state.shatterShards.length; i++) {
        const sh = state.shatterShards[i];
        sh.x += sh.vx * dt * 0.35;
        sh.y += sh.vy * dt * 0.35;
        sh.vx *= 0.94;
        sh.vy *= 0.94;
      }

      renderBoard(nowMs);
    }

    root.requestAnimationFrame(frameLoop);
  }

  // ==================== EVENT BINDING ====================
  function bindEvents() {
    // Main Menu: START (opens Mode Select), CONTINUE (resumes save), OPTIONS
    dom.btnStart.addEventListener('click', openModeModal);

    dom.btnContinue.addEventListener('click', function () {
      if (!hasSavedSession()) return;
      AudioFX.playTap();
      resumeSavedSession();
    });

    dom.btnOptionsMenu.addEventListener('click', openOptionsModal);
    dom.btnOptionsPause.addEventListener('click', openOptionsModal);
    dom.btnConsoleGear.addEventListener('click', openOptionsModal);

    // Mode & Stage Select Modal
    dom.btnCloseModeX.addEventListener('click', closeModeModal);
    dom.modalStageSelector.addEventListener('click', function (ev) {
      const btn = ev.target.closest('[data-stage]');
      if (!btn) return;
      AudioFX.playTap();
      state.selectedStageId = parseInt(btn.getAttribute('data-stage'), 10);
      refreshModeModalUI();
    });

    dom.btnChooseNormal.addEventListener('click', function () {
      dom.modalModeSelect.classList.add('hidden');
      AudioFX.playBoot();
      startStage(state.selectedStageId, Engine.MODE_NORMAL);
    });

    dom.btnChooseCountdown.addEventListener('click', function () {
      dom.modalModeSelect.classList.add('hidden');
      AudioFX.playBoot();
      startStage(state.selectedStageId, Engine.MODE_COUNTDOWN);
    });

    function toggleSfxQuick() {
      state.meta.sfx = !state.meta.sfx;
      syncSettingsUI();
      saveMeta();
      if (state.meta.sfx) AudioFX.playTap();
    }
    dom.btnConsoleSfx.addEventListener('click', toggleSfxQuick);

    // Startup Lore modal dismiss
    dom.btnCloseLore.addEventListener('click', function () {
      AudioFX.playTap();
      dom.modalLore.classList.add('hidden');
    });
    dom.btnCloseLoreX.addEventListener('click', function () {
      AudioFX.playTap();
      dom.modalLore.classList.add('hidden');
    });

    // Console bar buttons
    dom.btnConsoleMenu.addEventListener('click', returnToMenu);
    dom.btnConsolePause.addEventListener('click', function () {
      openPauseModal(true);
    });
    dom.btnStartPausePill.addEventListener('click', function () {
      if (state.game && state.game.status === Engine.STATUS_GOOD_ENDING) {
        const nextStage = state.game.stageId < 3 ? state.game.stageId + 1 : 1;
        AudioFX.playBoot();
        startStage(nextStage, state.selectedMode);
      } else if (state.game && state.game.status === Engine.STATUS_BAD_ENDING) {
        AudioFX.playTap();
        startStage(state.selectedStageId, state.selectedMode);
      } else {
        openPauseModal(true);
      }
    });

    // Pause modal
    dom.btnResume.addEventListener('click', closePauseModal);
    dom.btnClosePauseX.addEventListener('click', closePauseModal);
    dom.btnRestartStage.addEventListener('click', function () {
      AudioFX.playTap();
      startStage(state.selectedStageId, state.selectedMode);
    });
    dom.btnMenuPause.addEventListener('click', returnToMenu);

    // Options toggles
    dom.toggleSfx.addEventListener('click', toggleSfxQuick);
    dom.toggleHaptic.addEventListener('click', function () {
      state.meta.haptic = !state.meta.haptic;
      syncSettingsUI();
      saveMeta();
      AudioFX.playTap();
    });
    dom.toggleOffset.addEventListener('click', function () {
      state.meta.touchOffset = !state.meta.touchOffset;
      syncSettingsUI();
      saveMeta();
      AudioFX.playTap();
    });
    dom.btnClearSave.addEventListener('click', function () {
      AudioFX.playInvalid();
      Storage.remove(SAVE_GAME_KEY);
      state.meta.clearedStages = {};
      state.meta.bestScore = 0;
      saveMeta();
      refreshMenuState();
      closeOptionsModal();
    });
    dom.btnCloseOptions.addEventListener('click', closeOptionsModal);
    dom.btnCloseOptionsX.addEventListener('click', closeOptionsModal);

    // Event chamber CTAs (TRY AGAIN? / NEXT LEVEL)
    dom.btnTryAgain.addEventListener('click', function () {
      AudioFX.playTap();
      startStage(state.selectedStageId, state.selectedMode);
    });
    dom.btnNextLevel.addEventListener('click', function () {
      AudioFX.playBoot();
      const nextStage = state.game && state.game.stageId < 3 ? state.game.stageId + 1 : 1;
      startStage(nextStage, state.selectedMode);
    });

    // Tap empty cell to flag suspect mine (!)
    dom.boardCanvas.addEventListener('pointerdown', function (ev) {
      if (state.view !== 'GAME' || state.paused || state.drag.active || !state.game) return;
      if (state.game.status !== Engine.STATUS_PLAYING) return;
      const rect = dom.boardCanvas.getBoundingClientRect();
      const col = Math.floor((ev.clientX - rect.left) / state.cellSize);
      const row = Math.floor((ev.clientY - rect.top) / state.cellSize);
      if (state.game.toggleFlag(row, col)) {
        AudioFX.playFlag();
        persistActiveGame();
      }
    });

    // Tray drag start
    for (let i = 0; i < 3; i++) {
      (function (slotIdx) {
        dom.traySlots[slotIdx].addEventListener('pointerdown', function (ev) {
          startDrag(slotIdx, ev);
        });
      })(i);
    }

    root.addEventListener('pointermove', function (ev) {
      if (!state.drag.active) return;
      if (state.drag.pointerId !== null && ev.pointerId !== state.drag.pointerId) return;
      ev.preventDefault();
      updateDragHover(ev.clientX, ev.clientY);
    }, { passive: false });

    root.addEventListener('pointerup', function (ev) {
      if (!state.drag.active) return;
      finishDrag(ev);
    });

    root.addEventListener('pointercancel', function () {
      cancelDrag();
    });

    root.addEventListener('resize', resizeBoardCanvas);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state.game) persistActiveGame();
    });
  }

  function init() {
    loadMeta();
    drawStaticHudIcons();
    bindEvents();

    try {
      if (root.AndroidBridge && typeof root.AndroidBridge.getSafeInsetsJson === 'function') {
        const insets = JSON.parse(root.AndroidBridge.getSafeInsetsJson());
        root.applySafeInsets(insets.top, insets.bottom, insets.left, insets.right);
      }
    } catch (e) {}

    showScreen('MENU');
    root.requestAnimationFrame(frameLoop);
  }

  root.__BOMBSCOUTER__ = {
    state: state,
    startStage: startStage,
    triggerOnBoardEvent: triggerOnBoardEvent,
  };

  init();
})(window);
