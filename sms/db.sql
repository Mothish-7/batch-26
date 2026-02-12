-- SMS Module Database Setup
USE ims_system_db;

CREATE TABLE IF NOT EXISTS customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(15) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Insert sample data
INSERT IGNORE INTO customers (name, phone) VALUES 
('John Doe', '+919876543210'),
('Jane Smith', '+1234567890'),
('Acme Corp', '+447700900123');
