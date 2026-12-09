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

  async function generateExecutivePDF() {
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
      const doc = new jsPDF({ orientation: "l", unit: "mm", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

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
      doc.text("Reporte Ejecutivo de Inteligencia de Amenazas y Ciberseguridad", 14, 19.5);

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
      const totalCrit = data.filter(i => i.severity === "Crítica").length;
      const totalHigh = data.filter(i => i.severity === "Alta").length;
      const totalCats = new Set(data.map(i => i.category)).size;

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

      // 3. Tabla de incidentes
      const rows = data.map(d => [
        d.date || "N/A",
        (d.severity || "N/A").toUpperCase(),
        d.category || "General",
        `${d.country || "Global"}\n(${d.region || "Global"})`,
        `${d.title || "Sin título"}${d.cve && d.cve !== "N/A" ? `\nRef: ${d.cve}` : ""}`,
        d.mitigation || "Sin mitigación registrada",
        d.sourceName || "N/A"
      ]);

      doc.autoTable({
        startY: 58,
        margin: { bottom: 18 },
        head: [["Fecha", "Severidad", "Categoría", "País / Región", "Incidente / Referencia", "Mitigación Recomendada", "Fuente"]],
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
        columnStyles: {
          0: { cellWidth: 21 },
          1: { cellWidth: 21, fontStyle: "bold", halign: "center" },
          2: { cellWidth: 30 },
          3: { cellWidth: 28 },
          4: { cellWidth: 74 },
          5: { cellWidth: 70 },
          6: { cellWidth: 25 }
        },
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

      // 4. Pie de página con conteo real en todas las hojas
      const totalPages = doc.internal.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setDrawColor(226, 232, 240);
        doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(
          "CyberPulse Global SOC — TLP:CLEAR | Reporte de Inteligencia de Amenazas",
          14,
          pageHeight - 8
        );
        doc.text(
          `Página ${i} de ${totalPages}`,
          pageWidth - 14,
          pageHeight - 8,
          { align: "right" }
        );
      }

      const fechaArchivo = new Date().toISOString().slice(0, 10);
      doc.save(`CyberPulse_SOC_Reporte_${fechaArchivo}.pdf`);
      if (typeof showToast === "function") showToast(`Reporte PDF generado con ${data.length} incidentes`);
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

  document.addEventListener("DOMContentLoaded", () => {
    const btn = document.getElementById("btn-export-pdf");
    if (btn) btn.addEventListener("click", generateExecutivePDF);
  });
})();
