// =============================================================
// dashboard.js
// =============================================================

'use strict';

// ── API base path ─────────────────────────────────────────────
const API = '../backend/api.php';

// ── Auto-cycle durations (ms) — edit here only ───────────────
const CYCLE = { green: 30000, yellow: 10000, red: 60000 };

// ── Application state ─────────────────────────────────────────
let state = {
    mode:          'auto',
    activeLight:   'green',
    connected:     false,
    timerMs:       CYCLE.green,
    timerStart:    null,        // null until first server response
    polling:       null,
    timerInterval: null,
    fetchPending:  false,       // prevent overlapping fetch calls
    firstLoad:     true,        // force timer reset on first server response
};

// ── DOM references ─────────────────────────────────────────────
const $ = id => document.getElementById(id);

const dom = {
    clock:         $('clock'),
    connDot:       $('conn-dot'),
    connText:      $('conn-text'),
    headerBadge:   $('header-badge'),
    modeAuto:      $('mode-auto'),
    modeManu:      $('mode-manual'),
    activeDisplay: $('active-light-display'),
    timerValue:    $('timer-value'),
    timerBar:      $('timer-bar'),
    ledRed:        $('led-red'),
    ledYellow:     $('led-yellow'),
    ledGreen:      $('led-green'),
    pedStatus:     $('ped-status'),
    pedIcon:       $('ped-icon'),
    pedAudio:      $('ped-audio-dot'),
    logList:       $('log-list'),
    toast:         $('toast'),
    btnGreen:      $('btn-green'),
    btnYellow:     $('btn-yellow'),
    btnRed:        $('btn-red'),
    btnOff:        $('btn-off'),
    btnEmergency:  $('btn-emergency'),
};

// =============================================================
// CLOCK
// =============================================================
function updateClock() {
    const now = new Date();
    dom.clock.textContent = now.toLocaleTimeString('en-US', { hour12: false });
}
setInterval(updateClock, 1000);
updateClock();

// =============================================================
// TOAST
// =============================================================
let _toastTimeout = null;
function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.add('show');
    clearTimeout(_toastTimeout);
    _toastTimeout = setTimeout(() => dom.toast.classList.remove('show'), 2800);
}

// =============================================================
// PEDESTRIAN SOUND
// =============================================================
let audioCtx     = null;
let beepInterval = null;

function startPedestrianBeep() {
    if (beepInterval) return;
    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch { return; }

    beepInterval = setInterval(() => {
        if (!audioCtx || audioCtx.state !== 'running') return;
        const osc  = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.value = 880;
        gain.gain.value     = 0.08;
        osc.start();
        osc.stop(audioCtx.currentTime + 0.12);
    }, 700);
}

function stopPedestrianBeep() {
    if (beepInterval) {
        clearInterval(beepInterval);
        beepInterval = null;
    }
}

// =============================================================
// UI RENDER
// =============================================================
function renderLEDs(light) {
    dom.ledRed.classList.remove('active-red');
    dom.ledYellow.classList.remove('active-yellow');
    dom.ledGreen.classList.remove('active-green');
    if (light === 'green')  dom.ledGreen.classList.add('active-green');
    if (light === 'yellow') dom.ledYellow.classList.add('active-yellow');
    if (light === 'red')    dom.ledRed.classList.add('active-red');
}

function renderPedestrian(light) {
    const isWalk = (light === 'red');
    dom.pedStatus.textContent = isWalk ? 'WALK' : 'STOP';
    dom.pedStatus.className   = 'ped-status ' + (isWalk ? 'walk' : 'stop');
    dom.pedIcon.textContent   = isWalk ? '🚶' : '🚫';
    dom.pedAudio.classList.toggle('hidden', !isWalk);
    if (isWalk) startPedestrianBeep();
    else        stopPedestrianBeep();
}

function renderConnection(connected) {
    dom.connDot.className       = 'conn-dot ' + (connected ? 'online' : 'offline');
    dom.connText.textContent    = connected ? 'CONNECTED' : 'OFFLINE';
    dom.headerBadge.textContent = connected ? 'ONLINE'    : 'OFFLINE';
    dom.headerBadge.className   = 'header-badge ' + (connected ? 'badge-online' : 'badge-offline');
}

function renderMode(mode) {
    dom.modeAuto.className = 'toggle-btn' + (mode === 'auto'   ? ' active-auto'   : '');
    dom.modeManu.className = 'toggle-btn' + (mode === 'manual' ? ' active-manual' : '');
    const isManual = (mode === 'manual');
    [dom.btnGreen, dom.btnYellow, dom.btnRed, dom.btnOff].forEach(b => { b.disabled = !isManual; });
}

function renderActiveLight(light) {
    dom.activeDisplay.textContent = (light === 'off') ? 'ALL OFF' : light.toUpperCase();
    dom.activeDisplay.className   = 'stat-value ' + light;
}

// =============================================================
// TIMER
// =============================================================
function startTimerUpdates() {
    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerInterval = setInterval(updateTimerDisplay, 100);
}

function updateTimerDisplay() {
    // Manual mode — show dashes
    if (state.mode === 'manual') {
        dom.timerValue.textContent = '--';
        dom.timerBar.style.width   = '0%';
        return;
    }

    // Waiting for first server response — timerStart not set yet
    if (state.timerStart === null) {
        dom.timerValue.textContent = '...';
        dom.timerBar.style.width   = '100%';
        return;
    }

    const elapsed   = Date.now() - state.timerStart;
    const remaining = Math.max(0, state.timerMs - elapsed);

    // FIX: Always write to DOM first — even at zero.
    // Previously the `return` inside the `remaining <= 0` branch
    // meant the display froze at the last non-zero tick.
    dom.timerValue.textContent = (remaining / 1000).toFixed(1) + 's';
    dom.timerBar.style.width   = ((remaining / state.timerMs) * 100).toFixed(1) + '%';

    // Nudge a fetch when we hit zero, but only once (fetchPending guards spam)
    if (remaining <= 0 && !state.fetchPending) {
        fetchStatus();
    }
}

// =============================================================
// APPLY SERVER STATE
// =============================================================
function applyServerState(data) {
    const prevLight = state.activeLight;
    const prevMode  = state.mode;

    state.mode        = data.mode;
    state.connected   = data.connected;
    state.activeLight = data.active_light || 'off';

    const lightChanged = prevLight !== state.activeLight;
    const becameAuto   = prevMode === 'manual' && state.mode === 'auto';

    // FIX: Include state.firstLoad so the very first server response
    // always anchors timerStart — even when the light matches the
    // JS default ('green'), which previously caused a silent skip.
    if (lightChanged || becameAuto || state.firstLoad) {
        state.timerMs    = CYCLE[state.activeLight] ?? CYCLE.green;
        state.timerStart = Date.now();
        state.firstLoad  = false;
    }

    renderLEDs(state.activeLight);
    renderPedestrian(state.activeLight);
    renderConnection(state.connected);
    renderMode(state.mode);
    renderActiveLight(state.activeLight);
    renderLogs(data.logs || []);
}

// =============================================================
// LOGS
// =============================================================
function renderLogs(logs) {
    if (!logs || !logs.length) {
        dom.logList.innerHTML = '<div style="color: var(--text-dim); font-size: 11px; padding: 8px 0;">No events yet...</div>';
        return;
    }
    dom.logList.innerHTML = '';
    logs.slice().reverse().forEach(log => {
        const li = document.createElement('div');
        li.className = `log-entry ${log.active_light}`;
        const ts = new Date(log.timestamp);
        li.innerHTML = `
            <span>#${log.id}</span>
            <span>${log.mode.toUpperCase()}</span>
            <span>● ${log.active_light.toUpperCase()}</span>
            <span>${ts.toLocaleTimeString('en-US', { hour12: false })}</span>
        `;
        dom.logList.appendChild(li);
    });
}

// =============================================================
// API
// =============================================================
async function fetchStatus() {
    if (state.fetchPending) return;   // never stack calls
    state.fetchPending = true;

    try {
        const res  = await fetch(`${API}?action=getStatus&_=${Date.now()}`, { cache: 'no-store' });
        const data = await res.json();
        if (data.success) {
            applyServerState(data);
        } else {
            renderConnection(false);
        }
    } catch (err) {
        console.error('Fetch error:', err);
        renderConnection(false);
    } finally {
        state.fetchPending = false;   // always release, even on error
    }
}

async function setMode(mode) {
    try {
        await fetch(`${API}?action=setMode&mode=${mode}`);
        showToast(`Mode → ${mode.toUpperCase()}`);
        await fetchStatus();
    } catch {
        showToast('Error switching mode');
    }
}

async function setLight(light) {
    if (state.mode !== 'manual') { showToast('Switch to MANUAL first'); return; }
    try {
        await fetch(`${API}?action=setLight&light=${light}`);
        showToast(`Light → ${light.toUpperCase()}`);
        await fetchStatus();
    } catch {
        showToast('Error setting light');
    }
}

// =============================================================
// EVENTS
// =============================================================
dom.modeAuto.onclick  = () => setMode('auto');
dom.modeManu.onclick  = () => setMode('manual');
dom.btnGreen.onclick  = () => setLight('green');
dom.btnYellow.onclick = () => setLight('yellow');
dom.btnRed.onclick    = () => setLight('red');
dom.btnOff.onclick    = () => setLight('off');

dom.btnEmergency.onclick = async () => {
    await setMode('manual');
    await setLight('off');
    showToast('⚠ EMERGENCY STOP');
};

// =============================================================
// INIT
// =============================================================
async function init() {
    await fetchStatus();
    startTimerUpdates();
    state.polling = setInterval(fetchStatus, 1500);
}

window.addEventListener('beforeunload', () => {
    if (state.timerInterval) clearInterval(state.timerInterval);
    if (state.polling)       clearInterval(state.polling);
    stopPedestrianBeep();
});

init();