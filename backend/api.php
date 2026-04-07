<?php
// =============================================================
// api.php — Traffic Light Control System Backend API
// =============================================================
// Endpoints (GET or POST):
//   api.php?action=getStatus   → current mode, light, recent logs
//   api.php?action=setMode     → params: mode=auto|manual
//   api.php?action=setLight    → params: light=green|yellow|red|off
// =============================================================

// ── Headers ──────────────────────────────────────────────────
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

// Handle pre-flight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit; }

// ── Dependencies ─────────────────────────────────────────────
require_once __DIR__ . '/db.php';

// ── ESP32 Configuration ──────────────────────────────────────
// Change this to your ESP32's IP address on your local network.
define('ESP32_IP',      '172.20.10.12');
define('ESP32_PORT',    80);
define('ESP32_TIMEOUT', 2); // seconds; keep short so UI stays responsive

// =============================================================
// Helper: send an HTTP GET request to the ESP32
// =============================================================
function esp32Request(string $path): array {
    $url = 'http://' . ESP32_IP . ':' . ESP32_PORT . $path;

    $ctx = stream_context_create([
        'http' => [
            'timeout' => ESP32_TIMEOUT,
            'method'  => 'GET',
        ]
    ]);

    $raw = @file_get_contents($url, false, $ctx);

    if ($raw === false) {
        return ['connected' => false, 'error' => 'ESP32 unreachable'];
    }

    $json = json_decode($raw, true);
    if ($json === null) {
        return ['connected' => false, 'error' => 'Invalid JSON from ESP32'];
    }

    $json['connected'] = true;
    return $json;
}

// =============================================================
// Helper: update the settings table (always id = 1)
// =============================================================
function updateSettings(mysqli $db, string $mode, string $light): void {
    $stmt = $db->prepare(
        'UPDATE settings SET mode = ?, current_light = ? WHERE id = 1'
    );
    $stmt->bind_param('ss', $mode, $light);
    $stmt->execute();
    $stmt->close();
}

// =============================================================
// Helper: write a log row
// =============================================================
function writeLog(mysqli $db, string $mode, string $light): void {
    $stmt = $db->prepare(
        'INSERT INTO logs (mode, active_light) VALUES (?, ?)'
    );
    $stmt->bind_param('ss', $mode, $light);
    $stmt->execute();
    $stmt->close();
}

// =============================================================
// Helper: read current settings from DB
// =============================================================
function readSettings(mysqli $db): array {
    $result = $db->query('SELECT mode, current_light FROM settings WHERE id = 1 LIMIT 1');
    if ($row = $result->fetch_assoc()) {
        return $row;
    }
    // Fallback defaults
    return ['mode' => 'auto', 'current_light' => 'green'];
}

// =============================================================
// Helper: read recent logs (last 20)
// =============================================================
function readLogs(mysqli $db): array {
    $result = $db->query(
        'SELECT id, mode, active_light, timestamp
         FROM logs
         ORDER BY id DESC
         LIMIT 20'
    );
    $logs = [];
    while ($row = $result->fetch_assoc()) {
        $logs[] = $row;
    }
    return $logs;
}

// =============================================================
// Route the request
// =============================================================
$action = $_GET['action'] ?? $_POST['action'] ?? '';
$db     = getDB();

switch ($action) {

    // ----------------------------------------------------------
    // GET STATUS — called by the dashboard every 1-2 seconds
    // ----------------------------------------------------------
    case 'getStatus':
        $settings = readSettings($db);
        $logs     = readLogs($db);

        // Try to reach the ESP32 for live data
        $esp32 = esp32Request('/status');

        // If ESP32 responded, trust its state and sync DB
        if ($esp32['connected']) {
            $liveMode  = $esp32['mode']         ?? $settings['mode'];
            $liveLight = $esp32['active_light']  ?? $settings['current_light'];

            // Sync DB if ESP32 state drifted (e.g. auto-cycle changed the light)
            if ($liveMode !== $settings['mode'] || $liveLight !== $settings['current_light']) {
                updateSettings($db, $liveMode, $liveLight);
                writeLog($db, $liveMode, $liveLight);
                $settings = ['mode' => $liveMode, 'current_light' => $liveLight];
                $logs     = readLogs($db); // refresh logs
            }
        }

        echo json_encode([
            'success'      => true,
            'mode'         => $settings['mode'],
            'active_light' => $settings['current_light'],
            'connected'    => $esp32['connected'],
            'esp32_status' => $esp32['status'] ?? 'unknown',
            'logs'         => $logs,
        ]);
        break;

    // ----------------------------------------------------------
    // SET MODE — switch between AUTO and MANUAL
    // ----------------------------------------------------------
    case 'setMode':
        $mode = strtolower(trim($_GET['mode'] ?? $_POST['mode'] ?? ''));

        if (!in_array($mode, ['auto', 'manual'], true)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid mode. Use auto or manual.']);
            break;
        }

        // Tell the ESP32
        $esp32 = esp32Request('/control?mode=' . $mode);

        // Get current light from DB
        $settings     = readSettings($db);
        $currentLight = $settings['current_light'];

        // Persist to DB
        updateSettings($db, $mode, $currentLight);
        writeLog($db, $mode, $currentLight);

        echo json_encode([
            'success'   => true,
            'mode'      => $mode,
            'connected' => $esp32['connected'],
            'message'   => 'Mode switched to ' . strtoupper($mode),
        ]);
        break;

    // ----------------------------------------------------------
    // SET LIGHT — manual light control
    // ----------------------------------------------------------
    case 'setLight':
        $light = strtolower(trim($_GET['light'] ?? $_POST['light'] ?? ''));

        if (!in_array($light, ['green', 'yellow', 'red', 'off'], true)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid light. Use green, yellow, red, or off.']);
            break;
        }

        // Build ESP32 path
        if ($light === 'off') {
            $esp32Path = '/control?alloff=1';
        } else {
            $esp32Path = '/control?light=' . $light;
        }

        $esp32    = esp32Request($esp32Path);
        $settings = readSettings($db);

        // Persist
        updateSettings($db, $settings['mode'], $light);
        writeLog($db, $settings['mode'], $light);

        echo json_encode([
            'success'      => true,
            'active_light' => $light,
            'connected'    => $esp32['connected'],
            'message'      => 'Light set to ' . strtoupper($light),
        ]);
        break;

    // ----------------------------------------------------------
    // Unknown action
    // ----------------------------------------------------------
    default:
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error'   => 'Unknown action. Valid actions: getStatus, setMode, setLight',
        ]);
        break;
}

$db->close();
