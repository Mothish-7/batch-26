<?php
$dir = __DIR__ . '/..';
$it = new RecursiveDirectoryIterator($dir);
foreach(new RecursiveIteratorIterator($it) as $file) {
    if ($file->isDir()) continue;
    $content = file_get_contents($file->getPathname());
    if (strpos($content, 'DIGO') !== false) {
        echo "FOUND 'DIGO' in: " . $file->getPathname() . "\n";
    }
    if (strpos($content, 'System Configuration') !== false) {
        echo "FOUND 'System Configuration' in: " . $file->getPathname() . "\n";
    }
}
echo "Search complete.\n";
