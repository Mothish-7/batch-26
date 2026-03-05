-- Add is_online column to users table
ALTER TABLE users ADD COLUMN is_online TINYINT(1) DEFAULT 0 AFTER permissions;
