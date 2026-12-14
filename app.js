(() => {
'use strict';

const KEY = 'gym-pwa-v1';
const WD = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayStr = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

/* ---------- datos de ejemplo ---------- */
const mkSets = (n, w = '') => Array.from({ length: n }, () => ({
  id: uid(), aw: '', ar: '', au: false,      // au: el peso se rellenó solo (copiado de la serie anterior)
  prev: w !== '' ? { w: String(w), r: '' } : null
}));
const mkEx = (name, n, reps, w = '', rest = 90, note = '') =>
  ({ id: uid(), name, note, rest, reps: String(reps), sets: mkSets(n, w) });

function sample() {
  return {
    v: 1,
    active: null,
    edit: false,
    days: [
      { id: uid(), name: 'Pecho y tríceps', weekday: '1', exercises: [
        mkEx('Press banca', 4, 8, 60, 120),
        mkEx('Press inclinado mancuernas', 3, 10, 20, 90),
        mkEx('Aperturas en polea', 3, 12, 12, 60),
        mkEx('Fondos', 3, 10, '', 90, 'Peso corporal'),
        mkEx('Extensión de tríceps en polea', 3, 12, 25, 60)
      ]},
      { id: uid(), name: 'Espalda y bíceps', weekday: '2', exercises: [
        mkEx('Dominadas', 4, 6, '', 120, 'Peso corporal'),
        mkEx('Remo con barra', 4, 8, 50, 90),
        mkEx('Jalón al pecho', 3, 10, 45, 90),
        mkEx('Curl con barra', 3, 10, 25, 60),
        mkEx('Curl martillo', 3, 12, 12, 60)
      ]},
      { id: uid(), name: 'Pierna', weekday: '4', exercises: [
        mkEx('Sentadilla', 4, 8, 70, 150),
        mkEx('Peso muerto rumano', 3, 10, 60, 120),
        mkEx('Prensa', 3, 12, 120, 90),
        mkEx('Curl femoral', 3, 12, 35, 60),
        mkEx('Elevación de gemelos', 4, 15, 50, 45)
      ]},
      { id: uid(), name: 'Hombro y core', weekday: '5', exercises: [
        mkEx('Press militar', 4, 8, 35, 120),
        mkEx('Elevaciones laterales', 4, 15, 8, 45),
        mkEx('Pájaros', 3, 15, 6, 45),
        mkEx('Plancha', 3, '45 s', '', 60),
        mkEx('Elevación de piernas', 3, 12, '', 60)
      ]}
    ],
    progress: { date: todayStr(), done: {} },
    history: []
  };
}

/* ---------- registro de pesos y repeticiones ---------- */
const has = v => String(v ?? '').trim() !== '';

// Peso efectivo de la serie i: el suyo, o el de la serie anterior más cercana que lo tenga
function effW(e, i) {
  for (let j = i; j >= 0; j--) if (has(e.sets[j].aw)) return e.sets[j].aw.trim();
  return '';
}

// Una serie cuenta como «hecha» si tiene reps, o un peso escrito a mano (no el copiado automáticamente)
const touched = x => has(x.ar) || (has(x.aw) && !x.au);

// Guarda en el historial lo anotado hoy en un ejercicio (una entrada por ejercicio y día)
function recordHistory(st, e, date) {
  const sets = [];
  e.sets.forEach((x, i) => {
    if (touched(x)) sets.push({ w: effW(e, i), r: x.ar.trim() });
  });
  st.history = st.history.filter(h => !(h.date === date && h.exId === e.id));
  if (sets.length) st.history.push({ date, exId: e.id, name: e.name, sets });
}

// Al empezar un día nuevo, lo anotado pasa a ser la referencia «última vez»
function rollover(s, date) {
  s.days.forEach(d => d.exercises.forEach(e => {
    recordHistory(s, e, date);
    const eff = e.sets.map((_, i) => effW(e, i));
    e.sets.forEach((x, i) => {
      if (touched(x)) x.prev = { w: eff[i], r: x.ar.trim() };
      x.aw = ''; x.ar = ''; x.au = false;
    });
  }));
}

// «100 kg × 5 · 90 kg × 6, 4»: el peso solo se repite cuando cambia
function logSummary(e) {
  const out = [];
  let cur = null;
  e.sets.forEach((x, i) => {
    if (!touched(x)) return;
    const w = effW(e, i), r = has(x.ar) ? x.ar.trim() : '?';
    if (cur && cur.w === w) cur.r.push(r); else { cur = { w, r: [r] }; out.push(cur); }
  });
  return out.map(g => (g.w ? g.w + ' kg × ' : '') + g.r.join(', ')).join(' · ');
}

// Actualiza resumen y placeholders sin volver a pintar (no se pierde el foco al escribir)
function refreshLog(e) {
  recordHistory(S, e, todayStr());
  const sum = document.querySelector(`[data-sum="${e.id}"]`);
  if (sum) sum.textContent = logSummary(e);
  e.sets.forEach((s, i) => {
    const inp = document.querySelector(`[data-f="set-aw"][data-set="${s.id}"]`);
    if (inp) inp.placeholder = (i > 0 && effW(e, i - 1)) || (s.prev && s.prev.w) || '—';
  });
}

// Al escribir un peso en una serie, se copia a las siguientes que estén vacías o rellenadas
// automáticamente; se detiene en la primera que hayas escrito tú a mano.
function propagateWeight(e, s) {
  for (let j = e.sets.indexOf(s) + 1; j < e.sets.length; j++) {
    const x = e.sets[j];
    if (has(x.aw) && !x.au) break;
    x.aw = s.aw; x.au = true;
    const inp = document.querySelector(`[data-f="set-aw"][data-set="${x.id}"]`);
    if (inp) inp.value = x.aw;
  }
}

/* ---------- estado ---------- */
function norm(r) {
  const s = {
    v: 1, active: r.active || null, edit: false, days: [], progress: { date: todayStr(), done: {} },
    history: (Array.isArray(r.history) ? r.history : [])
      .filter(h => h && typeof h.date === 'string' && Array.isArray(h.sets))
      .map(h => ({
        date: h.date, exId: String(h.exId ?? ''), name: String(h.name ?? ''),
        sets: h.sets.map(x => ({ w: String(x.w ?? ''), r: String(x.r ?? '') }))
      }))
  };
  (Array.isArray(r.days) ? r.days : []).forEach(d => {
    s.days.push({
      id: String(d.id || uid()),
      name: String(d.name ?? 'Día'),
      weekday: d.weekday === '' || d.weekday == null ? '' : String(d.weekday),
      exercises: (Array.isArray(d.exercises) ? d.exercises : []).map(e => {
        const raw = Array.isArray(e.sets) ? e.sets : [];
        return {
          id: String(e.id || uid()),
          name: String(e.name ?? 'Ejercicio'),
          note: String(e.note ?? ''),
          rest: Math.max(0, parseInt(e.rest, 10) || 0),
          // Reps objetivo: ahora una sola por ejercicio. Si venían por serie, se juntan los valores distintos.
          reps: e.reps != null ? String(e.reps)
              : [...new Set(raw.map(x => String(x.reps ?? '').trim()).filter(Boolean))].join(' / '),
          sets: raw.map(x => ({
            id: String(x.id || uid()),
            aw: String(x.aw ?? ''),
            ar: String(x.ar ?? ''),
            au: !!x.au,
            prev: x.prev ? { w: String(x.prev.w ?? ''), r: String(x.prev.r ?? '') }
                : (x.weight ? { w: String(x.weight), r: '' } : null)   // migra datos de versiones anteriores
          }))
        };
      })
    });
  });
  if (r.progress && r.progress.date === todayStr() && r.progress.done) s.progress = { date: todayStr(), done: r.progress.done };
  else if (r.progress && r.progress.date) rollover(s, r.progress.date);   // otro día: lo anotado va al historial y a «última vez»
  return s;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const r = JSON.parse(raw);
      if (r && Array.isArray(r.days)) return norm(r);
    }
  } catch (e) { /* datos corruptos: se usa el ejemplo */ }
  return sample();
}

let S = load();
let page = 'train';   // 'train' | 'progress'
let progEx = '';      // ejercicio seleccionado en Progreso

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('No se pudo guardar en este dispositivo'); }
}

function checkDate() {
  if (S.progress.date !== todayStr()) { rollover(S, S.progress.date); S.progress = { date: todayStr(), done: {} }; save(); render(); }
}

function curDay() {
  let d = S.days.find(x => x.id === S.active);
  if (!d && S.days.length) {
    const wd = String(new Date().getDay());
    d = S.days.find(x => x.weekday === wd) || S.days[0];
    S.active = d.id;
  }
  return d || null;
}

/* ---------- utilidades ---------- */
function move(arr, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
}

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.add('hidden'), 2200);
}

/* ---------- temporizador de descanso ---------- */
// Con la app a la vista: cuenta atrás + vibración + pitidos.
// Con la app en segundo plano (otra app abierta o pantalla apagada): el navegador congela la página,
// así que el aviso lo da el service worker con una notificación que vibra (ver sw.js).
const TKEY = 'gym-pwa-timer';
let tEnd = 0, tInt = null, audioCtx = null;
const timerEl = document.createElement('div');
timerEl.className = 'timer hidden';
timerEl.innerHTML = '<span>⏱ <b id="timer-t">0:00</b></span><button id="timer-x" aria-label="Parar">✕</button>';
document.body.appendChild(timerEl);
const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

function swSend(msg) {
  try {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(reg => { if (reg.active) reg.active.postMessage(msg); }).catch(() => {});
  } catch (_) {}
}

// El audio solo puede arrancar tras un toque del usuario: se prepara al marcar la serie
function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = audioCtx || new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (_) {}
}
function beep() {
  if (!audioCtx) return;
  try {
    const t0 = audioCtx.currentTime;
    [0, 0.25, 0.5].forEach(o => {
      const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
      osc.frequency.value = 880; osc.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.0001, t0 + o);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + o + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o + 0.18);
      osc.start(t0 + o); osc.stop(t0 + o + 0.2);
    });
  } catch (_) {}
}

// Permiso de notificaciones: se pide al marcar la primera serie (hace falta un toque del usuario)
function askNotify() {
  try { if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission(); } catch (_) {}
}

function startTimer(sec, name) {
  if (!sec) return;
  tEnd = Date.now() + sec * 1000;
  try { localStorage.setItem(TKEY, String(tEnd)); } catch (_) {}
  unlockAudio(); askNotify();
  swSend({ type: 'rest-start', ms: sec * 1000, title: '¡Descanso terminado!', body: name ? 'Toca para seguir con ' + name : 'Toca para volver a tu rutina' });
  timerEl.classList.remove('hidden');
  clearInterval(tInt);
  tInt = setInterval(tick, 250);
  tick();
}

function stopTimer() {                       // el usuario lo para a mano
  clearInterval(tInt); tInt = null;
  timerEl.classList.add('hidden');
  try { localStorage.removeItem(TKEY); } catch (_) {}
  swSend({ type: 'rest-cancel' });
}

function tick() {
  const left = Math.ceil((tEnd - Date.now()) / 1000);
  if (left > 0) { $('#timer-t').textContent = fmt(left); return; }
  clearInterval(tInt); tInt = null;
  timerEl.classList.add('hidden');
  if (!document.hidden) {                    // a la vista: avisamos aquí y el service worker no repite
    try { localStorage.removeItem(TKEY); } catch (_) {}
    swSend({ type: 'rest-cancel' });
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);
    beep();
    toast('¡Descanso terminado!');
  }                                          // en segundo plano: avisa el service worker; al volver se limpia en restoreTimer
}

// Al volver a la app (o al abrirla de nuevo) se retoma la cuenta atrás con la hora de fin guardada
function restoreTimer() {
  let end = 0;
  try { end = parseInt(localStorage.getItem(TKEY), 10) || 0; } catch (_) {}
  if (!end) return;
  const left = end - Date.now();
  if (left > 0) {
    tEnd = end;
    timerEl.classList.remove('hidden');
    if (!tInt) tInt = setInterval(tick, 250);
    tick();
  } else {
    try { localStorage.removeItem(TKEY); } catch (_) {}
    if (left > -120000) toast('¡Descanso terminado!');
  }
}
$('#timer-x').addEventListener('click', stopTimer);

/* ---------- render ---------- */
function render() {
  const train = page === 'train';
  $('#btn-edit').hidden = !train;
  $('#tabs').hidden = !train;
  $('#nav-train').setAttribute('aria-current', train ? 'page' : 'false');
  $('#nav-progress').setAttribute('aria-current', train ? 'false' : 'page');
  $('#title').textContent = train ? 'Mi Rutina' : 'Progreso';
  $('#btn-edit').setAttribute('aria-pressed', S.edit);
  $('#btn-edit').textContent = S.edit ? 'Hecho' : 'Editar';
  renderTabs();
  renderView();
}

function renderTabs() {
  const cur = curDay();
  const tw = String(new Date().getDay());
  $('#tabs').innerHTML =
    S.days.map(d =>
      `<button class="tab ${cur && d.id === cur.id ? 'active' : ''}" data-act="tab" data-day="${esc(d.id)}">${esc(d.name || 'Sin nombre')}${d.weekday === tw ? '<span class="today">hoy</span>' : ''}</button>`
    ).join('') +
    (S.edit ? '<button class="tab add" data-act="add-day">+ Día</button>' : '');
}

// Filas de las series: lo que has hecho (peso y reps). El objetivo se ve en la cabecera del ejercicio.
function setGrid(e) {
  const id = esc(e.id);
  const rows = e.sets.map((s, i) => {
    const done = !!S.progress.done[s.id];
    const wPh = (i > 0 && effW(e, i - 1)) || (s.prev && s.prev.w) || '—';
    const rPh = (s.prev && s.prev.r) || '—';
    return `<div class="setn">${i + 1}</div>
      <input type="text" inputmode="decimal" data-f="set-aw" data-ex="${id}" data-set="${esc(s.id)}" value="${esc(s.aw)}" placeholder="${esc(wPh)}" aria-label="Peso levantado serie ${i + 1}">
      <input type="text" inputmode="numeric" data-f="set-ar" data-ex="${id}" data-set="${esc(s.id)}" value="${esc(s.ar)}" placeholder="${esc(rPh)}" aria-label="Repeticiones hechas serie ${i + 1}">
      <button class="check ${done ? 'done' : ''}" data-act="toggle-set" data-ex="${id}" data-set="${esc(s.id)}" aria-label="Serie ${i + 1} hecha">${done ? '✓' : ''}</button>`;
  }).join('');
  return `<div class="sets log"><div class="hd">Serie</div><div class="hd">Kg</div><div class="hd">Reps</div><div class="hd">✓</div>${rows}</div>`;
}

function exerciseCard(e, idx, total) {
  const id = esc(e.id);
  // Objetivo para la cabecera: «4-6 reps» (si es solo números/rangos se añade «reps»)
  const tgRaw = e.reps.trim();
  const tg = tgRaw && /^[\d\s\-–/]+$/.test(tgRaw) ? tgRaw + ' reps' : tgRaw;
  if (S.edit) {
    return `<div class="card">
      <div class="ex-top">
        <div class="field" style="flex:1;margin:0"><label>Ejercicio</label>
          <input type="text" data-f="ex-name" data-ex="${id}" value="${esc(e.name)}"></div>
        <div class="mini-btns">
          <button class="mini" data-act="ex-up" data-ex="${id}" ${idx === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
          <button class="mini" data-act="ex-down" data-ex="${id}" ${idx === total - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button>
          <button class="mini del" data-act="del-ex" data-ex="${id}" aria-label="Eliminar ejercicio">🗑</button>
        </div>
      </div>
      <div class="grid3" style="margin-top:10px;grid-template-columns:1fr 1fr">
        <div class="field"><label>Reps objetivo</label><input type="text" data-f="ex-reps" data-ex="${id}" value="${esc(e.reps)}" placeholder="Ej. 4-6"></div>
        <div class="field"><label>Descanso (s)</label><input type="number" min="0" step="5" inputmode="numeric" data-f="ex-rest" data-ex="${id}" value="${esc(e.rest)}"></div>
      </div>
      <div class="field"><label>Series</label>
        <div class="stepper">
          <button class="mini" data-act="set-dec" data-ex="${id}" ${e.sets.length <= 1 ? 'disabled' : ''} aria-label="Quitar una serie">−</button>
          <b>${e.sets.length}</b>
          <button class="mini" data-act="add-set" data-ex="${id}" aria-label="Añadir una serie">+</button>
        </div></div>
      <div class="field" style="margin-bottom:0"><label>Nota</label><input type="text" data-f="ex-note" data-ex="${id}" value="${esc(e.note)}" placeholder="Opcional"></div>
    </div>`;
  }
  return `<div class="card">
    <div class="ex-top"><div style="flex:1">
      <div class="ex-name">${esc(e.name)}</div>
      ${e.note ? `<div class="ex-note">${esc(e.note)}</div>` : ''}
    </div></div>
    <div class="ex-sum">${e.sets.length} series${tg ? ' · ' + esc(tg) : ''}${e.rest ? ' · descanso ' + e.rest + ' s' : ''}</div>
    ${setGrid(e)}
    <div class="ex-log" data-sum="${id}">${esc(logSummary(e))}</div>
  </div>`;
}

function renderView() {
  const v = $('#view');
  if (page === 'progress') { v.innerHTML = renderProgress(); return; }
  const d = curDay();
  if (!d) {
    v.innerHTML = `<div class="empty"><b>Aún no tienes días</b>Pulsa «Editar» y añade tu primer día de entrenamiento.</div>
      ${S.edit ? '<button class="btn block" data-act="add-day">+ Añadir día</button>' : ''}`;
    return;
  }

  let html = '';
  if (S.edit) {
    html += `<div class="card">
      <div class="field"><label>Nombre del día</label><input type="text" data-f="day-name" value="${esc(d.name)}"></div>
      <div class="field"><label>Día de la semana (para marcar «hoy»)</label>
        <select data-f="day-wd">
          <option value="">Sin asignar</option>
          ${[1,2,3,4,5,6,0].map(n => `<option value="${n}" ${d.weekday === String(n) ? 'selected' : ''}>${WD[n]}</option>`).join('')}
        </select></div>
      <div class="row-actions">
        <button class="btn sec small" data-act="day-left" ${S.days[0].id === d.id ? 'disabled' : ''}>← Mover</button>
        <button class="btn sec small" data-act="day-right" ${S.days[S.days.length - 1].id === d.id ? 'disabled' : ''}>Mover →</button>
        <button class="btn sec small" data-act="dup-day">Duplicar</button>
        <button class="btn danger small" data-act="del-day">Eliminar día</button>
      </div>
    </div>`;
  } else {
    const total = d.exercises.reduce((n, e) => n + e.sets.length, 0);
    const done = d.exercises.reduce((n, e) => n + e.sets.filter(s => S.progress.done[s.id]).length, 0);
    const pct = total ? Math.round(done / total * 100) : 0;
    html += `<div class="day-head"><h2>${esc(d.name)}</h2><span class="day-meta">${done}/${total} series</span></div>
      <div class="progress" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <p class="hint">Anota el peso y las reps de cada serie. El peso que escribas se copia a las series siguientes; si cambia, modifícalo en esa serie.</p>`;
  }

  if (!d.exercises.length) {
    html += `<div class="empty"><b>Sin ejercicios</b>${S.edit ? 'Añade el primero con el botón de abajo.' : 'Pulsa «Editar» para añadir ejercicios.'}</div>`;
  } else {
    html += d.exercises.map((e, i) => exerciseCard(e, i, d.exercises.length)).join('');
  }

  if (S.edit) html += '<button class="btn block" data-act="add-ex">+ Añadir ejercicio</button>';
  else if (d.exercises.length) html += '<button class="btn sec block" data-act="reset-day">Reiniciar series de hoy</button>';

  v.innerHTML = html;
}

/* ---------- progreso semanal ---------- */
const MES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const ymd = dt => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
function weekStartOf(s) { const dt = parseYmd(s); dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7)); return dt; } // lunes
const weekIdx = dt => Math.round(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / 604800000);
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
const fmtN = n => (Math.round(n * 100) / 100).toString().replace('.', ',');
const shortDate = dt => dt.getDate() + ' ' + MES[dt.getMonth()];
function weekRange(start) {
  const end = new Date(start); end.setDate(end.getDate() + 6);
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()}–${end.getDate()} ${MES[end.getMonth()]}`
    : `${shortDate(start)}–${shortDate(end)}`;
}

// Ejercicios con datos, agrupados por nombre (así «Press banca» de dos días distintos suma en uno)
function exerciseGroups() {
  const m = new Map();
  S.history.forEach(h => {
    const k = h.name.trim().toLowerCase();
    if (!k) return;
    let g = m.get(k);
    if (!g) { g = { key: k, name: h.name, last: h.date, entries: [] }; m.set(k, g); }
    if (h.date >= g.last) { g.last = h.date; g.name = h.name; }
    g.entries.push(h);
  });
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

// Resumen por semana (lunes a domingo): peso máximo, reps con ese peso, mejor nº de reps y volumen
function weeklyStats(entries) {
  const weeks = new Map();
  entries.forEach(h => {
    const ws = weekStartOf(h.date), k = ymd(ws);
    let w = weeks.get(k);
    if (!w) { w = { start: ws, idx: weekIdx(ws), maxW: null, repsAtMax: 0, bestR: 0, vol: 0, days: new Set() }; weeks.set(k, w); }
    w.days.add(h.date);
    h.sets.forEach(s => {
      const wt = num(s.w), r = parseInt(s.r, 10) || 0;
      if (r > w.bestR) w.bestR = r;
      if (wt !== null) {
        if (w.maxW === null || wt > w.maxW) { w.maxW = wt; w.repsAtMax = r; }
        else if (wt === w.maxW && r > w.repsAtMax) w.repsAtMax = r;
        w.vol += wt * r;
      }
    });
  });
  return [...weeks.values()].sort((a, b) => a.idx - b.idx);
}

function chartSvg(pts, unit) {
  const W = 340, H = 190, L = 40, R = 14, T = 18, B = 30;
  const f = n => n.toFixed(1);
  const ys = pts.map(p => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const pad = (hi - lo) * 0.15 || Math.max(1, Math.abs(hi) * 0.1);
  lo = Math.max(0, lo - pad); hi = hi + pad;
  // eje Y con marcas «redondas» (1, 2, 2,5, 5, 10…); si todo son enteros (reps) el paso mínimo es 1
  const raw = (hi - lo) / 3, pw = Math.pow(10, Math.floor(Math.log10(raw))), fr = raw / pw;
  let step = (fr <= 1 ? 1 : fr <= 2 ? 2 : fr <= 2.5 ? 2.5 : fr <= 5 ? 5 : 10) * pw;
  if (ys.every(Number.isInteger)) step = Math.max(1, Math.round(step));
  lo = Math.max(0, Math.floor(lo / step) * step); hi = Math.ceil(hi / step) * step;
  if (hi === lo) hi = lo + step;
  const x0 = pts[0].idx, x1 = pts[pts.length - 1].idx;
  const X = i => x1 === x0 ? L + (W - L - R) / 2 : L + (i - x0) / (x1 - x0) * (W - L - R);
  const Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);

  let g = '';
  for (let v = lo; v <= hi + step / 1000; v += step) {
    const y = Y(v);
    g += `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${f(y)}" y2="${f(y)}"/>` +
         `<text class="ch-txt" x="${L - 6}" y="${f(y + 3)}" text-anchor="end">${fmtN(v)}</text>`;
  }
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${f(X(p.idx))} ${f(Y(p.y))}`).join(' ');
  const showVals = pts.length <= 8;
  const dots = pts.map((p, i) =>
    `<circle class="ch-dot" cx="${f(X(p.idx))}" cy="${f(Y(p.y))}" r="4.5"/>` +
    (showVals || i === pts.length - 1
      ? `<text class="ch-val" x="${f(X(p.idx))}" y="${f(Y(p.y) - 9)}" text-anchor="middle">${fmtN(p.y)}</text>` : '')
  ).join('');
  // etiquetas del eje X: siempre la más reciente y, hacia atrás, a intervalos para no solaparse
  const xStep = Math.max(1, Math.ceil(pts.length / 5));
  let xl = '';
  for (let i = pts.length - 1; i >= 0; i -= xStep) {
    xl += `<text class="ch-txt" x="${f(X(pts[i].idx))}" y="${H - 10}" text-anchor="middle">${esc(pts[i].label)}</text>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución semanal en ${unit}">${g}<path class="ch-line" d="${path}"/>${dots}${xl}</svg>`;
}

function renderProgress() {
  const groups = exerciseGroups();
  if (!groups.length) {
    return `<div class="empty"><b>Aún no hay datos</b>Anota el peso y las reps de tus series en «Entrenar» y aquí verás tu progreso semanal.</div>`;
  }
  let g = groups.find(x => x.key === progEx);
  if (!g) { g = [...groups].sort((a, b) => b.last.localeCompare(a.last))[0]; progEx = g.key; }   // por defecto, el entrenado más recientemente

  const weeks = weeklyStats(g.entries);
  const useW = weeks.some(w => w.maxW !== null);          // sin pesos (p. ej. dominadas): se grafican las reps
  const val = w => useW ? w.maxW : (w.bestR || null);
  const vw = weeks.filter(w => val(w) !== null);
  const unit = useW ? 'kg' : 'reps';

  const opts = groups.map(x => `<option value="${esc(x.key)}" ${x.key === g.key ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  let html = `<div class="card"><div class="field" style="margin:0"><label>Ejercicio</label><select data-f="prog-ex">${opts}</select></div></div>`;
  if (!vw.length) return html + `<div class="empty">Este ejercicio aún no tiene pesos ni repeticiones válidos.</div>`;

  const pts = vw.map(w => ({ idx: w.idx, y: val(w), label: shortDate(w.start) }));
  const first = pts[0].y, last = pts[pts.length - 1].y, best = Math.max(...pts.map(p => p.y)), diff = last - first;
  html += `<div class="stats">
    <div class="stat"><span>Última</span><b>${fmtN(last)} ${unit}</b></div>
    <div class="stat"><span>Mejor marca</span><b>${fmtN(best)} ${unit}</b></div>
    <div class="stat"><span>Cambio total</span><b>${diff > 0 ? '+' : ''}${fmtN(diff)} ${unit}</b></div>
  </div>`;
  html += `<div class="card"><div class="card-t">${useW ? 'Peso máximo por semana (kg)' : 'Repeticiones máximas por semana'}</div>${chartSvg(pts, unit)}</div>`;

  const delta = vw.map((w, i) => i ? val(w) - val(vw[i - 1]) : null);
  const dCell = d => d === null ? '<td>—</td>' : `<td class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${fmtN(d)}</td>`;
  const head = useW
    ? '<th>Semana</th><th>Máx. kg</th><th>Reps</th><th>Vol. kg</th><th>Δ</th>'
    : '<th>Semana</th><th>Reps máx.</th><th>Días</th><th>Δ</th>';
  const rows = vw.map((w, i) => useW
    ? `<tr><td>${weekRange(w.start)}</td><td>${fmtN(w.maxW)}</td><td>${w.repsAtMax || '—'}</td><td>${Math.round(w.vol)}</td>${dCell(delta[i])}</tr>`
    : `<tr><td>${weekRange(w.start)}</td><td>${w.bestR}</td><td>${w.days.size}</td>${dCell(delta[i])}</tr>`
  ).reverse().join('');
  html += `<div class="card"><div class="card-t">Detalle semanal</div><div class="tbl-wrap"><table class="tbl"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
  return html;
}

/* ---------- acciones ---------- */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const d = curDay();
  const e = d && d.exercises.find(x => x.id === el.dataset.ex);
  const ei = d && e ? d.exercises.indexOf(e) : -1;

  switch (act) {
    case 'page':
      page = el.dataset.page === 'progress' ? 'progress' : 'train';
      if (page === 'progress') S.edit = false;
      render(); window.scrollTo(0, 0); return;
    case 'tab':
      S.active = el.dataset.day; save(); render(); window.scrollTo(0, 0); return;
    case 'add-day': {
      const nd = { id: uid(), name: 'Nuevo día', weekday: '', exercises: [] };
      S.days.push(nd); S.active = nd.id; save(); render();
      const inp = document.querySelector('[data-f="day-name"]');
      if (inp) { inp.focus(); inp.select(); }
      return;
    }
    case 'del-day':
      if (!d || !confirm(`¿Eliminar «${d.name}» y todos sus ejercicios?`)) return;
      S.days = S.days.filter(x => x.id !== d.id); S.active = null; save(); render(); return;
    case 'dup-day': {
      const c = JSON.parse(JSON.stringify(d));
      c.id = uid(); c.name = d.name + ' (copia)'; c.weekday = '';
      c.exercises.forEach(x => { x.id = uid(); x.sets.forEach(s => { s.id = uid(); s.aw = ''; s.ar = ''; s.au = false; }); });
      S.days.splice(S.days.indexOf(d) + 1, 0, c); S.active = c.id; save(); render(); return;
    }
    case 'day-left':  move(S.days, S.days.indexOf(d), -1); save(); render(); return;
    case 'day-right': move(S.days, S.days.indexOf(d), 1);  save(); render(); return;

    case 'add-ex': {
      const ne = mkEx('Nuevo ejercicio', 3, 10, '', 90);
      d.exercises.push(ne); save(); render();
      const inp = document.querySelector(`[data-f="ex-name"][data-ex="${ne.id}"]`);
      if (inp) { inp.focus(); inp.select(); }
      return;
    }
    case 'del-ex':
      if (!e || !confirm(`¿Eliminar «${e.name}»?`)) return;
      d.exercises.splice(ei, 1); save(); render(); return;
    case 'ex-up':   move(d.exercises, ei, -1); save(); render(); return;
    case 'ex-down': move(d.exercises, ei, 1);  save(); render(); return;

    case 'add-set': {
      const last = e.sets[e.sets.length - 1];
      e.sets.push({ id: uid(), aw: '', ar: '', au: false, prev: last && last.prev ? { ...last.prev } : null });
      save(); render(); return;
    }
    case 'set-dec': {                      // quita la última serie
      if (e.sets.length <= 1) return;
      const gone = e.sets.pop();
      delete S.progress.done[gone.id]; recordHistory(S, e, todayStr()); save(); render(); return;
    }

    case 'toggle-set': {
      const sid = el.dataset.set;
      if (S.progress.done[sid]) delete S.progress.done[sid];
      else { S.progress.done[sid] = true; startTimer(e.rest, e.name); }
      save(); render(); return;
    }
    case 'reset-day':
      if (!confirm('¿Desmarcar todas las series de este día?')) return;
      d.exercises.forEach(x => x.sets.forEach(s => delete S.progress.done[s.id]));
      save(); render(); return;
  }
});

document.addEventListener('input', ev => {
  const t = ev.target, f = t.dataset.f;
  if (!f) return;
  if (f === 'prog-ex') { progEx = t.value; renderView(); return; }
  const d = curDay();
  if (!d) return;
  const e = d.exercises.find(x => x.id === t.dataset.ex);
  const s = e && e.sets.find(x => x.id === t.dataset.set);

  switch (f) {
    case 'day-name': d.name = t.value; renderTabs(); break;
    case 'day-wd':   d.weekday = t.value; renderTabs(); break;
    case 'ex-name':
      if (e) { e.name = t.value; S.history.forEach(h => { if (h.exId === e.id) h.name = t.value; }); }   // renombrar no corta el historial
      break;
    case 'ex-note':  if (e) e.note = t.value; break;
    case 'ex-rest':  if (e) e.rest = Math.max(0, parseInt(t.value, 10) || 0); break;
    case 'ex-reps':  if (e) e.reps = t.value; break;
    case 'set-aw': if (s) { s.aw = t.value; s.au = false; propagateWeight(e, s); refreshLog(e); } break;
    case 'set-ar': if (s) { s.ar = t.value; refreshLog(e); } break;
  }
  save();
});

/* ---------- barra superior y menú ---------- */
$('#btn-edit').addEventListener('click', () => { S.edit = !S.edit; render(); });
$('#btn-menu').addEventListener('click', () => $('#menu').classList.remove('hidden'));
$('#m-close').addEventListener('click', () => $('#menu').classList.add('hidden'));
$('#menu').addEventListener('click', ev => { if (ev.target.id === 'menu') $('#menu').classList.add('hidden'); });

$('#m-export').addEventListener('click', () => {
  const data = JSON.stringify({ ...S, edit: false }, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = 'mi-rutina-gym-' + todayStr() + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('#menu').classList.add('hidden');
  toast('Copia exportada');
});

$('#m-import').addEventListener('click', () => $('#file-in').click());
$('#file-in').addEventListener('change', ev => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const r = JSON.parse(rd.result);
      if (!r || !Array.isArray(r.days)) throw new Error('formato');
      if (!confirm('Esto reemplazará tu rutina actual. ¿Continuar?')) return;
      S = norm(r); S.active = null; save(); render();
      $('#menu').classList.add('hidden');
      toast('Rutina importada');
    } catch (err) { toast('Archivo no válido'); }
  };
  rd.readAsText(file);
});

$('#m-reset').addEventListener('click', () => {
  if (!confirm('Se perderá tu rutina actual y volverá la de ejemplo. ¿Continuar?')) return;
  S = sample(); save(); render();
  $('#menu').classList.add('hidden');
});

$('#m-notify').addEventListener('click', () => {
  if (typeof Notification === 'undefined') { toast('Este navegador no admite notificaciones'); return; }
  if (Notification.permission === 'granted') { toast('Los avisos del descanso ya están activados'); return; }
  if (Notification.permission === 'denied') { toast('Están bloqueados: actívalos en los ajustes del sitio'); return; }
  try {
    Promise.resolve(Notification.requestPermission()).then(p => toast(p === 'granted' ? 'Avisos activados' : 'No se activaron los avisos'));
  } catch (_) {}
});

document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkDate(); restoreTimer(); } });

/* ---------- arranque ---------- */
// Recoge lo ya anotado hoy (p. ej. de antes de existir el historial)
S.days.forEach(d => d.exercises.forEach(e => recordHistory(S, e, todayStr())));
render();
save();
restoreTimer();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
