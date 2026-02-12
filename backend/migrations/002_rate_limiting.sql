-- Rate Limiting Table
CREATE TABLE IF NOT EXISTS rate_limits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    identifier VARCHAR(255) NOT NULL COMMENT 'IP address or user_id',
    endpoint VARCHAR(100) NOT NULL COMMENT 'API endpoint being accessed',
    attempts INT DEFAULT 1,
    first_attempt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_attempt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    blocked_until TIMESTAMP NULL COMMENT 'When the block expires',
    INDEX idx_identifier_endpoint (identifier, endpoint),
    INDEX idx_blocked_until (blocked_until)
) ENGINE=InnoDB;
