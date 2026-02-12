-- ==========================================
-- SETTINGS SYSTEM DATABASE UPDATE
-- ==========================================
-- Adds missing columns for Data Management and Security

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Update Display Settings with Backup preferences
-- We'll add these to display_settings for simplicity as they are user-specific preferences
ALTER TABLE display_settings 
ADD COLUMN IF NOT EXISTS auto_backup BOOLEAN DEFAULT TRUE,
ADD COLUMN IF NOT EXISTS backup_frequency ENUM('daily', 'weekly', 'monthly') DEFAULT 'daily';

-- 2. Ensure Admin Security table has necessary fields
-- (Already exists, but ensuring columns are there)
ALTER TABLE admin_security 
ADD COLUMN IF NOT EXISTS two_factor BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS session_timeout INT DEFAULT 30;

-- 3. Notification Settings (Ensure all relevant keys exist)
-- Weekly reports might be new
ALTER TABLE notification_settings 
ADD COLUMN IF NOT EXISTS weekly_reports BOOLEAN DEFAULT FALSE;

SET FOREIGN_KEY_CHECKS = 1;
