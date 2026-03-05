# PowerShell Script to Add Global Settings Script to All Frontend Pages
# This script adds the global-settings.js inclusion to all HTML files

$frontendPath = "c:\xampp\htdocs\batch 26\frontend"
$targetScript = "    <!-- Global Settings Loader (Must be first) -->`r`n    <script src=`"../Shared/global-settings.js`"></script>`r`n"

$directories = @(
    "Dashboard",
    "AddProduct",
    "AddUser",
    "MonitorUser",
    "PurchaseOrders",
    "Report",
    "Suppliers",
    "UserDashboard"
)

foreach ($dir in $directories) {
    $htmlFiles = Get-ChildItem -Path (Join-Path $frontendPath $dir) -Filter "*.html" -File
    
    foreach ($file in $htmlFiles) {
        Write-Host "Processing: $($file.FullName)" -ForegroundColor Cyan
        
        try {
            $content = Get-Content $file.FullName -Raw
            
            # Check if already added
            if ($content -match "global-settings.js") {
                Write-Host "  -> Already has global-settings.js, skipping" -ForegroundColor Yellow
                continue
            }
            
            # Find closing </body> tag and insert before it
            if ($content -match '(\s*)</body>') {
                $replacement = "$targetScript$1</body>"
                $newContent = $content -replace '(\s*)</body>', $replacement
                
                # Write back to file
                [System.IO.File]::WriteAllText($file.FullName, $newContent)
                Write-Host "  -> Successfully added global-settings.js" -ForegroundColor Green
            } else {
                Write-Host "  -> Could not find </body> tag" -ForegroundColor Red
            }
            
        } catch {
            Write-Host "  -> Error: $_" -ForegroundColor Red
        }
    }
}

Write-Host "`nDone! All pages updated." -ForegroundColor Green
