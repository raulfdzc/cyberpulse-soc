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

  // --- MODAL DE OPCIONES DE EXPORTACIÓN ---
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

  // --- GRÁFICAS VECTORIALES NATIVAS EN JSPDF ---
  function drawChartsSection(doc, data, startY, pageWidth) {
    const gap = 6;
    const boxW = (pageWidth - 28 - gap) / 2;
    const boxH = 58;
    const leftX = 14;
    const rightX = 14 + boxW + gap;

    // Contenedores de gráficas
    [leftX, rightX].forEach((x) => {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, startY, boxW, boxH, 2, 2, "FD");
    });

    // 1. Gráfica Izquierda: Distribución por Vector de Ataque
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text("Distribución por Vector de Ataque", leftX + 4, startY + 7);

    const catMap = {};
    data.forEach((d) => {
      const c = d.category || "Otros";
      catMap[c] = (catMap[c] || 0) + 1;
    });
    const catEntries =
