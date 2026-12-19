/**
 Observatorio laboral
 */

const CONFIG = {
  sheetId: '1vYbTzVAsrOxJsqu9bpURZj8TnFbpIlVLCRx9Fnj0nKg',
  pestanaPrivado: 'Laboral',
  pestanaPublico: 'Consejo_Estado',
  colores: {
    vinotinto: '#7A1C2E',
    pizarra: '#2C3E50',
    dorado: '#3F3F46',
    grisSuave: '#E2E8F0',
    paletaTreemap: ['#7A1C2E', '#2C3E50', '#9E2A3F', '#3D566E', '#3F3F46', '#4A6B82', '#5C1523']
  }
};

const estado = {
  datosCompletos: [],
  pestanaActiva: 'panorama',

  panoramaSector: 'TODOS',
  panoramaParte: null,
  panoramaTema: null,

  privadoTema: null,
  privadoBusqueda: '',

  publicoTema: null,
  publicoBusqueda: ''
};
const graficas = {};

function obtenerUrlCsv(nombrePestana) {
  return `https://docs.google.com/spreadsheets/d/${CONFIG.sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(nombrePestana)}`;
}

function parsearCSV(textoCSV) {
  const filas = [];
  let filaActual = [];
  let valorActual = '';
  let dentroDeComillas = false;

  for (let i = 0; i < textoCSV.length; i++) {
    const char = textoCSV[i];
    const siguiente = textoCSV[i + 1];

    if (char === '"' && dentroDeComillas && siguiente === '"') {
      valorActual += '"';
      i++;
    } else if (char === '"') {
      dentroDeComillas = !dentroDeComillas;
    } else if (char === ',' && !dentroDeComillas) {
      filaActual.push(valorActual.trim());
      valorActual = '';
    } else if ((char === '\n' || char === '\r') && !dentroDeComillas) {
      if (valorActual !== '' || filaActual.length > 0) {
        filaActual.push(valorActual.trim());
        filas.push(filaActual);
        filaActual = [];
        valorActual = '';
      }
    } else {
      valorActual += char;
    }
  }
  if (valorActual !== '' || filaActual.length > 0) {
    filaActual.push(valorActual.trim());
    filas.push(filaActual);
  }

  const encabezados = filas[0] || [];
  return filas.slice(1).map(celdas => {
    const obj = {};
    encabezados.forEach((col, idx) => {
      obj[col] = celdas[idx] || '';
    });
    return obj;
  });
}

function capitalizarEditorial(texto) {
  if (!texto) return '';
  const limpio = texto.trim();
  return limpio.charAt(0).toUpperCase() + limpio.slice(1).toLowerCase();
}

function procesarNivelesTema(temaCrudo) {
  if (!temaCrudo) {
    return { macro: 'Sin clasificar', niveles: ['Sin clasificar'] };
  }
  const niveles = temaCrudo
    .split('>')
    .map(n => capitalizarEditorial(n))
    .filter(Boolean);

  return {
    macro: niveles[0] || 'Sin clasificar',
    niveles: niveles.length ? niveles : ['Sin clasificar']
  };
}

function limpiarMedioDefensa(claseProceso) {
  if (!claseProceso) return 'Medio de control ordinario';
  const sinLey = claseProceso.replace(/^LEY\s+\d+\s+/i, '').trim();
  return capitalizarEditorial(sinLey);
}

function homologarParteFavorecida(parteCruda) {
  const texto = (parteCruda || '').toLowerCase();
  if (texto.includes('trabajador') || texto.includes('servidor') || texto.includes('demandante')) {
    return 'Trabajador / Servidor';
  }
  if (texto.includes('empleador') || texto.includes('entidad') || texto.includes('fondo') || texto.includes('demandado')) {
    return 'Empleador / Entidad / Fondo';
  }
  return 'Mixto / No aplica';
}

function normalizarFecha(fechaTexto) {
  if (!fechaTexto) return { claveMes: 'Sin fecha', timestamp: 0, texto: 'Sin fecha' };
  const partes = fechaTexto.split('/');
  if (partes.length === 3) {
    const dia = partes[0].padStart(2, '0');
    const mes = partes[1].padStart(2, '0');
    const anio = partes[2].length === 2 ? `20${partes[2]}` : partes[2];
    return {
      claveMes: `${anio}-${mes}`,
      timestamp: new Date(`${anio}-${mes}-${dia}`).getTime() || 0,
      texto: `${dia}/${mes}/${anio}`
    };
  }
  return { claveMes: fechaTexto.slice(0, 7), timestamp: 0, texto: fechaTexto };
}

function transformarDatosEnMemoria(filasPrivado, filasPublico) {
  const mapearFila = (fila, sector) => {
    const { macro, niveles } = procesarNivelesTema(fila.Tema_Principal);
    const fecha = normalizarFecha(fila.Fecha_Providencia);
    return {
      sector,
      radicado: (fila.Radicado || 'S/N').trim(),
      fechaTexto: fecha.texto,
      claveMes: fecha.claveMes,
      timestamp: fecha.timestamp,
      macroTema: macro,
      nivelesCascada: niveles,
      razonClave: resolverRazonClave({ razonClave: fila.Razon_Clave || macro, nivelesCascada: niveles }),
      medioDefensa: sector === 'Sector Público'
        ? limpiarMedioDefensa(fila.Clase_Proceso)
        : 'Recurso Extraordinario de Casación',
      parteHomologada: homologarParteFavorecida(fila.Parte_Favorecida),
      parteOriginal: (fila.Parte_Favorecida || 'No aplica').trim()
    };
  };

  const listaPrivado = filasPrivado
    .filter(f => f.Radicado)
    .map(f => mapearFila(f, 'Sector Privado'));

  const listaPublico = filasPublico
    .filter(f => f.Radicado)
    .map(f => mapearFila(f, 'Sector Público'));

  return [...listaPrivado, ...listaPublico].sort((a, b) => b.timestamp - a.timestamp);
}

function copiarAlPortapapeles(texto, boton) {
  navigator.clipboard.writeText(texto).then(() => {
    const textoOriginal = boton.textContent;
    boton.textContent = '¡Copiado!';
    boton.classList.add('copiado');
    setTimeout(() => {
      boton.textContent = textoOriginal;
      boton.classList.remove('copiado');
    }, 1400);
  });
}

function resolverRazonClave(item) {
  const razon = (item.razonClave || '').trim();
  const normalizada = razon.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const esGenerica = !normalizada ||
                     normalizada.includes('otro criterio') ||
                     normalizada.includes('sin especificar') ||
                     normalizada === 'no aplica';

  if (esGenerica && Array.isArray(item.nivelesCascada) && item.nivelesCascada.length > 0) {
    const validos = item.nivelesCascada.filter(n => n && n.trim() !== '');
    if (validos.length > 0) {
      return validos[validos.length - 1];
    }
  }
  return razon || 'Criterio jurisprudencial consolidado';
}

function abrirModalDetalle(item) {
  document.getElementById('modal-sector').textContent =
    item.sector === 'Sector Privado'
      ? 'Corte Suprema de Justicia · Sala Laboral'
      : `Consejo de Estado · ${item.medioDefensa}`;

  document.getElementById('modal-titulo-radicado').textContent = item.radicado;
  document.getElementById('modal-meta').textContent =
    `Fecha: ${item.fechaTexto} · Sentido: ${item.parteOriginal}`;
  document.getElementById('modal-razon').textContent = resolverRazonClave(item);

  // Renderizar niveles de la columna C en cascada escalonada
  const contenedorCascada = document.getElementById('modal-cascada');
  contenedorCascada.innerHTML = item.nivelesCascada.map((nivel, idx) => `
    <div class="paso-cascada" style="margin-left: ${idx * 12}px;">
      <span class="paso-nivel">Nivel ${idx + 1}</span>
      ${nivel}
    </div>
  `).join('');

  const btnCopiarModal = document.getElementById('modal-btn-copiar');
  btnCopiarModal.onclick = () => copiarAlPortapapeles(item.radicado, btnCopiarModal);

  document.getElementById('modal-detalle').classList.add('abierto');
}

function actualizarPanorama() {
  const filtrados = estado.datosCompletos.filter(d => {
    const okSector = estado.panoramaSector === 'TODOS' || d.sector === estado.panoramaSector;
    const okParte = !estado.panoramaParte || d.parteHomologada === estado.panoramaParte;
    const okTema = !estado.panoramaTema || d.macroTema === estado.panoramaTema;
    return okSector && okParte && okTema;
  });

  // KPIs
  const total = filtrados.length;
  const nPriv = filtrados.filter(d => d.sector === 'Sector Privado').length;
  const nPub = filtrados.filter(d => d.sector === 'Sector Público').length;
  const nTrab = filtrados.filter(d => d.parteHomologada === 'Trabajador / Servidor').length;
  const nEmp = filtrados.filter(d => d.parteHomologada === 'Empleador / Entidad / Fondo').length;

  const conteoRazones = {};
  filtrados.forEach(d => {
    conteoRazones[d.razonClave] = (conteoRazones[d.razonClave] || 0) + 1;
  });
  const topRazon = Object.entries(conteoRazones).sort((a, b) => b[1] - a[1])[0];

  document.getElementById('kpi-total').textContent = total;
  document.getElementById('kpi-sub-total').textContent = `${nPriv} Privado · ${nPub} Público`;
  document.getElementById('kpi-favor-trabajador').textContent = total ? `${Math.round((nTrab / total) * 100)}%` : '0%';
  document.getElementById('kpi-sub-trabajador').textContent = `${nTrab} de ${total} providencias`;
  document.getElementById('kpi-favor-empleador').textContent = total ? `${Math.round((nEmp / total) * 100)}%` : '0%';
  document.getElementById('kpi-sub-empleador').textContent = `${nEmp} de ${total} providencias`;
  document.getElementById('kpi-tema-top').textContent = topRazon ? topRazon[0] : 'Sin datos';
  document.getElementById('kpi-sub-tema').textContent = topRazon ? `${topRazon[1]} providencias` : '—';

  // Dona (responsiva para móvil y escritorio)
  const esMovil = window.innerWidth <= 768;
  const catsDona = [
    { nombre: 'Trabajador / Servidor', color: CONFIG.colores.vinotinto },
    { nombre: 'Empleador / Entidad / Fondo', color: CONFIG.colores.pizarra },
    { nombre: 'Mixto / No aplica', color: CONFIG.colores.dorado }
  ];

  graficas.dona.setOption({
    textStyle: { fontFamily: 'Plus Jakarta Sans, sans-serif' },
    tooltip: { trigger: 'item', formatter: '{b}: <strong>{c}</strong> ({d}%)' },
    legend: { bottom: 0, icon: 'circle', textStyle: { fontSize: esMovil ? 11 : 12 } },
    series: [{
      type: 'pie',
      radius: esMovil ? ['44%', '66%'] : ['52%', '76%'],
      center: ['50%', '44%'],
      itemStyle: { borderRadius: 6, borderColor: '#FFFFFF', borderWidth: 3 },
      label: {
        show: true,
        formatter: '{d}%',
        fontWeight: 'bold',
        fontSize: esMovil ? 11 : 12
      },
      labelLine: {
        length: esMovil ? 6 : 14,
        length2: esMovil ? 6 : 12
      },
      data: catsDona.map(c => ({
        name: c.nombre,
        value: filtrados.filter(d => d.parteHomologada === c.nombre).length,
        itemStyle: {
          color: c.color,
          opacity: !estado.panoramaParte || estado.panoramaParte === c.nombre ? 1 : 0.35
        }
      }))
    }]
  });

  // Treemap
  const mapaTemas = {};
  filtrados.forEach(d => {
    if (!mapaTemas[d.macroTema]) mapaTemas[d.macroTema] = { total: 0, hijos: {} };
    mapaTemas[d.macroTema].total += 1;
    mapaTemas[d.macroTema].hijos[d.razonClave] = (mapaTemas[d.macroTema].hijos[d.razonClave] || 0) + 1;
  });

  const treeData = Object.entries(mapaTemas)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 8)
    .map(([macro, info], idx) => ({
      name: macro,
      value: info.total,
      itemStyle: { color: CONFIG.colores.paletaTreemap[idx % CONFIG.colores.paletaTreemap.length] },
      children: Object.entries(info.hijos).map(([razon, cant]) => ({
        name: razon,
        value: cant,
        macroPadre: macro
      }))
    }));

  graficas.treemap.setOption({
    textStyle: { fontFamily: 'Plus Jakarta Sans, sans-serif' },
    tooltip: { formatter: i => `<strong>${i.name}</strong><br/>Providencias: ${i.value}` },
    series: [{
      type: 'treemap',
      roam: false,
      nodeClick: false,
      breadcrumb: { show: false },
      width: '100%',
      height: '92%',
      label: { show: true, formatter: '{b}\n({c})', fontSize: 12, fontWeight: 600 },
      upperLabel: { show: true, height: 24, color: '#FFFFFF', fontWeight: 700, fontSize: 11 },
      itemStyle: { borderColor: '#FFFFFF', borderWidth: 2, gapWidth: 2 },
      data: treeData
    }]
  });

  // Renderizar píldoras táctiles para móvil
  const contenedorChips = document.getElementById('chips-temas-movil');
  if (contenedorChips) {
    contenedorChips.innerHTML = treeData.map(item => `
      <button type="button" class="chip-tema ${estado.panoramaTema === item.name ? 'activo' : ''}" data-macro="${item.name}">
        <span>${item.name}</span>
        <span class="chip-badge">${item.value}</span>
      </button>
    `).join('');

    contenedorChips.querySelectorAll('.chip-tema').forEach(btn => {
      btn.addEventListener('click', () => {
        const macro = btn.dataset.macro;
        estado.panoramaTema = estado.panoramaTema === macro ? null : macro;
        actualizarPanorama();
      });
    });
  }

  const meses = Array.from(new Set(filtrados.map(d => d.claveMes).filter(m => m !== 'Sin fecha'))).sort();
  graficas.marea.setOption({
    textStyle: { fontFamily: 'Plus Jakarta Sans, sans-serif' },
    tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0, icon: 'roundRect' },
    grid: { left: '3%', right: '3%', bottom: '6%', top: '16%', containLabel: true },
    xAxis: { type: 'category', boundaryGap: false, data: meses },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#F1F5F9' } } },
    series: [
      {
        name: 'Sector Privado (CSJ)',
        type: 'line',
        smooth: 0.4,
        lineStyle: { width: 3, color: CONFIG.colores.vinotinto },
        itemStyle: { color: CONFIG.colores.vinotinto },
        areaStyle: { color: 'rgba(122, 28, 46, 0.16)' },
        data: meses.map(m => filtrados.filter(d => d.claveMes === m && d.sector === 'Sector Privado').length)
      },
      {
        name: 'Sector Público (CE)',
        type: 'line',
        smooth: 0.4,
        lineStyle: { width: 3, color: CONFIG.colores.pizarra },
        itemStyle: { color: CONFIG.colores.pizarra },
        areaStyle: { color: 'rgba(44, 62, 80, 0.16)' },
        data: meses.map(m => filtrados.filter(d => d.claveMes === m && d.sector === 'Sector Público').length)
      }
    ]
  });

  const hayFiltro = Boolean(estado.panoramaParte || estado.panoramaTema);
  document.getElementById('btn-reset-panorama').classList.toggle('visible', hayFiltro);
}

function actualizarVistaSector(tipoSector) {
  const esPrivado = tipoSector === 'Sector Privado';
  const prefijo = esPrivado ? 'priv' : 'pub';
  const temaFiltro = esPrivado ? estado.privadoTema : estado.publicoTema;
  const textoBusqueda = (esPrivado ? estado.privadoBusqueda : estado.publicoBusqueda).toLowerCase();
  const baseSector = estado.datosCompletos.filter(d => d.sector === tipoSector);
  const filtrados = baseSector.filter(d => {
    const okTema = !temaFiltro || d.razonClave === temaFiltro;
    const okTexto = !textoBusqueda ||
      d.radicado.toLowerCase().includes(textoBusqueda) ||
      d.razonClave.toLowerCase().includes(textoBusqueda) ||
      d.medioDefensa.toLowerCase().includes(textoBusqueda);
    return okTema && okTexto;
  });

  const nTrab = filtrados.filter(d => d.parteHomologada === 'Trabajador / Servidor').length;
  const nEmp = filtrados.filter(d => d.parteHomologada === 'Empleador / Entidad / Fondo').length;
  const nMixto = filtrados.filter(d => d.parteHomologada === 'Mixto / No aplica').length;
  const decisivos = nTrab + nEmp;
  const pctTrabajador = decisivos ? Math.round((nTrab / decisivos) * 100) : 50;

  document.getElementById(`badge-total-${esPrivado ? 'privado' : 'publico'}`).textContent =
    `${filtrados.length} sentencias`;
  document.getElementById(`${prefijo}-num-trabajador`).textContent = nTrab;
  document.getElementById(`${prefijo}-num-empleador`).textContent = nEmp;
  document.getElementById(`${prefijo}-num-mixto`).textContent = nMixto;

  const conteoCriterios = {};
  filtrados.forEach(d => {
    conteoCriterios[d.razonClave] = (conteoCriterios[d.razonClave] || 0) + 1;
  });
  const topCriterio = Object.entries(conteoCriterios).sort((a, b) => b[1] - a[1])[0];
  document.getElementById(`${prefijo}-decision-principal`).textContent = topCriterio
    ? `${topCriterio[0]} (${topCriterio[1]} fallos)`
    : 'Sin registros con el filtro actual';

  const chartGauge = esPrivado ? graficas.gaugePrivado : graficas.gaugePublico;
  chartGauge.setOption({
    textStyle: { fontFamily: 'Plus Jakarta Sans, sans-serif' },
    series: [{
      type: 'gauge',
      startAngle: 180,
      endAngle: 0,
      center: ['50%', '72%'],
      radius: '108%',
      min: 0,
      max: 100,
      progress: {
        show: true,
        width: 24,
        itemStyle: { color: CONFIG.colores.vinotinto }
      },
      axisLine: {
        lineStyle: {
          width: 24,
          color: [[1, CONFIG.colores.pizarra]]
        }
      },
      pointer: {
        show: true,
        length: '55%',
        width: 5,
        itemStyle: { color: '#1E293B' }
      },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: {
        distance: -42,
        color: '#64748B',
        fontSize: 11,
        formatter: val => (val === 0 ? '0%' : val === 100 ? '100%' : '')
      },
      detail: {
        valueAnimation: true,
        offsetCenter: [0, '-12%'],
        fontSize: 24,
        fontWeight: 700,
        color: CONFIG.colores.vinotinto,
        formatter: `{value}%`
      },
      title: {
        offsetCenter: [0, '16%'],
        fontSize: 12,
        color: '#64748B'
      },
      data: [{
        value: pctTrabajador,
        name: esPrivado
          ? `Victorias Colaborador (${pctTrabajador}%) vs. Empleador (${100 - pctTrabajador}%)`
          : `Victorias Servidor (${pctTrabajador}%) vs. Entidad (${100 - pctTrabajador}%)`
      }]
    }]
  });

  const conteoTemasSector = {};
  baseSector.forEach(d => {
    conteoTemasSector[d.razonClave] = (conteoTemasSector[d.razonClave] || 0) + 1;
  });
  const topBarras = Object.entries(conteoTemasSector)
    .sort((a, b) => a[1] - b[1])
    .slice(-8);

  const esMovilBarras = window.innerWidth <= 768;
  const chartBarras = esPrivado ? graficas.barrasPrivado : graficas.barrasPublico;

  if (esMovilBarras) {
    // Vista móvil: título completo arriba de cada barra y barras a todo lo ancho
    chartBarras.setOption({
      textStyle: { fontFamily: 'Plus Jakarta Sans, sans-serif' },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 4, right: 34, top: 8, bottom: 8, containLabel: false },
      xAxis: { type: 'value', show: false },
      yAxis: [
        {
          type: 'category',
          data: topBarras.map(t => t[0]),
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            inside: true,
            align: 'left',
            verticalAlign: 'bottom',
            padding: [0, 0, 14, 0],
            width: Math.max(window.innerWidth - 110, 200),
            overflow: 'truncate',
            color: '#1E293B',
            fontSize: 11,
            fontWeight: 600
          }
        }
      ],
      series: [{
        type: 'bar',
        barWidth: 12,
        barCategoryGap: '52%',
        data: topBarras.map(([nombre, cant]) => ({
          value: cant,
          itemStyle: {
            borderRadius: [0, 4, 4, 0],
            color: temaFiltro === nombre
              ? CONFIG.colores.vinotinto
              : (esPrivado ? CONFIG.colores.vinotinto : CONFIG.colores.pizarra),
            opacity: !temaFiltro || temaFiltro === nombre ? 1 : 0.35
          }
        })),
        label: {
          show: true,
          position: 'right',
          fontWeight: 700,
          fontSize: 11,
          color: '#1E293B'
        }
      }]
    }, true);
  } else {
    // Vista escritorio: idéntica a la original
    chartBarras.setOption({
      textStyle: { fontFamily: 'Plus Jakarta Sans, sans-serif' },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: '3%', right: '8%', top: '4%', bottom: '4%', containLabel: true },
      xAxis: { type: 'value', splitLine: { lineStyle: { color: '#F1F5F9' } } },
      yAxis: {
        type: 'category',
        data: topBarras.map(t => t[0]),
        axisLabel: { width: 175, overflow: 'truncate', color: '#1E293B', fontSize: 11 }
      },
      series: [{
        type: 'bar',
        data: topBarras.map(([nombre, cant]) => ({
          value: cant,
          itemStyle: {
            borderRadius: [0, 6, 6, 0],
            color: temaFiltro === nombre
              ? CONFIG.colores.vinotinto
              : (esPrivado ? CONFIG.colores.vinotinto : CONFIG.colores.pizarra),
            opacity: !temaFiltro || temaFiltro === nombre ? 1 : 0.35
          }
        })),
        label: { show: true, position: 'right', fontWeight: 700, color: '#1E293B' }
      }]
    }, true);
  }

  const tbody = document.getElementById(`tabla-${esPrivado ? 'privado' : 'publico'}`);
  tbody.innerHTML = '';

  filtrados.forEach(item => {
    const tr = document.createElement('tr');
    tr.className = 'fila-interactiva';

    const clasePill = item.parteHomologada === 'Trabajador / Servidor'
      ? 'pill-trabajador'
      : item.parteHomologada === 'Empleador / Entidad / Fondo'
        ? 'pill-empleador'
        : 'pill-mixto';

    const etiquetaFallo = item.parteOriginal;

    tr.innerHTML = `
      <td>
        <span class="celda-radicado">
          ${item.radicado}
          <button type="button" class="btn-copiar" title="Copiar radicado">Copiar</button>
        </span>
      </td>
      <td>${item.fechaTexto}</td>
      ${!esPrivado ? `<td>${item.medioDefensa}</td>` : ''}
      <td><strong>${item.razonClave}</strong></td>
      <td><span class="pill-fallo ${clasePill}">${etiquetaFallo}</span></td>
    `;

    const btnCopiar = tr.querySelector('.btn-copiar');
    btnCopiar.addEventListener('click', e => {
      e.stopPropagation();
      copiarAlPortapapeles(item.radicado, btnCopiar);
    });

    tr.addEventListener('click', () => abrirModalDetalle(item));
    tbody.appendChild(tr);
  });

  document.getElementById(`btn-reset-${esPrivado ? 'privado' : 'publico'}`)
    .classList.toggle('visible', Boolean(temaFiltro));
}

function inicializarEventos() {
  // Cambio de pestañas
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('activa'));
      document.querySelectorAll('.vista-pestana').forEach(v => v.classList.remove('activa'));

      btn.classList.add('activa');
      const tab = btn.dataset.tab;
      estado.pestanaActiva = tab;
      document.getElementById(`vista-${tab}`).classList.add('activa');

      // Reajustar tamaño de gráficas al hacerse visibles
      Object.values(graficas).forEach(g => g.resize());
    });
  });

  document.querySelectorAll('.btn-filtro').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-filtro').forEach(b => b.classList.remove('activo'));
      btn.classList.add('activo');
      estado.panoramaSector = btn.dataset.sector;
      actualizarPanorama();
    });
  });

  document.getElementById('btn-reset-panorama').addEventListener('click', () => {
    estado.panoramaParte = null;
    estado.panoramaTema = null;
    actualizarPanorama();
  });

  graficas.dona.on('click', params => {
    estado.panoramaParte = estado.panoramaParte === params.name ? null : params.name;
    actualizarPanorama();
  });

  graficas.treemap.on('click', params => {
    const macro = params.data.macroPadre || params.name;
    estado.panoramaTema = estado.panoramaTema === macro ? null : macro;
    actualizarPanorama();
  });

  graficas.barrasPrivado.on('click', params => {
    estado.privadoTema = estado.privadoTema === params.name ? null : params.name;
    actualizarVistaSector('Sector Privado');
  });

  document.getElementById('btn-reset-privado').addEventListener('click', () => {
    estado.privadoTema = null;
    actualizarVistaSector('Sector Privado');
  });

  document.getElementById('busqueda-privado').addEventListener('input', e => {
    estado.privadoBusqueda = e.target.value;
    actualizarVistaSector('Sector Privado');
  });

  graficas.barrasPublico.on('click', params => {
    estado.publicoTema = estado.publicoTema === params.name ? null : params.name;
    actualizarVistaSector('Sector Público');
  });

  document.getElementById('btn-reset-publico').addEventListener('click', () => {
    estado.publicoTema = null;
    actualizarVistaSector('Sector Público');
  });

  document.getElementById('busqueda-publico').addEventListener('input', e => {
    estado.publicoBusqueda = e.target.value;
    actualizarVistaSector('Sector Público');
  });

  const modal = document.getElementById('modal-detalle');
  document.getElementById('modal-cerrar').addEventListener('click', () => modal.classList.remove('abierto'));
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.classList.remove('abierto');
  });

  window.addEventListener('resize', () => {
    Object.values(graficas).forEach(g => g.resize());
  });
}

async function iniciarObservatorio() {
  graficas.dona = echarts.init(document.getElementById('grafica-dona'));
  graficas.treemap = echarts.init(document.getElementById('grafica-treemap'));
  graficas.marea = echarts.init(document.getElementById('grafica-marea'));
  graficas.gaugePrivado = echarts.init(document.getElementById('gauge-privado'));
  graficas.barrasPrivado = echarts.init(document.getElementById('barras-privado'));
  graficas.gaugePublico = echarts.init(document.getElementById('gauge-publico'));
  graficas.barrasPublico = echarts.init(document.getElementById('barras-publico'));

  inicializarEventos();

  try {
    const [respPriv, respPub] = await Promise.all([
      fetch(obtenerUrlCsv(CONFIG.pestanaPrivado)),
      fetch(obtenerUrlCsv(CONFIG.pestanaPublico))
    ]);

    const filasPriv = parsearCSV(await respPriv.text());
    const filasPub = parsearCSV(await respPub.text());

    estado.datosCompletos = transformarDatosEnMemoria(filasPriv, filasPub);

    actualizarPanorama();
    actualizarVistaSector('Sector Privado');
    actualizarVistaSector('Sector Público');
  } catch (error) {
    console.error('Error al cargar Servanda_contenido:', error);
    document.getElementById('kpi-sub-total').textContent =
      'Verifica los permisos de lectura pública en Servanda_contenido.';
  }
}

document.addEventListener('DOMContentLoaded', iniciarObservatorio);