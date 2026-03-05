-- ==========================================
-- MASTER DATABASE SETUP SCRIPT
-- ==========================================
-- This script contains the complete schema for the IMS System.
-- It consolidates all previous setup scripts and migrations.
-- Usage: SOURCE master_db_setup.sql;

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Database Creation
CREATE DATABASE IF NOT EXISTS ims_system_db;
USE ims_system_db;

-- ==========================================
-- 2. Core Tables
-- ==========================================

-- Used by: Admin Registration & Multi-tenancy
CREATE TABLE IF NOT EXISTS companies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL UNIQUE,
    company_name VARCHAR(100) NOT NULL,
    admin_email VARCHAR(100) NOT NULL,
    subscription VARCHAR(20) DEFAULT 'free',
    max_billing_users INT DEFAULT 3,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Used by: Login (login.html) & Staff Management
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    company_id VARCHAR(50) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    phone VARCHAR(20),
    country VARCHAR(50),
    state VARCHAR(50),
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'user', 'wholesale') DEFAULT 'user',
    permissions TEXT, 
    is_online TINYINT(1) DEFAULT 0,
    daily_revenue DECIMAL(10,2) DEFAULT 0.00,
    last_login TIMESTAMP NULL,
    last_logout TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ==========================================
-- 3. Settings Tables
-- ==========================================

-- Used by: Settings UI (Staff/Admin)
CREATE TABLE IF NOT EXISTS notification_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    email_notifications BOOLEAN DEFAULT TRUE,
    low_stock_alerts BOOLEAN DEFAULT TRUE,
    order_updates BOOLEAN DEFAULT TRUE,
    weekly_reports BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Used by: User Preferences (Theme, Currency)
CREATE TABLE IF NOT EXISTS display_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    theme ENUM('light', 'dark', 'system') DEFAULT 'dark',
    currency VARCHAR(10) DEFAULT 'USD',
    items_per_page INT DEFAULT 25,
    language VARCHAR(10) DEFAULT 'en',
    date_format VARCHAR(20) DEFAULT 'MM/DD/YYYY',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admin_security (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    two_factor BOOLEAN DEFAULT FALSE,
    session_timeout INT DEFAULT 30, -- Minutes
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS profile_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    full_name VARCHAR(100),
    email_id VARCHAR(100),
    phone_number VARCHAR(20),
    company_name VARCHAR(100),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_security (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    change_password VARCHAR(255),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ==========================================
-- 4. Inventory & Suppliers
-- ==========================================

-- Used by: Supplier Management Module
CREATE TABLE IF NOT EXISTS suppliers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    company_name VARCHAR(100) NOT NULL,
    contact_person VARCHAR(100),
    status ENUM('Active', 'Inactive') DEFAULT 'Active',
    email VARCHAR(100),
    phone VARCHAR(20),
    location VARCHAR(100),
    products_supplied INT DEFAULT 0, -- Added from migration 003
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Used by: Inventory Management & POS Billing (user-dashboard.html, wholesale-sales.html)
CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    sku VARCHAR(50) NOT NULL UNIQUE,
    barcode VARCHAR(100),
    category VARCHAR(50),
    price DECIMAL(10, 2) NOT NULL COMMENT 'Retail Price',
    wholesale_price DECIMAL(10, 2),
    cost_price DECIMAL(10, 2) DEFAULT 0.00,
    retail_profit_percent DECIMAL(5, 2) DEFAULT 0.00,
    wholesale_profit_percent DECIMAL(5, 2) DEFAULT 0.00,
    tax_percent DECIMAL(5, 2) DEFAULT 0.00,
    price_effective_from DATE NULL,
    price_last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    price_includes_tax BOOLEAN DEFAULT 0,
    min_wholesale_qty INT NOT NULL DEFAULT 1,
    bulk_discount DECIMAL(10, 2) DEFAULT 0.00,
    quantity INT NOT NULL DEFAULT 0,
    min_stock INT NOT NULL DEFAULT 10,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    INDEX idx_company_sku (company_id, sku),
    INDEX idx_prices (price, wholesale_price)
) ENGINE=InnoDB;

-- ==========================================
-- 4.5 Customers & Payments 
-- ==========================================

-- Used by: Customer Management Module
CREATE TABLE IF NOT EXISTS customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100),
    phone VARCHAR(20),
    type ENUM('Retail', 'Wholesale') DEFAULT 'Retail',
    credit_limit DECIMAL(10,2) DEFAULT 0,
    current_due DECIMAL(10,2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    customer_id INT NOT NULL,
    order_id VARCHAR(50), 
    amount DECIMAL(10, 2) NOT NULL,
    payment_method VARCHAR(50) DEFAULT 'Cash',
    payment_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ==========================================
-- 4.6 Advanced Pricing & Rules
-- ==========================================

-- Used by: Price Management History View (Snapshot Model)
CREATE TABLE IF NOT EXISTS price_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    product_id INT NOT NULL,
    old_cost DECIMAL(10, 2),
    new_cost DECIMAL(10, 2),
    old_retail DECIMAL(10, 2),
    new_retail DECIMAL(10, 2),
    old_wholesale DECIMAL(10, 2),
    new_wholesale DECIMAL(10, 2),
    changed_by VARCHAR(50),
    change_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bulk_discount_rules (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    product_id INT NULL COMMENT 'NULL for global rules',
    min_qty INT NOT NULL,
    discount_percent DECIMAL(5, 2) NOT NULL,
    priority INT DEFAULT 0,
    is_active BOOLEAN DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_special_prices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    customer_id INT NOT NULL,
    product_id INT NOT NULL,
    special_price DECIMAL(10, 2),
    special_discount_percent DECIMAL(5, 2) DEFAULT 0.00,
    valid_from DATE NULL,
    valid_to DATE NULL,
    is_active BOOLEAN DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Used by: Pricing Engine & Policy Control
CREATE TABLE IF NOT EXISTS system_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    setting_key VARCHAR(100) NOT NULL,
    setting_value TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    UNIQUE KEY uk_company_setting (company_id, setting_key)
) ENGINE=InnoDB;

-- ==========================================
-- 5. Sales & Orders
-- ==========================================

-- Used by: Sales History & Billing (user-dashboard.html)
CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id VARCHAR(50) NOT NULL UNIQUE,
    company_id VARCHAR(50) NOT NULL,
    user_id VARCHAR(50) NOT NULL,
    order_type ENUM('Retail', 'Wholesale') DEFAULT 'Retail',
    customer_id INT NULL,
    customer_name VARCHAR(100) DEFAULT 'Guest',
    customer_phone VARCHAR(20),
    subtotal DECIMAL(10, 2) NOT NULL,
    discount DECIMAL(10, 2) DEFAULT 0,
    tax DECIMAL(10, 2) DEFAULT 0,
    grand_total DECIMAL(10, 2) NOT NULL,
    payment_status ENUM('Paid', 'Pending', 'Partial') DEFAULT 'Paid',
    due_amount DECIMAL(10,2) DEFAULT 0,
    payment_method VARCHAR(20) DEFAULT 'Cash',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id VARCHAR(50) NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    price_at_sale DECIMAL(10, 2) NOT NULL,
    tax_amount DECIMAL(10, 2) DEFAULT 0.00,
    total DECIMAL(10, 2) NOT NULL,
    applied_pricing_type ENUM('Retail', 'Wholesale', 'Bulk', 'Special') DEFAULT 'Retail',
    applied_rule_id INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ==========================================
-- 5. Purchase Orders
-- ==========================================

CREATE TABLE IF NOT EXISTS purchase_orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    po_id VARCHAR(50) NOT NULL UNIQUE,
    company_id VARCHAR(50) NOT NULL,
    supplier_id INT NOT NULL,
    user_id VARCHAR(50) NOT NULL,
    order_date DATE NOT NULL,
    delivery_date DATE,
    status ENUM('Pending', 'Completed', 'Cancelled') DEFAULT 'Pending',
    total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    po_id VARCHAR(50) NOT NULL,
    product_sku VARCHAR(50) NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    total_price DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(po_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ==========================================
-- 6. System Logs & Limits
-- ==========================================

CREATE TABLE IF NOT EXISTS activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50),
    user_id VARCHAR(50),
    ip_address VARCHAR(45),
    user_agent TEXT,
    action VARCHAR(100) NOT NULL,
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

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

CREATE TABLE IF NOT EXISTS operation_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    user_id VARCHAR(50) NOT NULL,
    operation_type ENUM('INSERT', 'UPDATE', 'DELETE') NOT NULL,
    table_name VARCHAR(50) NOT NULL,
    record_id VARCHAR(255) NOT NULL,
    previous_data JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_company_op (company_id, created_at),
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE
) ENGINE=InnoDB;


-- Used by: WhatsApp Bot & Message Logs
CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id VARCHAR(50) NOT NULL,
    customer_name VARCHAR(100),
    customer_phone VARCHAR(20) NOT NULL,
    message_content TEXT NOT NULL,
    status ENUM('success', 'failed') DEFAULT 'success',
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ==========================================
-- 7. Returns & Refunds
-- ==========================================

-- Used by: Return Module & Refund History (user-dashboard.html)
CREATE TABLE IF NOT EXISTS returns (
    id INT AUTO_INCREMENT PRIMARY KEY,
    return_id VARCHAR(50) NOT NULL UNIQUE,
    company_id VARCHAR(50) NOT NULL,
    order_id VARCHAR(50) NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    refund_amount DECIMAL(10, 2) NOT NULL,
    reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Trigger: Revert inventory when a return is deleted
DELIMITER //
CREATE TRIGGER IF NOT EXISTS after_return_delete
AFTER DELETE ON returns
FOR EACH ROW
BEGIN
    UPDATE products 
    SET quantity = quantity - OLD.quantity
    WHERE id = OLD.product_id;
END;
//
DELIMITER ;

-- ==========================================
-- 8. Stock Adjustment History
-- ==========================================

-- Used by: Admin Stock Adjustment page (StockAdjust/stock-adjust.html)
-- Every manual admin stock change is recorded here for full auditability.
CREATE TABLE IF NOT EXISTS stock_adjustment_log (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    company_id  VARCHAR(50)  NOT NULL,
    product_id  INT          NOT NULL,
    user_id     VARCHAR(50)  NOT NULL,
    old_qty     INT          NOT NULL,
    new_qty     INT          NOT NULL,
    adjust_type ENUM('add','subtract','set') NOT NULL,
    sale_type   ENUM('Retail','Wholesale')   NOT NULL DEFAULT 'Retail',
    reason      TEXT,
    created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id)  REFERENCES companies(company_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id)  REFERENCES products(id)          ON DELETE CASCADE,
    FOREIGN KEY (user_id)     REFERENCES users(user_id)        ON DELETE CASCADE,
    INDEX idx_sal_company_product (company_id, product_id),
    INDEX idx_sal_created (created_at)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

