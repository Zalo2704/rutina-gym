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
const mkSets = (n, reps, w = '') => Array.from({ length: n }, () => ({
  id: uid(), reps: String(reps), aw: '', ar: '',
  prev: w !== '' ? { w: String(w), r: '' } : null
}));
const mkEx = (name, n, reps, w = '', rest = 90, note = '') => ({ id: uid(), name, note, rest, sets: mkSets(n, reps, w) });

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
    progress: { date: todayStr(), done: {} }
  };
}

/* ---------- registro de pesos y repeticiones ---------- */
const has = v => String(v ?? '').trim() !== '';

// Peso efectivo de la serie i: el suyo, o el de la serie anterior más cercana que lo tenga
function effW(e, i) {
  for (let j = i; j >= 0; j--) if (has(e.sets[j].aw)) return e.sets[j].aw.trim();
  return '';
}

// Al empezar un día nuevo, lo anotado pasa a ser la referencia «última vez»
function rollover(s) {
  s.days.forEach(d => d.exercises.forEach(e => {
    const eff = e.sets.map((_, i) => effW(e, i));
    e.sets.forEach((x, i) => {
      if (has(x.ar) || has(x.aw)) x.prev = { w: eff[i], r: x.ar.trim() };
      x.aw = ''; x.ar = '';
    });
  }));
}

// «100 kg × 5 · 90 kg × 6, 4»: el peso solo se repite cuando cambia
function logSummary(e) {
  const out = [];
  let cur = null;
  e.sets.forEach((x, i) => {
    if (!has(x.ar) && !has(x.aw)) return;
    const w = effW(e, i), r = has(x.ar) ? x.ar.trim() : '?';
    if (cur && cur.w === w) cur.r.push(r); else { cur = { w, r: [r] }; out.push(cur); }
  });
  return out.map(g => (g.w ? g.w + ' kg × ' : '') + g.r.join(', ')).join(' · ');
}

// Actualiza resumen y placeholders sin volver a pintar (no se pierde el foco al escribir)
function refreshLog(e) {
  const sum = document.querySelector(`[data-sum="${e.id}"]`);
  if (sum) sum.textContent = logSummary(e);
  e.sets.forEach((s, i) => {
    const inp = document.querySelector(`[data-f="set-aw"][data-set="${s.id}"]`);
    if (inp) inp.placeholder = (i > 0 && effW(e, i - 1)) || (s.prev && s.prev.w) || '—';
  });
}

/* ---------- estado ---------- */
function norm(r) {
  const s = { v: 1, active: r.active || null, edit: false, days: [], progress: { date: todayStr(), done: {} } };
  (Array.isArray(r.days) ? r.days : []).forEach(d => {
    s.days.push({
      id: String(d.id || uid()),
      name: String(d.name ?? 'Día'),
      weekday: d.weekday === '' || d.weekday == null ? '' : String(d.weekday),
      exercises: (Array.isArray(d.exercises) ? d.exercises : []).map(e => ({
        id: String(e.id || uid()),
        name: String(e.name ?? 'Ejercicio'),
        note: String(e.note ?? ''),
        rest: Math.max(0, parseInt(e.rest, 10) || 0),
        sets: (Array.isArray(e.sets) ? e.sets : []).map(x => ({
          id: String(x.id || uid()),
          reps: String(x.reps ?? ''),
          aw: String(x.aw ?? ''),
          ar: String(x.ar ?? ''),
          prev: x.prev ? { w: String(x.prev.w ?? ''), r: String(x.prev.r ?? '') }
              : (x.weight ? { w: String(x.weight), r: '' } : null)   // migra datos de la versión anterior
        }))
      }))
    });
  });
  if (r.progress && r.progress.date === todayStr() && r.progress.done) s.progress = { date: todayStr(), done: r.progress.done };
  else if (r.progress && r.progress.date) rollover(s);   // es otro día: lo anotado pasa a «última vez»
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

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('No se pudo guardar en este dispositivo'); }
}

function checkDate() {
  if (S.progress.date !== todayStr()) { rollover(S); S.progress = { date: todayStr(), done: {} }; save(); render(); }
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
let tEnd = 0, tInt = null;
const timerEl = document.createElement('div');
timerEl.className = 'timer hidden';
timerEl.innerHTML = '<span>⏱ <b id="timer-t">0:00</b></span><button id="timer-x" aria-label="Parar">✕</button>';
document.body.appendChild(timerEl);
const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

function startTimer(sec) {
  if (!sec) return;
  tEnd = Date.now() + sec * 1000;
  timerEl.classList.remove('hidden');
  clearInterval(tInt);
  tInt = setInterval(tick, 250);
  tick();
}
function stopTimer() { clearInterval(tInt); timerEl.classList.add('hidden'); }
function tick() {
  const left = Math.ceil((tEnd - Date.now()) / 1000);
  if (left <= 0) {
    stopTimer();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    toast('¡Descanso terminado!');
    return;
  }
  $('#timer-t').textContent = fmt(left);
}
$('#timer-x').addEventListener('click', stopTimer);

/* ---------- render ---------- */
function render() {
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

function setGrid(e) {
  const id = esc(e.id);

  // Edición: solo se define el objetivo de cada serie
  if (S.edit) {
    const rows = e.sets.map((s, i) => `<div class="setn">${i + 1}</div>
      <input type="text" data-f="set-reps" data-ex="${id}" data-set="${esc(s.id)}" value="${esc(s.reps)}" placeholder="Ej. 4-6" aria-label="Repeticiones objetivo serie ${i + 1}">
      <button class="mini del" data-act="del-set" data-ex="${id}" data-set="${esc(s.id)}" aria-label="Quitar serie ${i + 1}">✕</button>`).join('');
    return `<div class="sets plan"><div class="hd">Serie</div><div class="hd">Reps objetivo</div><div class="hd"></div>${rows}</div>`;
  }

  // Entrenamiento: objetivo + lo que has hecho (peso y reps) en cada serie
  const rows = e.sets.map((s, i) => {
    const done = !!S.progress.done[s.id];
    const wPh = (i > 0 && effW(e, i - 1)) || (s.prev && s.prev.w) || '—';
    const rPh = (s.prev && s.prev.r) || '—';
    return `<div class="setn">${i + 1}</div>
      <div class="tgt">${esc(s.reps) || '—'}</div>
      <input type="text" inputmode="decimal" data-f="set-aw" data-ex="${id}" data-set="${esc(s.id)}" value="${esc(s.aw)}" placeholder="${esc(wPh)}" aria-label="Peso levantado serie ${i + 1}">
      <input type="text" inputmode="numeric" data-f="set-ar" data-ex="${id}" data-set="${esc(s.id)}" value="${esc(s.ar)}" placeholder="${esc(rPh)}" aria-label="Repeticiones hechas serie ${i + 1}">
      <button class="check ${done ? 'done' : ''}" data-act="toggle-set" data-ex="${id}" data-set="${esc(s.id)}" aria-label="Serie ${i + 1} hecha">${done ? '✓' : ''}</button>`;
  }).join('');
  return `<div class="sets log"><div class="hd">Serie</div><div class="hd">Objetivo</div><div class="hd">Kg</div><div class="hd">Reps</div><div class="hd">✓</div>${rows}</div>`;
}

function exerciseCard(e, idx, total) {
  const id = esc(e.id);
  // Objetivo resumido: «4-6 reps» (o «4-6 / 8 reps» si varía por serie)
  const tgRaw = [...new Set(e.sets.map(s => s.reps.trim()).filter(Boolean))].join(' / ');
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
      <div class="grid3" style="margin-top:10px;grid-template-columns:2fr 1fr">
        <div class="field"><label>Nota</label><input type="text" data-f="ex-note" data-ex="${id}" value="${esc(e.note)}" placeholder="Opcional"></div>
        <div class="field"><label>Descanso (s)</label><input type="number" min="0" step="5" inputmode="numeric" data-f="ex-rest" data-ex="${id}" value="${esc(e.rest)}"></div>
      </div>
      ${setGrid(e)}
      <div class="row-actions"><button class="btn sec small" data-act="add-set" data-ex="${id}">+ Serie</button></div>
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
      <p class="hint">Anota el peso y las reps que haces en cada serie. Si no cambias de peso, deja el Kg vacío: se usa el de la serie anterior.</p>`;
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

/* ---------- acciones ---------- */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const d = curDay();
  const e = d && d.exercises.find(x => x.id === el.dataset.ex);
  const ei = d && e ? d.exercises.indexOf(e) : -1;

  switch (act) {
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
      c.exercises.forEach(x => { x.id = uid(); x.sets.forEach(s => { s.id = uid(); s.aw = ''; s.ar = ''; }); });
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
      e.sets.push({ id: uid(), reps: last ? last.reps : '10', aw: '', ar: '', prev: last && last.prev ? { ...last.prev } : null });
      save(); render(); return;
    }
    case 'del-set':
      e.sets = e.sets.filter(s => s.id !== el.dataset.set);
      delete S.progress.done[el.dataset.set]; save(); render(); return;

    case 'toggle-set': {
      const sid = el.dataset.set;
      if (S.progress.done[sid]) delete S.progress.done[sid];
      else { S.progress.done[sid] = true; startTimer(e.rest); }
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
  const d = curDay();
  if (!d) return;
  const e = d.exercises.find(x => x.id === t.dataset.ex);
  const s = e && e.sets.find(x => x.id === t.dataset.set);

  switch (f) {
    case 'day-name': d.name = t.value; renderTabs(); break;
    case 'day-wd':   d.weekday = t.value; renderTabs(); break;
    case 'ex-name':  if (e) e.name = t.value; break;
    case 'ex-note':  if (e) e.note = t.value; break;
    case 'ex-rest':  if (e) e.rest = Math.max(0, parseInt(t.value, 10) || 0); break;
    case 'set-reps': if (s) s.reps = t.value; break;
    case 'set-aw': if (s) { s.aw = t.value; refreshLog(e); } break;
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

document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDate(); });

/* ---------- arranque ---------- */
render();
save();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
