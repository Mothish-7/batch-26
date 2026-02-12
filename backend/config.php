<?php
/**
 * CONFIG.PHP - Environment Configuration Loader
 * Loads environment variables from .env file
 */

class Config {
    private static $config = [];
    private static $loaded = false;

    /**
     * Load environment variables from .env file
     */
    public static function load() {
        if (self::$loaded) return;

        $envFile = __DIR__ . '/../.env';
        
        if (!file_exists($envFile)) {
            // Fallback to .env.example or hardcoded defaults
            $envFile = __DIR__ . '/../.env.example';
            if (!file_exists($envFile)) {
                error_log('WARNING: No .env file found. Using defaults.');
                self::setDefaults();
                return;
            }
        }

        $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        foreach ($lines as $line) {
            // Skip comments
            if (strpos(trim($line), '#') === 0) continue;
            
            // Parse KEY=VALUE
            if (strpos($line, '=') !== false) {
                list($key, $value) = explode('=', $line, 2);
                $key = trim($key);
                $value = trim($value);
                
                // Remove quotes if present
                $value = trim($value, '"\'');
                
                self::$config[$key] = $value;
                
                // Also set as environment variable
                putenv("$key=$value");
                $_ENV[$key] = $value;
            }
        }

        self::$loaded = true;
    }

    /**
     * Set default values if no .env file
     */
    private static function setDefaults() {
        self::$config = [
            'DB_HOST' => 'localhost',
            'DB_NAME' => 'ims_system_db',
            'DB_USER' => 'root',
            'DB_PASS' => '',
            'APP_ENV' => 'development',
            'APP_DEBUG' => 'true',
            'RATE_LIMIT_ENABLED' => 'true',
            'LOGIN_ATTEMPTS_MAX' => '5',
            'LOGIN_ATTEMPTS_WINDOW' => '900',
            'CSRF_TOKEN_EXPIRY' => '3600',
            'SESSION_SECURE' => 'false', // Should be true in production with HTTPS
            'SESSION_HTTPONLY' => 'true',
            'SESSION_SAMESITE' => 'Lax'
        ];
        self::$loaded = true;
    }

    /**
     * Get configuration value
     */
    public static function get($key, $default = null) {
        if (!self::$loaded) {
            self::load();
        }
        return self::$config[$key] ?? $default;
    }

    /**
     * Get all configuration
     */
    public static function all() {
        if (!self::$loaded) {
            self::load();
        }
        return self::$config;
    }

    /**
     * Check if running in debug mode
     */
    public static function isDebug() {
        return self::get('APP_DEBUG', 'false') === 'true';
    }

    /**
     * Check if running in production
     */
    public static function isProduction() {
        return self::get('APP_ENV', 'development') === 'production';
    }
}

// Auto-load on include
Config::load();
