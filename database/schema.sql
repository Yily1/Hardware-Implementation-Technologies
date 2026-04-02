-- =============================================================
-- Traffic Light Control System - MySQL Schema
-- Database: traffic_light_db
-- =============================================================

-- Create and select the database
CREATE DATABASE IF NOT EXISTS traffic_light_db;
USE traffic_light_db;

-- -------------------------------------------------------------
-- Table: logs
-- Stores every light/mode change event with a timestamp
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS logs (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    mode        VARCHAR(10)  NOT NULL COMMENT 'auto | manual',
    active_light VARCHAR(10) NOT NULL COMMENT 'green | yellow | red | off',
    timestamp   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -------------------------------------------------------------
-- Table: settings
-- Stores the single active system state (id is always 1)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
    id            INT         PRIMARY KEY DEFAULT 1,
    mode          VARCHAR(10) NOT NULL DEFAULT 'auto'  COMMENT 'auto | manual',
    current_light VARCHAR(10) NOT NULL DEFAULT 'green' COMMENT 'green | yellow | red | off'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Insert default settings row (id=1 is the only row we ever use)
INSERT IGNORE INTO settings (id, mode, current_light)
VALUES (1, 'auto', 'green');

-- Seed an initial log entry so the logs panel is never empty
INSERT INTO logs (mode, active_light)
VALUES ('auto', 'green');
