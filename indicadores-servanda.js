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

// 1. Indicador SIC (Media dona desde demandas_consumidor)
async function cargarGraficoSIC() {
  const dom = document.getElementById("grafico-sic-dona");
  if (!dom) return;

  const url = `https://docs.google.com/spreadsheets/d/${SERVANDA_SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent("demandas_consumidor")}`;

  try {
    const resp = await fetch(url);
    const data = parsearGViz(await resp.text());

    const cols = data.table.cols.map(c => (c.label || c.id || "").trim());
    const idxCierre = cols.findIndex(c => normalizarTexto(c) === "detalle_cierre");
    if (idxCierre === -1) return;

    const rows = data.table.rows || [];
    let total = 0;
    let favorables = 0;

    rows.forEach(r => {
      const cell = r.c[idxCierre];
      const valor = cell ? normalizarTexto(cell.f || cell.v) : "";
      if (!valor || valor === "detalle_cierre") return;

      total++;
      if (
        valor.includes("favorable") ||
        valor.includes("consumidor") ||
        valor.includes("demandante") ||
        valor.includes("accede") ||
        valor.includes("sentencia")
      ) {
        favorables++;
      }
    });

    if (total === 0) return;

    const otras = total - favorables;
    const pctFavor = Math.round((favorables / total) * 100);
    const pctOtras = 100 - pctFavor;

    document.getElementById("sic-pct-exito").textContent = `${pctFavor}%`;
    document.getElementById("sic-total-demandas").textContent = total.toLocaleString("es-CO");
    document.getElementById("sic-leg-favor").textContent = `${pctFavor}% Decisiones favorables (Consumidor)`;
    document.getElementById("sic-leg-contra").textContent = `${pctOtras}% Otras decisiones / Desestimadas`;

    sicChartInstance = echarts.init(dom);
    sicChartInstance.setOption({
      animation: true,
      animationDuration: 700,
      tooltip: { show: false },
      series: [{
        type: "pie",
        radius: ["66%", "94%"],
        center: ["50%", "88%"],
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
    console.error("Error cargando demandas_consumidor:", err);
  }
}

// 2. Indicador Mascotas (SVG perro y gato desde mascotas_colombia)
async function cargarGraficoMascotas() {
  const rect = document.getElementById("pet-fill-rect");
  if (!rect) return;

  const url = `https://docs.google.com/spreadsheets/d/${SERVANDA_SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent("mascotas_colombia")}`;

  try {
    const resp = await fetch(url);
    const data = parsearGViz(await resp.text());

    const cols = data.table.cols.map(c => (c.label || c.id || "").trim());
    let idxPct = cols.findIndex(c => normalizarTexto(c).includes("porcentaje"));
    if (idxPct === -1) idxPct = cols.length - 1;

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

    let porcentaje = parseFloat(String(valorCrudo).replace("%", "").replace(",", "."));
    if (porcentaje > 0 && porcentaje <= 1) {
      porcentaje = Math.round(porcentaje * 100);
    } else {
      porcentaje = Math.round(porcentaje);
    }

    porcentaje = Math.max(0, Math.min(100, porcentaje));

    document.getElementById("pet-pct-numero").textContent = `${porcentaje}%`;

    const baseY = 156;
    const alturaTotalSilueta = 132;
    const alturaRelleno = (porcentaje / 100) * alturaTotalSilueta;
    const nuevaY = baseY - alturaRelleno;

    rect.setAttribute("y", nuevaY.toFixed(1));
    rect.setAttribute("height", alturaRelleno.toFixed(1));
  } catch (err) {
    console.error("Error cargando mascotas_colombia:", err);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  cargarGraficoSIC();
  cargarGraficoMascotas();
});