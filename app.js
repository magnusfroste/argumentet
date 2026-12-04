'use strict';
// Argumentet: five stations and a quiz about argumentative text and rhetoric (Swedish, åk 7–9).
// core.js (stations, stars, sound, quiz, result) stays as the starter has it; the content is in content.js.

const STATIONS = [
  { id: 'tes', max: 8, start: () => startSorter('tes') },
  { id: 'build', max: 4, start: startBuild },
  { id: 'elp', max: 8, start: () => startSorter('elp') },
  { id: 'flaw', max: 6, start: () => startSorter('flaw') },
  { id: 'harsk', max: 6, start: () => startSorter('harsk') },
  { id: 'quiz', max: 8, start: startQuiz },
];
const G = game({ id: 'argumentet', stations: STATIONS });
const { feedback } = G;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- mastery, discussion, progress pips and the worked example before each station ----------
// a station is "klar" at 80 % right on the first try; the home tile says so
const need = (max) => Math.ceil(max * 0.8);
function markKlar() {
  const stars = G.store.get('stars', {});
  for (const st of STATIONS) { const el = $('star-' + st.id); if (el && (stars[st.id] || 0) >= need(st.max)) el.textContent = `${stars[st.id]}/${st.max} ⭐ · klar ✔`; }
}
// every result: the score, what you can now, whether the station is klar, and a question for the class
function finish(sid, got, max, el, text) {
  const k = got >= need(max) ? `<span class="klar"><span class="mk" aria-hidden="true">✔</span>Stationen är klar.</span>`
    : `<span class="klar">Stationen är klar vid ${need(max)} av ${max}. Kör en gång till – uppgifterna blandas.</span>`;
  G.finish(sid, got, max, el, `${text}${k}<span class="talk"><b>Diskutera i klassen:</b> ${esc(TALK[sid])}</span>`);
  markKlar();
}
markKlar();
// one pip per task: ✔ right on the first try, ↻ missed (it comes back), ✔ in outline when fixed
function pips(el, n) { el.innerHTML = Array.from({ length: n }, () => '<li></li>').join(''); }
function pip(el, i, state) {
  const li = el.children[i]; if (!li) return;
  if (state === 'cur' && li.className) return;
  li.className = state; li.textContent = { ok: '✔', miss: '↻', fixed: '✔' }[state] || '';
}
// the rule in one line and a worked example, once per visit, before the first task
const seenIntro = new Set();
function intro(sid, playEl, begin) {
  const box = $(sid + '-intro'); const I = INTRO[sid];
  if (!box || !I || seenIntro.has(sid)) { if (box) box.hidden = true; playEl.hidden = false; begin(); return; }
  box.hidden = false; playEl.hidden = true;
  box.innerHTML = `<div class="card introcard"><h3>Så tänker du</h3><p class="rule">${I.rule}</p>
    <div class="ex"><span class="exlabel">Exempel</span><p class="excard">${esc(I.card)}</p>
    <ol class="steps">${I.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
    <p class="exans"><span aria-hidden="true">→ </span><b>${esc(I.ans)}</b></p></div>
    <button class="primary" type="button" id="${sid}-ready">Nu provar jag</button></div>`;
  onPress($(sid + '-ready'), () => { seenIntro.add(sid); box.hidden = true; playEl.hidden = false; begin(); });
}

// ---------- drag a card onto a box (pointer events: finger, pen and mouse) ----------
function draggable(el, targetSel, onDrop) {
  el.addEventListener('pointerdown', (e) => {
    if (el.dataset.lock === '1' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const sx = e.clientX; const sy = e.clientY; let moved = false; let over = null;
    try { el.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    const move = (ev) => {
      const dx = ev.clientX - sx; const dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 8) return;
      moved = true; el.classList.add('dragging'); el.style.transform = `translate(${dx}px,${dy}px) rotate(${Math.max(-4, Math.min(4, dx / 40))}deg)`;
      el.style.pointerEvents = 'none';
      const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(targetSel);
      el.style.pointerEvents = '';
      const ok = t && !t.disabled ? t : null;
      if (ok !== over) { over?.classList.remove('over'); over = ok; over?.classList.add('over'); }
    };
    const up = (ev) => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      el.classList.remove('dragging'); el.style.transform = ''; over?.classList.remove('over');
      if (moved && over && ev.type === 'pointerup') onDrop(over);
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}

// a press that also counts right after a drag: some phones drop the click event that follows a quick
// tap after dragging, so the press is taken on pointerup; keyboard presses still come as click
let lastPress = -1e9;
// the click that follows a handled press must not land on whatever appeared under the finger
// (for example "Spela igen" in the result that replaced the Next button)
// – but a new tap (its own pointerdown after the press) always counts, so a quick next answer is not lost
let lastDown = -1e9;
document.addEventListener('pointerdown', () => { lastDown = performance.now(); }, true);
document.addEventListener('click', (e) => { if (performance.now() - lastPress < 300 && lastDown <= lastPress) { e.stopPropagation(); e.preventDefault(); } }, true);
function onPress(btn, fn) {
  let down = false;
  btn.onpointerdown = (e) => { down = e.isPrimary; };
  btn.onpointerleave = () => { down = false; };
  btn.onpointerup = (e) => { if (!down) return; down = false; e.preventDefault(); lastPress = performance.now(); if (!btn.disabled && !btn.hidden) fn(); };
  btn.onclick = () => { if (performance.now() - lastPress < 300) return; fn(); };
}

// ---------- the four sorting stations share one engine ----------
const SORTERS = {
  tes: { bins: TES_BINS, items: TES.map(([text, bin, why]) => ({ text, bin, why })), n: 8, layout: 'three',
    now: 'Det här kan du nu: skilja en tes – en ståndpunkt man kan argumentera för – från fakta och luddiga påståenden.' },
  elp: { bins: ELP_BINS, items: ELP.map(([text, bin, why]) => ({ text, bin, why })), n: 8, layout: 'tri',
    now: 'Det här kan du nu: känna igen hur en text övertygar – med trovärdighet (ethos), fakta (logos) eller känslor (pathos).' },
  flaw: { bins: FLAW_BINS, items: FLAWS.map(([text, bin, why]) => ({ text, bin, why })), n: 6, layout: 'six',
    now: 'Det här kan du nu: granska andras argument och sätta namn på vanliga fel – personangrepp, halmgubbe, generalisering med flera.' },
  harsk: { bins: HARSK_BINS, items: HARSK.map(([who, text, bin, why]) => ({ who, text, bin, why })), n: 6, layout: 'six',
    now: 'Det här kan du nu: känna igen härskartekniker i ett samtal – och se skillnaden mot att säga emot sakligt.' },
};

// build each sorting station's insides once
for (const [sid, cfg] of Object.entries(SORTERS)) {
  const sec = $(sid);
  const bins = cfg.bins.map((b) => `<button class="bin" type="button" data-bin="${b.id}" style="--m:${b.m}" aria-label="${esc(b.label)}: ${esc(b.sub)}">
      <span class="sym" aria-hidden="true">${b.sym}</span><span class="bl"><b>${esc(b.label)}</b><small>${esc(b.sub)}</small></span><span class="mk" aria-hidden="true"></span></button>`).join('');
  const tri = cfg.layout === 'tri' ? `<svg class="trisvg" viewBox="0 0 300 200" aria-hidden="true" preserveAspectRatio="none"><polygon points="150,22 30,178 270,178" /><g class="dots" id="${sid}-dots"></g></svg>` : '';
  sec.insertAdjacentHTML('beforeend', `
    <div class="intro" id="${sid}-intro" hidden></div>
    <div class="play" id="${sid}-play">
      <ol class="pips" id="${sid}-pips" aria-hidden="true"></ol>
      ${cfg.layout === 'six' && sid === 'harsk' ? `<div class="chatlog" id="${sid}-log" aria-hidden="true"></div>` : ''}
      <div class="dragzone"><div class="argcard${sid === 'harsk' ? ' bubble' : ''}" id="${sid}-card" role="group" aria-roledescription="kort att dra" aria-live="polite"></div></div>
      <div class="bins ${cfg.layout}" id="${sid}-bins">${tri}${bins}</div>
      <div class="acts"><button class="ghost" id="${sid}-hint" type="button">Ledtråd</button><button class="primary keep" id="${sid}-next" type="button" hidden>Nästa</button></div>
      <p class="feedback" id="${sid}-fb" aria-live="assertive"></p>
    </div>
    <div class="result" id="${sid}-result"></div>`);
}

function startSorter(sid) {
  const cfg = SORTERS[sid];
  const card = $(sid + '-card'); const binsEl = $(sid + '-bins'); const fb = $(sid + '-fb'); const next = $(sid + '-next');
  const play = $(sid + '-play'); const result = $(sid + '-result');
  result.innerHTML = ''; fb.textContent = ''; fb.className = 'feedback';
  const pipsEl = $(sid + '-pips'); pips(pipsEl, cfg.n); const hint = $(sid + '-hint');
  const log = $(sid + '-log'); if (log) log.innerHTML = '';
  const dots = $(sid + '-dots'); if (dots) dots.innerHTML = '';
  const queue = shuffle(cfg.items).slice(0, cfg.n).map((it) => ({ ...it }));
  let pos = 0; let got = 0; let streak = 0; let done = 0; let item = null; let locked = false;
  const binOf = (id) => cfg.bins.find((b) => b.id === id);

  const showCount = () => {
    $(sid + '-count').textContent = `${Math.min(done + 1, cfg.n)}/${cfg.n}${item?.repeat ? ' · ny chans' : ''}${streak >= 2 ? ` · 🔥 ${streak} i rad` : ''}`;
  };
  const show = () => {
    item = queue[pos]; locked = false; card.dataset.lock = '0';
    if (!item.repeat) item.pip = done; pip(pipsEl, item.pip, 'cur'); hint.hidden = false;
    card.innerHTML = (item.who ? `<span class="who">${esc(item.who)}</span>` : '') + esc(item.text);
    card.classList.remove('placed');
    card.setAttribute('aria-label', item.text);
    binsEl.querySelectorAll('.bin').forEach((b) => { b.classList.remove('right', 'wrong', 'over'); b.disabled = false; b.querySelector('.mk').textContent = ''; });
    fb.textContent = ''; fb.className = 'feedback'; next.hidden = true; showCount();
  };
  const answer = (binId) => {
    if (locked) return;
    const btn = binsEl.querySelector(`[data-bin="${binId}"]`);
    if (btn.disabled) return;
    const right = binOf(item.bin);
    if (binId === item.bin) {
      locked = true; card.dataset.lock = '1'; card.classList.add('placed');
      btn.classList.add('right'); btn.querySelector('.mk').textContent = '✔';
      if (!item.missed && !item.repeat) { got++; streak++; } else if (!item.repeat) streak = 0;
      if (item.missed && !item.repeat) queue.push({ ...item, missed: false, repeat: true });
      pip(pipsEl, item.pip, item.repeat ? 'fixed' : item.missed ? 'miss' : 'ok'); hint.hidden = true;
      done += item.repeat ? 0 : 1;
      feedback(fb, true, `<span class="mk">✔</span>Rätt – <b>${esc(right.label)}</b>. ${esc(item.why)}`);
      if (dots) addDot(dots, item.bin);
      next.hidden = false; next.textContent = pos < queue.length - 1 ? 'Nästa' : 'Se resultatet'; showCount();
    } else {
      const chosen = binOf(binId); item.missed = true; streak = 0; pip(pipsEl, item.pip, 'miss');
      btn.classList.add('wrong'); btn.disabled = true; btn.querySelector('.mk').textContent = '✘';
      G.sk('hint');
      feedback(fb, false, `<span class="mk">✘</span>Inte <b>${esc(chosen.label)}</b>. ${esc(chosen.def)} <br><b>Så här kan du tänka:</b> ${esc(hintFor(sid, item))} Prova igen!`);
      showCount();
    }
  };
  onPress(next, () => {
    if (log) { log.insertAdjacentHTML('beforeend', `<p class="old"><span class="who">${esc(item.who || '')}</span>${esc(item.text)} <em>– ${esc(binOf(item.bin).label)}</em></p>`); while (log.children.length > 2) log.firstElementChild.remove(); }
    pos++;
    if (pos < queue.length) { show(); return; }
    play.hidden = true; $(sid + '-count').textContent = '';
    finish(sid, got, cfg.n, result, `rätt på första försöket.<br><span class="now">${esc(cfg.now)}</span>`);
  });
  binsEl.querySelectorAll('.bin').forEach((b) => onPress(b, () => answer(b.dataset.bin)));
  card._drop = (t) => answer(t.dataset.bin);
  // a hint before answering: how to think, not the answer
  onPress(hint, () => { if (locked) return; G.sk('hint'); fb.className = 'feedback tip'; fb.innerHTML = `<b>Ledtråd:</b> ${esc(preHint(sid))}`; });
  intro(sid, play, show);
}
function preHint(sid) {
  if (sid === 'flaw') return 'Angrips en person? Förvrängs en åsikt? Bygger slutsatsen på ett enda fall, på att "alla" gör det eller på bara två val? Om inget av det stämmer håller argumentet.';
  return hintFor(sid, {});
}
// a hint after a wrong answer: what the right kind of sentence looks like, without giving the answer away
function hintFor(sid, item) {
  if (sid === 'tes') return 'Kan någon säga emot? Säger den vad som borde göras? Eller går den att kontrollera?';
  if (sid === 'elp') return 'Handlar meningen om vem som talar, om siffror och logik, eller om vad du ska känna?';
  if (sid === 'flaw') return item.bin === 'ok' ? 'Leta efter ett fel – och om du inte hittar något kanske argumentet håller.' : 'Vad är det egentligen som angrips eller som slutsatsen bygger på?';
  return 'Handlar inlägget om sakfrågan – eller om att trycka ner någon? Hur skulle det kännas att få det?';
}
function addDot(g, bin) {
  const c = { ethos: [150, 22], logos: [30, 178], pathos: [270, 178] }[bin];
  const k = g.querySelectorAll(`[data-b="${bin}"]`).length;
  // dots gather in rows near their corner, inside the triangle
  const cx = 150 + (c[0] - 150) * 0.5 + ((k % 4) - 1.5) * 17; const cy = 120 + (c[1] - 120) * 0.45 - Math.floor(k / 4) * 17;
  g.insertAdjacentHTML('beforeend', `<circle data-b="${bin}" class="dot ${bin}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" />`);
}
for (const sid of Object.keys(SORTERS)) { const card = $(sid + '-card'); draggable(card, '.bin', (t) => card._drop?.(t)); }

// ---------- Station 2: put a debate article's five parts in order ----------
function startBuild() {
  const texts = shuffle(TEXTS).slice(0, 4); let ti = 0; let got = 0;
  $('build-result').innerHTML = ''; const pipsEl = $('build-pips'); pips(pipsEl, texts.length);
  const slotsEl = $('build-slots'); const tray = $('build-tray'); const fb = $('build-fb'); const next = $('build-next');
  let placed = []; let tries = 0; let pieces = [];
  const roleOf = (k) => (k === 0 ? 'tes' : k <= 2 ? 'arg' : k === 3 ? 'mot' : 'slut');
  const draw = () => {
    slotsEl.innerHTML = ROLES.map((r, i) => {
      const k = placed[i];
      const state = k == null ? '' : pieces[k].state || '';
      return `<li><button class="slot ${k == null ? 'empty' : 'filled'} ${state}" type="button" data-slot="${i}" ${pieces[k]?.state === 'right' ? 'disabled' : ''}
        aria-label="${esc(r.label)}${k == null ? ': tom' : ': ' + esc(TEXTS_CUR().parts[k])}"><span class="sl"><span class="mk" aria-hidden="true">${state === 'right' ? '✔' : state === 'wrong' ? '✘' : i + 1}</span>${esc(r.label)}</span>${k == null ? '' : `<span class="pt">${esc(TEXTS_CUR().parts[k])}</span>`}</button></li>`;
    }).join('');
    tray.innerHTML = pieces.map((p, k) => (placed.includes(k) ? '' : `<button class="piece" type="button" data-k="${k}">${esc(TEXTS_CUR().parts[k])}</button>`)).join('');
    slotsEl.querySelectorAll('.slot.filled:not([disabled])').forEach((b) => onPress(b, () => { const i = +b.dataset.slot; if (placed[i] == null) return; pieces[placed[i]].state = ''; placed[i] = null; draw(); }));
    tray.querySelectorAll('.piece').forEach((b) => onPress(b, () => put(+b.dataset.k)));
  };
  const TEXTS_CUR = () => texts[ti];
  const put = (k) => {
    const i = placed.findIndex((x) => x == null); if (i < 0) return;
    placed[i] = k; pieces[k].state = ''; G.tone(420 + i * 60, 0.08, 0.08); draw();
    if (placed.every((x) => x != null)) check();
  };
  const check = () => {
    tries++; let wrongAt = -1;
    placed.forEach((k, i) => { const ok = roleOf(k) === ROLES[i].id; pieces[k].state = ok ? 'right' : 'wrong'; if (!ok && wrongAt < 0) wrongAt = i; });
    draw();
    if (wrongAt < 0) {
      if (tries === 1) got++; pip(pipsEl, ti, tries === 1 ? 'ok' : 'fixed');
      feedback(fb, true, `<span class="mk">✔</span>Rätt ordning! Tes → två argument → motargument som bemöts → avslutning. ${tries === 1 ? 'Första försöket!' : ''}`);
      next.hidden = false; next.textContent = ti < texts.length - 1 ? 'Nästa text' : 'Se resultatet';
    } else {
      G.sk('hint'); pip(pipsEl, ti, 'miss');
      const k = placed[wrongAt]; const isRole = roleOf(k);
      const what = { tes: 'en inledning med tes', arg: 'ett argument', mot: 'ett motargument som bemöts', slut: 'en avslutning' }[isRole];
      feedback(fb, false, `<span class="mk">✘</span>Ruta ${wrongAt + 1} ska vara <b>${esc(ROLES[wrongAt].label)}</b>. ${esc(ROLES[wrongAt].why)} Delen du lade där är ${what}. De rätta delarna ligger kvar – flytta de andra.`);
      setTimeout(() => { placed = placed.map((x) => (x != null && pieces[x].state === 'right' ? x : null)); pieces.forEach((p) => { if (p.state === 'wrong') p.state = ''; }); draw(); }, 1300);
    }
  };
  const show = () => {
    pieces = [0, 1, 2, 3, 4].map(() => ({ state: '' })); placed = [null, null, null, null, null]; tries = 0; pip(pipsEl, ti, 'cur');
    $('build-topic').textContent = TEXTS_CUR().topic; $('build-count').textContent = `${ti + 1}/${texts.length}`;
    fb.textContent = ''; fb.className = 'feedback'; next.hidden = true;
    // shuffle the order the pieces lie in the tray (not their roles)
    const order = shuffle([0, 1, 2, 3, 4]);
    draw(); order.forEach((k) => tray.append(tray.querySelector(`[data-k="${k}"]`)));
  };
  onPress(next, () => {
    ti++; if (ti < texts.length) { show(); return; }
    $('build-play').hidden = true; $('build-count').textContent = '';
    finish('build', got, texts.length, $('build-result'), 'texter i rätt ordning på första försöket.<br><span class="now">Det här kan du nu: hur en debattartikel är uppbyggd och vilka signalord som visar tes, argument, motargument och avslutning.</span>');
  });
  intro('build', $('build-play'), show);
}

// ---------- the final quiz: a wrong answer explains THAT choice and the question comes back; the last two combine ideas ----------
const norm = (t) => t.toLowerCase().replace(/[\s–-]/g, '');
const DEFS = {};
for (const b of [...ELP_BINS, ...FLAW_BINS, ...HARSK_BINS]) DEFS[norm(b.label)] = b.def;
DEFS[norm('Undanhållande av information')] = DEFS[norm('Undanhålla info')];
DEFS[norm('Inget fel')] = DEFS[norm('Håller')];
const defOf = (t) => DEFS[norm(t)] || DEFS[norm(t.split(' – ')[0])] || '';
function startQuiz() {
  const n = 8;
  const qs = [...shuffle(BANK).slice(0, n - 2), ...shuffle(COMBO).slice(0, 2)].map((q) => ({ q, combo: COMBO.includes(q) }));
  let i = 0; let got = 0; let done = 0; const box = $('q-choices'); const fb = $('q-fb'); const next = $('q-next');
  const pipsEl = $('q-pips'); pips(pipsEl, n); pipsEl.hidden = false;
  const show = () => {
    const it = qs[i]; const [q, ...rest] = it.q; const answers = rest.slice(0, -1); const why = rest[rest.length - 1];
    if (!it.repeat) it.pip = done; pip(pipsEl, it.pip, 'cur');
    $('q-count').textContent = `${Math.min(done + 1, n)}/${n}${it.repeat ? ' · ny chans' : ''}`;
    $('q-text').innerHTML = (it.combo ? '<span class="tag">Kombinera</span> ' : '') + esc(q);
    fb.textContent = ''; fb.className = 'feedback'; next.hidden = true;
    G.choices(box, answers, (first) => {
      if (it.repeat) pip(pipsEl, it.pip, 'fixed'); else if (first) { got++; pip(pipsEl, it.pip, 'ok'); }
      if (!first && !it.repeat) qs.push({ ...it, repeat: true });
      if (!it.repeat) done++;
      feedback(fb, true, `<span class="mk">✔</span>Rätt! ${esc(why)}`);
      next.hidden = false; next.textContent = i < qs.length - 1 ? 'Nästa fråga' : 'Se resultatet';
    }, () => {
      const b = [...box.querySelectorAll('.wrong')].find((x) => !x.dataset.seen); if (b) b.dataset.seen = '1';
      const chosen = b ? b.textContent : ''; const d = defOf(chosen);
      pip(pipsEl, it.pip, 'miss');
      feedback(fb, false, `<span class="mk">✘</span>Inte "${esc(chosen)}".${d ? ' ' + esc(d) : ''}<br><b>Så här är det:</b> ${esc(why)} Välj rätt svar${it.repeat ? '' : ' – frågan kommer tillbaka senare'}.`);
    });
  };
  onPress(next, () => {
    if (++i < qs.length) { show(); return; }
    $('q-count').textContent = ''; $('q-text').textContent = ''; box.innerHTML = ''; next.hidden = true; fb.textContent = ''; pipsEl.hidden = true;
    finish('quiz', got, n, box, (got === n ? 'rätt på första försöket – full pott!' : 'rätt på första försöket.') +
      '<br><span class="now">Det här kan du nu: använda tes, argument, ethos, logos, pathos, argumentationsfel och härskartekniker på nya exempel – också när flera finns i samma mening.</span>');
  });
  show();
}

// ---------- the worked example and the word lists ----------
(() => {
  const ex = TEXTS[0];
  $('guide-example').innerHTML = ROLES.map((r, i) => `<li><span class="role role-${r.id}">${esc(r.label)}</span> ${esc(ex.parts[i])}<br><small>${esc(r.why)}</small></li>`).join('');
  $('guide-elp').innerHTML = ELP_BINS.map((b) => `<li><b>${b.label}</b> – ${esc(b.def)}</li>`).join('');
  $('guide-flaw').innerHTML = FLAW_BINS.filter((b) => b.id !== 'ok').map((b) => `<li><b>${b.label}</b> – ${esc(b.def.replace(/^[^:]+: /, ''))}</li>`).join('');
  $('guide-harsk').innerHTML = HARSK_BINS.filter((b) => b.id !== 'sak').map((b) => `<li><b>${b.label}</b> – ${esc(b.def.replace(/^[^:]+: /, ''))}</li>`).join('');
})();
