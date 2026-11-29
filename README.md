# CyberPulse Global SOC — Portal 24/7 y Alertas Automáticas Gratis en GitHub

Este paquete despliega tu portal interactivo de ciberseguridad en **GitHub Pages** y ejecuta un recolector automático cada **12 horas** en **GitHub Actions** (100% gratuito), enviando correos automáticamente sin intervención manual cuando aparecen nuevos incidentes o CVEs.

## Estructura del proyecto
- `index.html` — Dashboard interactivo (carga en vivo `data/incidents.json`).
- `data/incidents.json` — Base de datos JSON actualizada automáticamente cada 12 horas.
- `scripts/collect_and_notify.py` — Recolector en Python puro (CISA KEV + The Hacker News + BleepingComputer + SecurityWeek + The Record) y generador del informe HTML de 5 secciones.
- `.github/workflows/cyberpulse_monitor.yml` — Automatización programada cada 12 horas (8:00 a. m. y 8:00 p. m. CST).

## Pasos rápidos de despliegue
1. Crea un repositorio público en GitHub (por ejemplo `cyberpulse-soc`) y sube el contenido descomprimido de este archivo ZIP (incluyendo la carpeta oculta `.github`).
2. Activa **GitHub Pages**: ve a `Settings > Pages`, elige `Deploy from a branch`, selecciona `main` / `(root)` y guarda. En 1–2 minutos tendrás tu URL permanente `https://<tu-usuario>.github.io/cyberpulse-soc/`.
3. Crea una **Contraseña de Aplicación** en tu cuenta de Google (`myaccount.google.com/apppasswords`, requiere verificación en 2 pasos activa).
4. En tu repositorio de GitHub ve a `Settings > Secrets and variables > Actions > New repository secret` y agrega estos 3 secretos:
   - `SMTP_USER`: tu correo remitente (ej. `raulfdzc@gmail.com` o una cuenta Gmail dedicada para que te notifique en Android).
   - `SMTP_APP_PASSWORD`: la contraseña de 16 caracteres generada en Google.
   - `RECIPIENT_EMAILS`: `raulfdzc+cybernoti@gmail.com,xforcepeter@gmail.com`
5. Prueba inmediata: ve a la pestaña `Actions > CyberPulse Global SOC Monitor > Run workflow` (deja marcada la opción de correo de prueba) y verifica la llegada del correo.
