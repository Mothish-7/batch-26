# HTTPS Setup Guide for IMS

## Overview
This guide explains how to enable HTTPS for the Inventory Management System in both development (XAMPP) and production environments.

## Benefits of HTTPS
✅ Encrypted data transmission
✅ Protection against man-in-the-middle attacks  
✅ Required for modern browser features
✅ Improved SEO rankings
✅ User trust and credibility

---

## Part 1: Local Development (XAMPP)

### Step 1: Enable SSL Module in Apache

1. Open `c:\xampp\apache\conf\httpd.conf`
2. Uncomment these lines (remove the `#`):
```apache
LoadModule ssl_module modules/mod_ssl.so
Include conf/extra/httpd-ssl.conf
```

3. Save and close

### Step 2: Generate Self-Signed Certificate

Open Command Prompt as Administrator and run:

```bash
cd c:\xampp\apache\bin

# Generate private key
openssl genrsa -out server.key 2048

# Generate certificate signing request
openssl req -new -key server.key -out server.csr

# Answer prompts:
# Country: IN
# State: Your State
# City: Your City
# Organization: Your Company
# Common Name: localhost
# Email: your@email.com

# Generate self-signed certificate (valid for 365 days)
openssl x509 -req -days 365 -in server.csr -signkey server.key -out server.crt

# Move certificates to proper directory
move server.key c:\xampp\apache\conf\ssl.key\
move server.crt c:\xampp\apache\conf\ssl.crt\
```

### Step 3: Configure SSL Virtual Host

1. Open `c:\xampp\apache\conf\extra\httpd-ssl.conf`
2. Find the `<VirtualHost _default_:443>` section
3. Update these lines:

```apache
<VirtualHost _default_:443>
    DocumentRoot "c:/xampp/htdocs"
    ServerName localhost:443
    
    SSLEngine on
    SSLCertificateFile "c:/xampp/apache/conf/ssl.crt/server.crt"
    SSLCertificateKeyFile "c:/xampp/apache/conf/ssl.key/server.key"
    
    <Directory "c:/xampp/htdocs">
        Options Indexes FollowSymLinks
        AllowOverride All
        Require all granted
    </Directory>
</VirtualHost>
```

### Step 4: Restart Apache

1. Open XAMPP Control Panel
2. Stop Apache
3. Start Apache
4. Check that both Port 80 (HTTP) and Port 443 (HTTPS) are active

### Step 5: Test HTTPS

Visit: `https://localhost/batch%2026/frontend/Login/login.html`

**Expected**: Browser will show security warning (self-signed cert)
- Click "Advanced" → "Proceed to localhost (unsafe)"
- This is normal for self-signed certificates in development

---

## Part 2: Production Deployment

### Option A: Free SSL with Let's Encrypt (Recommended)

1. **Requirements**:
   - Domain name pointed to your server
   - SSH access to server
   - Certbot installed

2. **Steps**:

```bash
# Install Certbot
sudo apt update
sudo apt install certbot python3-certbot-apache

# Generate certificate
sudo certbot --apache -d yourdomain.com -d www.yourdomain.com

# Follow prompts:
# - Enter email address
# - Agree to Terms of Service
# - Choose: Redirect HTTP to HTTPS (recommended)

# Auto-renewal (Certbot sets up cron job automatically)
sudo certbot renew --dry-run
```

3. **Verify**: Visit `https://yourdomain.com`

### Option B: Paid SSL Certificate

1. Purchase SSL from provider (Namecheap, GoDaddy, etc.)
2. Generate CSR on server
3. Submit CSR to provider
4. Receive certificate files
5. Install on Apache:

```apache
<VirtualHost *:443>
    ServerName yourdomain.com
    DocumentRoot /var/www/html/ims
    
    SSLEngine on
    SSLCertificateFile /path/to/certificate.crt
    SSLCertificateKeyFile /path/to/private.key
    SSLCertificateChainFile /path/to/ca_bundle.crt
</VirtualHost>
```

---

## Part 3: HTTP to HTTPS Redirection

### Method 1: .htaccess (Recommended)

Create `.htaccess` in project root:

```apache
# Force HTTPS
RewriteEngine On
RewriteCond %{HTTPS} off
RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

# Security Headers
Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
Header always set X-Content-Type-Options "nosniff"
Header always set X-Frame-Options "SAMEORIGIN"
Header always set X-XSS-Protection "1; mode=block"
```

### Method 2: Apache Config

In `httpd.conf` or virtual host:

```apache
<VirtualHost *:80>
    ServerName yourdomain.com
    Redirect permanent / https://yourdomain.com/
</VirtualHost>
```

---

## Part 4: Application Updates

### Update Configuration

Edit `.env`:
```env
APP_URL=https://localhost/batch%2026
# or in production:
APP_URL=https://yourdomain.com
```

### Update JavaScript (if using absolute URLs)

Search for `http://` and replace with `https://` or use protocol-relative URLs:

```javascript
// Before
fetch('http://localhost/batch%2026/backend/login.php')

// After (relative - preferred)
fetch('../../backend/login.php')

// Or protocol-relative
fetch('//localhost/batch%2026/backend/login.php')
```

---

## Part 5: Testing Checklist

### Development
- [ ] Apache SSL module loaded
- [ ] Certificate generated
- [ ] https://localhost loads without connection error
- [ ] Login works over HTTPS
- [ ] No mixed content warnings in console

### Production
- [ ] SSL certificate installed and valid
- [ ] https://yourdomain.com loads with green padlock
- [ ] HTTP redirects to HTTPS automatically
- [ ] All resources (CSS, JS, images) load over HTTPS
- [ ] SSL Labs test shows A rating: https://www.ssllabs.com/ssltest/

---

## Part 6: Security Headers (Bonus)

Add to Apache config or .htaccess:

```apache
# Prevent clickjacking
Header always set X-Frame-Options "SAMEORIGIN"

# Prevent MIME sniffing
Header always set X-Content-Type-Options "nosniff"

# Enable XSS protection
Header always set X-XSS-Protection "1; mode=block"

# Content Security Policy (adjust as needed)
Header always set Content-Security-Policy "default-src 'self' https: data: 'unsafe-inline' 'unsafe-eval'"

# HSTS - Force HTTPS for 1 year
Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
```

---

## Troubleshooting

### Error: "SSL connection error"
- Check that port 443 is not blocked by firewall
- Verify SSL module is enabled in Apache
- Check certificate paths in config

### Warning: "Net::ERR_CERT_AUTHORITY_INVALID"
- Normal for self-signed certificates
- In production, ensure certificate is from trusted CA

### Mixed Content Warnings
- All resources must be loaded via HTTPS
- Check for hardcoded `http://` URLs in HTML/CSS/JS
- Use browser DevTools Console to identify

### Redirect Loop
- Check .htaccess rewrite rules
- Ensure `RewriteCond %{HTTPS} off` is correct
- Disable caching in browser

---

## Certificate Renewal

### Let's Encrypt (Auto-renewal)
```bash
# Check renewal status
sudo certbot certificates

# Manual renewal
sudo certbot renew

# Renewal happens automatically via cron
```

### Paid Certificate
- Set calendar reminder before expiry
- Purchase/renew from provider
- Replace certificate files
- Restart Apache

---

## Production Checklist

Before going live:

- [ ] Valid SSL certificate installed
- [ ] HTTP → HTTPS redirect working
- [ ] Security headers configured
- [ ] All API endpoints use HTTPS
- [ ] Database credentials in .env (not hardcoded)
- [ ] Debug mode disabled (APP_DEBUG=false)
- [ ] Error logging configured
- [ ] Firewall configured (allow 80, 443)
- [ ] Regular backups scheduled
- [ ] SSL certificate auto-renewal set up

---

## Additional Resources

- **SSL Test**: https://www.ssllabs.com/ssltest/
- **Let's Encrypt Docs**: https://letsencrypt.org/docs/
- **Apache SSL Guide**: https://httpd.apache.org/docs/2.4/ssl/
- **OWASP Security Headers**: https://owasp.org/www-project-secure-headers/

---

**Status**: Ready for Implementation

Follow the appropriate section based on your environment (Development/Production).
