// Conexión directa a la pestaña 
const SHEET_ID = "1vYbTzVAsrOxJsqu9bpURZj8TnFbpIlVLCRx9Fnj0nKg";
const SHEET_NAME = "Fotomultas_Antioquia";
const GVIZ_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEET_NAME)}`;

// GeoJSON 
const GEOJSON_ANTIOQUIA_URL =
  "https://raw.githubusercontent.com/caticoa3/colombia_mapa/master/co_2018_MGN_MPIO_POLITICO/05_ANTIOQUIA.geojson";


const COORDENADAS_RESPALDO = {
  medellin: [-75.5812, 6.2442],
  bello: [-75.558, 6.3373],
  itagui: [-75.5991, 6.1846],
  envigado: [-75.5905, 6.1759],
  sabaneta: [-75.6166, 6.1515],
  rionegro: [-75.3737, 6.1552],
  apartado: [-76.6259, 7.883],
  turbo: [-76.7282, 8.0926],
  caucasia: [-75.1935, 7.9865],
  copacabana: [-75.5089, 6.3463],
  girardota: [-75.4481, 6.3775],
  barbosa: [-75.3314, 6.4381],
  caldas: [-75.6357, 6.0911],
  "la estrella": [-75.6432, 6.1577],
  marinilla: [-75.3361, 6.1736],
  "el carmen de viboral": [-75.3344, 6.0825],
  guarne: [-75.4426, 6.2797],
  "la ceja": [-75.4283, 6.0268],
  "santa fe de antioquia": [-75.8266, 6.5569],
  andes: [-75.8789, 5.6561],
  "ciudad bolivar": [-76.0203, 5.8497],
  "puerto berrio" : [-74.4027, 6.4903],
  yondo: [-73.9144, 7.0072],
  segovia: [-74.702, 7.0789],
  chigorodo: [-76.6812, 7.6669],
  carepa: [-76.6546, 7.7579]
};

// Estado global del tablero
let datosMultas = [];
let filtroMunicipio = null;
let filtroEstadoDona = null; // "PRESCRIPTIBLE" | "VIGENTE" | "PAGADA" | null
let textoBusqueda = "";
let chartMapa = null;
let chartDona = null;
let mapaRegistrado = false;
let centroidesMunicipios = { ...COORDENADAS_RESPALDO };

// Utilidades
function normalizarTexto(str) {
  return (str || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parsearMonto(valor) {
  if (typeof valor === "number") return valor;
  const limpio = (valor || "").toString().replace(/[^\d.-]/g, "");
  const num = parseFloat(limpio);
  return isNaN(num) ? 0 : num;
}

function formatearCOP(valor) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0
  }).format(valor || 0);
}

function clasificarMulta(row) {
  const pagado = normalizarTexto(row.Pagado);
  const viable = normalizarTexto(row.Viable_Prescripcion);

  if (pagado === "si" || pagado === "sí") return "PAGADA";
  if (viable === "si" || viable === "sí") return "PRESCRIPTIBLE";
  return "VIGENTE";
}

function calcularCentroideGeoJSON(geometry) {
  if (!geometry || !geometry.coordinates) return null;
  let puntos = [];

  if (geometry.type === "Polygon") {
    puntos = geometry.coordinates[0] || [];
  } else if (geometry.type === "MultiPolygon") {
    let mayorAnillo = [];
    geometry.coordinates.forEach(poly => {
      if (poly[0] && poly[0].length > mayorAnillo.length) {
        mayorAnillo = poly[0];
      }
    });
    puntos = mayorAnillo;
  }

  if (puntos.length === 0) return null;
  let sumX = 0;
  let sumY = 0;
  puntos.forEach(pt => {
    sumX += pt[0];
    sumY += pt[1];
  });
  return [sumX / puntos.length, sumY / puntos.length];
}

// GeoJSON de Antioquia
async function prepararMapaAntioquia() {
  try {
    const resp = await fetch(GEOJSON_ANTIOQUIA_URL);
    if (!resp.ok) throw new Error("No se pudo descargar GeoJSON");
    const geoJson = await resp.json();

    if (geoJson && Array.isArray(geoJson.features)) {
      geoJson.features.forEach(feat => {
        const props = feat.properties || {};
        const nombreRaw =
          props.MPIO_CNMBR || props.NOMBRE_MPI || props.name || props.NOM_MUNICIPIO || "";
        const clave = normalizarTexto(nombreRaw);
        const centro = calcularCentroideGeoJSON(feat.geometry);
        if (clave && centro) {
          centroidesMunicipios[clave] = centro;
        }
      });
    }

    echarts.registerMap("Antioquia", geoJson);
    mapaRegistrado = true;
  } catch (err) {
    console.warn("Usando vista de barras territoriales por indisponibilidad del GeoJSON:", err);
    mapaRegistrado = false;
  }
}

// Carga datos 
async function cargarDatosTransito() {
  try {
    const [respSheet] = await Promise.all([
      fetch(GVIZ_URL),
      prepararMapaAntioquia()
    ]);

    const rawText = await respSheet.text();
    const jsonStr = rawText.substring(rawText.indexOf("{"), rawText.lastIndexOf("}") + 1);
    const data = JSON.parse(jsonStr);

    const cols = data.table.cols.map(c => (c.label || c.id || "").trim());
    const rows = data.table.rows || [];

    datosMultas = rows
      .map(r => {
        const obj = {};
        cols.forEach((colName, idx) => {
          const cell = r.c[idx];
          obj[colName] = cell ? (cell.f || cell.v || "").toString().trim() : "";
        });
        obj._monto = parsearMonto(obj.Valor_Multa);
        obj._categoria = clasificarMulta(obj);
        return obj;
      })
      .filter(fila => fila.Ciudad && fila.Ciudad !== "Ciudad");

    inicializarEventos();
    renderizarTodo();
  } catch (err) {
    console.error("Error cargando pestaña Fotomultas_Antioquia:", err);
    document.getElementById("lbl-muni-destacado-nombre").textContent = "Error de conexión";
  }
}

function obtenerDatosFiltrados({ ignorarMunicipio = false, ignorarEstado = false } = {}) {
  return datosMultas.filter(row => {
    if (!ignorarMunicipio && filtroMunicipio) {
      if (normalizarTexto(row.Ciudad) !== normalizarTexto(filtroMunicipio)) return false;
    }
    if (!ignorarEstado && filtroEstadoDona) {
      if (row._categoria !== filtroEstadoDona) return false;
    }
    return true;
  });
}

// 1. Actualizar tarjeta de Municipio
function actualizarMunicipioDestacado(filasBaseSinMunicipio) {
  const tituloEl = document.getElementById("lbl-muni-destacado-titulo");
  const nombreEl = document.getElementById("lbl-muni-destacado-nombre");
  const montoEl = document.getElementById("lbl-muni-destacado-monto");
  const conteoEl = document.getElementById("lbl-muni-destacado-conteo");

  if (filtroMunicipio) {
    const filasMuni = filasBaseSinMunicipio.filter(
      r => normalizarTexto(r.Ciudad) === normalizarTexto(filtroMunicipio)
    );
    const suma = filasMuni.reduce((acc, r) => acc + r._monto, 0);
    tituloEl.textContent = "Municipio seleccionado";
    nombreEl.textContent = filtroMunicipio;
    montoEl.textContent = formatearCOP(suma);
    conteoEl.textContent = `${filasMuni.length} ${filasMuni.length === 1 ? "multa" : "multas"}`;
    return;
  }

  const porMuni = {};
  filasBaseSinMunicipio.forEach(r => {
    const c = r.Ciudad.trim();
    if (!porMuni[c]) porMuni[c] = { nombre: c, cantidad: 0, monto: 0 };
    porMuni[c].cantidad += 1;
    porMuni[c].monto += r._monto;
  });

  const top = Object.values(porMuni).sort((a, b) => b.cantidad - a.cantidad || b.monto - a.monto)[0];
  tituloEl.textContent = "Municipio más afectado";
  if (top) {
    nombreEl.textContent = top.nombre;
    montoEl.textContent = formatearCOP(top.monto);
    conteoEl.textContent = `${top.cantidad} ${top.cantidad === 1 ? "multa" : "multas"}`;
  } else {
    nombreEl.textContent = "Sin datos";
    montoEl.textContent = "$0";
    conteoEl.textContent = "0 multas";
  }
}

// 2. Mapa 
function actualizarMapaBurbujas(filasBaseSinMunicipio) {
  const dom = document.getElementById("mapa-antioquia-burbujas");
  if (!chartMapa) {
    chartMapa = echarts.init(dom);
    chartMapa.on("click", params => {
      if (params && params.name) {
        const nombreClic = params.data?.ciudadOriginal || params.name;
        const existeEnDatos = datosMultas.some(
          r => normalizarTexto(r.Ciudad) === normalizarTexto(nombreClic)
        );
        if (existeEnDatos) {
          filtroMunicipio =
            filtroMunicipio && normalizarTexto(filtroMunicipio) === normalizarTexto(nombreClic)
              ? null
              : nombreClic;
          renderizarTodo();
        }
      }
    });
  }


  const agrupado = {};
  filasBaseSinMunicipio.forEach(r => {
    const clave = normalizarTexto(r.Ciudad);
    if (!agrupado[clave]) {
      agrupado[clave] = {
        ciudadOriginal: r.Ciudad.trim(),
        cantidad: 0,
        montoTotal: 0,
        montoRecuperable: 0
      };
    }
    agrupado[clave].cantidad += 1;
    agrupado[clave].montoTotal += r._monto;
    if (r._categoria === "PRESCRIPTIBLE") {
      agrupado[clave].montoRecuperable += r._monto;
    }
  });

  const listaMunicipios = Object.entries(agrupado).map(([clave, info]) => ({
    clave,
    ...info,
    coords: centroidesMunicipios[clave] || null
  }));

  const maxCantidad = Math.max(...listaMunicipios.map(m => m.cantidad), 1);

  if (mapaRegistrado) {
    const puntosBurbujas = listaMunicipios
      .filter(m => m.coords !== null)
      .map(m => {
        const esActivo =
          filtroMunicipio && normalizarTexto(filtroMunicipio) === normalizarTexto(m.ciudadOriginal);
        return {
          name: m.ciudadOriginal,
          ciudadOriginal: m.ciudadOriginal,
          value: [m.coords[0], m.coords[1], m.cantidad, m.montoTotal, m.montoRecuperable],
          itemStyle: {
            color: esActivo ? "#7A1C2E" : "rgba(122, 28, 46, 0.78)",
            borderColor: esActivo ? "#2C3E50" : "#FFFFFF",
            borderWidth: esActivo ? 2.5 : 1.2
          }
        };
      });

    chartMapa.setOption(
      {
        tooltip: {
          trigger: "item",
          formatter: params => {
            if (params.seriesType === "effectScatter") {
              const [, , cant, total, recup] = params.value;
              return `
                <div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;">
                  <strong style="color:#7A1C2E;font-size:13px;">${params.name}</strong><br/>
                  Fotomultas: <strong>${cant}</strong><br/>
                  Cartera total: <strong>${formatearCOP(total)}</strong><br/>
                  Recuperable: <strong style="color:#7A1C2E;">${formatearCOP(recup)}</strong>
                </div>
              `;
            }
            return params.name;
          }
        },
        geo: {
          map: "Antioquia",
          roam: true,
          zoom: 1.15,
          itemStyle: {
            areaColor: "#EEF1F5",
            borderColor: "#CBD5E1",
            borderWidth: 0.9
          },
          emphasis: {
            label: { show: false },
            itemStyle: {
              areaColor: "#E2E8F0"
            }
          }
        },
        series: [
          {
            name: "Fotomultas",
            type: "effectScatter",
            coordinateSystem: "geo",
            rippleEffect: {
              brushType: "stroke",
              scale: 2.4
            },
            symbolSize: val => {
              const cant = val[2] || 1;
              return Math.max(11, Math.min(38, 10 + (cant / maxCantidad) * 28));
            },
            label: {
              show: true,
              formatter: "{b}",
              position: "right",
              fontSize: 10,
              fontWeight: 600,
              color: "#1E293B",
              fontFamily: "Plus Jakarta Sans, sans-serif"
            },
            data: puntosBurbujas
          }
        ]
      },
      true
    );
  } else {
   
    const ordenados = [...listaMunicipios].sort((a, b) => a.cantidad - b.cantidad);
    chartMapa.setOption(
      {
        tooltip: { trigger: "axis" },
        grid: { top: 10, left: 10, right: 24, bottom: 20, containLabel: true },
        xAxis: { type: "value" },
        yAxis: {
          type: "category",
          data: ordenados.map(m => m.ciudadOriginal)
        },
        series: [
          {
            type: "bar",
            data: ordenados.map(m => m.cantidad),
            itemStyle: { color: "#7A1C2E", borderRadius: [0, 4, 4, 0] }
          }
        ]
      },
      true
    );
  }
}

// 3. KPIs 
function actualizarKPIsDinero(filasActivas) {
  const totalDinero = filasActivas.reduce((acc, r) => acc + r._monto, 0);
  const filasPrescriptibles = filasActivas.filter(r => r._categoria === "PRESCRIPTIBLE");
  const dineroRecuperable = filasPrescriptibles.reduce((acc, r) => acc + r._monto, 0);

  const pctRecuperable =
    totalDinero > 0 ? Math.round((dineroRecuperable / totalDinero) * 100) : 0;

  document.getElementById("kpi-dinero-total").textContent = formatearCOP(totalDinero);
  document.getElementById("kpi-total-detalle").textContent =
    `${filasActivas.length} ${filasActivas.length === 1 ? "comparendo analizado" : "comparendos analizados"}`;

  document.getElementById("kpi-dinero-recuperable").textContent = formatearCOP(dineroRecuperable);
  document.getElementById("kpi-recuperable-detalle").textContent =
    `${pctRecuperable}% de la cartera · ${filasPrescriptibles.length} viables de prescripción`;
}

// 4. Dona de Estado 
function actualizarDona(filasBaseSinEstado) {
  const dom = document.getElementById("grafica-dona-transito");
  if (!chartDona) {
    chartDona = echarts.init(dom);
    chartDona.on("click", params => {
      const claveCat = params.data?.categoriaKey;
      if (claveCat) {
        filtroEstadoDona = filtroEstadoDona === claveCat ? null : claveCat;
        renderizarTodo();
      }
    });
  }

  let prescriptibles = 0;
  let vigentes = 0;
  let pagadas = 0;

  filasBaseSinEstado.forEach(r => {
    if (r._categoria === "PRESCRIPTIBLE") prescriptibles += 1;
    else if (r._categoria === "PAGADA") pagadas += 1;
    else vigentes += 1;
  });

  document.getElementById("btn-limpiar-estado").style.display = filtroEstadoDona
    ? "inline-block"
    : "none";

  chartDona.setOption({
    tooltip: {
      trigger: "item",
      formatter: "{b}: <strong>{c}</strong> ({d}%)"
    },
    legend: {
      bottom: 0,
      textStyle: {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: 11,
        color: "#475569"
      }
    },
    series: [
      {
        name: "Viabilidad",
        type: "pie",
        radius: ["48%", "74%"],
        center: ["50%", "44%"],
        itemStyle: {
          borderRadius: 5,
          borderColor: "#FFFFFF",
          borderWidth: 2
        },
        label: { show: false },
        data: [
          {
            value: prescriptibles,
            name: "Prescriptible (Sí)",
            categoriaKey: "PRESCRIPTIBLE",
            itemStyle: { color: "#7A1C2E" }
          },
          {
            value: vigentes,
            name: "No prescrita (No)",
            categoriaKey: "VIGENTE",
            itemStyle: { color: "#2C3E50" }
          },
          {
            value: pagadas,
            name: "Ya pagada",
            categoriaKey: "PAGADA",
            itemStyle: { color: "#CBD5E1" }
          }
        ]
      }
    ]
  });
}

function actualizarFichaDinamica(filasActivas) {
  const total = filasActivas.length;
  const prescriptibles = filasActivas.filter(r => r._categoria === "PRESCRIPTIBLE").length;
  const vigentes = filasActivas.filter(r => r._categoria === "VIGENTE").length;
  const pctPresc = total > 0 ? Math.round((prescriptibles / total) * 100) : 0;

  const vigencias = [...new Set(filasActivas.map(r => r.Vigencia).filter(Boolean))].sort();
  const rangoVigencias =
    vigencias.length === 0
      ? "—"
      : vigencias.length === 1
      ? vigencias[0]
      : `${vigencias[0]} – ${vigencias[vigencias.length - 1]}`;

  document.getElementById("ficha-eyebrow").textContent = filtroMunicipio
    ? "Detalle Municipal"
    : "Panorama Departamental";
  document.getElementById("ficha-titulo").textContent = filtroMunicipio
    ? `Resumen · ${filtroMunicipio}`
    : "Antioquia · Consolidado";

  document.getElementById("ficha-registros").textContent =
    `${total} ${total === 1 ? "fotomulta" : "fotomultas"}`;
  document.getElementById("ficha-prescriptibles").textContent = `${prescriptibles} (${pctPresc}%)`;
  document.getElementById("ficha-vigentes").textContent = `${vigentes}`;
  document.getElementById("ficha-vigencias").textContent = rangoVigencias;

  const btnFichaReset = document.getElementById("btn-ficha-reset");
  btnFichaReset.style.display = filtroMunicipio || filtroEstadoDona ? "inline-block" : "none";
}

// 6. Selector de municipios 
function actualizarSelectorMunicipios(filasBaseSinMunicipio) {
  const select = document.getElementById("select-municipio-matriz");
  const conteo = {};
  filasBaseSinMunicipio.forEach(r => {
    const c = r.Ciudad.trim();
    if (c) conteo[c] = (conteo[c] || 0) + 1;
  });

  const ordenados = Object.entries(conteo).sort((a, b) => a[0].localeCompare(b[0], "es"));
  select.innerHTML =
    `<option value="">Todos los municipios (${filasBaseSinMunicipio.length})</option>` +
    ordenados
      .map(([nombre, cant]) => {
        const selected =
          filtroMunicipio && normalizarTexto(filtroMunicipio) === normalizarTexto(nombre)
            ? "selected"
            : "";
        return `<option value="${nombre}" ${selected}>${nombre} (${cant})</option>`;
      })
      .join("");
}

// 7. Matriz 
function actualizarMatriz(filasActivas) {
  const tbody = document.getElementById("tabla-transito");
  const q = normalizarTexto(textoBusqueda);

  const filtradas = filasActivas.filter(r => {
    if (!q) return true;
    return (
      normalizarTexto(r.Ciudad).includes(q) ||
      normalizarTexto(r.Vigencia).includes(q) ||
      normalizarTexto(r.Fecha_Multa).includes(q) ||
      normalizarTexto(r.ID_Unico).includes(q) ||
      normalizarTexto(r.Viable_Prescripcion).includes(q)
    );
  });

  if (filtradas.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748B; padding:24px;">No se encontraron fotomultas con los filtros actuales.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtradas
    .map(r => {
      const esPresc = r._categoria === "PRESCRIPTIBLE";
      const esPagada = r._categoria === "PAGADA";

      const puntoClase = esPresc
        ? "punto-vinotinto"
        : esPagada
        ? "punto-neutro"
        : "punto-pizarra";
      const colorTexto = esPresc
        ? "var(--color-vinotinto)"
        : esPagada
        ? "#64748B"
        : "var(--color-pizarra)";
      const etiquetaPresc = esPresc ? "Sí (Viable)" : esPagada ? "No aplica (Pagada)" : "No";

      return `
        <tr>
          <td><strong style="color:var(--color-pizarra);">${r.Ciudad}</strong></td>
          <td style="color:var(--color-texto-secundario);">${r.Fecha_Multa || "—"}</td>
          <td>${r.Vigencia || "—"}</td>
          <td><strong>${formatearCOP(r._monto)}</strong></td>
          <td>${r.Pagado || "—"}</td>
          <td>
            <span class="estado-limpio" style="color:${colorTexto};">
              <span class="punto-estado ${puntoClase}"></span>${etiquetaPresc}
            </span>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderizarTodo() {
  const filasSinMunicipio = obtenerDatosFiltrados({ ignorarMunicipio: true });
  const filasSinEstado = obtenerDatosFiltrados({ ignorarEstado: true });
  const filasActivas = obtenerDatosFiltrados();

  const btnReset = document.getElementById("btn-reset-transito");
  btnReset.style.display = filtroMunicipio || filtroEstadoDona ? "inline-block" : "none";

  actualizarMunicipioDestacado(filasSinMunicipio);
  actualizarMapaBurbujas(filasSinMunicipio);
  actualizarKPIsDinero(filasActivas);
  actualizarDona(filasSinEstado);
  actualizarFichaDinamica(filasActivas);
  actualizarSelectorMunicipios(filasSinMunicipio);
  actualizarMatriz(filasActivas);
}

function inicializarEventos() {
  const limpiarFiltros = () => {
    filtroMunicipio = null;
    filtroEstadoDona = null;
    textoBusqueda = "";
    document.getElementById("busqueda-transito").value = "";
    renderizarTodo();
  };

  document.getElementById("btn-reset-transito").addEventListener("click", limpiarFiltros);
  document.getElementById("btn-ficha-reset").addEventListener("click", limpiarFiltros);

  document.getElementById("btn-limpiar-estado").addEventListener("click", () => {
    filtroEstadoDona = null;
    renderizarTodo();
  });

  document.getElementById("btn-centrar-mapa").addEventListener("click", () => {
    if (chartMapa && mapaRegistrado) {
      chartMapa.setOption({
        geo: {
          center: null,
          zoom: 1.15
        }
      });
    }
  });

  document.getElementById("select-municipio-matriz").addEventListener("change", e => {
    filtroMunicipio = e.target.value || null;
    renderizarTodo();
  });

  document.getElementById("busqueda-transito").addEventListener("input", e => {
    textoBusqueda = e.target.value;
    actualizarMatriz(obtenerDatosFiltrados());
  });

  window.addEventListener("resize", () => {
    if (chartMapa) chartMapa.resize();
    if (chartDona) chartDona.resize();
  });
}

document.addEventListener("DOMContentLoaded", cargarDatosTransito);