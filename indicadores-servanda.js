const SERVANDA_SHEET_ID = "1vYbTzVAsrOxJsqu9bpURZj8TnFbpIlVLCRx9Fnj0nKg";
let sicChartInstance = null;

function normalizarTexto(str) {
  return (str || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parsearGViz(rawText) {
  const jsonStr = rawText.substring(rawText.indexOf("{"), rawText.lastIndexOf("}") + 1);
  return JSON.parse(jsonStr);
}

// 1. Indicador SIC 
async function cargarGraficoSIC() {
  const dom = document.getElementById("grafico-sic-dona");
  if (!dom) return;

  const url = `https://docs.google.com/spreadsheets/d/${SERVANDA_SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent("Demandas_Consumidor")}`;

  try {
    const resp = await fetch(url);
    const data = parsearGViz(await resp.text());

    const cols = data.table.cols.map(c => (c.label || c.id || "").trim());
    const idxCierre = cols.findIndex(c => normalizarTexto(c) === "detalle_cierre");
    const idxTramite = cols.findIndex(c => normalizarTexto(c) === "tipo_tramite");
    if (idxCierre === -1) return;

    const rows = data.table.rows || [];
    let total = 0;
    let favorables = 0;

    rows.forEach(r => {
      const cellCierre = r.c[idxCierre];
      const cierre = cellCierre ? normalizarTexto(cellCierre.f || cellCierre.v) : "";
      if (!cierre || cierre === "detalle_cierre") return;

      const cellTramite = idxTramite !== -1 ? r.c[idxTramite] : null;
      const tramite = cellTramite ? normalizarTexto(cellTramite.f || cellTramite.v) : "";

      total++;

      const esNoFavorable =
        cierre.includes("niega") ||
        cierre.includes("negad") ||
        cierre.includes("desist") ||
        cierre.includes("inasistencia") ||
        cierre.includes("archiv") ||
        cierre.includes("rechaz") ||
        cierre.includes("inadmi") ||
        cierre.includes("desestima") ||
        cierre.includes("absolv") ||
        cierre.includes("perencion") ||
        cierre.includes("falta de competencia");

      const esFavorable =
        !esNoFavorable &&
        (
          cierre.includes("concilia") ||
          cierre.includes("concede") ||
          cierre.includes("accede") ||
          cierre.includes("favor") ||
          cierre.includes("prospera") ||
          cierre.includes("ordena") ||
          cierre.includes("declara") ||
          tramite.includes("conciliacion")
        );

      if (esFavorable) {
        favorables++;
      }
    });

    if (total === 0) return;

    const otras = total - favorables;
    const pctFavor = Math.round((favorables / total) * 100);
    const pctOtras = 100 - pctFavor;

    document.getElementById("sic-pct-exito").textContent = `${pctFavor}%`;
    document.getElementById("sic-total-demandas").textContent = total.toLocaleString("es-CO");
    document.getElementById("sic-leg-favor").textContent = `${pctFavor}% Decisiones favorables / Acuerdos`;
    document.getElementById("sic-leg-contra").textContent = `${pctOtras}% Otras decisiones / Sin defensa`;

    sicChartInstance = echarts.init(dom);
    sicChartInstance.setOption({
      animation: true,
      animationDuration: 700,
      tooltip: { show: false },
      series: [{
        type: "pie",
        radius: ["68%", "95%"],
        center: ["50%", "84%"],
        startAngle: 180,
        endAngle: 360,
        silent: true,
        label: { show: false },
        labelLine: { show: false },
        itemStyle: { borderColor: "#F7F7F5", borderWidth: 3 },
        data: [
          { value: favorables, itemStyle: { color: "#7A1C2E" } },
          { value: otras, itemStyle: { color: "#2C3E50" } }
        ]
      }]
    });

    window.addEventListener("resize", () => {
      if (sicChartInstance) sicChartInstance.resize();
    });
  } catch (err) {
    console.error("Error cargando Demandas_Consumidor:", err);
  }
}

// 2. Indicador Mascotas 
async function cargarGraficoMascotas() {
  const grid = document.getElementById("pet-paws-grid");
  if (!grid) return;

  const url = `https://docs.google.com/spreadsheets/d/${SERVANDA_SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent("Mascotas_Colombia")}`;

  try {
    const resp = await fetch(url);
    const data = parsearGViz(await resp.text());

    const cols = data.table.cols.map(c => (c.label || c.id || "").trim());
    const idxPct = cols.findIndex(c => normalizarTexto(c) === "porcentaje_hogares");
    if (idxPct === -1) return;

    const rows = data.table.rows || [];
    let valorCrudo = null;
    for (let i = rows.length - 1; i >= 0; i--) {
      const cell = rows[i].c[idxPct];
      if (cell && cell.v !== null && cell.v !== "") {
        valorCrudo = cell.v;
        break;
      }
    }

    if (valorCrudo === null) return;

    const porcentaje = Math.max(0, Math.min(100, Math.round(parseFloat(valorCrudo))));
    const huellasActivas = Math.round(porcentaje / 10);

    document.getElementById("pet-pct-numero").textContent = `${porcentaje}%`;

    const items = grid.querySelectorAll(".paw-item");
    items.forEach((item, idx) => {
      item.classList.toggle("activa", idx < huellasActivas);
    });
  } catch (err) {
    console.error("Error cargando Mascotas_Colombia:", err);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  cargarGraficoSIC();
  cargarGraficoMascotas();
});