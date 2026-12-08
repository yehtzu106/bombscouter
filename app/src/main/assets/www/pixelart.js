/**
 * BOMBSCOUTER — GameBoy Color Screen Palette Pixel Art Renderer
 * Matches exact mockup palette: #CADC9F, #0F380F, #306230, #8BAC0F, #9BBC0F.
 * Renders beveled GameBoy grid tiles, crisp bitmap digits, heart/broken heart,
 * crown, trophy, skull, bomb, fireworks, shattering shards, and tray blocks.
 */
(function (root) {
  'use strict';

  const PAL = {
    CREAM: '#cadc9f',    // Background/Screen brightest highlight
    DARKEST: '#0f380f',  // Deepest green-black
    DARK: '#306230',     // Dark olive green
    LIGHT: '#8bac0f',    // Medium GameBoy green
    LIGHTEST: '#9bbc0f', // Bright GameBoy green
  };

  // 5x7 crisp 8-bit bitmap numerals (0-8 + '!')
  const BITMAP_GLYPHS = {
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
    '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  };

  // 8x8 Bomb Sprite
  const SPRITE_BOMB = [
    '00000220',
    '00001000',
    '00111100',
    '01122110',
    '01211110',
    '01111110',
    '00111100',
    '00000000',
  ];

  // 8x8 Exploded Crater Sprite
  const SPRITE_CRATER = [
    '10010001',
    '01001010',
    '00122100',
    '10233201',
    '00233200',
    '01122110',
    '10010001',
    '00100100',
  ];

  // 8x8 Safe Defused Flag Sprite
  const SPRITE_FLAG = [
    '00100000',
    '00111100',
    '00122110',
    '00111100',
    '00100000',
    '00100000',
    '01111000',
    '11111100',
  ];

  // 13x11 Whole Pixel Heart
  const SPRITE_HEART_WHOLE = [
    '0011100011100',
    '0122210122210',
    '1233221222221',
    '1232222222221',
    '1222222222221',
    '0122222222210',
    '0012222222100',
    '0001222221000',
    '0000122210000',
    '0000012100000',
    '0000001000000',
  ];

  // 13x11 Cracked/Damaged Pixel Heart
  const SPRITE_HEART_CRACKED = [
    '0011100011100',
    '0122210122210',
    '1232221222221',
    '1222210222221',
    '1222221022221',
    '0122210222210',
    '0012221022100',
    '0001210221000',
    '0000121010000',
    '0000010100000',
    '0000001000000',
  ];

  // 15x11 Broken Split Pixel Heart (Defeat Event)
  const SPRITE_HEART_BROKEN = [
    '011100000011100',
    '122210000122210',
    '122221001222221',
    '122210000122221',
    '122221000012221',
    '012210000122210',
    '001221000012100',
    '000110000121000',
    '000011000010000',
    '000001000100000',
    '000000000000000',
  ];

  // 9x7 Pixel Crown
  const SPRITE_CROWN = [
    '100010001',
    '100111001',
    '110111011',
    '111111111',
    '112121211',
    '111111111',
    '011111110',
  ];

  // 9x9 Pixel Skull
  const SPRITE_SKULL = [
    '001111100',
    '011111110',
    '111111111',
    '110010011',
    '110010011',
    '011101110',
    '001111100',
    '001010100',
    '000000000',
  ];

  // 9x9 Pixel Trophy
  const SPRITE_TROPHY = [
    '011111110',
    '111111111',
    '101111101',
    '101111101',
    '011111110',
    '000111000',
    '000010000',
    '001111100',
    '011111110',
  ];

  function drawGridSprite(ctx, sprite, x, y, pixelSize, colorMap) {
    const rows = sprite.length;
    const cols = sprite[0].length;
    for (let r = 0; r < rows; r++) {
      const line = sprite[r];
      for (let c = 0; c < cols; c++) {
        const ch = line[c];
        if (ch === '0') continue;
        const fill = colorMap[ch];
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fillRect(x + c * pixelSize, y + r * pixelSize, pixelSize, pixelSize);
        }
      }
    }
  }

  function drawBitmapGlyph(ctx, ch, x, y, cellSize, color) {
    const glyph = BITMAP_GLYPHS[String(ch)];
    if (!glyph) return;
    const p = Math.max(2, Math.floor((cellSize * 0.6) / 7));
    const w = 5 * p;
    const h = 7 * p;
    const ox = Math.floor(x + (cellSize - w) / 2);
    const oy = Math.floor(y + (cellSize - h) / 2);

    ctx.fillStyle = color;
    for (let r = 0; r < 7; r++) {
      const row = glyph[r];
      for (let c = 0; c < 5; c++) {
        if (row[c] === '1') {
          ctx.fillRect(ox + c * p, oy + r * p, p, p);
        }
      }
    }
  }

  function drawSprite8(ctx, sprite, x, y, cellSize, colorMap) {
    const p = Math.max(2, Math.floor((cellSize * 0.72) / 8));
    const total = 8 * p;
    const ox = Math.floor(x + (cellSize - total) / 2);
    const oy = Math.floor(y + (cellSize - total) / 2);
    drawGridSprite(ctx, sprite, ox, oy, p, colorMap);
  }

  /**
   * Classic GameBoy raised beveled square tile (matches Ingame mockup).
   */
  function drawBeveledTile(ctx, x, y, size, style) {
    const b = Math.max(2, Math.floor(size * 0.1));
    ctx.fillStyle = style.bg;
    ctx.fillRect(x, y, size, size);

    // Top-left bright bevel
    ctx.fillStyle = style.hi;
    ctx.fillRect(x + 1, y + 1, size - 2, b);
    ctx.fillRect(x + 1, y + 1, b, size - 2);

    // Bottom-right dark bevel
    ctx.fillStyle = style.lo;
    ctx.fillRect(x + 1, y + size - b - 1, size - 2, b);
    ctx.fillRect(x + size - b - 1, y + 1, b, size - 2);

    // Crisp outer 1px border
    ctx.strokeStyle = style.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  }

  /**
   * Draw the giant central HUD Pixel Heart (whole, cracked, or broken in half).
   */
  function drawHudHeartCanvas(canvas, healthPercent, isBroken) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    let sprite = SPRITE_HEART_WHOLE;
    let colorMap = {
      '1': PAL.DARKEST,
      '2': PAL.LIGHTEST,
      '3': PAL.CREAM,
    };

    if (isBroken || healthPercent <= 0) {
      sprite = SPRITE_HEART_BROKEN;
      colorMap = {
        '1': PAL.DARKEST,
        '2': PAL.DARK,
        '3': PAL.LIGHT,
      };
    } else if (healthPercent < 100) {
      sprite = SPRITE_HEART_CRACKED;
      colorMap = {
        '1': PAL.DARKEST,
        '2': healthPercent >= 80 ? PAL.LIGHTEST : PAL.LIGHT,
        '3': PAL.CREAM,
      };
    }

    const p = 3;
    const w = sprite[0].length * p;
    const h = sprite.length * p;
    const ox = Math.floor((canvas.width - w) / 2);
    const oy = Math.floor((canvas.height - h) / 2);
    drawGridSprite(ctx, sprite, ox, oy, p, colorMap);
  }

  function drawIconCanvas(canvas, spriteName, color1, color2) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const map = {
      crown: SPRITE_CROWN,
      skull: SPRITE_SKULL,
      trophy: SPRITE_TROPHY,
      bomb: SPRITE_BOMB,
    };
    const sprite = map[spriteName];
    if (!sprite) return;
    const rows = sprite.length;
    const cols = sprite[0].length;
    const p = Math.max(1, Math.floor(Math.min(canvas.width / cols, canvas.height / rows)));
    const ox = Math.floor((canvas.width - cols * p) / 2);
    const oy = Math.floor((canvas.height - rows * p) / 2);
    drawGridSprite(ctx, sprite, ox, oy, p, {
      '1': color1 || PAL.LIGHTEST,
      '2': color2 || PAL.DARKEST,
    });
  }

  /**
   * Draw polyomino inside the dark #0F380F recessed bottom tray (Image 2 mockup).
   */
  function drawMiniTrayBlock(canvas, block) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!block) return;

    const pad = 8;
    const maxDim = Math.max(block.rows, block.cols, 2);
    const cellSize = Math.floor(Math.min((w - pad * 2) / maxDim, (h - pad * 2) / maxDim));
    const totalW = block.cols * cellSize;
    const totalH = block.rows * cellSize;
    const ox = Math.floor((w - totalW) / 2);
    const oy = Math.floor((h - totalH) / 2);

    for (let i = 0; i < block.cells.length; i++) {
      const r = block.cells[i][0];
      const c = block.cells[i][1];
      drawBeveledTile(ctx, ox + c * cellSize, oy + r * cellSize, cellSize, {
        bg: PAL.LIGHT,
        hi: PAL.CREAM,
        lo: PAL.DARK,
        border: PAL.DARKEST,
      });
    }
  }

  function drawDragGhostBlock(canvas, block, cellSize) {
    const pad = 4;
    canvas.width = block.cols * cellSize + pad * 2;
    canvas.height = block.rows * cellSize + pad * 2;
    canvas.style.width = canvas.width + 'px';
    canvas.style.height = canvas.height + 'px';

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < block.cells.length; i++) {
      const r = block.cells[i][0];
      const c = block.cells[i][1];
      drawBeveledTile(ctx, pad + c * cellSize, pad + r * cellSize, cellSize, {
        bg: PAL.LIGHTEST,
        hi: PAL.CREAM,
        lo: PAL.DARK,
        border: PAL.DARKEST,
      });
    }
  }

  /**
   * Animated pixel fireworks for Victory Event (Image 2 right mockup)
   */
  function drawFireworks(ctx, w, h, timeMs) {
    const bursts = [
      { cx: w * 0.16, cy: h * 0.22, phase: 0 },
      { cx: w * 0.84, cy: h * 0.2, phase: 450 },
      { cx: w * 0.15, cy: h * 0.78, phase: 900 },
      { cx: w * 0.86, cy: h * 0.76, phase: 220 },
    ];
    for (let b = 0; b < bursts.length; b++) {
      const t = ((timeMs + bursts[b].phase) % 1200) / 1200;
      const radius = 6 + t * 26;
      const rays = 8;
      ctx.fillStyle = t < 0.65 ? PAL.CREAM : PAL.LIGHTEST;
      for (let i = 0; i < rays; i++) {
        const ang = (Math.PI * 2 * i) / rays;
        const px = Math.floor(bursts[b].cx + Math.cos(ang) * radius);
        const py = Math.floor(bursts[b].cy + Math.sin(ang) * radius);
        ctx.fillRect(px, py, 3, 3);
        if (t > 0.2 && t < 0.85) {
          const px2 = Math.floor(bursts[b].cx + Math.cos(ang) * (radius * 0.55));
          const py2 = Math.floor(bursts[b].cy + Math.sin(ang) * (radius * 0.55));
          ctx.fillRect(px2, py2, 2, 2);
        }
      }
    }
  }

  root.BombScouterArt = {
    PAL: PAL,
    SPRITE_BOMB: SPRITE_BOMB,
    SPRITE_CRATER: SPRITE_CRATER,
    SPRITE_FLAG: SPRITE_FLAG,
    drawBitmapGlyph: drawBitmapGlyph,
    drawSprite8: drawSprite8,
    drawBeveledTile: drawBeveledTile,
    drawHudHeartCanvas: drawHudHeartCanvas,
    drawIconCanvas: drawIconCanvas,
    drawMiniTrayBlock: drawMiniTrayBlock,
    drawDragGhostBlock: drawDragGhostBlock,
    drawFireworks: drawFireworks,
  };
})(typeof self !== 'undefined' ? self : this);
