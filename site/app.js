import {madridToday,monday,shiftDate,weeklyRows,sortRows,sortMatches,freeThrowPercentage,accumulatePlayers} from './core.js';

const main = document.querySelector('#main');
let data, week = monday(madridToday()), filter = '', mode = 'totals', grouping = 'competition', sort = 'name', direction = 1;
const matchKeys = ['homeTeam','awayTeam','date','result'];
let matchOrder = 'date', matchDirection = 1;
try {
  const saved = JSON.parse(localStorage.getItem('nbf-match-sort')||'null');
  if (saved && matchKeys.includes(saved.key) && [1,-1].includes(saved.direction)) {
    matchOrder = saved.key; matchDirection = saved.direction;
  }
} catch {}
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const external = (url,label,cls='source-link') => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const n = value => value == null ? '—' : new Intl.NumberFormat('es-ES',{maximumFractionDigits:mode==='averages'?1:2}).format(value);
function dateLabel(day, full=false) {
  return new Intl.DateTimeFormat('es-ES',{timeZone:'UTC',day:'numeric',month:'long',...(full?{year:'numeric'}:{})}).format(new Date(`${day}T12:00:00Z`));
}
function label(team) {
  const category = team.category.toLowerCase();
  const level = category.includes('autonómico') ? 'Autonómico' : category.includes('preferente') ? 'Preferente' : category.includes('zonal') ? '1ª Zonal' : '1ª División';
  const age = category.includes('junior') ? 'Júnior' : category.includes('cadete') ? 'Cadete' : category.includes('infantil') ? 'Infantil' : category.includes('alevín') ? 'Alevín' : category.includes('benjamín') ? 'Benjamín' : 'Sénior';
  return `${age} · ${level}`;
}
const countText = (count,single,plural) => `${count} ${count===1?single:plural}`;
function heading(title) {
  return `<div class="page-heading"><h1>${title}</h1></div>`;
}
function errors() {
  return data.summary.errors.length ? `<div class="notice warning"><strong>La última actualización tiene incidencias.</strong> Se conservan los datos recuperados anteriormente.<details><summary>Ver incidencias (${data.summary.errors.length})</summary><ul>${data.summary.errors.map(e=>`<li>${esc(e)}</li>`).join('')}</ul></details></div>` : '';
}
function updateNotice() {
  const updated = new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',dateStyle:'long',timeStyle:'short'}).format(new Date(data.updatedAt));
  return `<div class="update-notice"><p><strong>Última actualización:</strong> <time datetime="${esc(data.updatedAt)}">${esc(updated)}</time></p><p>Los datos de la FBCV se actualizan automáticamente: cada 15 minutos los fines de semana, cada 30 minutos las tardes de lunes a viernes y cada 3 horas el resto del tiempo. Esta página comprueba si hay datos nuevos cada 5 minutos.</p></div>`;
}
function results() {
  const end = shiftDate(week,6), rows = sortMatches(weeklyRows(data.teams,data.matches,week),matchOrder,matchDirection);
  const matchHead = (key,title) => `<th aria-sort="${matchOrder===key?(matchDirection===1?'ascending':'descending'):'none'}"><button data-match-sort="${key}">${title}${matchOrder===key?` <span aria-hidden="true">${matchDirection===1?'↑':'↓'}</span>`:''}</button></th>`;
  const games = new Set(rows.filter(r=>r.match).map(r=>r.match.id)).size;
  main.innerHTML = heading('Partidos') + errors() +
    `<section class="week-panel" aria-label="Semana seleccionada"><div><p class="eyebrow">SEMANA ${week===monday(madridToday())?'ACTUAL':'SELECCIONADA'}</p><h2>${dateLabel(week)} <span>—</span> ${dateLabel(end,true)}</h2><p>Hora peninsular · Europe/Madrid</p></div><div class="week-controls"><button id="prev" aria-label="Semana anterior">←</button><button id="today">Semana actual</button><button id="next" aria-label="Semana siguiente">→</button></div></section>
    <div class="section-meta"><h2>Partidos de la semana <span class="count-pill">${games}</span></h2><span>${countText(data.teams.length,'competición','competiciones')} en seguimiento</span></div>
    ${updateNotice()}
    <div class="table-wrap"><table class="results-table"><caption class="sr-only">Partidos del ${dateLabel(week)} al ${dateLabel(end,true)}</caption><thead><tr>${matchHead('homeTeam','Local')}${matchHead('awayTeam','Visitante')}${matchHead('date','Fecha, hora y lugar')}${matchHead('result','Resultado')}<th>Estadísticas FBCV</th></tr></thead><tbody>${rows.map(({team,match:m})=>{
      const home = m?.homeId===team.id;
      const clubScore = home ? m?.homeScore : m?.awayScore, rivalScore = home ? m?.awayScore : m?.homeScore;
      const outcome = m?.status==='Finalizado' && clubScore != null && rivalScore != null ? clubScore > rivalScore ? 'win' : clubScore < rivalScore ? 'loss' : 'draw' : '';
      const statusClass = m?.status==='Finalizado'?`final ${outcome}`:m?.status==='En juego'?'live':m?.status==='Pendiente'?'pending':'postponed';
      return `<tr class="${m?'':'no-game'}"><td>${m?`<strong>${esc(m.home)}</strong>${home?`<small>${esc(label(team))}</small>`:''}`:`<strong>${esc(team.name)}</strong><small>${esc(label(team))}</small>`}</td><td>${m?`<strong>${esc(m.away)}</strong>${!home?`<small>${esc(label(team))}</small>`:''}`:'<span class="muted">Sin partido</span>'}</td><td>${m?`<strong class="date">${dateLabel(m.date.slice(0,10))}</strong><small>${esc(m.date.slice(11,16))} h</small><small class="match-venue">${esc([m.venue,m.town].filter(Boolean).join(' · ')||'Lugar por confirmar')}</small>`:'—'}</td><td>${m?`<span class="badge ${statusClass}">${['Finalizado','En juego'].includes(m.status)?`${n(m.homeScore)} – ${n(m.awayScore)}${m.status==='En juego'?'<span class="score-state">En juego</span>':''}`:m.status}</span>${m.status==='En juego'?`<small>Marcador parcial · última consulta</small>`:''}${m.status==='Finalizado'?`<small>Finalizado · local / visitante${outcome==='win'?' · Victoria':outcome==='loss'?' · Derrota':''}</small>`:''}`:'—'}</td><td>${m?external(m.url,'Estadísticas FBCV'):'—'}</td></tr>`;
    }).join('')}</tbody></table></div>
    ${data.matches.some(m=>!m.date)?`<details class="notice"><summary>Partidos sin fecha confirmada (${data.matches.filter(m=>!m.date).length})</summary>${data.matches.filter(m=>!m.date).map(m=>`<p>${esc(m.home)} · ${esc(m.away)} · ${esc(m.status)} ${external(m.url,'Ficha FBCV')}</p>`).join('')}</details>`:''}`;
  document.querySelectorAll('[data-match-sort]').forEach(button=>button.onclick=()=>{
    const key = button.dataset.matchSort;
    matchDirection = matchOrder===key ? -matchDirection : key==='result' ? -1 : 1;
    matchOrder = key;
    try {localStorage.setItem('nbf-match-sort',JSON.stringify({key:matchOrder,direction:matchDirection}));} catch {}
    results();
  });
  document.querySelector('#prev').onclick=()=>{week=shiftDate(week,-7);results();};
  document.querySelector('#next').onclick=()=>{week=shiftDate(week,7);results();};
  document.querySelector('#today').onclick=()=>{week=monday(madridToday());results();};
}
function teams() {
  main.innerHTML = heading('Competiciones') + errors() + updateNotice() +
    `<div class="teams-grid">${data.teams.map((team,i)=>{
      const matches=data.matches.filter(m=>[m.homeId,m.awayId].includes(team.id)), finished=matches.filter(m=>m.status==='Finalizado').length;
      return `<article class="team-card"><div class="card-top"><span class="team-index">${String(i+1).padStart(2,'0')}</span><span class="team-level">${esc(label(team))}</span></div><h2>${esc(team.name)}</h2><p class="competition-name">${esc(team.category)}</p><div class="team-summary"><div><strong>${matches.length}</strong><span>Partidos publicados</span></div><div><strong>${finished}</strong><span>Finalizados</span></div></div><div class="phase-links">${team.competitions.map(c=>`<div><small>${esc(c.phase)} · ${esc(c.group)}</small>${external(c.url,'Competición FBCV')}</div>`).join('')}</div></article>`;
    }).join('')}</div>`;
}
const columns=[['minutes','Minutos'],['points','Puntos'],['twoMade','T2 conv.'],['twoAttempted','T2 int.'],['threeMade','T3 conv.'],['threeAttempted','T3 int.'],['ftMade','TL conv.'],['ftAttempted','TL int.'],['ftPercentage','TL %'],['fouls','Faltas']];
function statistics() {
  const selected=data.teams.filter(t=>!filter||t.id===filter);
  const filtered=data.players.filter(p=>!filter||p.teamId===filter),combined=grouping==='player';
  const rows=sortRows(combined?accumulatePlayers(filtered):filtered,sort,direction,mode);
  const head=(key,title)=>`<th aria-sort="${sort===key?(direction===1?'ascending':'descending'):'none'}"><button data-sort="${key}">${title}${sort===key?` <span aria-hidden="true">${direction===1?'↑':'↓'}</span>`:''}</button></th>`;
  main.innerHTML = heading('Estadísticas') + errors() +
    `<div class="segmented stats-grouping" role="group" aria-label="Agrupación de estadísticas"><button id="by-competition" aria-pressed="${!combined}">Por competición</button><button id="by-player" aria-pressed="${combined}">Acumulado por jugadora</button></div>
    ${combined?'<p class="table-note grouping-note">Una fila por jugadora, sumando las competiciones incluidas en el filtro. Las medias se calculan sobre los partidos con participación y datos disponibles; el TL % se calcula sobre el total de tiros libres.</p>':''}`+
    `<div class="stats-toolbar"><div><label for="team-filter">Competición</label><select id="team-filter"><option value="">Todas las competiciones</option>${data.teams.map(t=>`<option value="${esc(t.id)}" ${filter===t.id?'selected':''}>${esc(label(t))} · ${esc(t.name)}</option>`).join('')}</select></div><div class="segmented" role="group" aria-label="Visualización de estadísticas"><button id="totals" aria-pressed="${mode==='totals'}">Totales</button><button id="averages" aria-pressed="${mode==='averages'}">Medias por partido</button></div></div>
    <div class="coverage-grid">${selected.map(t=>{const c=data.coverage[t.id];return `<div class="coverage"><strong>${esc(label(t))}</strong><span>${esc(t.name)}</span><span>Estadísticas disponibles en <b>${c.available} de ${c.finished}</b> ${c.finished===1?'partido finalizado':'partidos finalizados'}</span><div class="coverage-track"><span style="width:${c.finished?c.available/c.finished*100:0}%"></span></div></div>`;}).join('')}</div>
    <div class="section-meta"><h2>${mode==='totals'?'Acumulados de temporada':'Medias por partido'}</h2><span>${combined?countText(rows.length,'jugadora','jugadoras'):countText(rows.length,'registro por competición','registros por competición')} · 2026/27</span></div>
    ${updateNotice()}
    <div class="table-wrap"><table class="stats-table"><caption class="sr-only">${mode==='totals'?'Totales':'Medias por partido'} ${combined?'acumulados por jugadora':'por competición'} de la temporada 2026/27</caption><thead><tr><th>${combined?'Competiciones':'Equipo'}</th>${head('name','Jugadora')}${head('games','PJ')}${columns.map(([k,l])=>head(k,l+(mode==='averages'&&k!=='ftPercentage'?' / P':''))).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>{
      const teams=(combined?row.teamIds:[row.teamId]).map(id=>data.teams.find(t=>t.id===id));
      return `<tr><td>${teams.map(team=>`<div class="player-team"><strong>${esc(team.name)}</strong><small>${esc(label(team))}</small></div>`).join('')}</td><td class="player-name"><strong>${esc(row.name)}</strong></td><td class="numeric games">${row.games}</td>${columns.map(([key])=>key==='ftPercentage'?`<td class="numeric" title="TL convertidos / TL intentados × 100; calculado sobre los totales de temporada">${freeThrowPercentage(row)==null?'—':new Intl.NumberFormat('es-ES',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:1}).format(freeThrowPercentage(row)/100)}</td>`:`<td class="numeric" title="${row.counts[key]} ${row.counts[key]===1?'partido con participación y datos':'partidos con participación y datos'}">${n(row[mode][key])}</td>`).join('')}</tr>`;
    }).join(''):`<tr><td colspan="${3+columns.length}"><div class="empty"><span class="empty-icon" aria-hidden="true">↗</span><h3>Aún no hay estadísticas disponibles</h3><p>Aparecerán aquí cuando la FBCV las publique y vuelvas a cargar la página.</p></div></td></tr>`}</tbody></table></div>`;
  document.querySelector('#team-filter').onchange=e=>{filter=e.target.value;statistics();};
  document.querySelector('#by-competition').onclick=()=>{grouping='competition';statistics();};
  document.querySelector('#by-player').onclick=()=>{grouping='player';statistics();};
  document.querySelector('#totals').onclick=()=>{mode='totals';statistics();};
  document.querySelector('#averages').onclick=()=>{mode='averages';statistics();};
  document.querySelectorAll('[data-sort]').forEach(button=>button.onclick=()=>{const k=button.dataset.sort;direction=sort===k?-direction:k==='name'?1:-1;sort=k;statistics();});
}
function render() {
  if (!data) return;
  const page=location.hash.slice(1)||'resultados';
  document.querySelectorAll('nav a').forEach(a=>{if(a.dataset.page===page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  if (page==='equipos') teams(); else if(page==='estadisticas') statistics(); else results();
}
window.addEventListener('hashchange',render);

function showData(snapshot) {
  data=snapshot;
  document.querySelector('#team-count').textContent=data.teams.length;
  document.querySelector('#updated').textContent='Última actualización: '+new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',dateStyle:'medium',timeStyle:'short'}).format(new Date(data.updatedAt));
  render();
}
// Data is regenerated by GitHub Actions; the page only reads the static snapshot.
async function loadData() {
  const response=await fetch('data.json',{cache:'no-store'});
  if(!response.ok)throw new Error(`HTTP ${response.status}`);
  const snapshot=await response.json();
  if(!data||snapshot.updatedAt!==data.updatedAt)showData(snapshot);
}
try {
  await loadData();
} catch {
  main.innerHTML='<div class="empty"><h1>No se han podido cargar los datos</h1><p>Recarga la página para volver a intentarlo.</p></div>';
}
setInterval(()=>{if(document.visibilityState==='visible')loadData().catch(()=>{});},5*60*1000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')loadData().catch(()=>{});});
