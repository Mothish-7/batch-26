<?php
require 'backend/db_connect.php';

$sql = "
CREATE TABLE IF NOT EXISTS customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(15) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT IGNORE INTO customers (name, phone) VALUES 
('John Doe', '+919876543210'),
('Jane Smith', '+1234567890'),
('Acme Corp', '+447700900123');
";

try {
    $pdo->exec($sql);
    echo "SMS Customers table set up successfully.";
} catch (PDOException $e) {
    echo "Error: " . $e->getMessage();
}
?>
