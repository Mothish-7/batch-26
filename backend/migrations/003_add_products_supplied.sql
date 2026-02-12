-- Migration to add missing products_supplied column to suppliers table
-- Run this if you get error: Unknown column 'products_supplied'

USE ims_system_db;

-- Check if column exists, if not add it
SET @dbname = DATABASE();
SET @tablename = 'suppliers';
SET @columnname = 'products_supplied';
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE
      (table_name = @tablename)
      AND (table_schema = @dbname)
      AND (column_name = @columnname)
  ) > 0,
  'SELECT 1',
  CONCAT('ALTER TABLE ', @tablename, ' ADD COLUMN ', @columnname, ' INT DEFAULT 0 AFTER location')
));

PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

SELECT 'Migration completed successfully!' AS status;
