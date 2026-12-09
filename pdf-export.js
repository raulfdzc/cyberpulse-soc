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
        typeof state !== "undefined" && state
