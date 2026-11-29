#!/usr/bin/env python3
"""
CyberPulse Global SOC — Recolector Automático y Notificador por Correo
Ejecución gratuita cada 12 horas en GitHub Actions (solo librería estándar de Python 3).
"""

import datetime
import email.utils
import hashlib
import html
import json
import os
import re
import smtplib
import ssl
import urllib.request
import xml.etree.ElementTree as ET
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

DATA_PATH = Path("data/incidents.json")
MAX_INCIDENTS = 100
MAX_KEV = 40

RSS_FEEDS = [
    ("The Hacker News", "https://feeds.feedburner.com/TheHackersNews"),
    ("BleepingComputer", "https://www.bleepingcomputer.com/feed/"),
    ("SecurityWeek", "https://feeds.feedburner.com/securityweek"),
    ("The Record", "https://therecord.media/feed"),
]
CISA_KEV_URL = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"

USER_AGENT = "CyberPulse-Global-SOC/1.0 (+https://github.com)"


def fetch_url(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def clean_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def make_id(seed: str) -> str:
    return "inc-" + hashlib.sha256(seed.encode("utf-8")).hexdigest()[:12]


def detect_cve(text: str) -> str:
    matches = re.findall(r"CVE-\d{4}-\d{4,7}", text, re.IGNORECASE)
    if not matches:
        return "N/A"
    unique = []
    for m in matches:
        u = m.upper()
        if u not in unique:
            unique.append(u)
    return " / ".join(unique[:2])


def classify_incident(title: str, summary: str):
    blob = f"{title} {summary}".lower()

    # Categoría
    if any(k in blob for k in ["leak", "darkforums", "darkforums.st", "severvault", "breachforums", "dark web", "darkweb", "forum", "dump", "filtración", "padrón", "telcel", "ine", "exposed database", "data leak"]):
        category = "Data Leaks / Foros"
    elif "ransomware" in blob or "extortion" in blob:
        category = "Ransomware"
    elif "zero-day" in blob or "0-day" in blob or "cve-" in blob or "cisa" in blob or "vulnerability" in blob or "flaw" in blob:
        category = "Zero-Day / CVE"
    elif "supply chain" in blob or "github" in blob or "npm" in blob or "pypi" in blob or "nuget" in blob or "trojanized" in blob:
        category = "Cadena de Suministro"
    elif "espionage" in blob or "apt" in blob or "state-sponsored" in blob or "north korea" in blob or "china" in blob or "russia" in blob or "iran" in blob:
        category = "Ciberespionaje"
    elif "critical infrastructure" in blob or "hospital" in blob or "water" in blob or "government" in blob or "military" in blob or "energy" in blob or "telecom" in blob:
        category = "Infraestructura Crítica"
    else:
        category = "Brecha de Datos"

    # Severidad
    crit_keywords = [
        "zero-day", "0-day", "actively exploited", "cisa", "critical", "rce",
        "remote code execution", "ransomware", "unauthenticated", "cvss 9",
        "cvss 10", "government", "military", "critical infrastructure", "million"
    ]
    severity = "Crítica" if any(k in blob for k in crit_keywords) else "Alta"

    # Región y coordenadas aproximadas
    if any(k in blob for k in ["mexico", "méxico", "latam", "latin america", "brazil", "brasil", "colombia", "chile", "argentina", "costa rica", "peru"]):
        region, country, lat, lng = "Latinoamérica", "Latinoamérica", 19.4326, -99.1332
    elif any(k in blob for k in ["u.s.", "us ", "usa", "united states", "fbi", "pentagon", "canada", "air force", "treasury"]):
        region, country, lat, lng = "Norteamérica", "Estados Unidos / Norteamérica", 38.9072, -77.0369
    elif any(k in blob for k in ["uk", "britain", "europe", "germany", "france", "switzerland", "spain", "sap", "eu "]):
        region, country, lat, lng = "Europa", "Europa", 50.1109, 8.6821
    elif any(k in blob for k in ["korea", "japan", "taiwan", "china", "vietnam", "india", "australia", "southeast asia", "thailand", "philippines"]):
        region, country, lat, lng = "Asia-Pacífico", "Asia-Pacífico", 35.6762, 139.6503
    else:
        region, country, lat, lng = "Global", "Global", 48.8566, 2.3522

    # Remediación sugerida por categoría
    mitigations = {
        "Zero-Day / CVE": "Verificar inventario de versiones afectadas, aplicar los parches oficiales del fabricante y restringir exposición a internet mientras se completa la remediación.",
        "Ransomware": "Validar copias de seguridad inmutables (3-2-1), aislar segmentos comprometidos, revisar telemetría EDR y auditar accesos remotos/VPN.",
        "Cadena de Suministro": "Auditar dependencias, repositorios y paquetes descargados recientemente; verificar firmas digitales y rotar tokens CI/CD con MFA resistente a phishing.",
        "Ciberespionaje": "Revisar logs de autenticación, cazar persistencia (túneles SSH/web shells) y endurecer controles de tráfico saliente (egress).",
        "Infraestructura Crítica": "Aplicar microsegmentación OT/IT, reforzar monitoreo continuo 24/7 y validar planes de contingencia operativa.",
        "Data Leaks / Foros": "Verificar exposición de dominios/CURP/correos en muestras filtradas, rotar credenciales, activar MFA resistente a phishing y proteger líneas contra SIM swapping.",
        "Brecha de Datos": "Auditar cuentas y sesiones activas, forzar rotación de credenciales expuestas, exigir MFA y alertar ante campañas de phishing derivadas.",
    }
    return category, severity, region, country, lat, lng, mitigations[category]


def parse_rss_date(date_str: str) -> str:
    if not date_str:
        return datetime.date.today().isoformat()
    try:
        dt = email.utils.parsedate_to_datetime(date_str)
        return dt.date().isoformat()
    except Exception:
        m = re.search(r"(\d{4}-\d{2}-\d{2})", date_str)
        return m.group(1) if m else datetime.date.today().isoformat()


def collect_rss_items(cutoff_hours: int = 24):
    items = []
    now_utc = datetime.datetime.now(datetime.timezone.utc)
    cutoff = now_utc - datetime.timedelta(hours=cutoff_hours)

    for source_name, url in RSS_FEEDS:
        try:
            raw = fetch_url(url)
            root = ET.fromstring(raw)
        except Exception as exc:
            print(f"[WARN] No se pudo leer {source_name}: {exc}")
            continue

        for entry in root.findall(".//item")[:15]:
            title = clean_html(entry.findtext("title", ""))
            link = (entry.findtext("link") or "").strip()
            desc = clean_html(entry.findtext("description", ""))
            pub_raw = entry.findtext("pubDate", "")
            if not title or not link:
                continue

            # Filtrar por ventana reciente si se pudo parsear la fecha
            try:
                pub_dt = email.utils.parsedate_to_datetime(pub_raw)
                if pub_dt.tzinfo is None:
                    pub_dt = pub_dt.replace(tzinfo=datetime.timezone.utc)
                if pub_dt < cutoff:
                    continue
            except Exception:
                pass

            cve = detect_cve(f"{title} {desc}")
            category, severity, region, country, lat, lng, mitigation = classify_incident(title, desc)
            items.append({
                "id": make_id(link),
                "title": title,
                "date": parse_rss_date(pub_raw),
                "region": region,
                "country": country,
                "lat": lat,
                "lng": lng,
                "category": category,
                "severity": severity,
                "cve": cve,
                "summary": desc[:340] + ("..." if len(desc) > 340 else ""),
                "impact": f"Incidente reportado por {source_name} en categoría {category}. Revisar detalle técnico en la fuente original.",
                "mitigation": mitigation,
                "sourceName": source_name,
                "sourceUrl": link,
            })
    return items


def collect_cisa_kev(days_back: int = 3):
    new_kev = []
    new_incidents = []
    try:
        data = json.loads(fetch_url(CISA_KEV_URL).decode("utf-8"))
    except Exception as exc:
        print(f"[WARN] No se pudo leer CISA KEV: {exc}")
        return new_kev, new_incidents

    today = datetime.date.today()
    cutoff = today - datetime.timedelta(days=days_back)

    for v in data.get("vulnerabilities", []):
        added = v.get("dateAdded", "")
        try:
            added_dt = datetime.date.fromisoformat(added)
        except Exception:
            continue
        if added_dt < cutoff:
            continue

        cve_id = v.get("cveID", "N/A")
        vendor = v.get("vendorProject", "")
        product = v.get("product", "")
        vuln_name = v.get("vulnerabilityName", "")
        short_desc = v.get("shortDescription", "")
        action = v.get("requiredAction", "Aplicar mitigaciones del fabricante.")
        due_date = v.get("dueDate", "")
        url = f"https://nvd.nist.gov/vuln/detail/{cve_id}"

        new_kev.append({
            "id": cve_id,
            "product": f"{vendor} {product}".strip(),
            "impact": vuln_name or short_desc[:140],
            "status": f"CISA KEV (vence {due_date})" if due_date else "CISA KEV",
            "url": url,
        })
        new_incidents.append({
            "id": make_id(f"cisa-kev-{cve_id}"),
            "title": f"CISA KEV: {vendor} {product} — {vuln_name} ({cve_id})".strip(),
            "date": added,
            "region": "Global",
            "country": "Global",
            "lat": 38.8977,
            "lng": -77.0365,
            "category": "Zero-Day / CVE",
            "severity": "Crítica",
            "cve": cve_id,
            "summary": short_desc,
            "impact": f"Vulnerabilidad activamente explotada incorporada al catálogo CISA KEV. Plazo federal: {due_date}.",
            "mitigation": action,
            "sourceName": "CISA KEV / NVD",
            "sourceUrl": url,
        })
    return new_kev, new_incidents


def build_email_html(new_items, now_str: str) -> str:
    has_critical = any(i["severity"] == "Crítica" for i in new_items)
    risk_label = "CRÍTICO" if has_critical else "ALTO"
    risk_color = "#fb7185" if has_critical else "#fbbf24"

    rows_html = []
    for idx, item in enumerate(new_items[:15]):
        bg = ' style="background-color: #f8fafc;"' if idx % 2 == 1 else ""
        sev_color = "#be123c" if item["severity"] == "Crítica" else "#b45309"
        rows_html.append(
            f"<tr{bg}>"
            f'<td style="padding: 8px; border: 1px solid #e2e8f0;"><b>{html.escape(item["title"][:85])}</b></td>'
            f'<td style="padding: 8px; border: 1px solid #e2e8f0;">{html.escape(item["cve"] if item["cve"] != "N/A" else item["category"])}</td>'
            f'<td style="padding: 8px; border: 1px solid #e2e8f0; color: {sev_color}; font-weight: bold;">{html.escape(item["severity"])}</td>'
            f'<td style="padding: 8px; border: 1px solid #e2e8f0;">{html.escape(item["date"])} · {html.escape(item["region"])}</td>'
            f"</tr>"
        )

    details_html = []
    sources_html = []
    for item in new_items[:15]:
        t = html.escape(item["title"])
        s = html.escape(item["summary"])
        src_name = html.escape(item["sourceName"])
        src_url = html.escape(item["sourceUrl"])
        details_html.append(
            f'<li><b>{html.escape(item["category"])} — {t}:</b> {s} '
            f'(<a href="{src_url}">{src_name}</a>)</li>'
        )
        sources_html.append(f'<li><a href="{src_url}">{src_name} — {t}</a></li>')

    return f"""<div style="font-family: Arial, Helvetica, sans-serif; color: #1e293b; max-width: 720px; line-height: 1.55;">
  <div style="background-color: #0f172a; color: #f8fafc; padding: 20px 24px; border-radius: 8px 8px 0 0;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: #38bdf8; font-weight: bold;">Informe Ejecutivo de Inteligencia de Ciberseguridad</p>
    <h2 style="margin: 6px 0 4px 0; font-size: 20px; color: #ffffff;">Panorama Global de Amenazas y Tecnologías Afectadas</h2>
    <p style="margin: 0; font-size: 12px; color: #cbd5e1;">Corte: {html.escape(now_str)} &nbsp;|&nbsp; <b style="color: {risk_color};">Nivel de Riesgo Global: {risk_label}</b></p>
  </div>

  <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px; background-color: #ffffff;">
    <h3 style="margin-top: 0; color: #0f172a; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">1. Resumen Ejecutivo</h3>
    <p style="margin-top: 8px;">En el ciclo automático de las últimas 12 horas se detectaron <b>{len(new_items)} nuevos incidentes y alertas de ciberseguridad</b> en fuentes globales verificadas (CISA KEV, The Hacker News, BleepingComputer, SecurityWeek y The Record).</p>

    <h3 style="color: #0f172a; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">2. Matriz de Tecnologías Afectadas y Severidad</h3>
    <table style="width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 10px;">
      <thead>
        <tr style="background-color: #f1f5f9; text-align: left;">
          <th style="padding: 8px; border: 1px solid #cbd5e1;">Incidente / Tecnología</th>
          <th style="padding: 8px; border: 1px solid #cbd5e1;">CVE / Vector</th>
          <th style="padding: 8px; border: 1px solid #cbd5e1;">Severidad</th>
          <th style="padding: 8px; border: 1px solid #cbd5e1;">Fecha / Región</th>
        </tr>
      </thead>
      <tbody>
        {"".join(rows_html)}
      </tbody>
    </table>

    <h3 style="color: #0f172a; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-top: 20px;">3. Incidentes Críticos y Novedades Globales</h3>
    <ul style="padding-left: 20px; margin-top: 8px;">
      {"".join(details_html)}
    </ul>

    <h3 style="color: #0f172a; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">4. Acciones Recomendadas Priorizadas</h3>
    <ol style="padding-left: 20px; margin-top: 8px;">
      <li><b>Inmediata (0–24 h):</b> Validar inventario frente a los CVE críticos y avisos CISA KEV listados arriba y aplicar parches o mitigaciones temporales en activos expuestos a internet.</li>
      <li><b>Corto plazo (24–72 h):</b> Revisar telemetría de EDR/SIEM, sesiones activas, cuentas privilegiadas y dependencias recientes en pipelines CI/CD.</li>
      <li><b>Preventiva:</b> Reforzar segmentación de red, MFA resistente a phishing y copias de seguridad inmutables 3-2-1.</li>
    </ol>

    <h3 style="color: #0f172a; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">5. Fuentes Verificadas</h3>
    <ul style="padding-left: 20px; margin-top: 8px; font-size: 12.5px;">
      {"".join(sources_html)}
    </ul>
  </div>
</div>"""


def send_email_smtp(subject: str, html_body: str, plain_body: str):
    smtp_user = os.environ.get("SMTP_USER", "").strip()
    smtp_pass = os.environ.get("SMTP_APP_PASSWORD", "").strip()
    recipients_raw = os.environ.get("RECIPIENT_EMAILS", "").strip()
    smtp_host = os.environ.get("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port = int(os.environ.get("SMTP_PORT", "465"))

    if not smtp_user or not smtp_pass or not recipients_raw:
        print("[INFO] Variables SMTP_USER / SMTP_APP_PASSWORD / RECIPIENT_EMAILS no configuradas; omitiendo envío de correo.")
        return

    recipients = [r.strip() for r in recipients_raw.split(",") if r.strip()]
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"CyberPulse Global SOC <{smtp_user}>"
    msg["To"] = ", ".join(recipients)
    msg.attach(MIMEText(plain_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    context = ssl.create_default_context()
    with smtplib.SMTP_SSL(smtp_host, smtp_port, context=context) as server:
        server.login(smtp_user, smtp_pass)
        server.sendmail(smtp_user, recipients, msg.as_string())
    print(f"[OK] Correo enviado automáticamente a: {', '.join(recipients)}")


def main():
    if DATA_PATH.exists():
        store = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    else:
        store = {"updatedAt": "", "incidents": [], "kevList": []}

    existing_ids = {i["id"] for i in store.get("incidents", [])}
    existing_urls = {i.get("sourceUrl") for i in store.get("incidents", [])}
    existing_kevs = {k["id"] for k in store.get("kevList", [])}

    fetched_kev, kev_incidents = collect_cisa_kev(days_back=3)
    rss_incidents = collect_rss_items(cutoff_hours=24)

    new_items = []
    for item in kev_incidents + rss_incidents:
        if item["id"] in existing_ids or item["sourceUrl"] in existing_urls:
            continue
        existing_ids.add(item["id"])
        existing_urls.add(item["sourceUrl"])
        new_items.append(item)

    new_kevs = [k for k in fetched_kev if k["id"] not in existing_kevs]

    now_mx = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-6)))
    now_iso = now_mx.isoformat(timespec="seconds")
    now_human = now_mx.strftime("%d/%m/%Y · %H:%M h (CST)")

    if new_items or new_kevs:
        merged_incidents = new_items + store.get("incidents", [])
        merged_incidents.sort(key=lambda x: (x.get("date", ""), x.get("severity") == "Crítica"), reverse=True)
        store["incidents"] = merged_incidents[:MAX_INCIDENTS]
        store["kevList"] = (new_kevs + store.get("kevList", []))[:MAX_KEV]
        store["updatedAt"] = now_iso
        DATA_PATH.write_text(json.dumps(store, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[OK] Guardados {len(new_items)} incidentes nuevos y {len(new_kevs)} entradas KEV.")
    else:
        print("[INFO] Sin novedades en este ciclo.")

    force_send = os.environ.get("FORCE_SEND", "false").lower() == "true"
    items_to_send = new_items if new_items else (store.get("incidents", [])[:8] if force_send else [])

    if items_to_send:
        subject = f"Informe Ejecutivo de Ciberseguridad: {len(items_to_send)} Alertas Globales ({now_human})"
        html_body = build_email_html(items_to_send, now_human)
        plain_lines = [
            f"INFORME EJECUTIVO DE INTELIGENCIA DE CIBERSEGURIDAD — {now_human}",
            f"Nuevas alertas detectadas: {len(items_to_send)}",
            "",
        ]
        for idx, it in enumerate(items_to_send[:15], 1):
            plain_lines.append(f"{idx}. [{it['severity']}] {it['title']} ({it['cve']}) -> {it['sourceUrl']}")
        send_email_smtp(subject, html_body, "\n".join(plain_lines))


if __name__ == "__main__":
    main()
