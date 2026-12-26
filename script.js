const elements = {
  display: document.getElementById('display'),
  stopwatchTab: document.getElementById('stopwatchTab'),
  timerTab: document.getElementById('timerTab'),
  timerSettings: document.getElementById('timerSettings'),
  durationInput: document.getElementById('durationInput'),
  startButton: document.getElementById('startBtn'),
  pauseButton: document.getElementById('pauseBtn'),
  resetButton: document.getElementById('resetBtn'),
  status: document.getElementById('status'),
  themeButton: document.getElementById('themeButton')
};

const STORAGE_KEY = 'stopwatch-state';
const THEME_STORAGE_KEY = 'stopwatch-theme';
const MILLISECONDS_PER_CENTISECOND = 10;
const CENTISECONDS_PER_SECOND = 100;
const CENTISECONDS_PER_MINUTE = 60 * CENTISECONDS_PER_SECOND;

function createInitialState() {
  return {
    mode: 'stopwatch',
    stopwatch: {
      elapsedCentiseconds: 0,
      startedAtMs: null
    },
    timer: {
      durationCentiseconds: 0,
      remainingCentiseconds: 0,
      startedAtMs: null,
      isFinished: false
    }
  };
}

function readNonNegativeNumber(value) {
  const number = Number(value);
  if (Number.isFinite(number) && number >= 0) return number;
  return 0;
}

function readStartTime(value) {
  if (Number.isFinite(value)) return value;
  return null;
}

function loadState() {
  try {
    const savedText = localStorage.getItem(STORAGE_KEY);
    if (savedText === null) return createInitialState();

    const saved = JSON.parse(savedText);
    const state = createInitialState();
    if (!saved) return state;

    state.mode = saved.mode === 'timer' ? 'timer' : 'stopwatch';

    const savedStopwatch = saved.stopwatch || {};
    state.stopwatch.elapsedCentiseconds = readNonNegativeNumber(
      savedStopwatch.elapsedCentiseconds ?? savedStopwatch.elapsed
    );
    state.stopwatch.startedAtMs = readStartTime(
      savedStopwatch.startedAtMs ?? savedStopwatch.startedAt
    );

    const savedTimer = saved.timer || {};
    state.timer.durationCentiseconds = readNonNegativeNumber(
      savedTimer.durationCentiseconds ?? savedTimer.duration
    );
    state.timer.remainingCentiseconds = readNonNegativeNumber(
      savedTimer.remainingCentiseconds ?? savedTimer.remaining
    );
    state.timer.startedAtMs = readStartTime(
      savedTimer.startedAtMs ?? savedTimer.startedAt
    );
    state.timer.isFinished = Boolean(savedTimer.isFinished ?? savedTimer.finished);

    return state;
  } catch (error) {
    console.error('Не удалось восстановить состояние таймера:', error);
    return createInitialState();
  }
}

const state = loadState();
let timerTickInterval = null;
let hasInputError = false;
let currentTheme = loadTheme();

function loadTheme() {
  try {
    if (localStorage.getItem(THEME_STORAGE_KEY) === 'dark') return 'dark';
  } catch (error) {
    console.error('Не удалось восстановить тему:', error);
  }
  return 'light';
}

function applyTheme() {
  const isDarkTheme = currentTheme === 'dark';
  document.body.dataset.theme = currentTheme;
  elements.themeButton.textContent = isDarkTheme ? 'Светлая тема' : 'Тёмная тема';
  elements.themeButton.setAttribute('aria-pressed', String(isDarkTheme));
}

function toggleTheme() {
  if (currentTheme === 'dark') {
    currentTheme = 'light';
  } else {
    currentTheme = 'dark';
  }

  applyTheme();
  try {
    localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
  } catch (error) {
    console.error('Не удалось сохранить тему:', error);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error('Не удалось сохранить состояние таймера:', error);
  }
}

function formatTime(centiseconds) {
  const total = Math.floor(Math.max(0, centiseconds));
  const minutes = Math.floor(total / CENTISECONDS_PER_MINUTE);
  const seconds = Math.floor(total / CENTISECONDS_PER_SECOND) % 60;
  const hundredths = total % CENTISECONDS_PER_SECOND;

  return [
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
    String(hundredths).padStart(2, '0')
  ].join(':');
}

function parseTimeInput(value) {
  const match = value.trim().match(/^(\d+):([0-5]\d):(\d{2})$/);
  if (!match) return null;

  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  const hundredths = Number(match[3]);

  return (minutes * 60 + seconds) * CENTISECONDS_PER_SECOND + hundredths;
}

function getStopwatchTime(now) {
  const stopwatch = state.stopwatch;
  if (stopwatch.startedAtMs === null) return stopwatch.elapsedCentiseconds;

  const elapsedMs = now - stopwatch.startedAtMs;
  return stopwatch.elapsedCentiseconds +
    Math.floor(elapsedMs / MILLISECONDS_PER_CENTISECOND);
}

function getTimerTimeRemaining(now) {
  const timer = state.timer;
  if (timer.startedAtMs === null) return timer.remainingCentiseconds;

  const elapsedMs = now - timer.startedAtMs;
  const elapsedCentiseconds = Math.floor(elapsedMs / MILLISECONDS_PER_CENTISECOND);
  return Math.max(0, timer.remainingCentiseconds - elapsedCentiseconds);
}

function isAnyClockRunning() {
  return state.stopwatch.startedAtMs !== null ||
    state.timer.startedAtMs !== null;
}

function finishTimerIfTimeIsUp(now) {
  const timer = state.timer;
  if (timer.startedAtMs === null) return;
  if (getTimerTimeRemaining(now) > 0) return;

  timer.remainingCentiseconds = 0;
  timer.startedAtMs = null;
  timer.isFinished = true;
  saveState();
}

function updatePage() {
  const now = Date.now();
  finishTimerIfTimeIsUp(now);

  let timeToDisplay;
  if (state.mode === 'timer') {
    timeToDisplay = getTimerTimeRemaining(now);
  } else {
    timeToDisplay = getStopwatchTime(now);
  }

  elements.display.textContent = formatTime(timeToDisplay);
  elements.stopwatchTab.setAttribute(
    'aria-selected',
    String(state.mode === 'stopwatch')
  );
  elements.timerTab.setAttribute(
    'aria-selected',
    String(state.mode === 'timer')
  );
  elements.timerSettings.hidden = state.mode !== 'timer';

  let currentClockIsRunning;
  if (state.mode === 'timer') {
    currentClockIsRunning = state.timer.startedAtMs !== null;
  } else {
    currentClockIsRunning = state.stopwatch.startedAtMs !== null;
  }

  elements.startButton.disabled = currentClockIsRunning;
  elements.pauseButton.disabled = !currentClockIsRunning;
  elements.durationInput.disabled = state.timer.startedAtMs !== null;

  if (state.mode === 'timer' && hasInputError) {
    elements.status.textContent = 'Введите время в формате MM:SS:CC.';
  } else if (state.mode === 'timer' && state.timer.isFinished) {
    elements.status.textContent = 'Время вышло!';
  } else {
    elements.status.textContent = '';
  }

  if (!isAnyClockRunning() && timerTickInterval !== null) {
    clearInterval(timerTickInterval);
    timerTickInterval = null;
  }
}

function startPageUpdates() {
  if (timerTickInterval === null) {
    timerTickInterval = setInterval(updatePage, 10);
  }
}

function startStopwatch() {
  const stopwatch = state.stopwatch;
  if (stopwatch.startedAtMs !== null) return;

  stopwatch.startedAtMs = Date.now();
}

function startTimer() {
  const timer = state.timer;
  if (timer.startedAtMs !== null) return;

  const enteredDuration = parseTimeInput(elements.durationInput.value);
  if (enteredDuration === null || enteredDuration === 0) {
    hasInputError = true;
    updatePage();
    return;
  }

  hasInputError = false;
  if (enteredDuration !== timer.durationCentiseconds) {
    timer.durationCentiseconds = enteredDuration;
    timer.remainingCentiseconds = enteredDuration;
  }

  if (timer.isFinished || timer.remainingCentiseconds === 0) {
    timer.remainingCentiseconds = timer.durationCentiseconds;
  }

  timer.isFinished = false;
  timer.startedAtMs = Date.now();
}

function startCurrentClock() {
  if (state.mode === 'timer') {
    startTimer();
  } else {
    startStopwatch();
  }

  if (isAnyClockRunning()) {
    saveState();
    startPageUpdates();
  }
  updatePage();
}

function pauseCurrentClock() {
  if (state.mode === 'timer') {
    const timer = state.timer;
    if (timer.startedAtMs === null) return;

    timer.remainingCentiseconds = getTimerTimeRemaining(Date.now());
    timer.startedAtMs = null;
  } else {
    const stopwatch = state.stopwatch;
    if (stopwatch.startedAtMs === null) return;

    stopwatch.elapsedCentiseconds = getStopwatchTime(Date.now());
    stopwatch.startedAtMs = null;
  }

  saveState();
  updatePage();
}

function resetCurrentClock() {
  if (state.mode === 'timer') {
    state.timer.remainingCentiseconds = state.timer.durationCentiseconds;
    state.timer.startedAtMs = null;
    state.timer.isFinished = false;
  } else {
    state.stopwatch.elapsedCentiseconds = 0;
    state.stopwatch.startedAtMs = null;
  }

  saveState();
  updatePage();
}

function changeMode(mode) {
  state.mode = mode;
  saveState();
  updatePage();
}

function handleDurationInput() {
  const enteredDuration = parseTimeInput(elements.durationInput.value);
  hasInputError = enteredDuration === null;

  if (enteredDuration !== null) {
    state.timer.durationCentiseconds = enteredDuration;
    state.timer.remainingCentiseconds = enteredDuration;
    state.timer.isFinished = false;
    saveState();
  }

  updatePage();
}

function handleTabVisibilityChange() {
  updatePage();
  saveState();
}

function showSavedTimerDuration() {
  if (state.timer.durationCentiseconds > 0) {
    elements.durationInput.value = formatTime(state.timer.durationCentiseconds);
    return;
  }

  const initialDuration = parseTimeInput(elements.durationInput.value);
  if (initialDuration === null) return;

  state.timer.durationCentiseconds = initialDuration;
  state.timer.remainingCentiseconds = initialDuration;
}

elements.stopwatchTab.addEventListener('click', () => changeMode('stopwatch'));
elements.timerTab.addEventListener('click', () => changeMode('timer'));
elements.startButton.addEventListener('click', startCurrentClock);
elements.pauseButton.addEventListener('click', pauseCurrentClock);
elements.resetButton.addEventListener('click', resetCurrentClock);
elements.durationInput.addEventListener('input', handleDurationInput);
elements.themeButton.addEventListener('click', toggleTheme);
document.addEventListener('visibilitychange', handleTabVisibilityChange);
window.addEventListener('beforeunload', saveState);

applyTheme();
showSavedTimerDuration();
if (isAnyClockRunning()) startPageUpdates();
updatePage();
