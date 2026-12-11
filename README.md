# CyberPulse Global SOC — Portal 24/7 y Alertas Automáticas Gratis en GitHub

Este paquete despliega el portal interactivo de ciberseguridad en **GitHub Pages** y ejecuta un recolector automático cada **12 horas** en **GitHub Actions** , enviando correos automáticamente sin intervención manual cuando aparecen nuevos incidentes o CVEs.

## Estructura del proyecto
- `index.html` — Dashboard interactivo (carga en vivo `data/incidents.json`).
- `data/incidents.json` — Base de datos JSON actualizada automáticamente cada 12 horas.
- `scripts/collect_and_notify.py` — Recolector en Python puro y generador del informe HTML de 5 secciones.
- `.github/workflows/cyberpulse_monitor.yml` — Automatización programada cada 12 horas (8:00 a. m. y 8:00 p. m. CST).


