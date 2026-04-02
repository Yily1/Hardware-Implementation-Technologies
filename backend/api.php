<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once 'config.php';
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $sql = "SELECT led_state, led_mode, updated_at FROM led_status WHERE id = 1";
    $result = $conn->query($sql);
    
    if ($result && $result->num_rows > 0) {
        echo json_encode(['success' => true, 'data' => $result->fetch_assoc()]);
    } else {
        echo json_encode(['success' => false, 'error' => 'No data']);
    }
} 
elseif ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $updates = [];
    $params = [];
    $types = "";
    
    if (isset($input['led_state'])) {
        $state = strtoupper($input['led_state']);
        if ($state === 'ON' || $state === 'OFF') {
            $updates[] = "led_state = ?";
            $params[] = $state;
            $types .= "s";
        }
    }
    
    if (isset($input['led_mode'])) {
        $mode = strtolower($input['led_mode']);
        $valid_modes = ['steady', 'slow', 'moderate', 'fast'];
        if (in_array($mode, $valid_modes)) {
            $updates[] = "led_mode = ?";
            $params[] = $mode;
            $types .= "s";
        }
    }
    
    if (empty($updates)) {
        echo json_encode(['success' => false, 'error' => 'No valid fields']);
        exit();
    }
    
    $sql = "UPDATE led_status SET " . implode(', ', $updates) . " WHERE id = 1";
    $stmt = $conn->prepare($sql);
    $stmt->bind_param($types, ...$params);
    
    if ($stmt->execute()) {
        $result = $conn->query("SELECT led_state, led_mode, updated_at FROM led_status WHERE id = 1");
        echo json_encode(['success' => true, 'data' => $result->fetch_assoc()]);
    } else {
        echo json_encode(['success' => false, 'error' => $stmt->error]);
    }
    $stmt->close();
}
$conn->close();
?>