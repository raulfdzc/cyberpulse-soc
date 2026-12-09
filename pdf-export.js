(function () {
  let pdfLibsLoaded = false;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensurePdfLibraries() {
    if (pdfLibsLoaded && window.jspdf && window.jspdf.jsPDF) return;
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js");
    pdfLibsLoaded = true;
  }

  function ensureOptionsModal() {
    if (document.getElementById("pdf-options-modal")) return;

    const modal = document.createElement("div");
    modal.id = "pdf-options-modal";
    modal.className = "fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm";
    modal.innerHTML = `
      <div class="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-white">Configurar Reporte PDF</h3>
            <p class="mt-0.5 text-xs text-slate-400">Elige qué secciones incluir en el documento</p>
          </div>
          <button id="pdf-modal-close" type="button" class="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 transition hover:text-white" aria-label="Cerrar">
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="mt-4 space-y-2.5 text-sm">
          <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 transition hover:border-cyan-500/40">
            <input id="opt-pdf-charts" type="checkbox" checked class="mt-0.5 h-4 w-4 accent-cyan-500" />
            <div>
              <div class="font-semibold text-slate-100">Incluir gráficas estadísticas</div>
              <div class="text-xs text-slate-400">Vectores de ataque y comparativa de severidad por región</div>
            </div>
          </label>

          <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 transition hover:border-cyan-500/40">
            <input id="opt-pdf-details" type="checkbox" class="mt-0.5 h-4 w-4 accent-cyan-500" />
            <div>
              <div class="font-semibold text-slate-100">Detalle completo y mitigaciones</div>
              <div class="text-xs text-slate-400">Desmárcalo para un resumen ejecutivo compacto (menos texto)</div>
            </div>
          </label>

          <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 transition hover:border-cyan-500/40">
            <input id="opt-pdf-kev" type="checkbox" checked class="mt-0.5 h-4 w-4 accent-cyan-500" />
            <div>
              <div class="font-semibold text-slate-100">Radar Zero-Day & CISA KEV</div>
              <div class="text-xs text-slate-400">Agrega la tabla de vulnerabilidades activamente explotadas</div>
            </div>
          </label>
        </div>

        <div class="mt-5 flex items-center justify-end gap-2 border-t border-slate-800 pt-4">
          <button id="pdf-modal-cancel" type="button" class="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:text-white">
            Cancelar
          </button>
          <button id="pdf-modal-generate" type="button" class="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-400">
            Descargar PDF
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const closeModal = () => {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    };

    document.getElementById("pdf-modal-close").addEventListener("click", closeModal);
    document.getElementById("pdf-modal-cancel").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });

    document.getElementById("pdf-modal-generate").addEventListener("click", () => {
      const options = {
        includeCharts: document.getElementById("opt-pdf-charts").checked,
        includeDetails: document.getElementById("opt-pdf-details").checked,
        includeKev: document.getElementById("opt-pdf-kev").checked
      };
      closeModal();
      generateExecutivePDF(options);
    });
  }

  function openOptionsModal() {
    ensureOptionsModal();
    const modal = document.getElementById("pdf-options-modal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }

  function drawChartsSection(doc, data, startY, pageWidth) {
    const gap = 6;
    const boxW = (pageWidth - 28 - gap) / 2;
    const boxH = 58;
    const leftX = 14;
    const rightX = 14 + boxW + gap;

    [leftX, rightX].forEach((x) => {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, startY, boxW, boxH, 2, 2, "FD");
    });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text("Distribución por Vector de Ataque", leftX + 4, startY + 7);

    const catMap = {};
    data.forEach((d) => {
      const c = d.category || "Otros";
      catMap[c] = (catMap[c] || 0) + 1;
    });
    const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxCat = Math.max(...catEntries.map((e) => e[1]), 1);
    const palette = [
      [6, 182, 212],
      [225, 29, 72],
      [217, 119, 6],
      [139, 92, 246],
      [16, 185, 129],
      [59, 130, 246]
    ];

    catEntries.forEach(([label, count], idx) => {
      const y = startY + 14 + idx * 7;
      const barMaxW = boxW - 56;
      const barW = Math.max((count / maxCat) * barMaxW, 2);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      const shortLabel = label.length > 21 ? label.slice(0, 20) + "…" : label;
      doc.text(shortLabel, leftX + 4, y + 3.2);

      doc.setFillColor(226, 232, 240);
      doc.roundedRect(leftX + 40, y, barMaxW, 4, 1, 1, "F");

      doc.setFillColor(...palette[idx % palette.length]);
      doc.roundedRect(leftX + 40, y, barW, 4, 1, 1, "F");

      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(String(count), leftX + 40 + barMaxW + 3, y + 3.2);
    });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text("Severidad por Región", rightX + 4, startY + 7);

    doc.setFillColor(225, 29, 72);
    doc.rect(rightX + boxW - 38, startY + 4.3, 3, 3, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text("Crítica", rightX + boxW - 33.5, startY + 6.8);

    doc.setFillColor(217, 119, 6);
    doc.rect(rightX + boxW - 18, startY + 4.3, 3, 3, "F");
    doc.text("Alta", rightX + boxW - 13.5, startY + 6.8);

    const regions = ["Norteamérica", "Europa", "Asia-Pacífico", "Latinoamérica", "Global"];
    const regionStats = regions.map((r) => {
      const crit = data.filter((i) => i.region === r && i.severity === "Crítica").length;
      const high = data.filter((i) => i.region === r && i.severity === "Alta").length;
      return { region: r, crit, high, total: crit + high };
    });
    const maxReg = Math.max(...regionStats.map((r) => r.total), 1);

    regionStats.forEach((item, idx) => {
      const y = startY + 15 + idx * 8;
      const barMaxW = boxW - 52;
      const critW = (item.crit / maxReg) * barMaxW;
      const highW = (item.high / maxReg) * barMaxW;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text(item.region, rightX + 4, y + 3.5);

      doc.setFillColor(226, 232, 240);
      doc.roundedRect(rightX + 34, y, barMaxW, 4.5, 1, 1, "F");

      if (critW > 0) {
        doc.setFillColor(225, 29, 72);
        doc.rect(rightX + 34, y, critW, 4.5, "F");
      }
      if (highW > 0) {
        doc.setFillColor(217, 119, 6);
        doc.rect(rightX + 34 + critW, y, highW, 4.5, "F");
      }

      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(`${item.crit}/${item.high}`, rightX + 34 + barMaxW + 3, y + 3.5);
    });

    return startY + boxH + 6;
  }

  async function generateExecutivePDF(options = { includeCharts: true, includeDetails: false, includeKev: true }) {
    const btn = document.getElementById("btn-export-pdf");
    const originalHTML = btn ? btn.innerHTML : "";

    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Generando PDF...";
      }

      await ensurePdfLibraries();

      const data = typeof getFilteredIncidents === "function" ? getFilteredIncidents() : [];
      if (!data.length) {
        if (typeof showToast === "function") showToast("No hay incidentes para exportar con los filtros actuales");
        return;
      }

      const { jsPDF } = window.jspdf;
      const ownerKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const doc = new jsPDF({
        orientation: "l",
        unit: "mm",
        format: "a4",
        encryption: {
          userPassword: "",
          ownerPassword: ownerKey,
          userPermissions: ["print"]
        }
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      // Metadatos internos del PDF (marcador invisible)
      doc.setProperties({
        title: "CyberPulse Global SOC — Reporte de Inteligencia de Amenazas",
        subject: "Copyright: Raúl Fernández",
        author: "Raúl Fernández",
        keywords: "CyberPulse, SOC, Ciberseguridad, Copyright: Raúl Fernández",
        creator: "CyberPulse Global SOC | Copyright: Raúl Fernández"
      });

      // 1. Encabezado ejecutivo
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, 28, "F");
      doc.setFillColor(6, 182, 212);
      doc.rect(0, 28, pageWidth, 1.5, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(17);
      doc.text("CYBERPULSE GLOBAL SOC", 14, 12.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(148, 163, 184);
      const subtitulo = options.includeDetails
        ? "Reporte Completo de Inteligencia de Amenazas y Mitigaciones"
        : "Resumen Ejecutivo de Inteligencia de Amenazas";
      doc.text(subtitulo, 14, 19.5);

      const fechaGen = new Date().toLocaleString("es-MX", {
        dateStyle: "medium",
        timeStyle: "short"
      });

      const filtrosActivos = [
        typeof state !== "undefined" && state.region !== "Todas" ? `Región: ${state.region}` : null,
        typeof state !== "undefined" && state.category !== "Todas" ? `Categoría: ${state.category}` : null,
        typeof state !== "undefined" && state.severity !== "Todas" ? `Severidad: ${state.severity}` : null,
        typeof state !== "undefined" && state.search.trim() ? `Búsqueda: "${state.search.trim()}"` : null,
        typeof state !== "undefined" && state.activeTab === "watchlist" ? "Vista: Seguimiento" : null
      ].filter(Boolean).join(" | ") || "Alcance: Todos los incidentes";

      doc.setTextColor(226, 232, 240);
      doc.setFontSize(8.5);
      doc.text(`Generado: ${fechaGen}`, pageWidth - 14, 12, { align: "right" });
      doc.setTextColor(148, 163, 184);
      doc.text(filtrosActivos, pageWidth - 14, 19, { align: "right" });

      // 2. Tarjetas KPI
      const totalCrit = data.filter((i) => i.severity === "Crítica").length;
      const totalHigh = data.filter((i) => i.severity === "Alta").length;
      const totalCats = new Set(data.map((i) => i.category)).size;

      const kpis = [
        { label: "INCIDENTES EN REPORTE", value: String(data.length), color: [6, 182, 212] },
        { label: "SEVERIDAD CRÍTICA", value: String(totalCrit), color: [225, 29, 72] },
        { label: "SEVERIDAD ALTA", value: String(totalHigh), color: [217, 119, 6] },
        { label: "VECTORES / CATEGORÍAS", value: String(totalCats), color: [99, 102, 241] }
      ];

      const cardW = (pageWidth - 28 - 15) / 4;
      kpis.forEach((k, idx) => {
        const x = 14 + idx * (cardW + 5);
        const y = 35;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, y, cardW, 17, 2, 2, "FD");

        doc.setFillColor(...k.color);
        doc.rect(x, y, 2.5, 17, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(k.label, x + 6, y + 6);

        doc.setFontSize(13.5);
        doc.setTextColor(15, 23, 42);
        doc.text(k.value, x + 6, y + 13.5);
      });

      let currentY = 58;

      // 3. Gráficas Estadísticas (opcional)
      if (options.includeCharts) {
        currentY = drawChartsSection(doc, data, currentY, pageWidth);
      }

      // 4. Tabla de Incidentes
      const head = options.includeDetails
        ? [["Fecha", "Severidad", "Categoría", "País / Región", "Incidente / Referencia", "Mitigación Recomendada", "Fuente"]]
        : [["Fecha", "Severidad", "Categoría", "País / Región", "Incidente / Vulnerabilidad", "Fuente"]];

      const rows = options.includeDetails
        ? data.map((d) => [
            d.date || "N/A",
            (d.severity || "N/A").toUpperCase(),
            d.category || "General",
            `${d.country || "Global"}\n(${d.region || "Global"})`,
            `${d.title || "Sin título"}${d.cve && d.cve !== "N/A" ? `\nRef: ${d.cve}` : ""}`,
            d.mitigation || "Sin mitigación registrada",
            d.sourceName || "N/A"
          ])
        : data.map((d) => [
            d.date || "N/A",
            (d.severity || "N/A").toUpperCase(),
            d.category || "General",
            d.country || "Global",
            d.title || "Sin título",
            d.sourceName || "N/A"
          ]);

      const columnStyles = options.includeDetails
        ? {
            0: { cellWidth: 21 },
            1: { cellWidth: 21, fontStyle: "bold", halign: "center" },
            2: { cellWidth: 30 },
            3: { cellWidth: 28 },
            4: { cellWidth: 74 },
            5: { cellWidth: 70 },
            6: { cellWidth: 25 }
          }
        : {
            0: { cellWidth: 22 },
            1: { cellWidth: 22, fontStyle: "bold", halign: "center" },
            2: { cellWidth: 34 },
            3: { cellWidth: 32 },
            4: { cellWidth: "auto" },
            5: { cellWidth: 32 }
          };

      doc.autoTable({
        startY: currentY,
        margin: { bottom: 16 },
        head,
        body: rows,
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 2.8,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
          lineWidth: 0.1,
          valign: "top"
        },
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontStyle: "bold"
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        columnStyles,
        didParseCell: function (hookData) {
          if (hookData.section === "body" && hookData.column.index === 1) {
            const val = String(hookData.cell.raw || "").toUpperCase();
            if (val === "CRÍTICA" || val === "CRITICAL") {
              hookData.cell.styles.textColor = [190, 18, 60];
              hookData.cell.styles.fillColor = [255, 241, 242];
            } else if (val === "ALTA" || val === "HIGH") {
              hookData.cell.styles.textColor = [180, 83, 9];
              hookData.cell.styles.fillColor = [255, 251, 235];
            }
          }
        }
      });

      // 5. Tabla Radar Zero-Day & CISA KEV (opcional)
      if (options.includeKev && typeof KEV_LIST !== "undefined" && Array.isArray(KEV_LIST) && KEV_LIST.length > 0) {
        let kevStartY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : currentY) + 10;
        if (kevStartY > pageHeight - 45) {
          doc.addPage();
          kevStartY = 18;
        }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text("Radar Zero-Day & CISA KEV (Explotación Activa)", 14, kevStartY);

        doc.autoTable({
          startY: kevStartY + 4,
          margin: { bottom: 16 },
          head: [["Identificador", "Producto / Tecnología", "Impacto Técnico", "Estado"]],
          body: KEV_LIST.map((k) => [k.id || "N/A", k.product || "N/A", k.impact || "N/A", k.status || "N/A"]),
          theme: "grid",
          styles: {
            font: "helvetica",
            fontSize: 8,
            cellPadding: 2.8,
            textColor: [30, 41, 59],
            lineColor: [226, 232, 240],
            lineWidth: 0.1
          },
          headStyles: {
            fillColor: [30, 41, 59],
            textColor: [255, 255, 255],
            fontStyle: "bold"
          },
          alternateRowStyles: {
            fillColor: [248, 250, 252]
          },
          columnStyles: {
            0: { cellWidth: 44, fontStyle: "bold", textColor: [8, 145, 178] },
            1: { cellWidth: 58 },
            2: { cellWidth: "auto" },
            3: { cellWidth: 42, fontStyle: "bold", textColor: [190, 18, 60] }
          }
        });
      }

      // 6. Marca de agua discreta + Pie de página sutil + Marcador invisible en todas las hojas
      const totalPages = doc.internal.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);

        // Marca de agua diagonal muy tenue
        doc.saveGraphicsState();
        doc.setGState(new doc.GState({ opacity: 0.06 }));
        doc.setFont("helvetica", "bold");
        doc.setFontSize(34);
        doc.setTextColor(15, 23, 42);
        doc.text("Raúl Fernández · CyberPulse SOC", pageWidth / 2, pageHeight / 2, {
          align: "center",
          angle: 25
        });
        doc.restoreGraphicsState();

        // Pie de página discreto
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        doc.text("CyberPulse | Raúl Fernández ©️2026 ", 14, pageHeight - 7);
        doc.text(`${i} / ${totalPages}`, pageWidth - 14, pageHeight - 7, { align: "right" });

        // Marcador invisible
        doc.setFontSize(1);
        doc.setTextColor(255, 255, 255);
        doc.text("Copyright: Raúl Fernández", 14, pageHeight - 2);
      }

      const fechaArchivo = new Date().toISOString().slice(0, 10);
      const sufijo = options.includeDetails ? "Completo" : "Ejecutivo";
      doc.save(`CyberPulse_SOC_${sufijo}_${fechaArchivo}.pdf`);
      if (typeof showToast === "function") showToast(`Reporte PDF (${sufijo}) generado con ${data.length} incidentes`);
    } catch (err) {
      console.error(err);
      if (typeof showToast === "function") showToast("No se pudo generar el PDF. Intenta de nuevo.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalHTML;
      }
    }
  }

  function bindPdfButton() {
    const btn = document.getElementById("btn-export-pdf");
    if (btn && !btn.dataset.pdfBound) {
      btn.dataset.pdfBound = "true";
      btn.addEventListener("click", openOptionsModal);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindPdfButton);
  } else {
    bindPdfButton();
  }
})();
