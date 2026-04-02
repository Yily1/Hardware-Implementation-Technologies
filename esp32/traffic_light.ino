// =============================================================
// traffic_light.ino — ESP32 Traffic Light Controller
// =============================================================
// Hardware:
//   GPIO 23 → 220Ω resistor → Green  LED anode  (cathode → GND)
//   GPIO 22 → 220Ω resistor → Yellow LED anode  (cathode → GND)
//   GPIO 21 → 220Ω resistor → Red    LED anode  (cathode → GND)
//
// WiFi:  Edit WIFI_SSID and WIFI_PASS below.
// After upload open the Serial Monitor (115200 baud) to see the IP.
// =============================================================

#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>   // Install via Library Manager: "ArduinoJson" by Benoit Blanchon

// ── WiFi credentials ─────────────────────────────────────────
const char* WIFI_SSID = "YOUR_WIFI_SSID";   // ← change this
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD"; // ← change this

// ── GPIO pin definitions ──────────────────────────────────────
const int PIN_GREEN  = 23;
const int PIN_YELLOW = 22;
const int PIN_RED    = 21;

// ── Auto-cycle durations (milliseconds) ──────────────────────
const unsigned long DUR_GREEN  = 5000;
const unsigned long DUR_YELLOW = 2000;
const unsigned long DUR_RED    = 5000;

// ── System state ─────────────────────────────────────────────
enum Mode  { MODE_AUTO, MODE_MANUAL };
enum Light { LIGHT_GREEN, LIGHT_YELLOW, LIGHT_RED, LIGHT_OFF };

Mode  currentMode  = MODE_AUTO;
Light currentLight = LIGHT_GREEN;

unsigned long lastChangeMs = 0; // timestamp of last auto-cycle step

// ── Web server on port 80 ─────────────────────────────────────
WebServer server(80);

// =============================================================
// LED helpers
// =============================================================

void allOff() {
    digitalWrite(PIN_GREEN,  LOW);
    digitalWrite(PIN_YELLOW, LOW);
    digitalWrite(PIN_RED,    LOW);
}

void setLight(Light light) {
    allOff();
    currentLight = light;
    switch (light) {
        case LIGHT_GREEN:  digitalWrite(PIN_GREEN,  HIGH); break;
        case LIGHT_YELLOW: digitalWrite(PIN_YELLOW, HIGH); break;
        case LIGHT_RED:    digitalWrite(PIN_RED,    HIGH); break;
        case LIGHT_OFF:    /* already off */               break;
    }
}

// =============================================================
// String helpers
// =============================================================

String lightName(Light l) {
    switch (l) {
        case LIGHT_GREEN:  return "green";
        case LIGHT_YELLOW: return "yellow";
        case LIGHT_RED:    return "red";
        default:           return "off";
    }
}

String modeName(Mode m) {
    return (m == MODE_AUTO) ? "auto" : "manual";
}

// =============================================================
// Build JSON status response
// =============================================================

String buildStatus() {
    StaticJsonDocument<128> doc;
    doc["mode"]         = modeName(currentMode);
    doc["active_light"] = lightName(currentLight);
    doc["status"]       = "running";

    String out;
    serializeJson(doc, out);
    return out;
}

// =============================================================
// HTTP route handlers
// =============================================================

// GET /status  →  { "mode":"auto", "active_light":"green", "status":"running" }
void handleStatus() {
    server.send(200, "application/json", buildStatus());
}

// GET /control?mode=auto|manual
//             &light=green|yellow|red
//             &alloff=1
void handleControl() {
    // ── Mode switch ───────────────────────────────────────────
    if (server.hasArg("mode")) {
        String m = server.arg("mode");
        if (m == "auto") {
            currentMode = MODE_AUTO;
            lastChangeMs = millis(); // restart auto-cycle immediately
            setLight(LIGHT_GREEN);
        } else if (m == "manual") {
            currentMode = MODE_MANUAL;
        }
    }

    // ── Light control (MANUAL mode) ───────────────────────────
    if (currentMode == MODE_MANUAL) {
        if (server.hasArg("light")) {
            String l = server.arg("light");
            if      (l == "green")  setLight(LIGHT_GREEN);
            else if (l == "yellow") setLight(LIGHT_YELLOW);
            else if (l == "red")    setLight(LIGHT_RED);
        }
        if (server.hasArg("alloff")) {
            setLight(LIGHT_OFF);
        }
    }

    server.send(200, "application/json", buildStatus());
}

// 404 fallback
void handleNotFound() {
    server.send(404, "application/json", "{\"error\":\"Not found\"}");
}

// =============================================================
// setup()
// =============================================================

void setup() {
    Serial.begin(115200);
    Serial.println("\n=== Traffic Light Controller ===");

    // ── Configure GPIO pins ───────────────────────────────────
    pinMode(PIN_GREEN,  OUTPUT);
    pinMode(PIN_YELLOW, OUTPUT);
    pinMode(PIN_RED,    OUTPUT);
    allOff();

    // ── Connect to WiFi ───────────────────────────────────────
    Serial.printf("Connecting to WiFi: %s", WIFI_SSID);
    WiFi.begin(WIFI_SSID, WIFI_PASS);

    int attempts = 0;
    while (WiFi.status() != WL_CONNECTED && attempts < 20) {
        delay(500);
        Serial.print(".");
        attempts++;
    }

    if (WiFi.status() == WL_CONNECTED) {
        Serial.println("\nWiFi connected!");
        Serial.print("ESP32 IP address: ");
        Serial.println(WiFi.localIP());
    } else {
        Serial.println("\nWiFi FAILED — running offline (no web server)");
    }

    // ── Register routes ───────────────────────────────────────
    server.on("/status",  HTTP_GET, handleStatus);
    server.on("/control", HTTP_GET, handleControl);
    server.onNotFound(handleNotFound);
    server.begin();
    Serial.println("HTTP server started.");

    // ── Start auto-cycle from Green ───────────────────────────
    setLight(LIGHT_GREEN);
    lastChangeMs = millis();
}

// =============================================================
// loop()
// =============================================================

void loop() {
    server.handleClient(); // process any incoming HTTP requests

    // ── AUTO MODE cycle ───────────────────────────────────────
    if (currentMode == MODE_AUTO) {
        unsigned long now     = millis();
        unsigned long elapsed = now - lastChangeMs;

        switch (currentLight) {
            case LIGHT_GREEN:
                if (elapsed >= DUR_GREEN) {
                    setLight(LIGHT_YELLOW);
                    lastChangeMs = now;
                }
                break;

            case LIGHT_YELLOW:
                if (elapsed >= DUR_YELLOW) {
                    setLight(LIGHT_RED);
                    lastChangeMs = now;
                }
                break;

            case LIGHT_RED:
                if (elapsed >= DUR_RED) {
                    setLight(LIGHT_GREEN);
                    lastChangeMs = now;
                }
                break;

            case LIGHT_OFF:
                // If somehow OFF in auto mode, restart cycle
                setLight(LIGHT_GREEN);
                lastChangeMs = now;
                break;
        }
    }
}
