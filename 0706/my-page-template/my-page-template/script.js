// ⛏️ CraftWorld — 2D Block Game with Player, Mobs & Crafting

(function() {
  'use strict';

  const BLOCK_SIZE = 32;
  const COLS = 25;
  const ROWS = 15;
  const CANVAS_W = COLS * BLOCK_SIZE;
  const CANVAS_H = ROWS * BLOCK_SIZE;

  const BLOCKS = {
    air:   { color: null, name: '空気' },
    dirt:  { color: '#8B5E3C', border: '#6B4226', pattern: 'dirt', name: '土', emoji: '🟫' },
    grass: { color: '#5D9B47', border: '#3D7A2F', pattern: 'grass', name: '草', emoji: '🟩' },
    stone: { color: '#7F7F7F', border: '#5F5F5F', pattern: 'stone', name: '石', emoji: '⬜' },
    wood:  { color: '#A0722A', border: '#7A5218', pattern: 'wood', name: '木', emoji: '🟧' },
    water: { color: '#3B8BEB', border: '#2568B5', pattern: 'water', name: '水', emoji: '🟦' },
    sand:  { color: '#E8D174', border: '#C4A84E', pattern: 'sand', name: '砂', emoji: '🟨' },
    brick: { color: '#B5651D', border: '#8B4513', pattern: 'brick', name: 'レンガ', emoji: '🧱' },
    glass: { color: '#D4F1F9', border: '#A0D8E8', pattern: 'glass', name: 'ガラス', emoji: '🥕' },
    workbench: { color: '#C8842A', border: '#8B5E14', pattern: 'workbench', name: '作業台', emoji: '🏠' },
    diamond: { color: '#4FE8E0', border: '#2AA8A0', pattern: 'diamond', name: 'ダイヤモンド', emoji: '💎' }
  };

  // ゲーム状態
  let grid = [];
  let currentBlock = 'dirt';
  let blockCount = 0;
  let canvas, ctx;
  let chickens = [];
  let pigs = [];
  let cows = [];
  let creepers = [];
  let endermen = [];
  let player = { x: 0, y: 0, vx: 0, vy: 0, onGround: false, dir: 1, frame: 0, timer: 0, attackCooldown: 0, eatCooldown: 0 };
  let keys = {};
  let life = 10;
  let maxLife = 10;
  let creeperSpawnTimer = 0;
  let endermanSpawnTimer = 0;
  let explosions = [];
  let damageFlash = 0;
  let inventory = { dirt: 0, grass: 0, stone: 0, wood: 0, water: 0, sand: 0, meat: 0 };
  const REACH = 4; // プレイヤーから何ブロック先まで届くか

  // プレイヤー設定
  const PLAYER_W = 20;
  const PLAYER_H = 30;
  const GRAVITY = 0.5;
  const JUMP_FORCE = -9;
  const MOVE_SPEED = 3;


  // ========================================
  // 初期化
  // ========================================
  function init() {
    canvas = document.getElementById('game-canvas');
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    ctx = canvas.getContext('2d');

    generateTerrain();
    spawnPlayer();
    spawnChickens(3);
    spawnPigs(2);
    spawnCows(2);
    initCrafting();
    drawPixelAvatar();

    canvas.addEventListener('click', handleClick);
    canvas.addEventListener('contextmenu', handleRightClick);
    document.addEventListener('keydown', function(e) { keys[e.key.toLowerCase()] = true; });
    document.addEventListener('keyup', function(e) { keys[e.key.toLowerCase()] = false; });

    // パレット
    document.querySelectorAll('.palette-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('.palette-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        currentBlock = btn.getAttribute('data-block');
        updateHUD();
      });
    });

    updateHUD();
  }

  function generateTerrain() {
    for (let row = 0; row < ROWS; row++) {
      grid[row] = [];
      for (let col = 0; col < COLS; col++) { grid[row][col] = 'air'; }
    }
    const heights = [];
    let h = Math.floor(ROWS * 0.6);
    for (let col = 0; col < COLS; col++) {
      h += Math.floor(Math.random() * 3) - 1;
      h = Math.max(Math.floor(ROWS * 0.4), Math.min(ROWS - 2, h));
      heights.push(h);
    }
    for (let col = 0; col < COLS; col++) {
      for (let row = heights[col]; row < ROWS; row++) {
        if (row === heights[col]) grid[row][col] = 'grass';
        else if (row < heights[col] + 3) grid[row][col] = 'dirt';
        else grid[row][col] = 'stone';
      }
    }
    // 木
    for (let i = 0; i < 3; i++) {
      const tc = Math.floor(Math.random() * (COLS - 4)) + 2;
      const ts = heights[tc];
      if (ts > 4) {
        for (let j = 1; j <= 4; j++) if (ts - j >= 0) grid[ts - j][tc] = 'wood';
        for (let dy = -2; dy <= -1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const r = ts + dy - 3, c = tc + dx;
            if (r >= 0 && c >= 0 && c < COLS && grid[r][c] === 'air') grid[r][c] = 'grass';
          }
      }
    }
    // 水たまり
    const lakeStart = Math.floor(Math.random() * (COLS - 6)) + 2;
    const lakeLen = 3 + Math.floor(Math.random() * 3);
    for (let col = lakeStart; col < lakeStart + lakeLen && col < COLS; col++) {
      grid[heights[col]][col] = 'water';
      if (Math.random() > 0.5 && heights[col] + 1 < ROWS) grid[heights[col] + 1][col] = 'water';
    }
    // 砂浜（水の周辺）
    for (let col = Math.max(0, lakeStart - 1); col <= Math.min(COLS - 1, lakeStart + lakeLen); col++) {
      if (grid[heights[col]][col] !== 'water') {
        grid[heights[col]][col] = 'sand';
        if (heights[col] + 1 < ROWS) grid[heights[col] + 1][col] = 'sand';
      }
    }
    // ランダムに砂を散りばめる
    for (let i = 0; i < 5; i++) {
      const sc = Math.floor(Math.random() * COLS);
      const sr = heights[sc] + 1 + Math.floor(Math.random() * 2);
      if (sr < ROWS) grid[sr][sc] = 'sand';
    }
    // ダイヤモンド（石層の深い部分にごくまれに生成）
    if (Math.random() < 0.3) {
      const dc = Math.floor(Math.random() * COLS);
      const dr = ROWS - 1 - Math.floor(Math.random() * 2);
      if (grid[dr][dc] === 'stone') {
        grid[dr][dc] = 'diamond';
      }
    }
  }

  function spawnPlayer() {
    const col = Math.floor(COLS / 2);
    for (let r = 0; r < ROWS; r++) {
      if (grid[r][col] !== 'air') {
        player.x = col * BLOCK_SIZE + 6;
        player.y = r * BLOCK_SIZE - PLAYER_H;
        break;
      }
    }
  }


  // ========================================
  // プレイヤー操作・物理
  // ========================================
  function updatePlayer() {
    // 移動入力
    if (keys['a'] || keys['arrowleft']) { player.vx = -MOVE_SPEED; player.dir = -1; }
    else if (keys['d'] || keys['arrowright']) { player.vx = MOVE_SPEED; player.dir = 1; }
    else { player.vx = 0; }

    // ジャンプ
    if ((keys['w'] || keys[' '] || keys['arrowup']) && player.onGround) {
      player.vy = JUMP_FORCE;
      player.onGround = false;
    }

    // 攻撃（Eキー）
    if (keys['e'] && !player.attackCooldown) {
      attackNearbyMob();
      player.attackCooldown = 20;
    }
    if (player.attackCooldown > 0) player.attackCooldown--;

    // 肉を食べる（Qキー）
    if (keys['q'] && !player.eatCooldown) {
      eatMeat();
      player.eatCooldown = 30;
    }
    if (player.eatCooldown > 0) player.eatCooldown--;

    // 重力
    player.vy += GRAVITY;
    if (player.vy > 12) player.vy = 12;

    // X移動+衝突
    player.x += player.vx;
    resolveCollisionX();

    // Y移動+衝突
    player.y += player.vy;
    player.onGround = false;
    resolveCollisionY();

    // 画面端制限
    if (player.x < 0) player.x = 0;
    if (player.x + PLAYER_W > CANVAS_W) player.x = CANVAS_W - PLAYER_W;
    if (player.y > CANVAS_H) { player.y = 0; player.vy = 0; } // 落下リセット

    // アニメーション
    player.timer++;
    if (Math.abs(player.vx) > 0) player.frame = Math.floor(player.timer / 8) % 2;
    else player.frame = 0;
  }

  function resolveCollisionX() {
    const top = Math.floor(player.y / BLOCK_SIZE);
    const bot = Math.floor((player.y + PLAYER_H - 1) / BLOCK_SIZE);
    const left = Math.floor(player.x / BLOCK_SIZE);
    const right = Math.floor((player.x + PLAYER_W - 1) / BLOCK_SIZE);
    for (let r = top; r <= bot; r++) {
      for (let c = left; c <= right; c++) {
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS && grid[r][c] !== 'air' && grid[r][c] !== 'water') {
          if (player.vx > 0) player.x = c * BLOCK_SIZE - PLAYER_W;
          else if (player.vx < 0) player.x = (c + 1) * BLOCK_SIZE;
        }
      }
    }
  }

  function resolveCollisionY() {
    const top = Math.floor(player.y / BLOCK_SIZE);
    const bot = Math.floor((player.y + PLAYER_H - 1) / BLOCK_SIZE);
    const left = Math.floor(player.x / BLOCK_SIZE);
    const right = Math.floor((player.x + PLAYER_W - 1) / BLOCK_SIZE);
    for (let r = top; r <= bot; r++) {
      for (let c = left; c <= right; c++) {
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS && grid[r][c] !== 'air' && grid[r][c] !== 'water') {
          if (player.vy > 0) { player.y = r * BLOCK_SIZE - PLAYER_H; player.vy = 0; player.onGround = true; }
          else if (player.vy < 0) { player.y = (r + 1) * BLOCK_SIZE; player.vy = 0; }
        }
      }
    }
  }

  function drawPlayer() {
    const x = Math.floor(player.x);
    const y = Math.floor(player.y);
    const d = player.dir;
    // 体
    ctx.fillStyle = '#00AADD';
    ctx.fillRect(x + 2, y + 10, 16, 14);
    // 頭
    ctx.fillStyle = '#C49A6C';
    ctx.fillRect(x + 4, y, 12, 12);
    // 髪
    ctx.fillStyle = '#44291A';
    ctx.fillRect(x + 4, y, 12, 4);
    // 目
    ctx.fillStyle = '#FFF';
    ctx.fillRect(x + (d === 1 ? 12 : 6), y + 5, 3, 3);
    ctx.fillStyle = '#2F1F14';
    ctx.fillRect(x + (d === 1 ? 13 : 7), y + 6, 2, 2);
    // 足
    ctx.fillStyle = '#555';
    if (player.frame === 1) {
      ctx.fillRect(x + 3, y + 24, 5, 6);
      ctx.fillRect(x + 12, y + 24, 5, 8);
    } else {
      ctx.fillRect(x + 3, y + 24, 5, 8);
      ctx.fillRect(x + 12, y + 24, 5, 6);
    }
    // ダメージフラッシュ
    if (damageFlash > 0) {
      ctx.fillStyle = 'rgba(255,0,0,' + (damageFlash / 20) + ')';
      ctx.fillRect(x, y, PLAYER_W, PLAYER_H);
      damageFlash--;
    }
  }


  // ========================================
  // 動物攻撃 & 肉を食べる
  // ========================================
  function attackNearbyMob() {
    const px = player.x + PLAYER_W / 2;
    const py = player.y + PLAYER_H / 2;
    const attackRange = 50;

    // ニワトリチェック
    for (let i = chickens.length - 1; i >= 0; i--) {
      const m = chickens[i];
      if (Math.abs(px - (m.x + 16)) < attackRange && Math.abs(py - (m.y + 16)) < attackRange) {
        chickens.splice(i, 1);
        inventory.meat += 1;
        showMsg('🍗 鶏肉を手に入れた！');
        updateHUD();
        return;
      }
    }
    // 豚チェック
    for (let i = pigs.length - 1; i >= 0; i--) {
      const m = pigs[i];
      if (Math.abs(px - (m.x + 16)) < attackRange && Math.abs(py - (m.y + 16)) < attackRange) {
        pigs.splice(i, 1);
        inventory.meat += 2;
        showMsg('🥩 豚肉を手に入れた！(×2)');
        updateHUD();
        return;
      }
    }
    // 牛チェック
    for (let i = cows.length - 1; i >= 0; i--) {
      const m = cows[i];
      if (Math.abs(px - (m.x + 16)) < attackRange && Math.abs(py - (m.y + 16)) < attackRange) {
        cows.splice(i, 1);
        inventory.meat += 3;
        showMsg('🥩 牛肉を手に入れた！(×3)');
        updateHUD();
        return;
      }
    }
    // エンダーマンチェック
    for (let i = endermen.length - 1; i >= 0; i--) {
      const m = endermen[i];
      if (Math.abs(px - (m.x + 16)) < attackRange && Math.abs(py - (m.y + 16)) < attackRange) {
        m.hp--;
        m.flash = 8;
        m.agro = true;
        if (m.hp <= 0) {
          endermen.splice(i, 1);
          showMsg('🟪 エンダーマンを倒した！');
        } else {
          // テレポートで逃げる
          m.x += (Math.random() > 0.5 ? 80 : -80);
          showMsg('⚔️ あと ' + m.hp + ' 回！');
        }
        updateHUD();
        return;
      }
    }
  }

  function eatMeat() {
    if (inventory.meat <= 0) { showMsg('⚠️ 肉がない！'); return; }
    if (life >= maxLife) { showMsg('💚 体力は満タン！'); return; }
    inventory.meat--;
    life = Math.min(life + 3, maxLife);
    showMsg('🍖 肉を食べた！ ❤️+3');
    updateHUD();
  }

  // ========================================
  // Mob共通ヘルパー
  // ========================================
  function findGround(col) {
    for (let r = 0; r < ROWS; r++) {
      if (grid[r][col] !== 'air') return r - 1;
    }
    return ROWS - 2;
  }

  function spawnMobAt() {
    const col = Math.floor(Math.random() * (COLS - 4)) + 2;
    const row = findGround(col);
    return { x: col * BLOCK_SIZE, y: row * BLOCK_SIZE, dir: Math.random() > 0.5 ? 1 : -1, frame: 0, timer: 0, state: 'walk', stateTimer: 50 + Math.random() * 100 };
  }

  function updateMob(mob) {
    mob.timer++;
    mob.stateTimer--;
    if (mob.stateTimer <= 0) {
      mob.state = Math.random() > 0.3 ? 'walk' : 'idle';
      mob.stateTimer = 50 + Math.random() * 100;
      if (mob.state === 'walk') mob.dir = Math.random() > 0.5 ? 1 : -1;
    }
    if (mob.state === 'walk') { mob.x += mob.dir * 0.4; mob.frame = Math.floor(mob.timer / 12) % 2; }
    else mob.frame = 0;
    if (mob.x < BLOCK_SIZE) { mob.x = BLOCK_SIZE; mob.dir = 1; }
    if (mob.x > CANVAS_W - BLOCK_SIZE * 2) { mob.x = CANVAS_W - BLOCK_SIZE * 2; mob.dir = -1; }
    const col = Math.floor(mob.x / BLOCK_SIZE);
    const groundY = findGround(col) * BLOCK_SIZE;
    if (mob.y < groundY) mob.y = Math.min(mob.y + 2, groundY);
    else mob.y = groundY;
  }

  // ========================================
  // ニワトリ 🐔
  // ========================================
  function spawnChickens(n) { chickens = []; for (let i = 0; i < n; i++) chickens.push(spawnMobAt()); }

  function drawChicken(c) {
    const x = Math.floor(c.x), y = Math.floor(c.y), d = c.dir;
    ctx.fillStyle = '#FFF';
    ctx.fillRect(x + 8, y + 12, 16, 12);
    ctx.fillRect(x + (d === 1 ? 16 : 4), y + 4, 10, 10);
    ctx.fillStyle = '#FF8C00';
    ctx.fillRect(x + (d === 1 ? 24 : 0), y + 8, 4, 3);
    ctx.fillStyle = '#000';
    ctx.fillRect(x + (d === 1 ? 22 : 6), y + 6, 2, 2);
    ctx.fillStyle = '#F33';
    ctx.fillRect(x + (d === 1 ? 18 : 8), y + 2, 4, 4);
    ctx.fillStyle = '#FF8C00';
    ctx.fillRect(x + 10, y + 24, 2, c.frame === 1 ? 6 : 8);
    ctx.fillRect(x + 18, y + 24, 2, c.frame === 1 ? 8 : 6);
  }

  // ========================================
  // 豚 🐷
  // ========================================
  function spawnPigs(n) { pigs = []; for (let i = 0; i < n; i++) pigs.push(spawnMobAt()); }

  function drawPig(p) {
    const x = Math.floor(p.x), y = Math.floor(p.y), d = p.dir;
    // 体（ピンク）
    ctx.fillStyle = '#F0A0A0';
    ctx.fillRect(x + 4, y + 8, 24, 16);
    // 頭
    ctx.fillStyle = '#F0A0A0';
    ctx.fillRect(x + (d === 1 ? 22 : -2), y + 4, 12, 14);
    // 鼻
    ctx.fillStyle = '#D07070';
    ctx.fillRect(x + (d === 1 ? 28 : -2), y + 10, 6, 5);
    ctx.fillStyle = '#8B4040';
    ctx.fillRect(x + (d === 1 ? 29 : -1), y + 11, 2, 2);
    ctx.fillRect(x + (d === 1 ? 32 : 2), y + 11, 2, 2);
    // 目
    ctx.fillStyle = '#000';
    ctx.fillRect(x + (d === 1 ? 27 : 3), y + 7, 2, 2);
    // 足
    ctx.fillStyle = '#D07070';
    ctx.fillRect(x + 6, y + 24, 4, p.frame === 1 ? 6 : 8);
    ctx.fillRect(x + 14, y + 24, 4, p.frame === 1 ? 8 : 6);
    ctx.fillRect(x + 22, y + 24, 4, p.frame === 1 ? 6 : 8);
  }

  // ========================================
  // 牛 🐄
  // ========================================
  function spawnCows(n) { cows = []; for (let i = 0; i < n; i++) cows.push(spawnMobAt()); }

  function drawCow(c) {
    const x = Math.floor(c.x), y = Math.floor(c.y), d = c.dir;
    // 体（茶色+白）
    ctx.fillStyle = '#6B3A2A';
    ctx.fillRect(x + 4, y + 6, 24, 18);
    ctx.fillStyle = '#FFF';
    ctx.fillRect(x + 8, y + 10, 10, 10);
    // 頭
    ctx.fillStyle = '#6B3A2A';
    ctx.fillRect(x + (d === 1 ? 22 : -4), y + 2, 14, 16);
    // 鼻
    ctx.fillStyle = '#AAA';
    ctx.fillRect(x + (d === 1 ? 28 : -4), y + 12, 8, 5);
    // 目
    ctx.fillStyle = '#000';
    ctx.fillRect(x + (d === 1 ? 28 : 0), y + 6, 2, 2);
    // 角
    ctx.fillStyle = '#DDD';
    ctx.fillRect(x + (d === 1 ? 24 : 4), y, 3, 4);
    ctx.fillRect(x + (d === 1 ? 30 : -2), y, 3, 4);
    // 足
    ctx.fillStyle = '#444';
    ctx.fillRect(x + 6, y + 24, 4, c.frame === 1 ? 6 : 8);
    ctx.fillRect(x + 14, y + 24, 4, c.frame === 1 ? 8 : 6);
    ctx.fillRect(x + 22, y + 24, 4, c.frame === 1 ? 6 : 8);
  }


  // ========================================
  // クリーパー 💥
  // ========================================
  function spawnCreeper() {
    const side = Math.random() > 0.5 ? 0 : COLS - 1;
    const row = findGround(side);
    creepers.push({ x: side * BLOCK_SIZE, y: row * BLOCK_SIZE, dir: side === 0 ? 1 : -1, fuse: 0, exploding: false, dead: false, flash: 0 });
  }

  function updateCreepers() {
    // スポーンタイマー
    creeperSpawnTimer++;
    if (creeperSpawnTimer > 900 && Math.random() < 0.001) {
      spawnCreeper();
      creeperSpawnTimer = 0;
    }

    creepers.forEach(function(cr) {
      if (cr.dead) return;
      // プレイヤーに向かう
      const dx = player.x - cr.x;
      cr.dir = dx > 0 ? 1 : -1;
      cr.x += cr.dir * 0.8;

      // 重力
      const col = Math.floor(cr.x / BLOCK_SIZE);
      const groundY = findGround(Math.max(0, Math.min(COLS - 1, col))) * BLOCK_SIZE;
      if (cr.y < groundY) cr.y = Math.min(cr.y + 2, groundY);
      else cr.y = groundY;

      // プレイヤーとの距離
      const dist = Math.abs(player.x - cr.x) + Math.abs(player.y - cr.y);
      if (dist < 50) {
        cr.exploding = true;
        cr.fuse++;
        cr.flash = cr.fuse % 10 < 5 ? 1 : 0;
      }

      // 爆発
      if (cr.fuse > 40) {
        cr.dead = true;
        explosions.push({ x: cr.x, y: cr.y, timer: 20 });
        // ダメージ
        if (dist < 80) {
          life -= 3;
          if (life < 0) life = 0;
          damageFlash = 20;
        }
        updateHUD();
      }
    });
    // 死んだクリーパー除去
    creepers = creepers.filter(function(cr) { return !cr.dead; });
  }

  function drawCreepers() {
    creepers.forEach(function(cr) {
      if (cr.dead) return;
      const x = Math.floor(cr.x), y = Math.floor(cr.y);
      // 体（緑）
      const bodyColor = cr.flash ? '#FFF' : '#2AAA2A';
      ctx.fillStyle = bodyColor;
      ctx.fillRect(x + 6, y + 4, 20, 20);
      // 顔
      ctx.fillStyle = '#000';
      ctx.fillRect(x + 10, y + 8, 4, 4);
      ctx.fillRect(x + 18, y + 8, 4, 4);
      ctx.fillRect(x + 12, y + 14, 8, 4);
      ctx.fillRect(x + 14, y + 18, 4, 4);
      // 足
      ctx.fillStyle = cr.flash ? '#DDD' : '#1A7A1A';
      ctx.fillRect(x + 8, y + 24, 5, 8);
      ctx.fillRect(x + 19, y + 24, 5, 8);
    });
  }

  // 爆発エフェクト
  function updateExplosions() {
    explosions.forEach(function(ex) { ex.timer--; });
    explosions = explosions.filter(function(ex) { return ex.timer > 0; });
  }

  function drawExplosions() {
    explosions.forEach(function(ex) {
      const alpha = ex.timer / 20;
      const radius = (20 - ex.timer) * 3;
      ctx.beginPath();
      ctx.arc(ex.x + 16, ex.y + 16, radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 100, 0, ' + alpha + ')';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex.x + 16, ex.y + 16, radius * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 0, ' + alpha + ')';
      ctx.fill();
    });
  }

  // ========================================
  // エンダーマン 🟪
  // ========================================
  function spawnEnderman() {
    const side = Math.random() > 0.5 ? 0 : COLS - 1;
    const row = findGround(side);
    endermen.push({ x: side * BLOCK_SIZE, y: (row - 1) * BLOCK_SIZE, dir: side === 0 ? 1 : -1, hp: 3, teleportTimer: 0, agro: false, flash: 0, dead: false });
  }

  function updateEndermen() {
    endermanSpawnTimer++;
    if (endermanSpawnTimer > 1800 && Math.random() < 0.0005) {
      spawnEnderman();
      endermanSpawnTimer = 0;
    }

    endermen.forEach(function(en) {
      if (en.dead) return;
      const dx = player.x - en.x;
      const dist = Math.abs(dx) + Math.abs(player.y - en.y);

      // プレイヤーが近いとアグロ
      if (dist < 120) en.agro = true;

      if (en.agro) {
        en.dir = dx > 0 ? 1 : -1;
        en.x += en.dir * 1.2;

        // テレポート（ランダム）
        en.teleportTimer++;
        if (en.teleportTimer > 80 && Math.random() < 0.03) {
          en.x = player.x + (Math.random() > 0.5 ? 60 : -60);
          en.teleportTimer = 0;
          en.flash = 10;
        }

        // 攻撃（プレイヤーに接触）
        if (dist < 35) {
          life -= 2;
          if (life < 0) life = 0;
          damageFlash = 15;
          en.x += en.dir * -40; // 攻撃後少し離れる
          updateHUD();
        }
      } else {
        // 非アグロ時はランダム移動
        if (Math.random() < 0.01) en.dir *= -1;
        en.x += en.dir * 0.3;
      }

      // 画面端
      if (en.x < 0) en.x = 0;
      if (en.x > CANVAS_W - BLOCK_SIZE) en.x = CANVAS_W - BLOCK_SIZE;

      // 重力
      const col = Math.floor(en.x / BLOCK_SIZE);
      const groundY = (findGround(Math.max(0, Math.min(COLS - 1, col))) - 1) * BLOCK_SIZE;
      if (en.y < groundY) en.y = Math.min(en.y + 2, groundY);
      else en.y = groundY;

      if (en.flash > 0) en.flash--;
    });

    endermen = endermen.filter(function(en) { return !en.dead; });
  }

  function drawEndermen() {
    endermen.forEach(function(en) {
      if (en.dead) return;
      const x = Math.floor(en.x), y = Math.floor(en.y);
      const bodyColor = en.flash > 0 ? '#CC44FF' : '#1A1A2E';

      // 体（細長い）
      ctx.fillStyle = bodyColor;
      ctx.fillRect(x + 10, y + 6, 12, 22);
      // 頭
      ctx.fillRect(x + 8, y - 2, 16, 10);
      // 目（紫に光る）
      ctx.fillStyle = en.agro ? '#FF00FF' : '#AA44FF';
      ctx.fillRect(x + 10, y + 1, 4, 3);
      ctx.fillRect(x + 18, y + 1, 4, 3);
      // 腕（長い）
      ctx.fillStyle = bodyColor;
      ctx.fillRect(x + 4, y + 8, 4, 18);
      ctx.fillRect(x + 24, y + 8, 4, 18);
      // 足（長い）
      ctx.fillRect(x + 11, y + 28, 4, 10);
      ctx.fillRect(x + 17, y + 28, 4, 10);

      // テレポートパーティクル
      if (en.flash > 0) {
        ctx.fillStyle = 'rgba(170, 68, 255, 0.5)';
        for (var i = 0; i < 4; i++) {
          ctx.fillRect(x + Math.random() * 32, y + Math.random() * 40, 3, 3);
        }
      }
    });
  }


  // ========================================
  // 描画
  // ========================================
  function render() {
    // 空
    const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H * 0.6);
    sky.addColorStop(0, '#78B9FF');
    sky.addColorStop(1, '#C9E8FF');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    drawClouds();

    // ブロック
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (grid[r][c] !== 'air') drawBlock(c * BLOCK_SIZE, r * BLOCK_SIZE, grid[r][c]);

    // Mob描画
    chickens.forEach(drawChicken);
    pigs.forEach(drawPig);
    cows.forEach(drawCow);
    drawCreepers();
    drawEndermen();
    drawExplosions();
    drawPlayer();
  }

  function drawBlock(x, y, type) {
    const b = BLOCKS[type];
    if (!b || !b.color) return;
    ctx.fillStyle = b.color;
    ctx.fillRect(x, y, BLOCK_SIZE, BLOCK_SIZE);
    // ハイライト/シャドウ
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x, y, BLOCK_SIZE, 3);
    ctx.fillRect(x, y, 3, BLOCK_SIZE);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(x, y + BLOCK_SIZE - 3, BLOCK_SIZE, 3);
    ctx.fillRect(x + BLOCK_SIZE - 3, y, 3, BLOCK_SIZE);
    ctx.strokeStyle = b.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, BLOCK_SIZE - 1, BLOCK_SIZE - 1);
    // パターン
    if (type === 'grass') { ctx.fillStyle = '#4A8B35'; ctx.fillRect(x, y, BLOCK_SIZE, 4); }
    if (type === 'wood') { ctx.fillStyle = 'rgba(0,0,0,0.1)'; for (let i = 0; i < 4; i++) ctx.fillRect(x, y + i * 8 + 3, BLOCK_SIZE, 1); }
    if (type === 'stone') { ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(x + 4, y + 4, 12, 8); ctx.fillRect(x + 16, y + 14, 10, 10); }
    if (type === 'diamond') { ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x + 10, y + 8, 12, 12); ctx.fillStyle = '#7FFFD4'; ctx.fillRect(x + 13, y + 11, 6, 6); }
    if (type === 'brick') { ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(x, y + 8, BLOCK_SIZE, 2); ctx.fillRect(x, y + 20, BLOCK_SIZE, 2); ctx.fillRect(x + 14, y, 2, 8); ctx.fillRect(x + 6, y + 10, 2, 10); ctx.fillRect(x + 20, y + 22, 2, 10); }
    if (type === 'glass') { ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x + 4, y + 4, 8, 8); ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.strokeRect(x + 2, y + 2, BLOCK_SIZE - 4, BLOCK_SIZE - 4); }
    if (type === 'workbench') { ctx.fillStyle = '#8B5E14'; ctx.fillRect(x, y, BLOCK_SIZE, 4); ctx.fillStyle = 'rgba(0,0,0,0.1)'; ctx.fillRect(x + 8, y + 8, 16, 16); }
  }

  function drawClouds() {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    const t = Date.now() / 5000;
    for (let i = 0; i < 4; i++) {
      const cx = ((t * 30 + i * 220) % (CANVAS_W + 100)) - 50;
      ctx.fillRect(cx, 20 + i * 22, 64, 14);
      ctx.fillRect(cx + 16, 12 + i * 22, 32, 8);
    }
  }

  // ========================================
  // クリック操作（プレイヤー周辺のみ＋インベントリ制）
  // ========================================
  function isInReach(row, col) {
    const px = Math.floor((player.x + PLAYER_W / 2) / BLOCK_SIZE);
    const py = Math.floor((player.y + PLAYER_H / 2) / BLOCK_SIZE);
    return Math.abs(col - px) <= REACH && Math.abs(row - py) <= REACH;
  }

  function handleClick(e) {
    e.preventDefault();
    const pos = getGridPos(e);
    if (!pos) return;
    if (!isInReach(pos.row, pos.col)) { showMsg('⚠️ 届かない！近づこう'); return; }
    if (grid[pos.row][pos.col] !== 'air') return;
    // 設置不可アイテム
    if (currentBlock === 'sword' || currentBlock === 'pickaxe') { showMsg('⚠️ これは設置できない！'); return; }
    if (!BLOCKS[currentBlock] || !BLOCKS[currentBlock].color) { showMsg('⚠️ これは設置できない！'); return; }
    if (inventory[currentBlock] <= 0) { showMsg('⚠️ ' + BLOCKS[currentBlock].name + 'が足りない！'); return; }
    grid[pos.row][pos.col] = currentBlock;
    inventory[currentBlock]--;
    blockCount++;
    updateHUD();
  }

  function handleRightClick(e) {
    e.preventDefault();
    const pos = getGridPos(e);
    if (!pos) return;
    if (!isInReach(pos.row, pos.col)) { showMsg('⚠️ 届かない！近づこう'); return; }
    const blockType = grid[pos.row][pos.col];
    if (blockType === 'air') return;
    grid[pos.row][pos.col] = 'air';
    inventory[blockType] = (inventory[blockType] || 0) + 1;
    updateHUD();
  }

  function getGridPos(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = CANVAS_W / rect.width, sy = CANVAS_H / rect.height;
    const col = Math.floor((e.clientX - rect.left) * sx / BLOCK_SIZE);
    const row = Math.floor((e.clientY - rect.top) * sy / BLOCK_SIZE);
    if (col >= 0 && col < COLS && row >= 0 && row < ROWS) return { row: row, col: col };
    return null;
  }


  // ========================================
  // クラフトシステム
  // ========================================
  const craftSlots = [null, null, null, null];
  const RECIPES = [
    { ingredients: { wood: 4 }, result: '🏠', name: '作業台', key: 'workbench' },
    { ingredients: { stone: 2 }, result: '⚔️', name: '石の剣', key: 'sword' },
    { ingredients: { wood: 2, stone: 2 }, result: '⛏️', name: 'ツルハシ', key: 'pickaxe' },
    { ingredients: { grass: 4 }, result: '🧱', name: 'レンガ', key: 'brick' },
    { ingredients: { sand: 3, water: 1 }, result: '🥕', name: 'ガラス', key: 'glass' }
  ];

  function initCrafting() {
    document.querySelectorAll('.craft-slot').forEach(function(slot, i) {
      slot.addEventListener('click', function() {
        if (craftSlots[i]) {
          // スロットから戻す → インベントリに返却
          inventory[craftSlots[i]]++;
          craftSlots[i] = null; slot.textContent = ''; slot.classList.remove('filled');
        } else {
          // インベントリから消費してスロットに入れる
          if (inventory[currentBlock] <= 0) { showMsg('⚠️ ' + BLOCKS[currentBlock].name + 'が足りない！'); return; }
          inventory[currentBlock]--;
          craftSlots[i] = currentBlock;
          slot.textContent = BLOCKS[currentBlock].emoji; slot.classList.add('filled');
        }
        checkRecipe();
        updateHUD();
      });
    });
    var craftBtn = document.getElementById('craft-btn');
    if (craftBtn) craftBtn.addEventListener('click', doCraft);
  }

  function checkRecipe() {
    var resultEl = document.getElementById('craft-result');
    if (!resultEl) return;
    var counts = {};
    craftSlots.forEach(function(b) { if (b) counts[b] = (counts[b] || 0) + 1; });
    var matched = null;
    RECIPES.forEach(function(r) {
      var match = true, total = 0;
      Object.keys(r.ingredients).forEach(function(k) { if ((counts[k] || 0) < r.ingredients[k]) match = false; total += r.ingredients[k]; });
      var slotCount = 0; craftSlots.forEach(function(s) { if (s) slotCount++; });
      if (slotCount !== total) match = false;
      if (match) matched = r;
    });
    if (matched) { resultEl.textContent = matched.result; resultEl.classList.add('has-item'); resultEl.setAttribute('data-recipe', matched.name); resultEl.setAttribute('data-recipe-key', matched.key); }
    else { resultEl.textContent = ''; resultEl.classList.remove('has-item'); }
  }

  function doCraft() {
    var resultEl = document.getElementById('craft-result');
    if (!resultEl || !resultEl.classList.contains('has-item')) return;
    var name = resultEl.getAttribute('data-recipe');
    var key = resultEl.getAttribute('data-recipe-key');
    craftSlots.fill(null);
    document.querySelectorAll('.craft-slot').forEach(function(s) { s.textContent = ''; s.classList.remove('filled'); });
    // インベントリに追加
    inventory[key] = (inventory[key] || 0) + 1;
    showMsg('✨ ' + name + ' をクラフトした！（持ち物に追加）');
    updateHUD();
    setTimeout(function() { resultEl.textContent = ''; resultEl.classList.remove('has-item'); }, 1500);
  }

  function showMsg(msg) {
    var el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText = 'position:fixed;top:20%;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.85);color:#FFAA00;font-family:"DotGothic16",cursive;padding:12px 24px;border:3px solid #FFAA00;font-size:1.1rem;z-index:9999;text-shadow:1px 1px 0 #000;animation:craftMsg 2s ease-out forwards;';
    document.body.appendChild(el);
    setTimeout(function() { el.remove(); }, 2000);
  }

  // ========================================
  // HUD更新
  // ========================================
  function updateHUD() {
    var display = document.getElementById('current-block-display');
    var count = document.getElementById('block-count');
    var lifeEl = document.getElementById('life-display');
    var invEl = document.getElementById('inventory-display');
    if (display) display.textContent = '選択中: ' + BLOCKS[currentBlock].emoji + ' ' + BLOCKS[currentBlock].name;
    if (count) count.textContent = '設置数: ' + blockCount;
    if (lifeEl) {
      var hearts = '';
      for (var i = 0; i < maxLife; i++) hearts += i < life ? '❤️' : '🖤';
      lifeEl.textContent = hearts;
    }
    if (invEl) {
      var craftedEmojis = { workbench: '🏠', sword: '⚔️', pickaxe: '⛏️', brick: '🧱', glass: '🥕' };
      var items = [];
      Object.keys(inventory).forEach(function(k) {
        if (inventory[k] > 0) {
          var emoji = BLOCKS[k] ? BLOCKS[k].emoji : (k === 'meat' ? '🍖' : (craftedEmojis[k] || k));
          items.push(emoji + inventory[k]);
        }
      });
      invEl.textContent = items.length > 0 ? items.join(' ') : '(空)';
    }
  }

  // ========================================
  // ピクセルアバター（スティーブ）
  // ========================================
  function drawPixelAvatar() {
    var avatar = document.getElementById('pixel-avatar');
    if (!avatar) return;
    var c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    c.style.width = '100%'; c.style.height = '100%'; c.style.imageRendering = 'pixelated';
    var a = c.getContext('2d');
    var px = ['HHHHHHHH','HHHHHHHH','HSSHSSSH','SSSSSSSS','SWSEESWS','SSSSSSSS','SSMMMHSS','SSSHHHSS'];
    var cm = { 'H':'#44291A','S':'#B87D5E','W':'#FFF','E':'#2F1F14','M':'#6B3A2A' };
    for (var r = 0; r < 8; r++) for (var col = 0; col < 8; col++) { a.fillStyle = cm[px[r][col]] || '#1a1a1a'; a.fillRect(col * 12, r * 12, 12, 12); }
    avatar.appendChild(c);
  }

  // ========================================
  // ゲームループ
  // ========================================
  function gameLoop() {
    if (life > 0) {
      updatePlayer();
      chickens.forEach(updateMob);
      pigs.forEach(updateMob);
      cows.forEach(updateMob);
      updateCreepers();
      updateEndermen();
      updateExplosions();
    }
    render();
    if (life <= 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = '#FF3333';
      ctx.font = '32px "DotGothic16", cursive';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', CANVAS_W / 2, CANVAS_H / 2);
      ctx.fillStyle = '#FFF';
      ctx.font = '16px "DotGothic16", cursive';
      ctx.fillText('Rキーでリスタート', CANVAS_W / 2, CANVAS_H / 2 + 40);
    }
    requestAnimationFrame(gameLoop);
  }

  // リスタート
  document.addEventListener('keydown', function(e) {
    if (e.key.toLowerCase() === 'r' && life <= 0) {
      life = maxLife; creepers = []; endermen = []; explosions = []; creeperSpawnTimer = 0; endermanSpawnTimer = 0;
      inventory = { dirt: 0, grass: 0, stone: 0, wood: 0, water: 0, sand: 0, meat: 0 };
      blockCount = 0;
      generateTerrain();
      spawnPlayer();
      spawnChickens(3);
      spawnPigs(2);
      spawnCows(2);
      updateHUD();
    }
  });

  // ========================================
  // 起動
  // ========================================
  window.addEventListener('load', function() { init(); requestAnimationFrame(gameLoop); });

})();
