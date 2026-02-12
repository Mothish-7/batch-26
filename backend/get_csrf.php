<?php
/**
 * GET_CSRF.PHP - Provides current CSRF token for AJAX requests
 */

require_once 'db_connect.php'; // Standardized session settings
require_once 'utils/csrf.php';

// Prevent browser caching of the token
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Cache-Control: post-check=0, pre-check=0', false);
header('Pragma: no-cache');

// Use standardized response helper to ensure clean output
sendResponse([
    'csrf_token' => CSRF::getToken(),
    'expiry' => Config::get('CSRF_TOKEN_EXPIRY', 3600)
]);
?>
