# Nginx Reverse Proxy Setup (Phase 1)

## Role
`nginx/nginx.conf` listens on port `80` during local development and proxies:
- `GET /health` → `http://127.0.0.1:8000/health`
- `/api/...` → `http://127.0.0.1:8000/api/...` (original URL path preserved)

Security & headers configured:
- `client_max_body_size 10M;`
- Preserves `Host`, `X-Real-IP`, `X-Forwarded-For`, and `X-Forwarded-Proto`.
- FastAPI binds only to `127.0.0.1:8000` so it is not exposed publicly in production when Nginx fronts port `80`/`443`.

---

## Windows Installation & Startup

Install Nginx via `winget`:
```powershell
winget install --id nginxinc.nginx --exact --accept-source-agreements --accept-package-agreements
```

Validate configuration:
```powershell
$nginxExe = (Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Filter "nginx.exe" -Recurse | Select-Object -First 1).FullName
& $nginxExe -p "D:\GUDDU\SGGS hackathon\prototype\nginx" -c "D:\GUDDU\SGGS hackathon\prototype\nginx\nginx.conf" -t
```

Start Nginx:
```powershell
& $nginxExe -p "D:\GUDDU\SGGS hackathon\prototype\nginx" -c "D:\GUDDU\SGGS hackathon\prototype\nginx\nginx.conf" -g "daemon off;"
```

---

## Ubuntu / Debian Linux Installation & Startup (Production / Server Reference)

Install Nginx:
```bash
sudo apt update && sudo apt install -y nginx
```

Copy `nginx/nginx.conf` (adjust `mime.types` path to `/etc/nginx/mime.types` and `logs/` paths to `/var/log/nginx/`), validate, and reload:
```bash
sudo nginx -t
sudo systemctl reload nginx
```
In production, ensure firewall rules (`ufw`) allow ports `80`/`443` only and block direct external access to port `8000`.
