document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="css/security.css">');

const schemas = {
  torneos: {
    title: 'Mundiales (Torneos)',
    singular: 'mundial',
    eyebrow: 'Catálogo de Ediciones',
    id: 'id_torneo',
    columns: ['anio', 'nombre', 'pais_sede', 'campeon', 'cantidad_equipos', 'cantidad_partidos'],
    fields: {
      anio: ['Año de la edición', 'number', true],
      nombre: ['Nombre oficial', 'text', true],
      pais_sede: ['País(es) sede', 'text', true],
      cantidad_equipos: ['Cantidad de selecciones', 'number', true],
      cantidad_partidos: ['Cantidad de partidos', 'number', true],
      campeon: ['Campeón (opcional)', 'text', false],
      subcampeon: ['Subcampeón (opcional)', 'text', false],
      logo_url: ['Logo o emblema URL (opcional)', 'text', false],
      descripcion: ['Descripción histórica (opcional)', 'text', false]
    }
  },
  federaciones: {
    title: 'Federaciones FIFA',
    singular: 'federación',
    eyebrow: 'Confederaciones Continentales',
    id: 'id_federacion',
    columns: ['sigla', 'nombre_completo', 'region', 'cupos_mundial'],
    fields: {
      sigla: ['Sigla (ej. CONMEBOL)', 'text', true],
      nombre_completo: ['Nombre completo', 'text', true],
      region: ['Región continental', 'text', true],
      cupos_mundial: ['Cupos al Mundial (> 0)', 'number', true]
    }
  },
  estadios: {
    title: 'Estadios Oficiales',
    singular: 'estadio',
    eyebrow: 'Sedes Oficiales',
    id: 'id_estadio',
    columns: ['nombre', 'ciudad', 'pais', 'capacidad'],
    fields: {
      nombre: ['Nombre del estadio', 'text', true],
      ciudad: ['Ciudad sede', 'text', true],
      pais: ['País sede', 'text', true],
      capacidad: ['Capacidad de espectadores (> 0)', 'number', true]
    }
  },
  selecciones: {
    title: 'Selecciones',
    singular: 'selección',
    eyebrow: 'Selecciones Participantes',
    id: 'id_seleccion',
    columns: ['nombre', 'id_torneo', 'federacion_sigla', 'grupo_fifa', 'bandera'],
    fields: {
      id_torneo: ['Mundial / Edición', 'select', true],
      id_federacion: ['Federación FIFA', 'select', true],
      nombre: ['Nombre de la selección', 'text', true],
      grupo_fifa: ['Grupo FIFA (A–L)', 'group-select', true],
      bandera: ['Bandera URL (opcional)', 'text', false]
    }
  },
  directores_tecnicos: {
    title: 'Directores Técnicos',
    singular: 'director técnico',
    eyebrow: 'Cuerpo Técnico',
    id: 'id_dt',
    columns: ['nombre', 'nacionalidad', 'formacion_preferida', 'id_seleccion'],
    fields: {
      nombre: ['Nombre completo', 'text', true],
      nacionalidad: ['Nacionalidad', 'text', true],
      formacion_preferida: ['Formación preferida', 'formation-select', true],
      id_seleccion: ['Selección (1:1)', 'select', true]
    }
  },
  jugadores: {
    title: 'Jugadores',
    singular: 'jugador',
    eyebrow: 'Plantillas de Selecciones',
    id: 'id_jugador',
    columns: ['nombre', 'dorsal', 'posicion', 'id_seleccion'],
    fields: {
      nombre: ['Nombre completo', 'text', true],
      dorsal: ['Dorsal (1–99)', 'number', true],
      posicion: ['Posición habitual', 'position-select', true],
      id_seleccion: ['Selección', 'select', true]
    }
  },
  partidos: {
    title: 'Partidos',
    singular: 'partido',
    eyebrow: 'Calendario Oficial',
    id: 'id_partido',
    columns: ['id_torneo', 'fecha', 'hora', 'estadio', 'fase_torneo', 'estado_partido'],
    fields: {
      id_torneo: ['Mundial / Edición', 'select', true],
      id_estadio: ['Estadio sede', 'select', true],
      fecha: ['Fecha', 'date', true],
      hora: ['Hora', 'time', true],
      fase_torneo: ['Fase del torneo (ej. Fase de grupos - Grupo A)', 'text', true],
      estado_partido: ['Estado del partido', 'match-status', true]
    }
  },
  alineaciones: {
    title: 'Alineaciones',
    singular: 'alineación',
    eyebrow: 'Gestión de Alineaciones',
    id: 'id_alineacion',
    columns: ['id_alineacion', 'id_partido', 'seleccion_nombre', 'federacion_sigla', 'formacion_tactica', 'total_titulares', 'estado'],
    fields: {
      id_partido: ['Partido', 'select', true],
      id_seleccion: ['Selección', 'select', true],
      formacion_tactica: ['Formación táctica', 'formation-select', true],
      tipo: ['Tipo', 'lineup-type', true],
      fuente: ['Fuente de la alineación', 'text', true],
      estado: ['Estado de publicación', 'status-select', true]
    }
  },
  usuarios: {
    title: 'Usuarios',
    singular: 'usuario',
    eyebrow: 'Suscriptores de Alertas',
    id: 'id_usuario',
    columns: ['nombre', 'correo', 'idioma', 'notificaciones'],
    fields: {
      nombre: ['Nombre completo', 'text', true],
      correo: ['Correo electrónico', 'email', true],
      idioma: ['Idioma preferido', 'language-select', true],
      notificaciones: ['Recibir notificaciones', 'boolean-select', true]
    }
  },
  notificaciones: {
    title: 'Notificaciones',
    singular: 'notificación',
    eyebrow: 'Alertas de Alineaciones',
    id: 'id_notificacion',
    columns: ['id_notificacion', 'fecha_envio', 'estado', 'usuario_nombre', 'seleccion_nombre'],
    fields: {
      fecha_envio: ['Fecha del aviso', 'datetime-local', true],
      estado: ['Estado', 'notification-status', true],
      id_usuario: ['Usuario', 'select', true],
      id_alineacion: ['Alineación', 'select', true]
    }
  },
  'historial-alineaciones': {
    title: 'Historial de Cambios de Alineación',
    singular: 'registro de historial',
    eyebrow: 'Registro de Auditoría',
    id: 'id_historial',
    readOnly: true,
    columns: ['id_historial', 'id_alineacion', 'seleccion_nombre', 'formacion_anterior', 'formacion_nueva', 'estado_anterior', 'estado_nuevo', 'motivo_cambio', 'fecha_cambio'],
    fields: {}
  }
};

let resource = 'alineaciones';
let cache = {
  torneos: [],
  federaciones: [],
  estadios: [],
  selecciones: [],
  partidos: [],
  usuarios: [],
  alineaciones: []
};

const dialog = document.querySelector('#recordDialog');
const form = document.querySelector('#recordForm');
const syncDialog = document.querySelector('#syncDialog');
const syncForm = document.querySelector('#syncForm');
const flash = document.querySelector('#flash');
const newRecordBtn = document.querySelector('#newRecord');
const tableContainer = document.querySelector('#tableContainer');
const reportsPanel = document.querySelector('#reportsPanel');
const adminYearFilter = document.querySelector('#adminYearFilter');
const yearFilterWrap = document.querySelector('#yearFilterWrap');
const adminSearchInput = document.querySelector('#adminSearchInput');
const yearScopedResources = new Set(['alineaciones', 'partidos', 'selecciones', 'directores_tecnicos', 'jugadores', 'reportes']);
let currentRows = [];

const fieldLabels = {
  id_torneo: 'Mundial',
  id_partido: 'Partido',
  id_seleccion: 'Selección',
  id_alineacion: 'ID Alineación',
  id_notificacion: 'ID',
  id_historial: 'ID',
  seleccion_nombre: 'Selección',
  federacion_sigla: 'Federación',
  formacion_tactica: 'Formación',
  total_titulares: 'Titulares',
  usuario_nombre: 'Usuario',
  nombre_completo: 'Nombre completo',
  cupos_mundial: 'Cupos',
  pais_sede: 'Sede',
  cantidad_equipos: 'Equipos',
  cantidad_partidos: 'Partidos',
  estado_partido: 'Estado',
  fase_torneo: 'Fase',
  formacion_preferida: 'Formación DT',
  formacion_anterior: 'Form. Anterior',
  formacion_nueva: 'Form. Nueva',
  estado_anterior: 'Est. Anterior',
  estado_nuevo: 'Est. Nuevo',
  motivo_cambio: 'Motivo registrado',
  fecha_cambio: 'Fecha cambio'
};

function label(name) {
  return fieldLabels[name] || name.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
}

function options(items, id, text, selected) {
  return `<option value="">Selecciona…</option>${items.map((item) => `<option value="${item[id]}" ${String(item[id]) === String(selected) ? 'selected' : ''}>${escapeHtml(text(item))}</option>`).join('')}`;
}

let yearFilterInitialized = false;

function syncYearFilterOptions(preferredYear = null) {
  if (!adminYearFilter) return;
  const previous = preferredYear !== null
    ? String(preferredYear)
    : (yearFilterInitialized ? adminYearFilter.value : '2026');
  const sorted = [...cache.torneos].sort((a, b) => Number(b.anio) - Number(a.anio));
  adminYearFilter.innerHTML =
    sorted.map((t) => `<option value="${escapeHtml(t.anio)}">Mundial ${escapeHtml(t.anio)}</option>`).join('') +
    '<option value="">Todos los mundiales</option>';

  const hasPrevious = previous === '' || sorted.some((t) => String(t.anio) === previous);
  adminYearFilter.value = hasPrevious ? previous : (sorted[0] ? String(sorted[0].anio) : '');
  yearFilterInitialized = true;
}

async function loadReferenceData(preferredYear = null) {
  cache.torneos = await api.get('/torneos');
  syncYearFilterOptions(preferredYear);

  const yr = adminYearFilter?.value || '';
  const yrQuery = yr ? `?anio=${yr}` : '';
  [
    cache.federaciones,
    cache.estadios,
    cache.selecciones,
    cache.partidos,
    cache.usuarios,
    cache.alineaciones
  ] = await Promise.all([
    api.get('/federaciones'),
    api.get('/estadios'),
    api.get(`/selecciones${yrQuery}`),
    api.get(`/partidos${yrQuery}`),
    api.get('/usuarios'),
    api.get(`/alineaciones${yrQuery}`)
  ]);
}

async function renderReportsView() {
  await loadReferenceData();
  const reportYear = adminYearFilter?.value || (cache.torneos[0]?.anio ? String(cache.torneos[0].anio) : '2026');
  document.querySelector('#resourceLabel').textContent = 'Analítica del Torneo';
  document.querySelector('#resourceTitle').textContent = `Reportes Tácticos y Estadísticas (Mundial ${reportYear})`;
  newRecordBtn.hidden = true;
  yearFilterWrap.hidden = false;
  tableContainer.hidden = true;
  reportsPanel.hidden = false;

  try {
    const [formaciones, equipos, jugadores] = await Promise.all([
      api.get(`/estadisticas/formaciones?anio=${reportYear}&limite=10`),
      api.get(`/estadisticas/equipos?anio=${reportYear}`),
      api.get(`/estadisticas/jugadores?anio=${reportYear}&sortBy=goles`)
    ]);

    reportsPanel.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:20px">
        <div class="table-wrap" style="padding:20px">
          <span class="eyebrow">Distribución Táctica</span>
          <h3 style="margin:6px 0 14px">Formaciones más usadas (Confirmadas)</h3>
          <table>
            <thead><tr><th>Formación</th><th>Veces usada</th><th>Porcentaje</th></tr></thead>
            <tbody>
              ${formaciones.map((f) => `<tr><td><strong>${escapeHtml(f.formacion)}</strong></td><td>${escapeHtml(f.veces)}</td><td>${escapeHtml(f.porcentaje)}%</td></tr>`).join('') || '<tr><td colspan="3" class="empty-cell">Sin datos</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="table-wrap" style="padding:20px">
          <span class="eyebrow">Balance por Selección</span>
          <h3 style="margin:6px 0 14px">Rendimiento y Victorias por Selección</h3>
          <table>
            <thead><tr><th>Selección</th><th>Fed.</th><th>PJ</th><th>Goles</th><th>Prom.</th><th>Victorias</th></tr></thead>
            <tbody>
              ${equipos.map((e) => `<tr><td><strong>${escapeHtml(e.nombre)}</strong></td><td>${escapeHtml(e.federacion)}</td><td>${escapeHtml(e.partidos_jugados)}</td><td>${escapeHtml(e.total_goles)}</td><td>${escapeHtml(e.promedio_gol)}</td><td><span class="badge confirmed">${escapeHtml(e.victorias)}</span></td></tr>`).join('') || '<tr><td colspan="6" class="empty-cell">Sin datos</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="table-wrap" style="padding:20px;grid-column:1/-1">
          <span class="eyebrow">Rendimiento Individual</span>
          <h3 style="margin:6px 0 14px">Líderes Individuales Registrados en Alineaciones (Mundial ${escapeHtml(reportYear)})</h3>
          <table>
            <thead><tr><th>Jugador</th><th>Selección</th><th>Partidos</th><th>Goles</th><th>Asistencias</th><th>Regates</th></tr></thead>
            <tbody>
              ${jugadores.map((j) => `<tr><td><strong>${escapeHtml(j.nombre)}</strong></td><td>${escapeHtml(j.seleccion)}</td><td>${escapeHtml(j.partidos_jugados)}</td><td><strong>${escapeHtml(j.goles)}</strong></td><td>${escapeHtml(j.asistencias)}</td><td>${escapeHtml(j.regates)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty-cell">Sin datos</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (error) {
    showNotice(flash, error.message);
  }
}

function renderTableRows() {
  const schema = schemas[resource];
  const needle = (adminSearchInput?.value || '').trim().toLowerCase();
  const filtered = needle
    ? currentRows.filter((row) =>
        schema.columns.some((c) => String(displayValue(c, row[c]) || '').toLowerCase().includes(needle))
      )
    : currentRows;

  const actionsHeader = schema.readOnly ? '' : '<th>Acciones</th>';
  document.querySelector('#tableHead').innerHTML = `<tr>${schema.columns.map((c) => `<th>${label(c)}</th>`).join('')}${actionsHeader}</tr>`;
  document.querySelector('#tableBody').innerHTML = filtered.length
    ? filtered.map((row) => `
        <tr>
          ${schema.columns.map((c) => `<td>${displayValue(c, row[c], row)}</td>`).join('')}
          ${schema.readOnly ? '' : `
            <td class="actions">
              ${resource === 'alineaciones' && row.estado === 'Pendiente'
                ? `<button data-confirm="${row[schema.id]}" title="Confirmar alineación">Confirmar</button>`
                : ''}
              ${resource === 'selecciones'
                ? `<button data-sync="${row[schema.id]}" data-name="${escapeHtml(row.nombre)}" title="Sincronizar plantilla JSON">Plantilla JSON</button>`
                : ''}
              <button data-edit="${row[schema.id]}">Editar</button>
              <button data-delete="${row[schema.id]}" class="danger">Eliminar</button>
            </td>
          `}
        </tr>
      `).join('')
    : `<tr><td colspan="${schema.columns.length + (schema.readOnly ? 0 : 1)}" class="empty-cell">No hay registros que coincidan.</td></tr>`;
}

async function loadTable(keepFlash = false, preferredYear = null) {
  if (!keepFlash) flash.hidden = true;
  if (resource === 'reportes') {
    if (adminSearchInput) adminSearchInput.hidden = true;
    return renderReportsView();
  }

  if (adminSearchInput) adminSearchInput.hidden = false;
  reportsPanel.hidden = true;
  tableContainer.hidden = false;
  yearFilterWrap.hidden = !yearScopedResources.has(resource);

  try {
    await loadReferenceData(preferredYear);
    const yr = adminYearFilter?.value || '';
    const query = yearScopedResources.has(resource) && yr ? `?anio=${yr}` : '';
    const rows = await api.get(`/${resource}${query}`);
    // En alineaciones, mostrar primero las 'Pendiente' para acceso inmediato en administración/sustentación
    currentRows = resource === 'alineaciones'
      ? [...rows].sort((a, b) => (a.estado === 'Pendiente' ? -1 : 1) - (b.estado === 'Pendiente' ? -1 : 1) || b.id_alineacion - a.id_alineacion)
      : rows;
    const schema = schemas[resource];
    document.querySelector('#resourceLabel').textContent = schema.eyebrow || 'Catálogo';
    document.querySelector('#resourceTitle').textContent = schema.title;
    newRecordBtn.hidden = Boolean(schema.readOnly);
    renderTableRows();
  } catch (error) {
    showNotice(flash, error.message);
  }
}

function displayValue(field, value) {
  if (field === 'id_torneo') {
    const t = cache.torneos.find((x) => x.id_torneo === value);
    return escapeHtml(t ? `${t.anio} · ${t.nombre}` : value);
  }
  if (field === 'id_seleccion') return escapeHtml(cache.selecciones.find((s) => s.id_seleccion === value)?.nombre || value);
  if (field === 'id_partido') {
    const p = cache.partidos.find((x) => x.id_partido === value);
    if (!p) return escapeHtml(value);
    const full = `#${p.id_partido} · ${p.fecha} · ${p.estadio}`;
    return `<span class="cell-match" title="${escapeHtml(full)}">${escapeHtml(full)}</span>`;
  }
  if (field === 'id_usuario') return escapeHtml(cache.usuarios.find((x) => x.id_usuario === value)?.nombre || value);
  if (field === 'estado') {
    return `<span class="badge ${value === 'Confirmada' || value === 'Enviada' ? 'confirmed' : ''}">${escapeHtml(value)}</span>`;
  }
  if (field === 'notificaciones') return value ? 'Sí' : 'No';
  if (field === 'bandera' && value) return `<span class="truncate">${escapeHtml(value)}</span>`;
  return escapeHtml(value ?? '—');
}

function inputFor(name, spec, value = '') {
  const [title, type, isRequired = true] = spec;
  const reqAttr = isRequired ? 'required' : '';

  if (type === 'select') {
    const sources = {
      id_torneo: [cache.torneos, (x) => `${x.anio} - ${x.nombre}`],
      id_federacion: [cache.federaciones, (x) => `${x.sigla} - ${x.nombre_completo}`],
      id_estadio: [cache.estadios, (x) => `${x.nombre} (${x.ciudad}, ${x.pais})`],
      id_seleccion: [cache.selecciones, (x) => `${x.nombre} (${x.anio_torneo || 'Mundial'})`],
      id_partido: [cache.partidos, (x) => `#${x.id_partido} · ${x.fecha} · ${x.estadio} (${x.fase_torneo})`],
      id_usuario: [cache.usuarios, (x) => `${x.nombre} · ${x.correo}`],
      id_alineacion: [cache.alineaciones, (x) => `#${x.id_alineacion} · ${x.seleccion_nombre} · ${x.fecha}`]
    };
    const [items, text] = sources[name] || [[], () => ''];
    const html = options(items, name, text, value);
    return `<label>${title}<select name="${name}" ${reqAttr}>${html}</select></label>`;
  }

  if (type === 'group-select') {
    const groups = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
    return `<label>${title}<select name="${name}" ${reqAttr}>${groups.map((g) => `<option value="${g}" ${value === g ? 'selected' : ''}>Grupo ${g}</option>`).join('')}</select></label>`;
  }
  if (type === 'status-select') {
    const current = value || 'Pendiente';
    return `<label>${title}<select name="${name}" ${reqAttr}><option value="Pendiente" ${current === 'Pendiente' ? 'selected' : ''}>Pendiente</option><option value="Confirmada" ${current === 'Confirmada' ? 'selected' : ''}>Confirmada</option></select></label>`;
  }
  if (type === 'lineup-type') {
    const current = value || 'Titular';
    return `<label>${title}<select name="${name}" ${reqAttr}><option value="Titular" ${current === 'Titular' ? 'selected' : ''}>Titular</option><option value="Alternativa" ${current === 'Alternativa' ? 'selected' : ''}>Alternativa</option></select></label>`;
  }
  if (type === 'match-status') {
    const current = value || 'Programado';
    return `<label>${title}<select name="${name}" ${reqAttr}>${['Programado', 'En curso', 'Finalizado', 'Suspendido'].map((item) => `<option value="${item}" ${current === item ? 'selected' : ''}>${item}</option>`).join('')}</select></label>`;
  }
  if (type === 'notification-status') {
    const current = value || 'Pendiente';
    return `<label>${title}<select name="${name}" ${reqAttr}>${['Pendiente', 'Enviada', 'Fallida'].map((item) => `<option value="${item}" ${current === item ? 'selected' : ''}>${item}</option>`).join('')}</select></label>`;
  }
  if (type === 'boolean-select') {
    const boolVal = value === undefined || value === '' ? true : Boolean(value);
    return `<label>${title}<select name="${name}" ${reqAttr}><option value="true" ${boolVal ? 'selected' : ''}>Sí</option><option value="false" ${!boolVal ? 'selected' : ''}>No</option></select></label>`;
  }
  if (type === 'language-select') {
    const current = value || 'Español';
    return `<label>${title}<select name="${name}" ${reqAttr}>${['Español', 'Inglés', 'Portugués', 'Francés'].map((item) => `<option value="${item}" ${current === item ? 'selected' : ''}>${item}</option>`).join('')}</select></label>`;
  }
  if (type === 'position-select') {
    return `<label>${title}<select name="${name}" ${reqAttr}><option value="">Selecciona una posición…</option>${['Portero', 'Defensa', 'Mediocampista', 'Delantero'].map((item) => `<option value="${item}" ${value === item ? 'selected' : ''}>${item}</option>`).join('')}</select></label>`;
  }
  if (type === 'formation-select') {
    const formations = ['4-3-3', '4-4-2', '4-2-3-1', '4-5-1', '4-2-1-3', '4-1-2-3', '4-1-3-2', '4-1-4-1', '4-3-1-2', '4-2-2-2', '3-5-2', '3-4-3', '3-4-2-1', '3-4-1-2', '5-3-2', '5-2-3', '5-4-1'];
    if (value && !formations.includes(value)) formations.unshift(value);
    return `<label>${title}<select name="${name}" ${reqAttr}><option value="">Selecciona una formación…</option>${formations.map((item) => `<option value="${item}" ${value === item ? 'selected' : ''}>${item}</option>`).join('')}</select><small class="field-help">Suma 10 jugadores de campo + 1 portero.</small></label>`;
  }

  const defaultVal = name === 'fuente' && !value ? 'Panel de administración' : (value ?? '');
  const formatted = type === 'datetime-local' && defaultVal ? String(defaultVal).replace(' ', 'T').slice(0, 16) : defaultVal;
  return `<label>${title}<input name="${name}" type="${type}" value="${escapeHtml(formatted)}" ${reqAttr}></label>`;
}

function updateStarterCounter() {
  const summaryEl = document.querySelector('#pickerSummary');
  if (!summaryEl) return;
  const roles = [...document.querySelectorAll('.player-pick .role')].map((s) => s.value);
  const starters = roles.filter((r) => r === 'Titular').length;
  const subs = roles.filter((r) => r === 'Suplente').length;
  summaryEl.textContent = `Seleccionados actualmente: ${starters} titular(es) y ${subs} suplente(s). Debes seleccionar exactamente 11 titulares.`;
}

const dialogNotice = document.querySelector('#dialogNotice');
const syncNotice = document.querySelector('#syncNotice');

async function openForm(id = null) {
  try {
    dialogNotice.hidden = true;
    const schema = schemas[resource];
    let record = {};
    if (id) {
      record = await api.get(`/${resource}/${id}`);
    } else if (schema.fields.id_torneo && adminYearFilter?.value) {
      const activeTorneo = cache.torneos.find((t) => String(t.anio) === String(adminYearFilter.value));
      if (activeTorneo) record.id_torneo = activeTorneo.id_torneo;
    }
    document.querySelector('#recordId').value = id || '';
    document.querySelector('#formTitle').textContent = `${id ? 'Editar' : 'Nuevo'} ${schema.singular || resource}`;
    document.querySelector('#formFields').innerHTML = Object.entries(schema.fields).map(([name, spec]) => inputFor(name, spec, record[name])).join('');

    const picker = document.querySelector('#playerPicker');
    picker.hidden = resource !== 'alineaciones';
    if (resource === 'alineaciones') {
      form.elements.id_seleccion.onchange = () => loadPlayers(form.elements.id_seleccion.value, []);
      await loadPlayers(record.id_seleccion, record.jugadores || []);
    }
    dialog.showModal();
  } catch (error) {
    showNotice(flash, error.message);
  }
}

async function loadPlayers(teamId, selected) {
  const target = document.querySelector('#playersList');
  if (!teamId) {
    target.innerHTML = '<p class="muted">Selecciona primero una selección para cargar su plantilla.</p>';
    updateStarterCounter();
    return;
  }
  const players = await api.get(`/jugadores?id_seleccion=${teamId}`);
  target.innerHTML = players.map((player) => {
    const current = selected.find((x) => x.id_jugador === player.id_jugador) || {};
    const selectedPosition = current.posicion_cancha || player.posicion;
    const positionOptions = ['Portero', 'Defensa', 'Mediocampista', 'Delantero'].map((item) => `<option value="${item}" ${selectedPosition === item ? 'selected' : ''}>${item}</option>`).join('');
    return `
      <div class="player-pick" data-player="${player.id_jugador}">
        <div>
          <b>${escapeHtml(player.dorsal)}</b>
          <span>
            <strong>${escapeHtml(player.nombre)}</strong>
            <small>${escapeHtml(player.posicion)}</small>
          </span>
        </div>
        <select class="role">
          <option value="">No convocado</option>
          <option value="Titular" ${current.rol === 'Titular' ? 'selected' : ''}>Titular</option>
          <option value="Suplente" ${current.rol === 'Suplente' ? 'selected' : ''}>Suplente</option>
        </select>
        <select class="position" aria-label="Posición en cancha">${positionOptions}</select>
        <input class="minute" type="number" placeholder="Min." value="${escapeHtml(current.minuto_cambio || '')}">
      </div>
    `;
  }).join('') || '<p class="muted">Esta selección no tiene jugadores registrados.</p>';

  target.querySelectorAll('.role').forEach((sel) => sel.addEventListener('change', updateStarterCounter));
  updateStarterCounter();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const data = Object.fromEntries(new FormData(form));
    const id = document.querySelector('#recordId').value;
    if (resource === 'alineaciones') {
      data.jugadores = [...document.querySelectorAll('.player-pick')]
        .filter((row) => row.querySelector('.role').value)
        .map((row) => ({
          id_jugador: Number(row.dataset.player),
          rol: row.querySelector('.role').value,
          posicion_cancha: row.querySelector('.position').value || null,
          minuto_cambio: row.querySelector('.minute').value || null
        }));
    }
    await (id ? api.put(`/${resource}/${id}`, data) : api.post(`/${resource}`, data));
    dialog.close();
    showNotice(flash, 'Cambios guardados correctamente.', 'success');
    const nextYear = resource === 'torneos' && data.anio ? String(data.anio) : null;
    await loadTable(true, nextYear);
  } catch (error) {
    showNotice(dialogNotice, error.message);
    showNotice(flash, error.message);
    dialog.querySelector('form').scrollTop = 0;
  }
});

function openSyncModal(teamId, teamName) {
  syncNotice.hidden = true;
  document.querySelector('#syncTeamId').value = teamId;
  document.querySelector('#syncTitle').textContent = `Sincronizar plantilla · ${teamName}`;
  document.querySelector('#syncJsonInput').value = JSON.stringify([
    { dorsal: 24, nombre: 'Jugador Convocado 24', posicion: 'Mediocampista' },
    { dorsal: 25, nombre: 'Jugador Convocado 25', posicion: 'Defensa' }
  ], null, 2);
  syncDialog.showModal();
}

syncForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const teamId = document.querySelector('#syncTeamId').value;
  try {
    let parsed;
    try {
      parsed = JSON.parse(document.querySelector('#syncJsonInput').value);
    } catch {
      throw new Error('El texto ingresado no es un JSON válido.');
    }
    const res = await api.post(`/selecciones/${teamId}/sincronizar-plantilla`, parsed);
    syncDialog.close();
    showNotice(flash, `${res.mensaje} Total en plantilla: ${res.total_jugadores} jugadores.`, 'success');
    await loadTable(true);
  } catch (error) {
    showNotice(syncNotice, error.message);
    showNotice(flash, error.message);
  }
});

document.querySelector('#tableBody').addEventListener('click', async (event) => {
  const editId = event.target.dataset.edit;
  const deleteId = event.target.dataset.delete;
  const confirmId = event.target.dataset.confirm;
  const syncId = event.target.dataset.sync;

  if (editId) return openForm(editId);

  if (confirmId) {
    try {
      const res = await api.post(`/alineaciones/${confirmId}/confirmar`, {});
      showNotice(
        flash,
        `${res.mensaje} Notificaciones enviadas: ${res.notificaciones_generadas}.`,
        'success'
      );
      await loadTable(true);
    } catch (error) {
      showNotice(flash, error.message);
    }
    return;
  }

  if (syncId) {
    return openSyncModal(syncId, event.target.dataset.name || 'Selección');
  }

  if (deleteId && confirm('¿Deseas eliminar este registro?')) {
    try {
      await api.delete(`/${resource}/${deleteId}`);
      showNotice(flash, 'Registro eliminado correctamente.', 'success');
      await loadTable(true);
    } catch (error) {
      showNotice(flash, error.message);
    }
  }
});

newRecordBtn.addEventListener('click', () => openForm());
document.querySelectorAll('.close-dialog').forEach((button) => button.addEventListener('click', () => dialog.close()));
document.querySelectorAll('.close-sync').forEach((button) => button.addEventListener('click', () => syncDialog.close()));

document.querySelectorAll('.tabs button').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.remove('active'));
  button.classList.add('active');
  resource = button.dataset.tab;
  loadTable();
}));

adminYearFilter?.addEventListener('change', () => loadTable());
adminSearchInput?.addEventListener('input', () => renderTableRows());

document.querySelector('#logout')?.addEventListener('click', async () => {
  await api.post('/admin/logout');
  location.href = '/login.html';
});

loadTable();
