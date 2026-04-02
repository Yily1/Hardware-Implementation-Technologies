<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
    <meta name="description" content="Smart City Traffic Light Control Panel">
    <title>NEXUS-TL // Traffic Control System</title>
    <link rel="stylesheet" href="css/style.css">
</head>
<body>

<div id="app">

    <!-- ══════════════════════════════════════════════════════
         HEADER BAR
    ═══════════════════════════════════════════════════════ -->
    <header>
        <div class="header-title">
            ⬡ NEXUS-TL // Smart Traffic Control System v2.0
        </div>
        <div class="header-meta">
            <span class="header-clock" id="clock">00:00:00</span>
            <span class="header-badge badge-offline" id="header-badge">OFFLINE</span>
        </div>
    </header>

    <!-- ══════════════════════════════════════════════════════
         MAIN CONTENT
    ═══════════════════════════════════════════════════════ -->
    <main>

        <!-- ╔══════════════════════════════════════
             ║  LEFT PANEL — Traffic Light Visual
             ╚══════════════════════════════════ -->
        <div class="panel panel-left">

            <!-- Traffic light fixture -->
            <div class="card">
                <div class="card-title">▸ Signal Unit 01 — Intersection A</div>

                <div class="traffic-light-wrap">
                    <div class="light-fixture">
                        <!-- Red LED -->
                        <div class="light-slot" id="led-red"    title="RED"></div>
                        <!-- Yellow LED -->
                        <div class="light-slot" id="led-yellow" title="YELLOW"></div>
                        <!-- Green LED -->
                        <div class="light-slot" id="led-green"  title="GREEN"></div>
                    </div>
                </div>
            </div>

            <!-- Pedestrian crossing -->
            <div class="card">
                <div class="card-title">▸ Pedestrian Crossing Status</div>
                <div class="ped-crossing">
                    <div class="ped-icon" id="ped-icon">🚫</div>
                    <div class="ped-info">
                        <div class="ped-label">PEDESTRIAN SIGNAL</div>
                        <div class="ped-status stop" id="ped-status">STOP</div>
                    </div>
                    <!-- Blinking dot shown when WALK is active (audio cue indicator) -->
                    <span class="audio-alert hidden" id="ped-audio-dot" title="Audio beep active"></span>
                </div>
            </div>

            <!-- Node info (decorative / extra context) -->
            <div class="card" style="flex: 1;">
                <div class="card-title">▸ Network Node Info</div>
                <div style="color: var(--text-dim); line-height: 1.9; font-size: 11px;">
                    <div>NODE ID&nbsp;&nbsp;&nbsp;&nbsp;: <span style="color:var(--text-secondary)">ESP32-NODE-01</span></div>
                    <div>GPIO RED&nbsp;&nbsp;&nbsp;: <span style="color:var(--neon-red)">PIN 21</span></div>
                    <div>GPIO YEL&nbsp;&nbsp;&nbsp;: <span style="color:var(--neon-yellow)">PIN 22</span></div>
                    <div>GPIO GRN&nbsp;&nbsp;&nbsp;: <span style="color:var(--neon-green)">PIN 23</span></div>
                    <div>AUTO GRN&nbsp;&nbsp;&nbsp;: <span style="color:var(--text-secondary)">5 000 ms</span></div>
                    <div>AUTO YEL&nbsp;&nbsp;&nbsp;: <span style="color:var(--text-secondary)">2 000 ms</span></div>
                    <div>AUTO RED&nbsp;&nbsp;&nbsp;: <span style="color:var(--text-secondary)">5 000 ms</span></div>
                    <div>POLL RATE&nbsp;&nbsp;: <span style="color:var(--text-secondary)">1 500 ms</span></div>
                </div>
            </div>

        </div><!-- /panel-left -->


        <!-- ╔══════════════════════════════════════
             ║  RIGHT PANEL — Controls & Status
             ╚══════════════════════════════════ -->
        <div class="panel-right">

            <!-- ── Status row ─────────────────────────────── -->
            <div class="status-row">

                <!-- Connection status -->
                <div class="card">
                    <div class="card-title">▸ Connection</div>
                    <div style="margin-top: 6px;">
                        <span class="conn-dot offline" id="conn-dot"></span>
                        <span id="conn-text" style="font-family: var(--font-display); font-size: 12px; letter-spacing: 0.12em;">OFFLINE</span>
                    </div>
                    <div style="color: var(--text-dim); margin-top: 6px; font-size: 10px;">
                        TARGET: <?= defined('ESP32_IP') ? ESP32_IP : '192.168.1.100' ?>
                    </div>
                </div>

                <!-- Active light -->
                <div class="card">
                    <div class="card-title">▸ Active Signal</div>
                    <div class="stat-value green" id="active-light-display">GREEN</div>
                </div>

                <!-- Timer countdown -->
                <div class="card">
                    <div class="card-title">▸ Next Change</div>
                    <div class="stat-value" id="timer-value" style="color: var(--neon-cyan); text-shadow: var(--glow-cyan);">
                        5.0s
                    </div>
                    <!-- progress bar -->
                    <div style="height: 3px; background: var(--border); border-radius: 2px; margin-top: 8px; overflow:hidden;">
                        <div id="timer-bar" style="height:100%; width:100%; background: var(--neon-cyan); border-radius:2px; transition: width 0.1s linear; box-shadow: var(--glow-cyan);"></div>
                    </div>
                </div>

            </div><!-- /status-row -->


            <!-- ── Mode + Controls row ────────────────────── -->
            <div class="controls-row">

                <!-- Mode toggle -->
                <div class="card">
                    <div class="card-title">▸ Operation Mode</div>
                    <div class="mode-toggle">
                        <button class="toggle-btn active-auto" id="mode-auto">AUTO</button>
                        <button class="toggle-btn" id="mode-manual">MANUAL</button>
                    </div>
                    <div style="color: var(--text-dim); font-size: 10px; margin-top: 8px; line-height: 1.6;">
                        AUTO cycles automatically.<br>
                        Switch to MANUAL to override.
                    </div>
                </div>

                <!-- Control buttons -->
                <div class="card">
                    <div class="card-title">▸ Manual Light Control</div>
                    <div class="btn-grid">
                        <button class="ctrl-btn btn-green"  id="btn-green"  disabled>🟢 GREEN ON</button>
                        <button class="ctrl-btn btn-yellow" id="btn-yellow" disabled>🟡 YELLOW ON</button>
                        <button class="ctrl-btn btn-red"    id="btn-red"    disabled>🔴 RED ON</button>
                        <button class="ctrl-btn btn-off"    id="btn-off"    disabled>⬛ ALL OFF</button>
                    </div>
                </div>

            </div><!-- /controls-row -->


            <!-- ── Emergency button ───────────────────────── -->
            <div style="padding: 0 0 2px 0;">
                <button class="ctrl-btn btn-emergency" id="btn-emergency">
                    ⚠ EMERGENCY STOP — KILL ALL LIGHTS
                </button>
            </div>


            <!-- ── Activity log ───────────────────────────── -->
            <div class="card log-card">
                <div class="card-title">▸ Activity Log — Last 20 Events</div>
                <div id="log-list">
                    <div style="color: var(--text-dim); font-size: 11px; padding: 8px 0;">
                        Waiting for data...
                    </div>
                </div>
            </div>

        </div><!-- /panel-right -->

    </main><!-- /main -->

</div><!-- /#app -->

<!-- Toast notification -->
<div id="toast"></div>

<script src="js/dashboard.js"></script>
</body>
</html>
