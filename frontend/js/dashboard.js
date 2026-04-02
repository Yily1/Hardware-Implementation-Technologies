// =============================================================
// dashboard.js — Traffic Light Control Panel (Frontend Logic)
// =============================================================
// All communication goes through api.php (PHP proxy to ESP32).
// The dashboard polls getStatus every 1.5 seconds.
// =============================================================

'use strict';

// ── API base path ─────────────────────────────────────────────
// Adjust if api.php lives in a different folder
const API = '../backend/api.php';

// ── Auto-cycle durations (ms) — mirrors ESP32 constants ───────
const CYCLE = { green: 5000, yellow: 2000, red: 5000 };

// ── Application state ─────────────────────────────────────────
let state = {
    mode:        'auto',   // 'auto' | 'manual'
    activeLight: 'green',  // 'green' | 'yellow' | 'red' | 'off'
    connected:   false,
    timerMs:     CYCLE.green,
    timerStart:  Date.now(),
    polling:     null,    // setInterval handle
    timerHandle: null,    // requestAnimationFrame handle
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
// Clock
// =============================================================
function updateClock() {
    const now = new Date();
    dom.clock.textContent = now.toLocaleTimeString('en-US', { hour12: false });
}
setInterval(updateClock, 1000);
updateClock();

// =============================================================
// Toast notification
// =============================================================
let _toastTimeout = null;
function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.add('show');
    clearTimeout(_toastTimeout);
    _toastTimeout = setTimeout(() => dom.toast.classList.remove('show'), 2800);
}

// =============================================================
// Pedestrian crossing beep (Web Audio API)
// =============================================================
let audioCtx = null;
let beepInterval = null;

function startPedestrianBeep() {
    if (beepInterval) return; // already running

    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    } catch { return; }

    beepInterval = setInterval(() => {
        const osc  = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type      = 'sine';
        osc.frequency.value  = 880;
        gain.gain.value      = 0.08;
        osc.start();
        osc.stop(audioCtx.currentTime + 0.12);
    }, 700);
}

function stopPedestrianBeep() {
    if (beepInterval) { clearInterval(beepInterval); beepInterval = null; }
}

// =============================================================
// UI rendering
// =============================================================

function renderLEDs(light) {
    // Clear all
    ['active-green', 'active-yellow', 'active-red'].forEach(cls => {
        dom.ledGreen.classList.remove(cls);
        dom.ledYellow.classList.remove(cls);
        dom.ledRed.classList.remove(cls);
    });

    if (light === 'green')  dom.ledGreen.classList.add('active-green');
    if (light === 'yellow') dom.ledYellow.classList.add('active-yellow');
    if (light === 'red')    dom.ledRed.classList.add('active-red');
}

function renderPedestrian(light) {
    const isWalk = (light === 'red'); // pedestrians walk on RED
    dom.pedStatus.textContent = isWalk ? 'WALK' : 'STOP';
    dom.pedStatus.className   = 'ped-status ' + (isWalk ? 'walk' : 'stop');
    dom.pedIcon.textContent   = isWalk ? '🚶' : '🚫';

    dom.pedAudio.classList.toggle('hidden', !isWalk);
    if (isWalk) startPedestrianBeep();
    else        stopPedestrianBeep();
}

function renderConnection(connected) {
    dom.connDot.className = 'conn-dot ' + (connected ? 'online' : 'offline');
    dom.connText.textContent  = connected ? 'CONNECTED' : 'OFFLINE';
    dom.headerBadge.textContent  = connected ? 'ONLINE' : 'OFFLINE';
    dom.headerBadge.className = 'header-badge ' + (connected ? 'badge-online' : 'badge-offline');
}

function renderMode(mode) {
    dom.modeAuto.className = 'toggle-btn' + (mode === 'auto'   ? ' active-auto'   : '');
    dom.modeManu.className = 'toggle-btn' + (mode === 'manual' ? ' active-manual' : '');

    // Disable/enable manual control buttons
    const isManual = (mode === 'manual');
    [dom.btnGreen, dom.btnYellow, dom.btnRed, dom.btnOff].forEach(btn => {
        btn.disabled = !isManual;
    });
}

function renderActiveLight(light) {
    const label = (light === 'off') ? 'ALL OFF' : light.toUpperCase();
    dom.activeDisplay.textContent = label;
    dom.activeDisplay.className   = 'stat-value ' + light;
}

// =============================================================
// Client-side countdown timer (auto mode visual only)
// =============================================================

function resetTimer(light) {
    state.timerMs    = CYCLE[light] || 5000;
    state.timerStart = Date.now();
}

function tickTimer() {
    if (state.mode === 'manual') {
        dom.timerValue.textContent = '--';
        if (dom.timerBar) dom.timerBar.style.width = '0%';
        state.timerHandle = requestAnimationFrame(tickTimer);
        return;
    }

    const elapsed  = Date.now() - state.timerStart;
    const duration = CYCLE[state.activeLight] || 5000;
    const remaining = Math.max(0, duration - elapsed);
    const pct       = ((remaining / duration) * 100).toFixed(1);

    dom.timerValue.textContent = (remaining / 1000).toFixed(1) + 's';
    if (dom.timerBar) dom.timerBar.style.width = pct + '%';

    state.timerHandle = requestAnimationFrame(tickTimer);
}

// =============================================================
// Full UI update from server data
// =============================================================

function applyServerState(data) {
    const prevLight = state.activeLight;

    state.mode        = data.mode;
    state.connected   = data.connected;
    state.activeLight = data.active_light || 'off';

    // Reset timer when light changes
    if (prevLight !== state.activeLight) {
        resetTimer(state.activeLight);
    }

    renderLEDs(state.activeLight);
    renderPedestrian(state.activeLight);
    renderConnection(state.connected);
    renderMode(state.mode);
    renderActiveLight(state.activeLight);
    renderLogs(data.logs || []);
}

// =============================================================
// Log rendering
// =============================================================

function renderLogs(logs) {
    if (!logs.length) return;
    dom.logList.innerHTML = ''; // clear and re-render

    logs.forEach(log => {
        const li = document.createElement('div');
        li.className = `log-entry ${log.active_light}`;

        const ts = new Date(log.timestamp);
        const timeStr = ts.toLocaleTimeString('en-US', { hour12: false });

        li.innerHTML = `
            <span class="log-id">#${log.id}</span>
            <span class="log-mode">${log.mode.toUpperCase()}</span>
            <span class="log-light">● ${log.active_light.toUpperCase()}</span>
            <span class="log-time">${timeStr}</span>
        `;
        dom.logList.appendChild(li);
    });
}

// =============================================================
// API calls
// =============================================================

async function fetchStatus() {
    try {
        const res  = await fetch(`${API}?action=getStatus`, { cache: 'no-store' });
        const data = await res.json();
        if (data.success) applyServerState(data);
    } catch (err) {
        // Network error — mark as disconnected but don't crash
        renderConnection(false);
    }
}

async function setMode(mode) {
    try {
        const res  = await fetch(`${API}?action=setMode&mode=${mode}`, { cache: 'no-store' });
        const data = await res.json();
        if (data.success) {
            showToast(`Mode → ${mode.toUpperCase()}`);
            await fetchStatus(); // refresh immediately
        }
    } catch (err) {
        showToast('ERROR: Could not reach server');
    }
}

async function setLight(light) {
    if (state.mode !== 'manual') {
        showToast('Switch to MANUAL mode first');
        return;
    }
    try {
        const res  = await fetch(`${API}?action=setLight&light=${light}`, { cache: 'no-store' });
        const data = await res.json();
        if (data.success) {
            showToast(`Light → ${light.toUpperCase()}`);
            await fetchStatus();
        }
    } catch (err) {
        showToast('ERROR: Could not reach server');
    }
}

// =============================================================
// Event listeners
// =============================================================

dom.modeAuto.addEventListener('click', () => setMode('auto'));
dom.modeManu.addEventListener('click', () => setMode('manual'));

dom.btnGreen.addEventListener('click',  () => setLight('green'));
dom.btnYellow.addEventListener('click', () => setLight('yellow'));
dom.btnRed.addEventListener('click',    () => setLight('red'));
dom.btnOff.addEventListener('click',    () => setLight('off'));
dom.btnEmergency.addEventListener('click', async () => {
    // Emergency: force manual mode + all off
    await setMode('manual');
    await setLight('off');
    showToast('⚠ EMERGENCY — ALL LIGHTS OFF');
});

// =============================================================
// Boot
// =============================================================

async function init() {
    await fetchStatus();           // immediate first load
    tickTimer();                   // start animation loop

    // Poll every 1.5 seconds
    state.polling = setInterval(fetchStatus, 1500);
}

init();
