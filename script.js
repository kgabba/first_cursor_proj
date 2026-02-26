/**
 * Тетрис — классическая игра на чистом JavaScript.
 * Поле 10×20, стандартные фигуры, счёт, следующая фигура, пауза.
 */

(function () {
  'use strict';

  // ----- Константы -----
  const COLS = 10;
  const ROWS = 20;
  const BLOCK_SIZE = 30;

  // Очки за 1, 2, 3, 4 линии (классическая схема)
  const LINE_POINTS = [0, 100, 300, 500, 800];
  const LINES_PER_LEVEL = 10;
  const INITIAL_FALL_MS = 1000;
  const MIN_FALL_MS = 100;

  // Цвета блоков: один тон на фигуру, приглушённая палитра
  const COLORS = [
    null,
    '#26c6da', // I — бирюза
    '#ffca28', // O — янтарь
    '#ab47bc', // T — фиолетовый
    '#ff7043', // L — оранжевый
    '#42a5f5', // J — синий
    '#66bb6a', // S — зелёный
    '#ef5350', // Z — красный
  ];

  // Формы фигур (индекс 0 не используется; 1–7 = I, O, T, L, J, S, Z)
  const SHAPES = [
    null,
    [[1, 1, 1, 1]],                                           // I
    [[1, 1], [1, 1]],                                         // O
    [[0, 1, 0], [1, 1, 1]],                                   // T
    [[1, 0, 0], [1, 1, 1]],                                   // L
    [[0, 0, 1], [1, 1, 1]],                                   // J
    [[0, 1, 1], [1, 1, 0]],                                   // S
    [[1, 1, 0], [0, 1, 1]],                                   // Z
  ];

  // ----- DOM -----
  const gameCanvas = document.getElementById('game-canvas');
  const nextCanvas = document.getElementById('next-canvas');
  const scoreEl = document.getElementById('score-value');
  const levelEl = document.getElementById('level-value');
  const linesEl = document.getElementById('lines-value');
  const btnStart = document.getElementById('btn-start');
  const btnPause = document.getElementById('btn-pause');
  const btnReset = document.getElementById('btn-reset');
  const overlay = document.getElementById('overlay');
  const overlayText = document.getElementById('overlay-text');

  const ctx = gameCanvas.getContext('2d');
  const nextCtx = nextCanvas.getContext('2d');

  // ----- Состояние игры -----
  let board = [];
  let currentPiece = null;
  let nextPiece = null;
  let score = 0;
  let level = 1;
  let lines = 0;
  let lastFall = 0;
  let fallInterval = INITIAL_FALL_MS;
  let isRunning = false;
  let isPaused = false;
  let animationId = null;

  /**
   * Создаёт пустое поле (0 = пусто, 1–7 = цвет типа фигуры).
   */
  function createBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  }

  /**
   * Возвращает случайную фигуру (объект с type, shape, x, y).
   */
  function createPiece() {
    const type = 1 + Math.floor(Math.random() * 7);
    const shape = SHAPES[type].map(row => [...row]);
    return {
      type,
      shape,
      x: Math.floor((COLS - shape[0].length) / 2),
      y: 0,
    };
  }

  /**
   * Поворачивает матрицу фигуры на 90° по часовой.
   */
  function rotateShape(shape) {
    const rows = shape.length;
    const cols = shape[0].length;
    const rotated = Array.from({ length: cols }, (_, i) =>
      Array.from({ length: rows }, (_, j) => shape[rows - 1 - j][i])
    );
    return rotated;
  }

  /**
   * Проверка столкновения фигуры с границами и с закреплёнными клетками.
   */
  function collision(piece, offsetX = 0, offsetY = 0) {
    const { shape, x, y } = piece;
    for (let row = 0; row < shape.length; row++) {
      for (let col = 0; col < shape[row].length; col++) {
        if (!shape[row][col]) continue;
        const ny = y + row + offsetY;
        const nx = x + col + offsetX;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  /**
   * Закрепляет текущую фигуру на поле и создаёт следующую.
   */
  function mergePiece() {
    if (!currentPiece) return;
    const { shape, x, y, type } = currentPiece;
    for (let row = 0; row < shape.length; row++) {
      for (let col = 0; col < shape[row].length; col++) {
        if (shape[row][col]) {
          const gy = y + row;
          const gx = x + col;
          if (gy >= 0) board[gy][gx] = type;
        }
      }
    }
    clearLines();
    currentPiece = nextPiece;
    nextPiece = createPiece();
    if (collision(currentPiece)) {
      stopGame();
      overlayText.textContent = 'Игра окончена';
      overlay.classList.remove('hidden');
      return;
    }
  }

  /**
   * Удаляет заполненные линии и начисляет очки.
   */
  function clearLines() {
    let cleared = 0;
    let newBoard = [];
    for (let row = 0; row < ROWS; row++) {
      if (board[row].every(cell => cell !== 0)) {
        cleared++;
      } else {
        newBoard.push(board[row]);
      }
    }
    while (newBoard.length < ROWS) {
      newBoard.unshift(Array(COLS).fill(0));
    }
    board = newBoard;

    if (cleared > 0) {
      score += LINE_POINTS[cleared] * level;
      lines += cleared;
      level = Math.floor(lines / LINES_PER_LEVEL) + 1;
      fallInterval = Math.max(MIN_FALL_MS, INITIAL_FALL_MS - (level - 1) * 80);
    }
    updateUI();
  }

  function updateUI() {
    scoreEl.textContent = score;
    levelEl.textContent = level;
    linesEl.textContent = lines;
  }

  /**
   * Смещение фигуры влево/вправо/вниз с проверкой коллизии.
   */
  function movePiece(dx, dy) {
    if (!currentPiece || isPaused) return;
    if (collision(currentPiece, dx, dy)) return;
    currentPiece.x += dx;
    currentPiece.y += dy;
    if (dy > 0) lastFall = performance.now();
  }

  /**
   * Поворот текущей фигуры с wall-kick (проверка после поворота).
   */
  function rotatePiece() {
    if (!currentPiece || isPaused) return;
    const rotated = rotateShape(currentPiece.shape);
    const prev = currentPiece.shape;
    currentPiece.shape = rotated;
    if (collision(currentPiece)) {
      currentPiece.shape = prev;
    }
  }

  /**
   * Жёсткое сбрасывание вниз (drop).
   */
  function hardDrop() {
    if (!currentPiece || isPaused) return;
    while (!collision(currentPiece, 0, 1)) {
      currentPiece.y++;
      score += 2;
    }
    mergePiece();
    updateUI();
  }

  /**
   * Возвращает y-координату «призрака» (куда фигура упадёт).
   */
  function ghostY() {
    if (!currentPiece) return currentPiece;
    let y = 0;
    while (!collision(currentPiece, 0, y + 1)) y++;
    return y;
  }

  /**
   * Отрисовка одной клетки: плоский блок с тонким бликом и тенью по краям.
   */
  function drawCell(context, col, row, typeId, isGhost = false) {
    const gap = 2;
    const x = col * BLOCK_SIZE + gap / 2;
    const y = row * BLOCK_SIZE + gap / 2;
    const size = BLOCK_SIZE - gap;
    const c = COLORS[typeId];
    if (!c) return;

    if (isGhost) {
      context.fillStyle = c;
      context.globalAlpha = 0.25;
      context.fillRect(x, y, size, size);
      context.globalAlpha = 1;
      context.strokeStyle = c;
      context.lineWidth = 1;
      context.globalAlpha = 0.6;
      context.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
      context.globalAlpha = 1;
      return;
    }

    context.fillStyle = c;
    context.fillRect(x, y, size, size);

    // Блик: верх и лево
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.fillRect(x, y, size, 2);
    context.fillRect(x, y, 2, size);

    // Тень: низ и право
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.fillRect(x, y + size - 2, size, 2);
    context.fillRect(x + size - 2, y, 2, size);
  }

  /**
   * Рисует игровое поле и текущую фигуру (+ призрак).
   */
  function drawBoard() {
    const w = COLS * BLOCK_SIZE;
    const h = ROWS * BLOCK_SIZE;
    ctx.fillStyle = '#0d0d12';
    ctx.fillRect(0, 0, w, h);

    // Тонкая сетка поля
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * BLOCK_SIZE, 0);
      ctx.lineTo(c * BLOCK_SIZE, h);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * BLOCK_SIZE);
      ctx.lineTo(w, r * BLOCK_SIZE);
      ctx.stroke();
    }

    // Закреплённые клетки
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const type = board[row][col];
        if (type) drawCell(ctx, col, row, type, false);
      }
    }

    // Призрак текущей фигуры
    if (currentPiece && isRunning) {
      const dropY = ghostY();
      const { shape, x, type } = currentPiece;
      for (let row = 0; row < shape.length; row++) {
        for (let col = 0; col < shape[row].length; col++) {
          if (shape[row][col]) {
            drawCell(ctx, x + col, currentPiece.y + row + dropY, type, true);
          }
        }
      }
    }

    // Текущая фигура
    if (currentPiece) {
      const { shape, x, y, type } = currentPiece;
      for (let row = 0; row < shape.length; row++) {
        for (let col = 0; col < shape[row].length; col++) {
          if (shape[row][col]) drawCell(ctx, x + col, y + row, type, false);
        }
      }
    }
  }

  /**
   * Рисует один блок в превью «следующая фигура» (тот же стиль: заливка + блик + тень).
   */
  function drawBlockAt(context, px, py, cellSize, typeId) {
    const c = COLORS[typeId];
    if (!c) return;
    context.fillStyle = c;
    context.fillRect(px, py, cellSize, cellSize);
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.fillRect(px, py, cellSize, 2);
    context.fillRect(px, py, 2, cellSize);
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.fillRect(px, py + cellSize - 2, cellSize, 2);
    context.fillRect(px + cellSize - 2, py, 2, cellSize);
  }

  /**
   * Рисует следующую фигуру в мини-канвасе (блоки в том же стиле Minecraft).
   */
  function drawNext() {
    const cellSize = 24;
    const padding = 2;
    const w = nextCanvas.width;
    const h = nextCanvas.height;
    nextCtx.fillStyle = '#0d0d12';
    nextCtx.fillRect(0, 0, w, h);

    if (!nextPiece) return;
    const { shape, type } = nextPiece;
    const offsetX = (w - shape[0].length * cellSize) / 2;
    const offsetY = (h - shape.length * cellSize) / 2;

    for (let row = 0; row < shape.length; row++) {
      for (let col = 0; col < shape[row].length; col++) {
        if (shape[row][col]) {
          const px = offsetX + col * cellSize + padding;
          const py = offsetY + row * cellSize + padding;
          drawBlockAt(nextCtx, px, py, cellSize - padding * 2, type);
        }
      }
    }
  }

  /**
   * Игровой цикл: падение по таймеру и перерисовка.
   */
  function gameLoop(now) {
    if (!isRunning) return;

    if (!isPaused && currentPiece) {
      if (now - lastFall >= fallInterval) {
        if (collision(currentPiece, 0, 1)) {
          mergePiece();
        } else {
          currentPiece.y++;
        }
        lastFall = now;
      }
    }

    drawBoard();
    drawNext();
    animationId = requestAnimationFrame(gameLoop);
  }

  function startLoop() {
    lastFall = performance.now();
    animationId = requestAnimationFrame(gameLoop);
  }

  function stopLoop() {
    if (animationId != null) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  function startGame() {
    if (isRunning) return;
    board = createBoard();
    score = 0;
    level = 1;
    lines = 0;
    fallInterval = INITIAL_FALL_MS;
    currentPiece = createPiece();
    nextPiece = createPiece();
    isRunning = true;
    isPaused = false;
    overlay.classList.add('hidden');
    btnStart.disabled = true;
    btnPause.disabled = false;
    btnPause.textContent = 'Пауза';
    updateUI();
    startLoop();
  }

  function pauseGame() {
    if (!isRunning) return;
    isPaused = !isPaused;
    btnPause.textContent = isPaused ? 'Продолжить' : 'Пауза';
    if (isPaused) {
      overlayText.textContent = 'Пауза';
      overlay.classList.remove('hidden');
    } else {
      overlay.classList.add('hidden');
    }
  }

  function stopGame() {
    isRunning = false;
    stopLoop();
    btnStart.disabled = false;
    btnPause.disabled = true;
    btnPause.textContent = 'Пауза';
  }

  function resetGame() {
    stopGame();
    board = createBoard();
    currentPiece = null;
    nextPiece = null;
    score = 0;
    level = 1;
    lines = 0;
    overlayText.textContent = 'Нажмите «Старт»';
    overlay.classList.add('hidden'); // не перекрывать экран — кнопка «Старт» должна быть кликабельна
    updateUI();
    drawBoard();
    drawNext();
  }

  // ----- Клавиатура -----
  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      movePiece(-1, 0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      movePiece(1, 0);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      movePiece(0, 1);
      score += 1;
      updateUI();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      rotatePiece();
    } else if (e.key === ' ') {
      e.preventDefault();
      hardDrop();
    }
  });

  // ----- Кнопки -----
  btnStart.addEventListener('click', startGame);
  btnPause.addEventListener('click', pauseGame);
  btnReset.addEventListener('click', resetGame);

  // Первая отрисовка
  resetGame();
})();
