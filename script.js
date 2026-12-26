const $ = id => document.getElementById(id);
const STORAGE_KEY = 'stopwatch-state';

function emptyState() {
  return {
    mode: 'stopwatch',
    stopwatch: { elapsed: 0, startedAt: null },
    timer: { duration: 0, remaining: 0, startedAt: null, finished: false }
  };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return emptyState();

    const state = emptyState();
    state.mode = saved.mode === 'timer' ? 'timer' : 'stopwatch';
    state.stopwatch.elapsed = Math.max(0, Number(saved.stopwatch?.elapsed) || 0);
    state.stopwatch.startedAt = Number.isFinite(saved.stopwatch?.startedAt)
      ? saved.stopwatch.startedAt
      : null;
    state.timer.duration = Math.max(0, Number(saved.timer?.duration) || 0);
    state.timer.remaining = Math.max(0, Number(saved.timer?.remaining) || 0);
    state.timer.startedAt = Number.isFinite(saved.timer?.startedAt)
      ? saved.timer.startedAt
      : null;
    state.timer.finished = Boolean(saved.timer?.finished);
    return state;
  } catch (error) {
    console.error('Не удалось восстановить состояние таймера:', error);
    return emptyState();
  }
}

const state = loadState();
let inputError = false;

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error('Не удалось сохранить состояние таймера:', error);
  }
}

function formatTime(centiseconds) {
  const total = Math.floor(Math.max(0, centiseconds));
  const minutes = String(Math.floor(total / 6000)).padStart(2, '0');
  const seconds = String(Math.floor(total / 100) % 60).padStart(2, '0');
  const hundredths = String(total % 100).padStart(2, '0');
  return `${minutes}:${seconds}:${hundredths}`;
}

function parseTime(value) {
  const match = value.trim().match(/^(\d+):([0-5]\d):(\d{2})$/);
  if (!match) return null;
  return (Number(match[1]) * 60 + Number(match[2])) * 100 + Number(match[3]);
}

function timerRemaining(now) {
  const timer = state.timer;
  if (timer.startedAt === null) return timer.remaining;
  return Math.max(0, timer.remaining - Math.floor((now - timer.startedAt) / 10));
}

function isRunning() {
  return state.stopwatch.startedAt !== null || state.timer.startedAt !== null;
}

function render() {
  const now = Date.now();
  const timer = state.timer;

  if (timer.startedAt !== null && timerRemaining(now) === 0) {
    timer.remaining = 0;
    timer.startedAt = null;
    timer.finished = true;
    saveState();
  }

  const stopwatchTime = state.stopwatch.elapsed +
    (state.stopwatch.startedAt === null ? 0 : Math.floor((now - state.stopwatch.startedAt) / 10));
  const currentTime = state.mode === 'timer'
    ? timerRemaining(now)
    : stopwatchTime;

  $('display').textContent = formatTime(currentTime);
  $('stopwatchTab').setAttribute('aria-selected', String(state.mode === 'stopwatch'));
  $('timerTab').setAttribute('aria-selected', String(state.mode === 'timer'));
  $('timerSettings').hidden = state.mode !== 'timer';
  $('startBtn').disabled = state.mode === 'timer'
    ? timer.startedAt !== null
    : state.stopwatch.startedAt !== null;
  $('pauseBtn').disabled = state.mode === 'timer'
    ? timer.startedAt === null
    : state.stopwatch.startedAt === null;
  $('durationInput').disabled = timer.startedAt !== null;
  $('status').textContent = state.mode === 'timer' && inputError
    ? 'Введите время в формате MM:SS:CC.'
    : state.mode === 'timer' && timer.finished ? 'Время вышло!' : '';

  if (!isRunning() && interval !== null) {
    clearInterval(interval);
    interval = null;
  }
}

let interval = null;

function ensureTicking() {
  if (interval === null) interval = setInterval(render, 10);
}

function start() {
  if (state.mode === 'stopwatch') {
    if (state.stopwatch.startedAt !== null) return;
    state.stopwatch.startedAt = Date.now();
  } else {
    const timer = state.timer;
    if (timer.startedAt !== null) return;
    const duration = parseTime($('durationInput').value);
    if (duration === null || duration === 0) {
      inputError = true;
      render();
      return;
    }
    inputError = false;
    if (duration !== timer.duration) {
      timer.duration = duration;
      timer.remaining = duration;
    }
    if (timer.finished || timer.remaining === 0) timer.remaining = timer.duration;
    timer.finished = false;
    timer.startedAt = Date.now();
  }

  saveState();
  ensureTicking();
  render();
}

function pause() {
  if (state.mode === 'stopwatch') {
    const stopwatch = state.stopwatch;
    if (stopwatch.startedAt === null) return;
    stopwatch.elapsed += Math.floor((Date.now() - stopwatch.startedAt) / 10);
    stopwatch.startedAt = null;
  } else {
    const timer = state.timer;
    if (timer.startedAt === null) return;
    timer.remaining = timerRemaining(Date.now());
    timer.startedAt = null;
  }

  saveState();
  render();
}

function reset() {
  if (state.mode === 'stopwatch') {
    state.stopwatch.elapsed = 0;
    state.stopwatch.startedAt = null;
  } else {
    state.timer.remaining = state.timer.duration;
    state.timer.startedAt = null;
    state.timer.finished = false;
  }

  saveState();
  render();
}

function setMode(mode) {
  state.mode = mode;
  saveState();
  render();
}

$('stopwatchTab').addEventListener('click', () => setMode('stopwatch'));
$('timerTab').addEventListener('click', () => setMode('timer'));
$('startBtn').addEventListener('click', start);
$('pauseBtn').addEventListener('click', pause);
$('resetBtn').addEventListener('click', reset);
$('durationInput').addEventListener('input', () => {
  const duration = parseTime($('durationInput').value);
  inputError = duration === null;
  if (duration !== null) {
    state.timer.duration = duration;
    state.timer.remaining = duration;
    state.timer.finished = false;
    saveState();
  }
  render();
});

document.addEventListener('visibilitychange', () => {
  render();
  saveState();
});
window.addEventListener('beforeunload', saveState);

if (state.timer.duration > 0) {
  $('durationInput').value = formatTime(state.timer.duration);
} else {
  const initialDuration = parseTime($('durationInput').value);
  if (initialDuration !== null) {
    state.timer.duration = initialDuration;
    state.timer.remaining = initialDuration;
  }
}

if (isRunning()) ensureTicking();
render();
