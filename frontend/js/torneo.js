const params = new URLSearchParams(location.search);
let currentYear = Number(params.get('anio') || 2026);

const list = document.querySelector('#partidos');
const statusBox = document.querySelector('#status');
const heroBox = document.querySelector('#tournamentHero');
const pillsContainer = document.querySelector('#tournamentPills');
const navCurrentTournament = document.querySelector('#navCurrentTournament');

// Estado del Buscador Relacional (Consultas CRUD BD)
const explorerTitle = document.querySelector('#explorerTitle');
const explorerForm = document.querySelector('#explorerForm');
const explorerKeyword = document.querySelector('#explorerKeyword');
const explorerClear = document.querySelector('#explorerClear');
const explorerPosicion = document.querySelector('#explorerPosicion');
const explorerEstado = document.querySelector('#explorerEstado');
const explorerTelemetry = document.querySelector('#explorerTelemetry');
const explorerResults = document.querySelector('#explorerResults');

let currentAlineaciones = [];
let currentResultados = [];
let explorerEntity = 'all';
let explorerLoadedOnce = false;
let lastExplorerData = null;
let showAllPlayers = false;

function matchCard(partido, alineaciones, resultados) {
  const teams = alineaciones.filter((item) => item.id_partido === partido.id_partido);
  const result = resultados.find((item) => item.id_partido === partido.id_partido || (item.numero_partido && item.numero_partido === partido.id_partido));

  const displayTeams = teams.length
    ? teams.map((item) => ({ nombre: item.seleccion_nombre, bandera: item.bandera, goles: item.goles }))
    : (result ? [{ nombre: result.local, bandera: result.bandera_local, goles: result.goles_local }, { nombre: result.visitante, bandera: result.bandera_visitante, goles: result.goles_visitante }] : []);

  const teamLine = (team) => `
    <span class="team-line">
      ${team.bandera ? `<img class="team-flag" src="${escapeHtml(team.bandera)}" alt="">` : ''}
      <span>${escapeHtml(team.nombre)}</span>
    </span>
  `;

  const hasDbScore = partido.estado_partido === 'Finalizado' && teams.length === 2 && teams[0].goles !== null && teams[1].goles !== null;
  const hasJsonScore = !teams.length && result?.finalizado && result.goles_local !== null && result.goles_visitante !== null;
  const scoreBlock = hasDbScore
    ? `<span class="score"><strong>${escapeHtml(teams[0].goles)}</strong><b>–</b><strong>${escapeHtml(teams[1].goles)}</strong></span>`
    : (hasJsonScore ? `<span class="score"><strong>${escapeHtml(result.goles_local)}</strong><b>–</b><strong>${escapeHtml(result.goles_visitante)}</strong></span>` : '<b>vs</b>');

  const labels = displayTeams.length === 2
    ? `${teamLine(displayTeams[0])}${scoreBlock}${teamLine(displayTeams[1])}`
    : (displayTeams.length === 1 ? `${teamLine(displayTeams[0])}<b>vs</b><span>Rival por registrar</span>` : '<span>Equipos por confirmar</span>');

  const confirmed = teams.filter((item) => item.estado === 'Confirmada').length;
  const stadiumLabel = partido.ciudad_estadio ? `${partido.estadio} · ${partido.ciudad_estadio}` : partido.estadio;

  return `
    <a class="match-card" href="partido.html?id=${partido.id_partido}">
      <div class="match-meta">
        <time>${escapeHtml(partido.fecha)} · ${escapeHtml(partido.hora)}</time>
        <span>${escapeHtml(partido.estado_partido)}</span>
      </div>
      <div class="teams">${labels}</div>
      <div class="match-footer">
        <span>${escapeHtml(stadiumLabel)}</span>
        <span class="badge ${confirmed === 2 ? 'confirmed' : ''}">${confirmed === 2 ? 'Alineaciones' : (confirmed === 1 ? '1 Alineación' : 'Pendiente')}</span>
      </div>
    </a>
  `;
}

function groupLetter(partido) {
  return partido.fase_torneo.match(/Grupo\s+([A-L])/i)?.[1]?.toUpperCase();
}

function renderGroups(partidos, alineaciones, resultados) {
  const groupMatches = partidos.filter(groupLetter);
  const groups = [...new Set(groupMatches.map(groupLetter))].sort();
  if (!groups.length) return '';

  return `
    <section class="tournament-block">
      <div class="tournament-title">
        <span class="eyebrow">Primera fase</span>
        <h3>Partidos por grupos</h3>
        <p>Selecciona un grupo para consultar los enfrentamientos de cada zona.</p>
      </div>
      <div class="group-tabs" role="tablist">
        ${groups.map((group, index) => `
          <button class="group-tab ${index === 0 ? 'active' : ''}" data-group="${group}">
            Grupo ${group}
          </button>
        `).join('')}
      </div>
      ${groups.map((group, index) => `
        <div class="group-panel ${index === 0 ? 'active' : ''}" data-panel="${group}">
          <div class="match-grid">
            ${groupMatches.filter((item) => groupLetter(item) === group).map((item) => matchCard(item, alineaciones, resultados)).join('')}
          </div>
        </div>
      `).join('')}
    </section>
  `;
}

function stageKey(value) {
  const stage = String(value || '').toLowerCase();
  if (stage.includes('dieciseis')) return 'Dieciseisavos';
  if (stage.includes('octavos')) return 'Octavos de final';
  if (stage.includes('cuartos')) return 'Cuartos de final';
  if (stage.includes('semi')) return 'Semifinales';
  if (stage.includes('tercer')) return 'Tercer puesto';
  if (stage.includes('final') && !stage.includes('semi') && !stage.includes('octavos') && !stage.includes('cuartos')) return 'Gran Final';
  return null;
}

function renderBracket(partidos, alineaciones, resultados) {
  const stages = ['Dieciseisavos', 'Octavos de final', 'Cuartos de final', 'Semifinales', 'Tercer puesto', 'Gran Final'];
  const knockout = partidos.filter((item) => stageKey(item.fase_torneo));
  if (!knockout.length) return '';

  return `
    <section class="tournament-block">
      <div class="tournament-title">
        <span class="eyebrow">Eliminación directa</span>
        <h3>Cuadro de la fase final</h3>
        <p>Panorama de las etapas eliminatorias hacia la final.</p>
      </div>
      <div class="bracket">
        ${stages.map((stage) => {
          const matches = knockout.filter((item) => stageKey(item.fase_torneo) === stage);
          return matches.length ? `
            <div class="bracket-round">
              <h4>${stage}</h4>
              <div class="bracket-matches">
                ${matches.map((item) => matchCard(item, alineaciones, resultados)).join('')}
              </div>
            </div>
          ` : '';
        }).join('')}
      </div>
    </section>
  `;
}

function renderCustomMatches(partidos, alineaciones, resultados) {
  const custom = partidos.filter((item) => !groupLetter(item) && !stageKey(item.fase_torneo));
  if (!custom.length) return '';
  return `
    <section class="tournament-block">
      <div class="tournament-title">
        <span class="eyebrow">Encuentros adicionales</span>
        <h3>Partidos de prueba / Otras fases</h3>
      </div>
      <div class="match-grid">
        ${custom.map((item) => matchCard(item, alineaciones, resultados)).join('')}
      </div>
    </section>
  `;
}

function renderEstadisticas(oficial) {
  if (!oficial) return '';

  return `
    <section class="tournament-block">
      <div class="tournament-title">
        <span class="eyebrow">Análisis</span>
        <h3>Estadísticas Oficiales del Torneo</h3>
        <p>Líderes históricos y rendimiento oficial de la FIFA.</p>
      </div>
      <div class="stats-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:1.5rem;margin-top:1rem;">
        <div class="stat-card" style="background:#f8f9fa;padding:1.5rem;border-radius:12px;">
          <h4>Top 10 Goleadores</h4>
          <ol style="margin:0;padding-left:1.5rem;display:flex;flex-direction:column;gap:0.5rem;margin-top:1rem;">
            ${(oficial.top_10_goleadores || []).map((jugador) => `
              <li style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eaeaea;padding-bottom:4px;">
                <strong>${escapeHtml(jugador.nombre)}</strong>
                <span class="badge" style="background:#0055a4;color:white;padding:0.2rem 0.6rem;border-radius:1rem;">${escapeHtml(jugador.valor)} Goles</span>
              </li>
            `).join('')}
          </ol>
        </div>

        <div class="stat-card" style="background:#f8f9fa;padding:1.5rem;border-radius:12px;">
          <h4>Top 10 Asistidores</h4>
          <ol style="margin:0;padding-left:1.5rem;display:flex;flex-direction:column;gap:0.5rem;margin-top:1rem;">
            ${(oficial.top_10_asistidores || []).map((jugador) => `
              <li style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eaeaea;padding-bottom:4px;">
                <strong>${escapeHtml(jugador.nombre)}</strong>
                <span class="badge" style="background:#007a33;color:white;padding:0.2rem 0.6rem;border-radius:1rem;">${escapeHtml(jugador.valor)} Asist.</span>
              </li>
            `).join('')}
          </ol>
        </div>

        <div class="stat-card" style="background:#f8f9fa;padding:1.5rem;border-radius:12px;">
          <h4>Top 10 Regateadores</h4>
          <ol style="margin:0;padding-left:1.5rem;display:flex;flex-direction:column;gap:0.5rem;margin-top:1rem;">
            ${(oficial.top_10_regateadores || []).map((jugador) => `
              <li style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eaeaea;padding-bottom:4px;">
                <strong>${escapeHtml(jugador.nombre)}</strong>
                <span class="badge" style="background:#e03a3e;color:white;padding:0.2rem 0.6rem;border-radius:1rem;">${escapeHtml(jugador.valor)} Regates</span>
              </li>
            `).join('')}
          </ol>
        </div>

        <div class="stat-card" style="background:#f8f9fa;padding:1.5rem;border-radius:12px;">
          <h4>Promedio de Goles (Top 10 Equipos)</h4>
          <ol style="margin:0;padding-left:1.5rem;display:flex;flex-direction:column;gap:0.5rem;margin-top:1rem;">
            ${(oficial.promedio_goles_equipos || []).map((eq) => `
              <li style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eaeaea;padding-bottom:4px;">
                <strong>${escapeHtml(eq.equipo)}</strong>
                <span class="badge" style="background:#4a4a4a;color:white;padding:0.2rem 0.6rem;border-radius:1rem;">${escapeHtml(eq.promedio_goles)} / partido</span>
              </li>
            `).join('')}
          </ol>
        </div>
      </div>
    </section>
  `;
}

function renderDbAnalytics(formaciones, equipos) {
  if (!formaciones.length && !equipos.length) return '';

  return `
    <section class="tournament-block">
      <div class="tournament-title">
        <span class="eyebrow">Estadísticas del Torneo</span>
        <h3>Análisis Táctico y Rendimiento por Selección</h3>
        <p>Resumen de formaciones más utilizadas y balance ofensivo de las selecciones.</p>
      </div>
      <div class="stats-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:1.5rem;margin-top:1rem;">
        <div class="stat-card" style="background:#f8f9fa;padding:1.5rem;border-radius:12px;">
          <h4>Formaciones Tácticas Más Usadas</h4>
          <ol style="margin:0;padding-left:1.5rem;display:flex;flex-direction:column;gap:0.5rem;margin-top:1rem;">
            ${formaciones.map((f) => `
              <li style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eaeaea;padding-bottom:4px;">
                <strong>${escapeHtml(f.formacion)}</strong>
                <span class="badge confirmed">${escapeHtml(f.veces)} (${escapeHtml(f.porcentaje)}%)</span>
              </li>
            `).join('') || '<li>Sin alineaciones confirmadas</li>'}
          </ol>
        </div>

        <div class="stat-card" style="background:#f8f9fa;padding:1.5rem;border-radius:12px;">
          <h4>Top 10 Selecciones por Goles y Victorias</h4>
          <ol style="margin:0;padding-left:1.5rem;display:flex;flex-direction:column;gap:0.5rem;margin-top:1rem;">
            ${equipos.slice(0, 10).map((eq) => `
              <li style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eaeaea;padding-bottom:4px;">
                <strong>${escapeHtml(eq.nombre)} (${escapeHtml(eq.federacion)})</strong>
                <span class="badge">${escapeHtml(eq.total_goles)} G · ${escapeHtml(eq.victorias)} V</span>
              </li>
            `).join('') || '<li>Sin registros</li>'}
          </ol>
        </div>
      </div>
    </section>
  `;
}

function renderTeamsGrid(selecciones) {
  if (!selecciones.length) return '';
  return `
    <section class="tournament-block">
      <div class="tournament-title">
        <span class="eyebrow">Participantes</span>
        <h3>Selecciones registradas (${selecciones.length})</h3>
        <p>Delegaciones oficiales asociadas a su confederación continental FIFA.</p>
      </div>
      <div class="teams-view-grid">
        ${selecciones.map((s) => `
          <div class="team-card">
            ${s.bandera ? `<img src="${escapeHtml(s.bandera)}" alt="${escapeHtml(s.nombre)}">` : '<span class="flag-placeholder" aria-hidden="true"></span>'}
            <div>
              <strong>${escapeHtml(s.nombre)}</strong>
              <span>Grupo ${escapeHtml(s.grupo_fifa)}${s.federacion_sigla ? ` · ${escapeHtml(s.federacion_sigla)}` : ''}</span>
            </div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

function bindGroupTabs() {
  document.querySelectorAll('.group-tab').forEach((button) => button.addEventListener('click', () => {
    document.querySelectorAll('.group-tab').forEach((item) => item.classList.toggle('active', item === button));
    document.querySelectorAll('.group-panel').forEach((panel) => panel.classList.toggle('active', panel.dataset.panel === button.dataset.group));
  }));
}

function renderHero(torneo) {
  document.title = `${torneo.nombre} | 11Leven`;
  if (navCurrentTournament) navCurrentTournament.textContent = `Mundial ${torneo.anio}`;
  if (explorerTitle) explorerTitle.textContent = `Buscador Profundo · Mundial ${torneo.anio}`;

  heroBox.innerHTML = `
    <div class="t-hero-content">
      <span class="eyebrow">Edición FIFA ${torneo.anio}</span>
      <h1>${escapeHtml(torneo.nombre)}</h1>
      <p>${escapeHtml(torneo.descripcion || '')}</p>
      <div class="t-hero-badges">
        <div class="t-hero-tag"><span class="t-hero-dot"></span>Sede: ${escapeHtml(torneo.pais_sede)}</div>
        ${torneo.campeon ? `<div class="t-hero-tag"><span class="t-hero-dot"></span>Campeón: ${escapeHtml(torneo.campeon)}</div>` : ''}
        ${torneo.subcampeon ? `<div class="t-hero-tag"><span class="t-hero-dot"></span>Subcampeón: ${escapeHtml(torneo.subcampeon)}</div>` : ''}
        <div class="t-hero-tag"><span class="t-hero-dot"></span>${escapeHtml(torneo.cantidad_partidos)} Partidos oficiales</div>
        <div class="t-hero-tag"><span class="t-hero-dot"></span>${escapeHtml(torneo.cantidad_equipos)} Selecciones</div>
      </div>
    </div>
  `;
}

function renderPills(torneos) {
  const sorted = [...torneos].sort((a, b) => b.anio - a.anio);
  pillsContainer.innerHTML = sorted.map((t) => `
    <a class="t-pill ${t.anio === currentYear ? 'active' : ''}" href="torneo.html?anio=${t.anio}">
      ${t.anio}
    </a>
  `).join('');
}

async function loadTournamentData() {
  statusBox.hidden = true;
  try {
    const torneos = await api.get('/torneos');
    renderPills(torneos);

    const activeTorneo = torneos.find((t) => t.anio === currentYear) || torneos[0];
    if (!activeTorneo) throw new Error('No se encontró información del torneo solicitado.');
    currentYear = activeTorneo.anio;
    renderHero(activeTorneo);

    const [partidos, alineaciones, resultados, selecciones, oficialResponse, formaciones, equipos] = await Promise.all([
      api.get(`/partidos?anio=${currentYear}`),
      api.get(`/alineaciones?anio=${currentYear}`),
      api.get(`/resultados?anio=${currentYear}`).catch(() => []),
      api.get(`/selecciones?anio=${currentYear}`),
      fetch(`/api/estadisticas/oficiales?anio=${currentYear}`).then((res) => res.json()).catch(() => null),
      api.get(`/estadisticas/formaciones?anio=${currentYear}`).catch(() => []),
      api.get(`/estadisticas/equipos?anio=${currentYear}`).catch(() => [])
    ]);

    const statsOficiales = oficialResponse && !oficialResponse.error ? oficialResponse : null;
    currentAlineaciones = alineaciones;
    currentResultados = resultados;

    if (!partidos.length) {
      list.innerHTML = `<div class="empty"><strong>No hay partidos para esta edición.</strong><span>Revisa la población del sistema.</span></div>`;
      return;
    }

    list.innerHTML = renderGroups(partidos, alineaciones, resultados) +
                     renderBracket(partidos, alineaciones, resultados) +
                     renderCustomMatches(partidos, alineaciones, resultados) +
                     renderEstadisticas(statsOficiales) +
                     renderDbAnalytics(formaciones, equipos) +
                     renderTeamsGrid(selecciones);

    bindGroupTabs();

    if (params.get('tab') === 'consultas') {
      switchViewTab('explorer');
    }
  } catch (error) {
    list.innerHTML = '';
    showNotice(statusBox, error.message);
  }
}

/* =============================================================
   BUSCADOR RELACIONAL Y CONSULTAS VISUALES (CRUD REST)
   ============================================================= */
function switchViewTab(targetView) {
  document.querySelectorAll('.view-tab').forEach((btn) => {
    const isActive = btn.dataset.view === targetView;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  document.querySelector('#viewOverview')?.classList.toggle('active', targetView === 'overview');
  document.querySelector('#viewExplorer')?.classList.toggle('active', targetView === 'explorer');

  if (targetView === 'explorer' && !explorerLoadedOnce) {
    explorerLoadedOnce = true;
    runExplorerQuery();
  }
}

function setEntityFilter(entity) {
  explorerEntity = entity;
  document.querySelectorAll('#explorerEntityChips .entity-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.entity === entity);
  });
}

function positionClass(pos) {
  const key = String(pos || '').toLowerCase();
  if (key.includes('portero')) return 'pos-portero';
  if (key.includes('defensa')) return 'pos-defensa';
  if (key.includes('medio')) return 'pos-mediocampista';
  return 'pos-delantero';
}

function renderExplorerSelecciones(items) {
  if (!items.length) return '';
  return `
    <section class="explorer-group">
      <div class="explorer-group-header">
        <h3>Selecciones (${items.length})</h3>
        <span class="explorer-group-meta">Selecciones participantes en esta edición</span>
      </div>
      <div class="explorer-grid-selecciones">
        ${items.map((s) => `
          <article class="exp-team-card">
            <div class="exp-team-head">
              ${s.bandera ? `<img src="${escapeHtml(s.bandera)}" alt="${escapeHtml(s.nombre)}">` : '<span class="flag-placeholder" aria-hidden="true"></span>'}
              <div>
                <h4>${escapeHtml(s.nombre)}</h4>
                <div class="exp-team-sub">Grupo ${escapeHtml(s.grupo_fifa)} · ${escapeHtml(s.federacion_sigla || '')}${s.federacion_nombre ? ` (${escapeHtml(s.federacion_nombre)})` : ''}</div>
              </div>
            </div>
            <div class="exp-team-details">
              <span><strong>DT:</strong> ${escapeHtml(s.director_tecnico || 'Sin registrar')}${s.dt_nacionalidad ? ` (${escapeHtml(s.dt_nacionalidad)})` : ''}</span>
              ${s.formacion_preferida ? `<span><strong>Formación base:</strong> ${escapeHtml(s.formacion_preferida)}</span>` : ''}
            </div>
            <div class="exp-card-metrics">
              <span class="exp-metric-pill">${escapeHtml(s.total_jugadores ?? 0)} jugadores</span>
              <span class="exp-metric-pill">${escapeHtml(s.total_partidos ?? 0)} partidos</span>
              <span class="exp-metric-pill">${escapeHtml(s.goles_favor ?? 0)} goles</span>
            </div>
            <button type="button" class="exp-action-btn" data-drill-q="${escapeHtml(s.nombre)}" data-drill-entity="all">
              Consultar plantilla y partidos de ${escapeHtml(s.nombre)} →
            </button>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function renderExplorerEstadios(items) {
  if (!items.length) return '';
  return `
    <section class="explorer-group">
      <div class="explorer-group-header">
        <h3>Estadios (${items.length})</h3>
        <span class="explorer-group-meta">Sedes oficiales del torneo</span>
      </div>
      <div class="explorer-grid-estadios">
        ${items.map((e) => `
          <article class="exp-stadium-card">
            <div>
              <h4>${escapeHtml(e.nombre)}</h4>
              <div class="exp-stadium-loc">${escapeHtml(e.ciudad)}, ${escapeHtml(e.pais)}</div>
            </div>
            <div class="exp-card-metrics">
              <span class="exp-metric-pill">${Number(e.capacidad || 0).toLocaleString('es-CO')} espectadores</span>
              <span class="exp-metric-pill">${escapeHtml(e.total_partidos ?? 0)} partidos en ${currentYear}</span>
            </div>
            ${e.primer_partido ? `<div class="exp-team-sub">Fechas: ${escapeHtml(e.primer_partido)} — ${escapeHtml(e.ultimo_partido)}</div>` : ''}
            <button type="button" class="exp-action-btn" data-drill-q="${escapeHtml(e.nombre)}" data-drill-entity="partidos">
              Ver partidos disputados en este estadio →
            </button>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function renderExplorerJugadores(items) {
  if (!items.length) return '';
  const limit = showAllPlayers ? items.length : 36;
  const visible = items.slice(0, limit);
  const remaining = items.length - visible.length;

  return `
    <section class="explorer-group">
      <div class="explorer-group-header">
        <h3>Jugadores (${items.length})</h3>
        <span class="explorer-group-meta">Plantillas y estadísticas individuales</span>
      </div>
      <div class="explorer-grid-jugadores">
        ${visible.map((j) => `
          <article class="exp-player-card">
            <div class="exp-player-top">
              <div class="exp-dorsal">#${escapeHtml(j.dorsal)}</div>
              <div class="exp-player-info">
                <strong title="${escapeHtml(j.nombre)}">${escapeHtml(j.nombre)}</strong>
                <div class="exp-player-team">
                  ${j.seleccion_bandera ? `<img src="${escapeHtml(j.seleccion_bandera)}" alt="">` : ''}
                  <span>${escapeHtml(j.seleccion_nombre)} · Grupo ${escapeHtml(j.grupo_fifa || '-')}</span>
                </div>
              </div>
              <span class="pos-pill ${positionClass(j.posicion)}">${escapeHtml(j.posicion)}</span>
            </div>
            <div class="exp-card-metrics">
              <span class="exp-metric-pill">${escapeHtml(j.partidos_convocado ?? 0)} conv.</span>
              <span class="exp-metric-pill">${escapeHtml(j.goles_torneo ?? 0)} goles</span>
              <span class="exp-metric-pill">${escapeHtml(j.asistencias_torneo ?? 0)} asist.</span>
              <span class="exp-metric-pill">${escapeHtml(j.regates_torneo ?? 0)} reg.</span>
            </div>
          </article>
        `).join('')}
      </div>
      ${remaining > 0 ? `
        <div class="explorer-more-wrap">
          <button type="button" class="ghost" id="showAllPlayersBtn">
            Mostrar todos los jugadores (${items.length} en total · faltan ${remaining})
          </button>
        </div>
      ` : ''}
    </section>
  `;
}

function renderExplorerPartidos(items) {
  if (!items.length) return '';
  return `
    <section class="explorer-group">
      <div class="explorer-group-header">
        <h3>Partidos (${items.length})</h3>
        <span class="explorer-group-meta">Haz clic en un partido para ver la cancha táctica</span>
      </div>
      <div class="match-grid">
        ${items.map((item) => matchCard(item, currentAlineaciones, currentResultados)).join('')}
      </div>
    </section>
  `;
}

function paintExplorerView() {
  if (!lastExplorerData) return;
  const { partidos, estadios, jugadores, selecciones, endpoints, elapsedMs, keyword } = lastExplorerData;
  const total = partidos.length + estadios.length + jugadores.length + selecciones.length;

  explorerTelemetry.hidden = false;
  explorerTelemetry.innerHTML = `
    <div class="telemetry-top">
      <div>
        <span class="eyebrow" style="color:var(--lime)">Resumen de Búsqueda · Mundial ${currentYear}</span>
        <div style="font-size:15px;font-weight:700;margin-top:4px">
          ${total.toLocaleString('es-CO')} resultados encontrados ${keyword ? `para «${escapeHtml(keyword)}»` : '(edición completa)'}
        </div>
      </div>
    </div>
    <div class="telemetry-kpis">
      <button type="button" class="telemetry-kpi" data-jump-entity="selecciones">
        <span>Selecciones</span>
        <strong>${selecciones.length}</strong>
      </button>
      <button type="button" class="telemetry-kpi" data-jump-entity="jugadores">
        <span>Jugadores</span>
        <strong>${jugadores.length}</strong>
      </button>
      <button type="button" class="telemetry-kpi" data-jump-entity="estadios">
        <span>Estadios</span>
        <strong>${estadios.length}</strong>
      </button>
      <button type="button" class="telemetry-kpi" data-jump-entity="partidos">
        <span>Partidos</span>
        <strong>${partidos.length}</strong>
      </button>
    </div>
  `;

  if (!total) {
    explorerResults.innerHTML = `
      <div class="empty">
        <strong>No se encontraron registros para tu búsqueda en el Mundial ${currentYear}.</strong>
        <span>Prueba con otra palabra clave, limpia los filtros secundarios o cambia de edición mundialista arriba.</span>
      </div>
    `;
    return;
  }

  explorerResults.innerHTML =
    renderExplorerSelecciones(selecciones) +
    renderExplorerEstadios(estadios) +
    renderExplorerJugadores(jugadores) +
    renderExplorerPartidos(partidos);

  explorerResults.querySelector('#showAllPlayersBtn')?.addEventListener('click', () => {
    showAllPlayers = true;
    paintExplorerView();
  });

  explorerResults.querySelectorAll('[data-drill-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      explorerKeyword.value = btn.dataset.drillQ || '';
      setEntityFilter(btn.dataset.drillEntity || 'all');
      runExplorerQuery();
    });
  });

  explorerTelemetry.querySelectorAll('[data-jump-entity]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setEntityFilter(btn.dataset.jumpEntity);
      runExplorerQuery();
    });
  });
}

async function runExplorerQuery() {
  if (!explorerResults) return;
  showAllPlayers = false;
  const keyword = (explorerKeyword?.value || '').trim();
  const posicion = explorerPosicion?.value || '';
  const estado = explorerEstado?.value || '';

  const buildUrl = (resource, extra = {}) => {
    const qs = new URLSearchParams({ anio: String(currentYear) });
    if (keyword) qs.set('q', keyword);
    Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
    return `/${resource}?${qs.toString()}`;
  };

  const wantPartidos = explorerEntity === 'all' || explorerEntity === 'partidos';
  const wantEstadios = explorerEntity === 'all' || explorerEntity === 'estadios';
  const wantJugadores = explorerEntity === 'all' || explorerEntity === 'jugadores';
  const wantSelecciones = explorerEntity === 'all' || explorerEntity === 'selecciones';

  const endpoints = [];
  const partidosUrl = wantPartidos ? buildUrl('partidos', { estado }) : null;
  const estadiosUrl = wantEstadios ? buildUrl('estadios') : null;
  const jugadoresUrl = wantJugadores ? buildUrl('jugadores', { posicion }) : null;
  const seleccionesUrl = wantSelecciones ? buildUrl('selecciones') : null;

  [seleccionesUrl, jugadoresUrl, estadiosUrl, partidosUrl].forEach((u) => { if (u) endpoints.push(u); });

  explorerResults.innerHTML = '<div class="match-grid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';

  const startedAt = performance.now();
  try {
    const [partidos, estadios, jugadores, selecciones] = await Promise.all([
      partidosUrl ? api.get(partidosUrl) : Promise.resolve([]),
      estadiosUrl ? api.get(estadiosUrl) : Promise.resolve([]),
      jugadoresUrl ? api.get(jugadoresUrl) : Promise.resolve([]),
      seleccionesUrl ? api.get(seleccionesUrl) : Promise.resolve([])
    ]);
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
    lastExplorerData = { partidos, estadios, jugadores, selecciones, endpoints, elapsedMs, keyword };
    paintExplorerView();
  } catch (error) {
    explorerResults.innerHTML = `<div class="notice error">${escapeHtml(error.message)}</div>`;
  }
}

document.querySelectorAll('.view-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchViewTab(btn.dataset.view));
});

explorerForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  runExplorerQuery();
});

explorerClear?.addEventListener('click', () => {
  if (explorerKeyword) explorerKeyword.value = '';
  if (explorerPosicion) explorerPosicion.value = '';
  if (explorerEstado) explorerEstado.value = '';
  setEntityFilter('all');
  runExplorerQuery();
});

document.querySelectorAll('#explorerEntityChips .entity-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    setEntityFilter(chip.dataset.entity);
    runExplorerQuery();
  });
});

explorerPosicion?.addEventListener('change', () => {
  if (explorerPosicion.value && explorerEntity !== 'all' && explorerEntity !== 'jugadores') {
    setEntityFilter('jugadores');
  }
  runExplorerQuery();
});

explorerEstado?.addEventListener('change', () => {
  if (explorerEstado.value && explorerEntity !== 'all' && explorerEntity !== 'partidos') {
    setEntityFilter('partidos');
  }
  runExplorerQuery();
});

document.querySelectorAll('.suggestion-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    if (explorerKeyword) explorerKeyword.value = chip.dataset.q || '';
    setEntityFilter('all');
    runExplorerQuery();
  });
});

loadTournamentData();
