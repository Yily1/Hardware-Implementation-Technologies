# 🚦 Traffic Light Control System
### ESP32 + PHP + MySQL + JavaScript | Smart City Control Panel

---

## 📁 Project Structure

```
traffic-light-system/
├── backend/
│   ├── api.php          ← PHP REST API (proxy to ESP32 + MySQL)
│   └── db.php           ← MySQL connection config
├── frontend/
│   ├── index.php        ← Dashboard HTML
│   ├── css/style.css    ← Futuristic UI styles
│   └── js/dashboard.js  ← AJAX polling + UI logic
├── esp32/
│   └── traffic_light.ino ← Arduino sketch for ESP32
├── database/
│   └── schema.sql       ← MySQL table definitions
└── README.md
```

---

## ⚡ Quick Setup Guide

### Step 1 — MySQL Database

```bash
# Open your MySQL client (phpMyAdmin or terminal)
mysql -u root -p < database/schema.sql
```

This creates `traffic_light_db` with tables `logs` and `settings`.

---

### Step 2 — Configure PHP Backend

Open `backend/db.php` and edit:

```php
define('DB_USER', 'root');   // your MySQL username
define('DB_PASS', '');       // your MySQL password
```

Open `backend/api.php` and set your ESP32 IP:

```php
define('ESP32_IP', '192.168.1.100');  // ← set this after uploading sketch
```

---

### Step 3 — Deploy to Local Web Server

Copy the project into your web server root, e.g.:

```
C:\xampp\htdocs\traffic-light-system\    (XAMPP on Windows)
/var/www/html/traffic-light-system/      (Linux Apache)
/Applications/MAMP/htdocs/traffic-light-system/  (MAMP on Mac)
```

Access the dashboard at:
```
http://localhost/traffic-light-system/frontend/
```

---

### Step 4 — ESP32 Hardware Setup

**Wiring:**

| ESP32 GPIO | Component      | Note          |
|-----------|----------------|---------------|
| GPIO 21   | Red LED anode  | via 220Ω      |
| GPIO 22   | Yellow LED anode | via 220Ω    |
| GPIO 23   | Green LED anode  | via 220Ω    |
| GND       | All LED cathodes |             |

**Libraries required (Arduino IDE):**
- `WiFi.h` — built-in
- `WebServer.h` — built-in
- `ArduinoJson` — install via Library Manager

---

### Step 5 — Upload ESP32 Sketch

1. Open `esp32/traffic_light.ino` in Arduino IDE
2. Edit your WiFi credentials:
   ```cpp
   const char* WIFI_SSID = "YOUR_WIFI_SSID";
   const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
   ```
3. Select board: **ESP32 Dev Module**
4. Upload the sketch
5. Open Serial Monitor at **115200 baud**
6. Note the IP address printed (e.g. `192.168.1.100`)
7. Copy that IP into `backend/api.php` → `ESP32_IP`

---

## 🌐 ESP32 API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /status` | Returns current state JSON |
| `GET /control?mode=auto` | Switch to AUTO mode |
| `GET /control?mode=manual` | Switch to MANUAL mode |
| `GET /control?light=green` | Turn green ON (manual) |
| `GET /control?light=yellow` | Turn yellow ON (manual) |
| `GET /control?light=red` | Turn red ON (manual) |
| `GET /control?alloff=1` | All LEDs off (manual) |

**Example response:**
```json
{ "mode": "auto", "active_light": "green", "status": "running" }
```

---

## 🖥️ PHP API Endpoints

| Endpoint | Description |
|----------|-------------|
| `api.php?action=getStatus` | Poll current state + logs |
| `api.php?action=setMode&mode=auto` | Switch mode |
| `api.php?action=setLight&light=red` | Set manual light |

---

## 🚦 Auto-Cycle Timing

| Signal | Duration |
|--------|----------|
| 🟢 Green  | 5 seconds |
| 🟡 Yellow | 2 seconds |
| 🔴 Red    | 5 seconds |

---

## 🚶 Pedestrian Logic

| Traffic Light | Pedestrian Signal |
|--------------|-------------------|
| 🔴 Red       | 🟢 WALK (+ audio beep) |
| 🟡 Yellow    | 🔴 STOP |
| 🟢 Green     | 🔴 STOP |
| ⬛ All Off   | 🔴 STOP |

---

## 🔧 Troubleshooting

| Issue | Solution |
|-------|----------|
| Dashboard shows OFFLINE | Check ESP32 IP in api.php, ensure same WiFi network |
| MySQL error | Verify db.php credentials, run schema.sql first |
| LEDs not lighting | Check GPIO pin wiring, verify resistors |
| Blank dashboard | Check web server is running, path is correct |
| AJAX errors | Enable PHP error reporting, check browser console |

---

## 📦 Dependencies

- PHP 7.4+ with MySQLi extension
- MySQL 5.7+ / MariaDB 10.3+
- Apache/Nginx (XAMPP, MAMP, or Laragon work great)
- Arduino IDE 2.x
- ESP32 board package for Arduino
- ArduinoJson library v6+
