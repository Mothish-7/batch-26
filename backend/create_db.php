<?php
// This script creates the database and tables automatically
$host = 'localhost';
$user = 'root';
$pass = '';

try {
    // 1. Connect to MySQL without specifying a database
    $pdo = new PDO("mysql:host=$host", $user, $pass);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    echo "Connecting to MySQL...<br>";

    // 2. Create the Database if it doesn't exist
    $pdo->exec("CREATE DATABASE IF NOT EXISTS ims_system_db");
    echo "Database 'ims_system_db' checked/created.<br>";

    // 3. Connect to the ims_system_db
    $pdo->exec("USE ims_system_db");

    // 4. Read the SQL file
    $sqlFile = 'db_setup.sql';
    if (file_exists($sqlFile)) {
        $sql = file_get_contents($sqlFile);
        
        // Execute the entire SQL script
        // Note: exec() can run multiple statements depending on the driver, 
        // but it's safer to split by semicolon for complex scripts if needed.
        // For simple tables, it works fine.
        $pdo->exec($sql);
        echo "Tables created successfully in 'ims_system_db'.<br>";
    } else {
        echo "Error: db_setup.sql not found at " . realpath($sqlFile) . ".<br>";
    }

} catch (PDOException $e) {
    echo "Error: " . $e->getMessage() . "<br>";
}
?>
<br>
<a href="../frontend/Signup/signup.html">Go to Signup Page</a>
