
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const elLevel = document.getElementById('info-level');
const elProgress = document.getElementById('info-progress');
const elScore = document.getElementById('info-score');
const elLife = document.getElementById('info-life');
const elName = document.getElementById('info-name');

const menu = document.getElementById('menu');
const nameInputScreen = document.getElementById('name-input');
const tutorialScreen = document.getElementById('tutorial');
const leaderboardScreen = document.getElementById('leaderboard');
const overlay = document.getElementById('overlay');
const resultScreen = document.getElementById('result');
const pauseScreen = document.getElementById('pause-screen');
const pauseButton = document.getElementById('btn-pause');

const inputName = document.getElementById('player-name');
const overlayTitle = document.getElementById('overlay-title');
const overlayText = document.getElementById('overlay-text');
const leaderboardList = document.getElementById('leaderboard-list');
const resultTitle = document.getElementById('result-title');
const resultScore = document.getElementById('result-score');
const resultRanking = document.getElementById('result-ranking');
const tutorialHole = document.getElementById('tutorial-hole');
const tutorialStatus = document.getElementById('tutorial-status');
const tutorialStartButton = document.getElementById('btn-tutorial-ok');

let tutorialCompleted = false;
let tutorialHoldTimer = null;

// ==================== CONSTANTS ====================
const ROAD_Y = H / 2;
const ROAD_HEIGHT = 80;
const HOLE_WIDTH = 70;
const HOLE_HEIGHT = 60;
const PLAYER_SIZE = 36;
const HITBOX_WIDTH = 14;
const FADE_DURATION = 500;
const MIN_HOLE_DISTANCE = 180;
const MAX_ACTIVE_HOLES = 5;
const SPAWN_AHEAD = 180;
const HOLD_PADDING = 40;
const MAX_RANKING = 5;
const STORAGE_KEY = 'ana_horu_ranking';

const LEVELS = [
  { target: 15, speed: 2.8, spawnInterval: 1100 },
  { target: 20, speed: 3.8, spawnInterval: 900 },
  { target: 25, speed: 4.8, spawnInterval: 700 },
];

// ==================== STATE ====================
let player, holes, lives, gameState;
let currentLevel, levelProgress, totalScore;
let spawnTimer, spawnInterval, playerSpeed;
let isHolding = false;
let holdX = 0, holdY = 0;
let falling = null;
let playerName = '';
let startTime = 0;

// ==================== INITIALIZATION ====================
function initGame() {
  currentLevel = 0;
  totalScore = 0;
  startLevel();
}

function startLevel() {
  const cfg = LEVELS[currentLevel];

  player = { x: 60, y: ROAD_Y, size: PLAYER_SIZE, walking: 0 };
  holes = [];
  levelProgress = 0;
  lives = 3;
  gameState = 'idle';
  startTime = 0;
  spawnTimer = 0;
  spawnInterval = cfg.spawnInterval;
  playerSpeed = cfg.speed;
  isHolding = false;
  falling = null;

  updateHUD();
}

// ==================== SCREEN CONTROL ====================
function showScreen(el) {
  [menu, nameInputScreen, tutorialScreen, leaderboardScreen, overlay, resultScreen, pauseScreen]
    .forEach(s => s.classList.add('hidden'));

  if (el) el.classList.remove('hidden');
}

function showMenu() {
  gameState = 'menu';
  pauseButton.style.display = 'none';
  isHolding = false;
  showScreen(menu);
}

// ==================== INPUT ====================
function getPointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = W / rect.width;
  const scaleY = H / rect.height;
  let cx, cy;

  if (e.touches) {
    cx = e.touches[0].clientX;
    cy = e.touches[0].clientY;
  } else {
    cx = e.clientX;
    cy = e.clientY;
  }

  return { x: (cx - rect.left) * scaleX, y: (cy - rect.top) * scaleY };
}

canvas.addEventListener('mousedown', (e) => {
  if (gameState !== 'playing') return;

  const pos = getPointerPos(e);
  isHolding = true;
  holdX = pos.x;
  holdY = pos.y;
});

window.addEventListener('mouseup', () => {
  isHolding = false;
});

canvas.addEventListener('touchstart', (e) => {
  if (gameState !== 'playing') return;

  e.preventDefault();
  const pos = getPointerPos(e);
  isHolding = true;
  holdX = pos.x;
  holdY = pos.y;
}, { passive: false });

window.addEventListener('touchend', () => {
  isHolding = false;
}, { passive: false });

window.addEventListener('touchcancel', () => {
  isHolding = false;
}, { passive: false });

function isHoleHolded(h) {
  if (!isHolding) return false;

  const top = ROAD_Y - HOLE_HEIGHT / 2;
  const bot = ROAD_Y + HOLE_HEIGHT / 2;

  return (
    holdX > h.x - HOLD_PADDING &&
    holdX < h.x + HOLE_WIDTH + HOLD_PADDING &&
    holdY > top - HOLD_PADDING &&
    holdY < bot + HOLD_PADDING
  );
}

// ==================== UPDATE ====================
function update(now, dt) {
  if (falling) {
    falling.y += falling.vy;
    falling.vy += 0.6;

    if (falling.y > H + 50) {
      falling = null;

      if (lives <= 0) {
        levelFailed();
      } else {
        player.x = -PLAYER_SIZE;
        player.walking = 0;
        holes = [];
        spawnTimer = 0;
      }
    }

    return;
  }

  player.x += playerSpeed;
  player.walking += playerSpeed * 0.15;

  spawnTimer += dt;

  if (spawnTimer > spawnInterval) {
    spawnTimer = 0;
    spawnHole();

    playerSpeed = Math.min(
      playerSpeed + 0.03,
      LEVELS[currentLevel].speed + 1.5
    );

    spawnInterval = Math.max(
      spawnInterval - 20,
      LEVELS[currentLevel].spawnInterval - 400
    );
  }

  holes.forEach(h => {
    h.holded = isHoleHolded(h);
  });

  const pLeft = player.x - HITBOX_WIDTH / 2;
  const pRight = player.x + HITBOX_WIDTH / 2;

  for (const h of holes) {
    if (h.passed) continue;

    const hLeft = h.x;
    const hRight = h.x + HOLE_WIDTH;
    const over = pRight > hLeft && pLeft < hRight;

    if (over) {
      if (!h.holded) {
        falling = {
          x: h.x + HOLE_WIDTH / 2,
          y: player.y,
          vy: 0
        };

        h.passed = true;
        h.fading = true;
        h.fadeStart = now;
        lives--;
        updateHUD();
        return;

      } else if (!h.scored) {
        h.scored = true;
        levelProgress++;
        totalScore += 10;
        updateHUD();

        if (levelProgress >= LEVELS[currentLevel].target) {
          levelComplete();
          return;
        }
      }
    }

    if (pLeft > hRight) {
      h.passed = true;
      h.fading = true;
      h.fadeStart = now;

      if (h.scored) {
        totalScore += 5;
        updateHUD();
      }
    }
  }

  holes = holes.filter(h => {
    if (!h.fading) return true;
    return (now - h.fadeStart) < FADE_DURATION;
  });

  if (player.x > W + PLAYER_SIZE) {
    player.x = -PLAYER_SIZE;
  }
}

// ==================== HOLE SPAWNING ====================
function spawnHole() {
  const active = holes.filter(h => !h.passed);

  if (active.length >= MAX_ACTIVE_HOLES) return;

  const minX = Math.max(player.x + SPAWN_AHEAD, 100);
const maxX = Math.min(
  player.x + 350,
  W - HOLE_WIDTH - 50
);

  if (minX >= maxX) return;

  let newX;
  let attempts = 0;

  do {
    newX = minX + Math.random() * (maxX - minX);
    attempts++;

    const tooClose = holes.some(h =>
      Math.abs(
        (h.x + HOLE_WIDTH / 2) -
        (newX + HOLE_WIDTH / 2)
      ) < MIN_HOLE_DISTANCE
    );

    if (!tooClose) break;

  } while (attempts < 30);

  if (attempts >= 30) return;

  holes.push({
    x: newX,
    holded: false,
    passed: false,
    scored: false,
    fading: false,
    fadeStart: 0,
    spawnTime: performance.now(),
  });
}

// ==================== DRAWING ====================
function render(now) {
  ctx.fillStyle = '#0a0e27';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(100, 150, 255, 0.15)';

  for (let i = 0; i < 30; i++) {
    ctx.fillRect((i * 137) % W, (i * 73) % H, 2, 2);
  }

  drawRoad();
  holes.forEach(h => drawHole(h, now));

  if (falling) {
    drawFallingPlayer();
  } else if (player) {
    drawPlayer();
  }
}

function drawRoad() {
  const top = ROAD_Y - ROAD_HEIGHT / 2;
  const bot = ROAD_Y + ROAD_HEIGHT / 2;

  ctx.save();
  ctx.fillStyle = '#2a3a6a';
  ctx.fillRect(0, top, W, ROAD_HEIGHT);

  ctx.strokeStyle = '#64b5ff';
  ctx.lineWidth = 2;
  ctx.shadowBlur = 10;
  ctx.shadowColor = '#64b5ff';

  ctx.beginPath();
  ctx.moveTo(0, top);
  ctx.lineTo(W, top);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, bot);
  ctx.lineTo(W, bot);
  ctx.stroke();

  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(100, 150, 255, 0.3)';
  ctx.lineWidth = 2;
  ctx.setLineDash([20, 20]);

  ctx.beginPath();
  ctx.moveTo(0, ROAD_Y);
  ctx.lineTo(W, ROAD_Y);
  ctx.stroke();

  ctx.restore();
}

function drawHole(h, now) {
  let alpha = 1;

  if (h.fading) {
    alpha = Math.max(0, 1 - (now - h.fadeStart) / FADE_DURATION);
  }

  ctx.save();
  ctx.globalAlpha = alpha;

  const hTop = ROAD_Y - HOLE_HEIGHT / 2;
  const rTop = ROAD_Y - ROAD_HEIGHT / 2;
  const rBot = ROAD_Y + ROAD_HEIGHT / 2;

  ctx.save();
  ctx.fillStyle = '#0a0e27';
  ctx.fillRect(h.x, rTop, HOLE_WIDTH, rBot - rTop);
  ctx.restore();

  if (h.holded) {
    ctx.save();
    ctx.fillStyle = '#64ff96';
    ctx.shadowBlur = 25;
    ctx.shadowColor = '#64ff96';
    ctx.fillRect(h.x, rTop, HOLE_WIDTH, rBot - rTop);

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#0a0e27';
    ctx.lineWidth = 3;

    for (let i = 0; i < HOLE_WIDTH; i += 12) {
      ctx.beginPath();
      ctx.moveTo(h.x + i, rTop);
      ctx.lineTo(h.x + i + 6, rBot);
      ctx.stroke();
    }

    ctx.fillStyle = '#0a0e27';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OK', h.x + HOLE_WIDTH / 2, ROAD_Y);

    ctx.restore();

  } else {
    const pulse = 0.5 + Math.sin(now / 150) * 0.5;

    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(h.x, hTop, HOLE_WIDTH, HOLE_HEIGHT);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = `rgba(255, 51, 102, ${0.6 + pulse * 0.4})`;
    ctx.lineWidth = 4;
    ctx.shadowBlur = 20;
    ctx.shadowColor = '#ff3366';
    ctx.strokeRect(h.x, hTop, HOLE_WIDTH, HOLE_HEIGHT);

    ctx.fillStyle = `rgba(255, 51, 102, ${0.6 + pulse * 0.4})`;
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', h.x + HOLE_WIDTH / 2, ROAD_Y);

    ctx.restore();
  }

  const age = now - h.spawnTime;

  if (age < 400) {
    ctx.save();
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 3;
    ctx.globalAlpha = (1 - age / 400) * alpha;

    ctx.beginPath();
    ctx.arc(
      h.x + HOLE_WIDTH / 2,
      ROAD_Y,
      50 + age * 0.2,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

// ==================== CHARACTER ====================
function drawHuman(x, y, walking, rotate = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotate);

  const headR = 10;
  const bodyW = 16;
  const bodyH = 22;
  const legH = 12;
  const armH = 18;
  const legOffset = Math.sin(walking) * 4;

  ctx.fillStyle = '#2a5a9a';
  ctx.shadowBlur = 8;
  ctx.shadowColor = '#64b5ff';

  ctx.fillRect(
    -bodyW / 2 + 2,
    bodyH / 2 - 2,
    5,
    legH + legOffset
  );

  ctx.fillRect(
    bodyW / 2 - 7,
    bodyH / 2 - 2,
    5,
    legH - legOffset
  );

  ctx.fillStyle = '#ffcc66';
  ctx.fillRect(-bodyW / 2 - 4, -bodyH / 2 + 2, 4, armH);
  ctx.fillRect(bodyW / 2, -bodyH / 2 + 2, 4, armH);

  ctx.fillStyle = '#4a90e2';
  ctx.shadowBlur = 15;
  ctx.shadowColor = '#4a90e2';
  ctx.fillRect(-bodyW / 2, -bodyH / 2, bodyW, bodyH);

  ctx.fillStyle = '#ffcc66';
  ctx.shadowBlur = 15;
  ctx.shadowColor = '#ffcc66';

  ctx.beginPath();
  ctx.arc(0, -bodyH / 2 - headR + 2, headR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3a2a1a';

  ctx.beginPath();
  ctx.arc(0, -bodyH / 2 - headR + 2, headR, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0a0e27';
  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.arc(-3, -bodyH / 2 - headR + 2, 1.5, 0, Math.PI * 2);
  ctx.arc(3, -bodyH / 2 - headR + 2, 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPlayer() {
  drawHuman(player.x, player.y, player.walking);
}

function drawFallingPlayer() {
  const rotate = falling.vy * 0.05;
  drawHuman(falling.x, falling.y, 0, rotate);
}

// ==================== HUD ====================
function updateHUD() {
  elLevel.textContent = `レベル: ${currentLevel + 1} / ${LEVELS.length}`;
  elProgress.textContent = `穴: ${levelProgress} / ${LEVELS[currentLevel].target}`;
  elScore.textContent = `スコア: ${totalScore}`;
  elLife.textContent = `ライフ: ${'❤️'.repeat(Math.max(0, lives))}`;
  elName.textContent = playerName ? `👤 ${playerName}` : '';
}

// ==================== LEVEL COMPLETE ====================
function levelComplete() {
  gameState = 'over';
  pauseButton.style.display = 'none';
  isHolding = false;

  if (currentLevel >= LEVELS.length - 1) {
    saveScore();
    showResult('全クリア！🎉', '#64ff96');

  } else {
    overlayTitle.textContent = `レベル ${currentLevel + 1} クリア！`;
    overlayTitle.style.color = '#ffd700';
    overlayTitle.style.textShadow = '0 0 20px #ffd700';
    overlayText.textContent = `スコア: ${totalScore}`;
    showScreen(overlay);
  }
}

function levelFailed() {
  gameState = 'over';
  pauseButton.style.display = 'none';
  isHolding = false;
  saveScore();
  showResult('ゲームオーバー', '#ff3366');
}

function showResult(title, color) {
  resultTitle.textContent = title;
  resultTitle.style.color = color;
  resultTitle.style.textShadow = `0 0 20px ${color}`;
  resultScore.textContent = `スコア: ${totalScore}`;

  const ranking = getRanking();
  resultRanking.innerHTML = '';

  if (ranking.length === 0) {
    resultRanking.innerHTML = '<div class="rank-empty">まだスコアがありません</div>';

  } else {
    ranking.forEach((entry, i) => {
      const row = document.createElement('div');
      row.className = 'rank-row';

      const isMe = entry.name === playerName && entry.score === totalScore;

      if (isMe) {
        row.style.background = 'rgba(100, 255, 150, 0.15)';
      }

      row.innerHTML = `
        <span class="rank-pos">${i + 1}.</span>
        <span class="rank-name">${escapeHtml(entry.name)}${isMe ? ' 👈' : ''}</span>
        <span class="rank-score">${entry.score}</span>
        <span class="rank-level">Lv.${entry.level}</span>
      `;

      resultRanking.appendChild(row);
    });
  }

  showScreen(resultScreen);
}

// ==================== LEADERBOARD ====================
function getRanking() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    return [];
  }
}

function saveScore() {
  if (!playerName) return;

  const ranking = getRanking();

  ranking.push({
    name: playerName,
    score: totalScore,
    level: currentLevel + 1,
    date: new Date().toISOString().slice(0, 10),
  });

  ranking.sort((a, b) => b.score - a.score);

  const top = ranking.slice(0, MAX_RANKING);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(top));
}

function renderLeaderboard() {
  const ranking = getRanking();
  leaderboardList.innerHTML = '';

  if (ranking.length === 0) {
    leaderboardList.innerHTML = '<div class="rank-empty">まだスコアがありません</div>';
    return;
  }

  ranking.forEach((entry, i) => {
    const row = document.createElement('div');
    row.className = 'rank-row';

    row.innerHTML = `
      <span class="rank-pos">${i + 1}.</span>
      <span class="rank-name">${escapeHtml(entry.name)}</span>
      <span class="rank-score">${entry.score}</span>
      <span class="rank-level">Lv.${entry.level}</span>
    `;

    leaderboardList.appendChild(row);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

// ==================== MAIN LOOP ====================
let lastTime = 0;

function loop(now) {
  const dt = Math.min(now - lastTime, 100);
  lastTime = now;

  if (gameState === 'playing') {
    update(now, dt);
  }

  // Stop rendering after the Quit button is pressed.
  if (gameState !== 'quit') {
    ctx.clearRect(0, 0, W, H);
    render(now);
    requestAnimationFrame(loop);
  }
}

// ==================== START ====================
function startPlaying() {
  const countdown = document.getElementById('countdown');

  gameState = 'countdown';
  isHolding = false;
  pauseButton.style.display = 'none';

  showScreen(null);

  let count = 3;

  countdown.textContent = count;
  countdown.classList.remove('hidden');

  const timer = setInterval(() => {
    count--;

    if (count > 0) {
      countdown.textContent = count;
    } else {
      clearInterval(timer);

      countdown.textContent = 'START!';
      countdown.style.color = '#64ff96';

      setTimeout(() => {
        countdown.classList.add('hidden');
        countdown.style.color = '';

        gameState = 'playing';
        pauseButton.style.display = 'block';

        startTime = performance.now();
        lastTime = performance.now();
        spawnTimer = 0;
      }, 600);
    }
  }, 1000);
}

// ==================== PAUSE ====================
function pauseGame() {
  if (gameState !== 'playing') return;

  gameState = 'paused';
  isHolding = false;
  pauseButton.style.display = 'none';

  showScreen(pauseScreen);
}

function resumeGame() {
  if (gameState !== 'paused') return;

  gameState = 'playing';
  lastTime = performance.now();

  showScreen(null);
  pauseButton.style.display = 'block';
}

document.getElementById('btn-pause').addEventListener('click', pauseGame);
document.getElementById('btn-resume').addEventListener('click', resumeGame);

document.getElementById('btn-pause-menu').addEventListener('click', () => {
  if (totalScore > 0) {
    saveScore();
  }
  initGame();
  showMenu();
});

// ==================== BUTTON EVENTS ====================
document.getElementById('btn-start').addEventListener('click', () => {
  showScreen(nameInputScreen);
  inputName.value = '';
  inputName.focus();
});

document.getElementById('btn-leaderboard').addEventListener('click', () => {
  renderLeaderboard();
  showScreen(leaderboardScreen);
});

// QUIT BUTTON
document.getElementById('btn-quit').addEventListener('click', () => {
  gameState = 'quit';
  isHolding = false;
  pauseButton.style.display = 'none';

  showScreen(null);

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0a0e27';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#fff';
  ctx.font = '32px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('またね！', W / 2, H / 2);
});

document.getElementById('btn-name-ok').addEventListener('click', () => {
  const name = inputName.value.trim();

  if (name === '') {
    inputName.focus();
    return;
  }

  playerName = name;
  updateHUD();

  // Reset tutorial
  tutorialCompleted = false;
  tutorialHole.classList.remove('holded');
  tutorialStatus.textContent = '穴をマウスで押し続けてください';
  tutorialStartButton.disabled = true;

  showScreen(tutorialScreen);
});

document.getElementById('btn-name-back').addEventListener('click', showMenu);

inputName.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    document.getElementById('btn-name-ok').click();
  }
});

// ==================== INTERACTIVE TUTORIAL ====================
tutorialHole.addEventListener('pointerdown', (e) => {
  e.preventDefault();

  if (tutorialCompleted) return;

  tutorialHole.setPointerCapture(e.pointerId);

  tutorialStatus.textContent = 'そのまま押し続けてください...';

  clearTimeout(tutorialHoldTimer);

  tutorialHoldTimer = setTimeout(() => {
    tutorialCompleted = true;

    tutorialHole.classList.add('holded');

    tutorialStatus.textContent = '成功！穴をふさぐことができました！';

    tutorialStartButton.disabled = false;
  }, 600);
});

tutorialHole.addEventListener('pointerup', () => {
  if (tutorialCompleted) return;

  clearTimeout(tutorialHoldTimer);

  tutorialStatus.textContent = 'もう一度、穴を押し続けてください';
});

tutorialHole.addEventListener('pointercancel', () => {
  if (tutorialCompleted) return;

  clearTimeout(tutorialHoldTimer);

  tutorialStatus.textContent = 'もう一度、穴を押し続けてください';
});

tutorialStartButton.addEventListener('click', () => {
  if (!tutorialCompleted) return;

  initGame();
  startPlaying();
});

document.getElementById('btn-leaderboard-back').addEventListener('click', showMenu);

document.getElementById('btn-leaderboard-reset').addEventListener('click', () => {
  if (confirm('ランキングをリセットしますか？')) {
    localStorage.removeItem(STORAGE_KEY);
    renderLeaderboard();
  }
});

// Level clear: Next button
document.getElementById('btn-restart').addEventListener('click', () => {
  currentLevel++;
  startLevel();
  startPlaying();
});

// Level clear: Return to menu
document.getElementById('btn-level-menu').addEventListener('click', () => {
  saveScore();
  initGame();
  showMenu();
});

// Result screen buttons
document.getElementById('btn-result-retry').addEventListener('click', () => {
  initGame();
  startPlaying();
});

document.getElementById('btn-result-menu').addEventListener('click', () => {
  initGame();
  showMenu();
});

// ==================== INITIAL STARTUP ====================
player = {
  x: 60,
  y: ROAD_Y,
  size: PLAYER_SIZE,
  walking: 0
};

holes = [];
lives = 3;
levelProgress = 0;
currentLevel = 0;
totalScore = 0;
gameState = 'menu';

updateHUD();
showMenu();
requestAnimationFrame(loop);
