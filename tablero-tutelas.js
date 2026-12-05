// Conexión directa a la pestaña Tutelas de Servanda_contenido
const SHEET_ID = "1vYbTzVAsrOxJsqu9bpURZj8TnFbpIlVLCRx9Fnj0nKg";
const SHEET_NAME = "Tutelas";
const GVIZ_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEET_NAME)}`;

// Diccionario normativo inmutable (Constitución de 1991 y Sentencias Hito)
const DICCIONARIO_CONSTITUCIONAL = [
  {
    keywords: ["salud", "vida digna", "diagnostico", "medicamento"],
    titulo: "Derecho Fundamental a la Salud",
    articulo: "Artículo 49, Constitución Política y Ley Estatutaria 1751 de 2015",
    hito: "Sentencia T-760 de 2008 (Fallo estructural del sistema de salud) y SU-508 de 2020 (Servicios y tecnologías)."
  },
  {
    keywords: ["debido proceso", "defecto", "subsidiariedad", "judicial", "disciplinario"],
    titulo: "Derecho al Debido Proceso",
    articulo: "Artículo 29, Constitución Política de 1991",
    hito: "Sentencia C-590 de 2005 (Causales contra providencias judiciales) y SU-016 de 2021."
  },
  {
    keywords: ["minimo vital", "pension", "laboral", "seguridad social", "estabilidad", "invalidez"],
    titulo: "Mínimo Vital, Trabajo y Seguridad Social",
    articulo: "Artículos 48 y 53, Constitución Política de 1991",
    hito: "Sentencia SU-005 de 2018 (Condición más beneficiosa) y SU-075 de 2018 (Estabilidad laboral reforzada)."
  },
  {
    keywords: ["peticion", "administrativo", "informacion", "respuesta"],
    titulo: "Derecho Fundamental de Petición",
    articulo: "Artículo 23, Constitución Política y Ley Estatutaria 1755 de 2015",
    hito: "Sentencia C-951 de 2014 y T-206 de 2018 (Respuesta de fondo, clara, congruente y oportuna)."
  },
  {
    keywords: ["vivienda", "reasentamiento", "riesgo"],
    titulo: "Derecho a la Vivienda Digna",
    articulo: "Artículo 51, Constitución Política de 1991",
    hito: "Sentencia T-585 de 2008 y T-024 de 2015 (Protección ante zonas de alto riesgo no mitigable)."
  },
  {
    keywords: ["educacion", "desescolariz", "familia", "menor", "ninos"],
    titulo: "Derecho a la Educación y Protección Familiar",
    articulo: "Artículos 44 y 67, Constitución Política de 1991",
    hito: "Sentencia T-743 de 2013 y SU-011 de 2018 (Permanencia educativa y enfoque diferencial)."
  },
  {
    keywords: ["intimidad", "tranquilidad", "buen nombre", "habeas data", "ruido"],
    titulo: "Intimidad Personal, Familiar y Buen Nombre",
    articulo: "Artículo 15, Constitución Política de 1991",
    hito: "Sentencia T-414 de 1992 y T-359 de 2018 (Protección frente a injerencias arbitrarias y contaminación auditiva)."
  },
  {
    keywords: ["igualdad", "discriminacion", "genero", "acoso"],
    titulo: "Derecho a la Igualdad y No Discriminación",
    articulo: "Artículo 13, Constitución Política de 1991",
    hito: "Sentencia C-093 de 2001 (Test integrado de igualdad) y T-141 de 2015 (Debida diligencia reforzada)."
  }
];

const RESPALDO_ACCION_TUTELA = {
  titulo: "Acción de Tutela · Panorama Constitucional",
  articulo: "Artículo 86, Constitución Política y Decreto 2591 de 1991",
  hito: "Decreto 1069 de 2015 (Reglas de reparto) · Sentencia SU-961 de 1999 (Inmediatez y subsidiariedad)."
};

// Estado global de la vista
let datosTutelas = [];
let filtroAccionado = "TODOS";
let filtroDerecho = null;
let textoBusqueda = "";
let chartBarras = null;
let chartsSemidonas = [];

// Utilidades de texto
function normalizarTexto(str) {
  return (str || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function esConcedida(decision) {
  const d = normalizarTexto(decision);
  return d.includes("concede") || d.includes("ampara") || d.includes("tutela");
}

function obtenerFichaNormativa(derechoSeleccionado, areaReferencia = "") {
  if (!derechoSeleccionado) return RESPALDO_ACCION_TUTELA;

  const textoDerecho = normalizarTexto(derechoSeleccionado);
  let match = DICCIONARIO_CONSTITUCIONAL.find(item =>
    item.keywords.some(kw => textoDerecho.includes(kw))
  );

  // Nivel 1 de respaldo: buscar por Area_Tematica si el derecho puntual no hizo match
  if (!match && areaReferencia) {
    const textoArea = normalizarTexto(areaReferencia);
    match = DICCIONARIO_CONSTITUCIONAL.find(item =>
      item.keywords.some(kw => textoArea.includes(kw))
    );
  }

  // Nivel 2 de respaldo: Art. 86 C.P. y Decreto 2591 de 1991
  return match || {
    titulo: derechoSeleccionado,
    articulo: RESPALDO_ACCION_TUTELA.articulo,
    hito: RESPALDO_ACCION_TUTELA.hito
  };
}

// Carga desde Google Sheets (GViz JSON)
async function cargarDatosTutelas() {
  try {
    const resp = await fetch(GVIZ_URL);
    const rawText = await resp.text();
    const jsonStr = rawText.substring(rawText.indexOf("{"), rawText.lastIndexOf("}") + 1);
    const data = JSON.parse(jsonStr);

    const cols = data.table.cols.map(c => (c.label || c.id || "").trim());
    const rows = data.table.rows || [];

    datosTutelas = rows
      .map(r => {
        const obj = {};
        cols.forEach((colName, idx) => {
          const cell = r.c[idx];
          obj[colName] = cell ? (cell.f || cell.v || "").toString().trim() : "";
        });
        return obj;
      })
      .filter(fila => fila.Sentencia && fila.Sentencia !== "Sentencia");

    inicializarEventos();
    renderizarTodo();
  } catch (err) {
    console.error("Error cargando pestaña Tutelas:", err);
    document.getElementById("resumen-narrativa").textContent =
      "No fue posible conectar con la base de datos de Servanda en este momento.";
  }
}

function obtenerDatosFiltrados(incluirFiltroDerecho = true) {
  return datosTutelas.filter(row => {
    if (filtroAccionado !== "TODOS") {
      if (normalizarTexto(row.Tipo_Accionado) !== normalizarTexto(filtroAccionado)) {
        return false;
      }
    }
    if (incluirFiltroDerecho && filtroDerecho) {
      if (normalizarTexto(row.Derecho_Fundamental) !== normalizarTexto(filtroDerecho)) {
        return false;
      }
    }
    return true;
  });
}

// 1. Balanza geométrica minimalista
function actualizarBalanza(filas) {
  const total = filas.length;
  const concedidas = filas.filter(r => esConcedida(r.Decision)).length;
  const denegadas = total - concedidas;

  const pctConcede = total > 0 ? Math.round((concedidas / total) * 100) : 50;
  const pctDeniega = total > 0 ? 100 - pctConcede : 50;

  document.getElementById("badge-total-tutelas").textContent = `${total} fallos`;
  document.getElementById("lbl-pct-concede").textContent = total > 0 ? `${pctConcede}%` : "—%";
  document.getElementById("lbl-pct-deniega").textContent = total > 0 ? `${pctDeniega}%` : "—%";
  document.getElementById("lbl-num-concede").textContent = `${concedidas} providencias`;
  document.getElementById("lbl-num-deniega").textContent = `${denegadas} providencias`;

  document.getElementById("svg-pct-concede").textContent = total > 0 ? `${pctConcede}%` : "—";
  document.getElementById("svg-pct-deniega").textContent = total > 0 ? `${pctDeniega}%` : "—";

  const diferencia = (pctConcede - pctDeniega) / 100;
  const angulo = -(diferencia * 14);

  const viga = document.getElementById("balanza-viga-grupo");
  const pesoIzq = document.getElementById("contrapeso-izq");
  const pesoDer = document.getElementById("contrapeso-der");

  if (viga) {
    viga.style.transform = `rotate(${angulo.toFixed(2)}deg)`;
  }
  if (pesoIzq && pesoDer) {
    pesoIzq.style.transform = `translate(68px, 124px) rotate(${(-angulo).toFixed(2)}deg)`;
    pesoDer.style.transform = `translate(272px, 124px) rotate(${(-angulo).toFixed(2)}deg)`;
  }
}

// Selector desplegable de derechos en matriz (sincronizado)
function actualizarSelectorDerechos(filasBaseSinDerecho) {
  const select = document.getElementById("select-derecho-matriz");
  if (!select) return;

  const conteo = {};
  filasBaseSinDerecho.forEach(r => {
    const der = (r.Derecho_Fundamental || "").trim();
    if (der) conteo[der] = (conteo[der] || 0) + 1;
  });

  const derechosOrdenados = Object.entries(conteo).sort((a, b) => a[0].localeCompare(b[0], "es"));

  select.innerHTML =
    `<option value="">Todos los derechos (${filasBaseSinDerecho.length})</option>` +
    derechosOrdenados
      .map(([nombre, cant]) => {
        const selected = filtroDerecho && normalizarTexto(filtroDerecho) === normalizarTexto(nombre) ? "selected" : "";
        return `<option value="${nombre}" ${selected}>${nombre} (${cant})</option>`;
      })
      .join("");
}

// 2. Cuatro Semi-Donas con los derechos fundamentales más tutelados
function actualizarSemiDonas(filasBaseSinDerecho) {
  const contenedor = document.getElementById("contenedor-semidonas");
  chartsSemidonas.forEach(ch => ch.dispose());
  chartsSemidonas = [];
  contenedor.innerHTML = "";

  const conteoPorDerecho = {};
  filasBaseSinDerecho.forEach(r => {
    const der = r.Derecho_Fundamental || "Otros Derechos";
    if (!conteoPorDerecho[der]) {
      conteoPorDerecho[der] = { nombre: der, total: 0, concedidas: 0 };
    }
    conteoPorDerecho[der].total += 1;
    if (esConcedida(r.Decision)) conteoPorDerecho[der].concedidas += 1;
  });

  const top4 = Object.values(conteoPorDerecho)
    .sort((a, b) => b.total - a.total)
    .slice(0, 4);

  const btnLimpiarDer = document.getElementById("btn-limpiar-derecho");
  btnLimpiarDer.style.display = filtroDerecho ? "inline-block" : "none";

  top4.forEach((item, idx) => {
    const pctAmparo = item.total > 0 ? Math.round((item.concedidas / item.total) * 100) : 0;
    const pctNo = 100 - pctAmparo;
    const esActivo = filtroDerecho && normalizarTexto(filtroDerecho) === normalizarTexto(item.nombre);

    const card = document.createElement("div");
    card.className = `tarjeta-semidona${esActivo ? " activa" : ""}`;
    card.innerHTML = `
      <div id="semidona-chart-${idx}" class="lienzo-semidona"></div>
      <div class="semidona-titulo">${item.nombre}</div>
      <div class="semidona-sub">${item.concedidas} de ${item.total} concedidas</div>
    `;

    card.addEventListener("click", () => {
      filtroDerecho = esActivo ? null : item.nombre;
      renderizarTodo();
    });

    contenedor.appendChild(card);

    const chart = echarts.init(document.getElementById(`semidona-chart-${idx}`));
    chart.setOption({
      series: [
        {
          type: "pie",
          radius: ["64%", "88%"],
          center: ["50%", "74%"],
          startAngle: 180,
          label: {
            show: true,
            position: "center",
            formatter: `{pct|${pctAmparo}%}\n{sub|Amparo}`,
            rich: {
              pct: {
                fontSize: 16,
                fontWeight: 700,
                fontFamily: "Plus Jakarta Sans, sans-serif",
                color: "#7A1C2E",
                lineHeight: 19,
                padding: [0, 0, 12, 0]
              },
              sub: {
                fontSize: 10,
                fontWeight: 600,
                fontFamily: "Plus Jakarta Sans, sans-serif",
                color: "#64748B",
                padding: [0, 0, 14, 0]
              }
            }
          },
          data: [
            { value: pctAmparo, name: "Concede", itemStyle: { color: "#7A1C2E" } },
            { value: pctNo, name: "Niega/Revoca", itemStyle: { color: "#CBD5E1" } },
            {
              value: 100,
              itemStyle: { color: "none" },
              tooltip: { show: false }
            }
          ]
        }
      ]
    });
    chartsSemidonas.push(chart);
  });
}

// 3. Gráfico de barras horizontales apiladas por Derecho Fundamental
function actualizarBarras(filasBaseSinDerecho) {
  const dom = document.getElementById("grafica-barras-tutelas");
  if (!chartBarras) {
    chartBarras = echarts.init(dom);
    chartBarras.on("click", params => {
      if (params && params.name) {
        filtroDerecho = filtroDerecho === params.name ? null : params.name;
        renderizarTodo();
      }
    });
  }

  const mapa = {};
  filasBaseSinDerecho.forEach(r => {
    const der = r.Derecho_Fundamental || "Otros Derechos";
    if (!mapa[der]) mapa[der] = { nombre: der, concede: 0, deniega: 0 };
    if (esConcedida(r.Decision)) mapa[der].concede += 1;
    else mapa[der].deniega += 1;
  });

  const lista = Object.values(mapa)
    .sort((a, b) => (a.concede + a.deniega) - (b.concede + b.deniega))
    .slice(-8);

  chartBarras.setOption({
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" }
    },
    legend: {
      bottom: 0,
      textStyle: { fontFamily: "Plus Jakarta Sans", fontSize: 12, color: "#475569" }
    },
    grid: { top: 10, left: 10, right: 20, bottom: 34, containLabel: true },
    xAxis: {
      type: "value",
      splitLine: { lineStyle: { color: "#E2E6EC", type: "dashed" } },
      axisLabel: { color: "#64748B", fontSize: 11 }
    },
    yAxis: {
      type: "category",
      data: lista.map(i => i.nombre),
      axisLine: { lineStyle: { color: "#CBD5E1" } },
      axisLabel: {
        color: "#1E293B",
        fontSize: 11,
        fontWeight: 600,
        width: 135,
        overflow: "truncate"
      }
    },
    series: [
      {
        name: "Concede / Ampara",
        type: "bar",
        stack: "total",
        barMaxWidth: 18,
        itemStyle: { color: "#7A1C2E" },
        data: lista.map(i => i.concede)
      },
      {
        name: "Niega / Revoca",
        type: "bar",
        stack: "total",
        barMaxWidth: 18,
        itemStyle: { color: "#2C3E50", borderRadius: [0, 4, 4, 0] },
        data: lista.map(i => i.deniega)
      }
    ]
  });
}

// 4. Bloque editorial dinámico + Diccionario normativo (separando causales de amparo vs. negativa)
function actualizarResumenEditorial(filasActivas) {
  const total = filasActivas.length;
  const listaConcedidas = filasActivas.filter(r => esConcedida(r.Decision));
  const listaDenegadas = filasActivas.filter(r => !esConcedida(r.Decision));

  const concedidas = listaConcedidas.length;
  const denegadas = listaDenegadas.length;
  const tasa = total > 0 ? Math.round((concedidas / total) * 100) : 0;

  const obtenerTopConcepto = (sublista) => {
    const conteo = {};
    sublista.forEach(r => {
      const c = (r.Concepto_Clave || "").trim();
      if (c) conteo[c] = (conteo[c] || 0) + 1;
    });
    return Object.entries(conteo).sort((a, b) => b[1] - a[1])[0] || null;
  };

  const topAmparo = obtenerTopConcepto(listaConcedidas);
  const topNegativa = obtenerTopConcepto(listaDenegadas);

  const areaRef = filasActivas[0]?.Area_Tematica || "";
  const ficha = obtenerFichaNormativa(filtroDerecho, areaRef);

  document.getElementById("resumen-eyebrow").textContent = filtroDerecho
    ? "Enfoque por Derecho Fundamental"
    : "Panorama General Constitucional";
  document.getElementById("resumen-titulo").textContent = ficha.titulo;

  document.getElementById("pulso-tasa").textContent = total > 0 ? `${tasa}%` : "—%";
  document.getElementById("pulso-volumen").textContent = `${total} ${total === 1 ? "fallo" : "fallos"}`;

  const labelPulso = document.getElementById("pulso-concepto-label");
  if (concedidas >= denegadas && topAmparo) {
    if (labelPulso) labelPulso.textContent = "Eje de Amparo";
    document.getElementById("pulso-concepto").textContent = topAmparo[0];
  } else if (topNegativa) {
    if (labelPulso) labelPulso.textContent = "Causal de Negativa";
    document.getElementById("pulso-concepto").textContent = topNegativa[0];
  } else {
    if (labelPulso) labelPulso.textContent = "Concepto Recurrente";
    document.getElementById("pulso-concepto").textContent = "Sin registros";
  }

  const contextoAccionado =
    filtroAccionado === "TODOS"
      ? "frente a entidades públicas, particulares y autoridades judiciales"
      : `dirigidas específicamente contra ${filtroAccionado.toLowerCase()}`;

  if (total === 0) {
    document.getElementById("resumen-narrativa").textContent =
      "No se registran providencias para la combinación de filtros seleccionada.";
  } else {
    const sujeto = filtroDerecho
      ? `En materia de ${filtroDerecho}`
      : "En el consolidado general de acciones de tutela revisadas";

    const fraseAmparo = topAmparo
      ? `, destacando «${topAmparo[0]}» como el principal supuesto de protección (${topAmparo[1]} ${topAmparo[1] === 1 ? "caso" : "casos"})`
      : "";

    const fraseNegativa = denegadas > 0 && topNegativa
      ? ` Por su parte, en los ${denegadas} fallos denegados o revocados (${100 - tasa}%), la causal más recurrente fue «${topNegativa[0]}».`
      : "";

    document.getElementById("resumen-narrativa").textContent =
      `${sujeto}, la Corte Constitucional amparó el derecho invocado en el ${tasa}% de las decisiones (${concedidas} de ${total} providencias ${contextoAccionado})${fraseAmparo}.${fraseNegativa}`;
  }

  document.getElementById("norma-articulo").textContent = ficha.articulo;
  document.getElementById("norma-hito").textContent = ficha.hito;
}

// 5. Matriz editorial limpia (sin píldoras ni Ratio_Decidendi)
function actualizarMatriz(filasActivas) {
  const tbody = document.getElementById("tabla-tutelas");
  const q = normalizarTexto(textoBusqueda);

  const filtradas = filasActivas.filter(r => {
    if (!q) return true;
    return (
      normalizarTexto(r.Sentencia).includes(q) ||
      normalizarTexto(r.Derecho_Fundamental).includes(q) ||
      normalizarTexto(r.Area_Tematica).includes(q) ||
      normalizarTexto(r.Concepto_Clave).includes(q) ||
      normalizarTexto(r.Tipo_Accionado).includes(q) ||
      normalizarTexto(r.Decision).includes(q)
    );
  });

  if (filtradas.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748B; padding:24px;">No se encontraron sentencias con los criterios actuales.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtradas
    .map(r => {
      const ampara = esConcedida(r.Decision);
      const puntoClase = ampara ? "punto-vinotinto" : "punto-pizarra";
      const textoColor = ampara ? "var(--color-vinotinto)" : "var(--color-pizarra)";
      const enlaceHtml = r.Enlace
        ? `<a href="${r.Enlace}" target="_blank" rel="noopener noreferrer" class="enlace-relatoria">Ver texto ↗</a>`
        : `<span style="color:#94A3B8; font-size:0.76rem;">No disp.</span>`;

      return `
        <tr>
          <td>
            <div class="celda-radicado">
              <span>${r.Sentencia}</span>
              <button class="btn-copiar" data-rad="${r.Sentencia}" title="Copiar radicado">Copiar</button>
            </div>
          </td>
          <td>
            <span class="celda-area-editorial">${r.Area_Tematica || "General"}</span>
            <strong style="color:var(--color-pizarra);">${r.Derecho_Fundamental || "—"}</strong>
          </td>
          <td class="celda-concepto-editorial">${r.Concepto_Clave || "—"}</td>
          <td style="color:var(--color-texto-secundario);">${r.Tipo_Accionado || "—"}</td>
          <td>
            <span class="estado-fallo-limpio" style="color:${textoColor};">
              <span class="punto-estado ${puntoClase}"></span>${r.Decision || "—"}
            </span>
          </td>
          <td>${enlaceHtml}</td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll(".btn-copiar").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const rad = btn.getAttribute("data-rad");
      navigator.clipboard.writeText(rad);
      btn.textContent = "Copiado";
      btn.classList.add("copiado");
      setTimeout(() => {
        btn.textContent = "Copiar";
        btn.classList.remove("copiado");
      }, 1500);
    });
  });
}

function renderizarTodo() {
  const filasSinDerecho = obtenerDatosFiltrados(false);
  const filasActivas = obtenerDatosFiltrados(true);

  const btnReset = document.getElementById("btn-reset-tutelas");
  btnReset.style.display =
    filtroAccionado !== "TODOS" || filtroDerecho !== null ? "inline-block" : "none";

  actualizarBalanza(filasActivas);
  actualizarSelectorDerechos(filasSinDerecho);
  actualizarSemiDonas(filasSinDerecho);
  actualizarBarras(filasSinDerecho);
  actualizarResumenEditorial(filasActivas);
  actualizarMatriz(filasActivas);
}

function inicializarEventos() {
  document.querySelectorAll(".btn-filtro[data-accionado]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".btn-filtro[data-accionado]").forEach(b => b.classList.remove("activo"));
      btn.classList.add("activo");
      filtroAccionado = btn.getAttribute("data-accionado");
      renderizarTodo();
    });
  });

  document.getElementById("btn-limpiar-derecho").addEventListener("click", () => {
    filtroDerecho = null;
    renderizarTodo();
  });

  document.getElementById("select-derecho-matriz").addEventListener("change", e => {
    filtroDerecho = e.target.value || null;
    renderizarTodo();
  });

  document.getElementById("btn-reset-tutelas").addEventListener("click", () => {
    filtroAccionado = "TODOS";
    filtroDerecho = null;
    textoBusqueda = "";
    document.getElementById("busqueda-tutelas").value = "";
    document.querySelectorAll(".btn-filtro[data-accionado]").forEach(b => {
      b.classList.toggle("activo", b.getAttribute("data-accionado") === "TODOS");
    });
    renderizarTodo();
  });

  document.getElementById("busqueda-tutelas").addEventListener("input", e => {
    textoBusqueda = e.target.value;
    actualizarMatriz(obtenerDatosFiltrados(true));
  });

  window.addEventListener("resize", () => {
    if (chartBarras) chartBarras.resize();
    chartsSemidonas.forEach(ch => ch.resize());
  });
}

document.addEventListener("DOMContentLoaded", cargarDatosTutelas);