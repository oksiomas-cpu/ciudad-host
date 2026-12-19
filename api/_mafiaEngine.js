// ============================================================
// Движок игры «Мафия» (клуб Ciudad) — чистая логика без базы.
// ТЗ: Notion «Игра «Мафия» · ТЗ для автоматизации» (решения Оксаны 28.11.2026).
// Используется сервером api/mafia.js и автопроверкой scripts/test-mafia.mjs.
// Файл с подчёркиванием — Vercel не делает из него отдельный адрес.
// ЕДИНЫЙ ФАЙЛ: копия живёт в symulador_jugadores и ciudad-host — правишь, правь обе.
//
// Этапы: lobby → circle(1, визитка) → roles (Ранжир) → circle(2) → action
//        → [revote] → result → circle(3+) → action → … → end
// Счётчики: B — выстрелы, P — подозрения города (решение Оксаны 04.12.2026).
// Выстрел мафии = выстрел детектива = 1 выстрел. Три подозрения города на одном = 1 выстрел (P сбрасывается).
// Доктор снимает любую метку (выстрел мафии, выстрел детектива, подозрение города).
// Три выстрела — выбыл (мирный) / поймана (мафия). Кто стрелял, на столе не видно.
// Мафия побеждает: выбито 1 (3 игрока) / 2 (4) / 2 (5) / 3 (6) / 4 (7). Предела кругов нет.
// Составы 4 и 6 (Оксана 02.12.2026): мафия, доктор, детектив и мирные; 7 позже — с двумя мафиями.
// Доктор по кругу (Оксана 01.12.2026): каждого по разу; себя — в любой момент, кроме первого действия;
// вне очереди (кто попросил вслух) — один раз за круг защит; никого два действия подряд.
// Две мафии на 7 (Оксана 02.12.2026): знают друг друга; один выстрел на двоих за действие, обязательный.
// Стреляют по очереди (первая — случайно при раздаче): обе предлагают цель, решает та, чья очередь.
// Пойманная мафия (P ≥ 3) выбывает открыто — все видят, что это мафия; говорит, но не стреляет и не голосует.
// Город побеждает, когда пойманы все мафии. Мафия — когда выбито MAFIA_NEEDS мирных (без пойманных мафий).
// ============================================================

export const SIZES = [3, 4, 5, 6, 7];
export const MAFIA_NEEDS = { 3: 1, 4: 2, 5: 2, 6: 3, 7: 4 };
export const MAFIA_COUNT = { 3: 1, 4: 1, 5: 1, 6: 1, 7: 2 };
export const ROLE_NAMES = { mafia: "Мафия", doctor: "Доктор", detective: "Детектив", civil: "Мирный" };

function shuffle(arr, rng) {
  const x = [...arr];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

export function newGame(code, hostKey) {
  return {
    code, hostKey, created: Date.now(),
    stage: "lobby",
    players: [],          // [{id, name}] — фиксируется при старте круга 1
    size: 0,
    roles: {},            // pid → mafia | doctor | detective | civil
    B: {}, P: {},
    ghosts: [],           // pid в порядке выбывания
    circle: 0, order: [], speakerIdx: 0,
    actionNo: 0, lastProtect: null,
    revote: null,         // {candidates:[pid], votes:{pid:target}} — первые голоса
    result: null,         // публичный итог последнего действия
    history: [],          // полная история (раскрывается в конце)
    end: null,            // {winner:"mafia"|"city", reason}
  };
}

const err = (m) => ({ ok: false, error: m });
const isGhost = (g, pid) => g.ghosts.includes(pid);
export const alive = (g) => g.players.filter((p) => !isGhost(g, p.id)).map((p) => p.id);
const nameOf = (g, pid) => { const p = g.players.find((x) => x.id === pid); return p ? p.name : "?"; };
const roleHolder = (g, role) => Object.keys(g.roles).find((pid) => g.roles[pid] === role) || null;
export const mafiaIds = (g) => (g.mafiaOrder && g.mafiaOrder.length ? g.mafiaOrder : Object.keys(g.roles).filter((pid) => g.roles[pid] === "mafia"));
export const liveMafia = (g) => mafiaIds(g).filter((pid) => !isGhost(g, pid));
// Кто из мафий решает выстрел в этом действии (по очереди среди непойманных)
export function mafiaShooter(g) {
  const live = liveMafia(g);
  if (!live.length) return null;
  if (live.length === 1) return live[0];
  const n = Math.max(0, (g.actionNo || 1) - 1 + (g.mafiaShift || 0));
  return live[n % live.length];
}
// Сколько мирных (не мафий) выбыло — для победы мафии
export const outCivil = (g) => g.ghosts.filter((pid) => g.roles[pid] !== "mafia").length;

// ---------- ведущий: переходы этапов ----------

export function startGame(g, players, rng = Math.random) {
  if (g.stage !== "lobby") return err("Партия уже идёт");
  if (!SIZES.includes(players.length)) return err(`Нужно от 3 до 7 игроков, сейчас ${players.length}`);
  g.players = players.map((p) => ({ id: p.id, name: p.name }));
  g.size = players.length;
  return startCircle(g, rng, true);
}

function startCircle(g, rng, first) {
  g.circle = first ? 1 : g.circle + 1;
  g.order = shuffle(g.players.map((p) => p.id), rng); // все, фантомы тоже говорят
  g.speakerIdx = 0;
  g.stage = "circle";
  return { ok: true };
}

export function nextSpeaker(g) {
  if (g.stage !== "circle") return err("Сейчас не круг выступлений");
  if (g.speakerIdx < g.order.length) g.speakerIdx += 1;
  return { ok: true };
}

export function circleDone(g) { return g.stage === "circle" && g.speakerIdx >= g.order.length; }

// Ранжир: тайная раздача ролей после круга 1
export function deal(g, rng = Math.random) {
  if (g.stage !== "circle" || g.circle !== 1) return err("Ранжир — после круга 1");
  const ids = shuffle(g.players.map((p) => p.id), rng);
  g.roles = {};
  const mc = MAFIA_COUNT[g.size] || 1;
  ids.forEach((pid, i) => { g.roles[pid] = i < mc ? "mafia" : i === mc ? "doctor" : i === mc + 1 ? "detective" : "civil"; });
  g.mafiaOrder = ids.slice(0, mc); // порядок очереди выстрела: первая — случайная
  g.mafiaShift = 0;
  g.players.forEach((p) => { g.B[p.id] = 0; g.P[p.id] = 0; });
  g.stage = "roles";
  return { ok: true };
}

export function nextCircle(g, rng = Math.random) {
  if (g.stage !== "roles" && g.stage !== "result") return err("Новый круг — после Ранжира или итога");
  return startCircle(g, rng, false);
}

export function startAction(g) {
  if (g.stage !== "circle" || g.circle < 2) return err("Действие — после круга 2 и дальше");
  g.actionNo += 1;
  g.revote = null;
  g.stage = "action";
  return { ok: true };
}

// ---------- игроки: что можно нажать ----------

export function voteOpen(g) { return g.actionNo >= 2; } // в первом действии голосования нет

export function secretTargets(g, pid) {
  const role = g.roles[pid];
  const live = alive(g);
  if (role === "mafia") return live.filter((x) => x !== pid && g.roles[x] !== "mafia"); // по напарнице не стреляют
  if (role === "detective") return live.filter((x) => x !== pid);
  if (role === "doctor") {
    const base = g.actionNo >= 2 ? live : live.filter((x) => x !== pid);
    // с 3-го действия доктор свободен: любой живой, включая себя, и повтор подряд можно (Оксана 19.12)
    if (g.actionNo >= 3) return base;
    const cyc = (g.docCycle || []).filter((x) => live.includes(x));
    // по просьбе (не себе): вне очереди и даже два действия подряд, раз за круг; без просьбы — по кругу и не подряд (Оксана 05.12)
    const req = (g.protectReq || []).filter((x) => base.includes(x) && x !== pid);
    const byReq = (x) => req.includes(x) && (!cyc.includes(x) || !g.docJoker);
    const t = base.filter((x) => (!cyc.includes(x) && x !== g.lastProtect) || byReq(x));
    if (t.length) return t;
    const nb = base.filter((x) => x !== g.lastProtect); // круг замкнуть нельзя — хотя бы не тот же подряд
    return nb.length ? nb : base;
  }
  // мирный: отмечает, кого считает мафией. На счётчики не влияет — догадки открываются в конце.
  return live.filter((x) => x !== pid);
}

export function voteTargets(g, pid) { return alive(g).filter((x) => x !== pid); }

// payload: {vote?, target}
export function checkAct(g, pid, payload) {
  if (g.stage !== "action") return err("Сейчас не этап действия");
  if (!g.roles[pid]) return err("Ты не в этой партии");
  if (isGhost(g, pid)) return err("Фантом нажимает только «Я фантом»");
  const vote = payload.vote || null, target = payload.target || null;
  if (voteOpen(g)) {
    if (!vote) return err("Сначала голос");
    if (!voteTargets(g, pid).includes(vote)) return err("За этого игрока голосовать нельзя");
  }
  if (!target || !secretTargets(g, pid).includes(target)) return err("Эту карточку выбрать нельзя");
  return { ok: true, value: { vote: voteOpen(g) ? vote : null, target } };
}

export function checkRevote(g, pid, target) {
  if (g.stage !== "revote") return err("Сейчас нет переголосования");
  if (!g.roles[pid] || isGhost(g, pid)) return err("Фантом не голосует");
  if (target === pid) return err("За себя голосовать нельзя");
  if (!g.revote.candidates.includes(target)) return err("Голосуем только между лидерами");
  return { ok: true, value: target };
}

// Кто ещё должен нажать (для «нажали N из M» у ведущего)
export function pending(g, inputs) {
  if (g.stage === "action") {
    const pref = `act:${g.actionNo}:`;
    return alive(g).filter((pid) => !inputs[pref + pid]);
  }
  if (g.stage === "revote") {
    const pref = `rv:${g.actionNo}:`;
    return alive(g).filter((pid) => !inputs[pref + pid] && !onlySelf(g, pid));
  }
  return [];
}
// лидер, у которого единственный другой кандидат — он сам: такого не бывает (кандидатов ≥ 2),
// но голосующий-кандидат выбирает из остальных; если выбирать не из кого — не ждём
function onlySelf(g, pid) { return g.revote.candidates.filter((c) => c !== pid).length === 0; }

// ---------- подсчёт ----------

function tally(votes, among) {
  const cnt = {};
  Object.values(votes).forEach((t) => { if (t && (!among || among.includes(t))) cnt[t] = (cnt[t] || 0) + 1; });
  const max = Math.max(0, ...Object.values(cnt));
  const leaders = Object.keys(cnt).filter((k) => cnt[k] === max);
  return { cnt, max, leaders };
}

// Ведущий закрывает этап действия. force — закрыть, не дожидаясь всех.
export function closeAction(g, inputs, force = false) {
  if (g.stage !== "action") return err("Сейчас не этап действия");
  if (!force && pending(g, inputs).length) return err("Нажали ещё не все");
  // выстрел обязателен (Оксана 02.12): без решения мафии действие не закрывается
  if (liveMafia(g).length && !liveMafia(g).some((pid) => inputs[`act:${g.actionNo}:${pid}`])) return err("Ждём мафию: без выстрела действие не закрыть");
  const acts = {};
  alive(g).forEach((pid) => { const a = inputs[`act:${g.actionNo}:${pid}`]; if (a) acts[pid] = a; });
  const votes = {};
  if (voteOpen(g)) Object.keys(acts).forEach((pid) => { if (acts[pid].vote) votes[pid] = acts[pid].vote; });
  const t = tally(votes);
  g._acts = acts; g._votes = votes; // хранятся до итога (на время переголосования)
  if (voteOpen(g) && t.max >= 2 && t.leaders.length > 1) {
    g.revote = { candidates: t.leaders, first: t.cnt };
    g.stage = "revote";
    return { ok: true, revote: true };
  }
  return resolve(g, t.max >= 2 && t.leaders.length === 1 ? t.leaders[0] : null, null);
}

export function closeRevote(g, inputs, force = false) {
  if (g.stage !== "revote") return err("Сейчас нет переголосования");
  if (!force && pending(g, inputs).length) return err("Переголосовали ещё не все");
  const rv = {};
  alive(g).forEach((pid) => { const v = inputs[`rv:${g.actionNo}:${pid}`]; if (v) rv[pid] = v; });
  const t = tally(rv, g.revote.candidates);
  return resolve(g, t.max >= 2 && t.leaders.length === 1 ? t.leaders[0] : null, rv);
}

// Строгий порядок раздела 5 ТЗ
function resolve(g, cityChoice, revoteVotes) {
  const acts = g._acts || {}, votes = g._votes || {};
  delete g._acts; delete g._votes;
  const live = alive(g);
  const doctor = roleHolder(g, "doctor"), detective = roleHolder(g, "detective");
  const protect = doctor && live.includes(doctor) && acts[doctor] ? acts[doctor].target : null;
  // выстрел: решает та мафия, чья очередь; если она не нажала — идёт предложение напарницы
  const shooter = mafiaShooter(g);
  const mafLive = liveMafia(g);
  const shotBy = shooter && acts[shooter] ? shooter : mafLive.find((pid) => acts[pid]) || null;
  const shot = shotBy ? acts[shotBy].target : null;
  const proposals = {};
  if (mafLive.length > 1) mafLive.forEach((pid) => { if (acts[pid]) proposals[pid] = acts[pid].target; });
  const susp = detective && live.includes(detective) && acts[detective] ? acts[detective].target : null;
  const dB = {}, dP = {};
  // Оксана 05.12: все выстрелы засчитываются; плюс доктора снимает ровно ОДИН выстрел
  // (мафии, детектива или города), этого действия или прошлого. Подозрения C он не трогает.
  // 1. выстрел мафии
  if (shot) dB[shot] = (dB[shot] || 0) + 1;
  // 2. выстрел детектива (Оксана 04.12: равен выстрелу мафии)
  if (susp) dB[susp] = (dB[susp] || 0) + 1;
  // 3. подозрение города; три подозрения на одном = один выстрел
  if (cityChoice) dP[cityChoice] = (dP[cityChoice] || 0) + 1;
  Object.keys(dB).forEach((pid) => { g.B[pid] += dB[pid]; });
  Object.keys(dP).forEach((pid) => { g.P[pid] += dP[pid]; });
  let cityShot = null;
  if (cityChoice && g.P[cityChoice] >= 3) { g.P[cityChoice] -= 3; g.B[cityChoice] += 1; dB[cityChoice] = (dB[cityChoice] || 0) + 1; cityShot = cityChoice; }
  // 4. доктор: снимает один выстрел — сначала этого действия (мафия → детектив → город), иначе один из прошлых
  let heal = null;
  if (protect && (g.B[protect] || 0) > 0) {
    heal = shot === protect ? "shot" : susp === protect ? "susp" : cityShot === protect ? "city" : "past";
    g.B[protect] -= 1;
    if (heal !== "past") { dB[protect] -= 1; if (!dB[protect]) delete dB[protect]; }
  }
  if (protect) g.lastProtect = protect; else g.lastProtect = null;
  // круг защит доктора: повтор в круге = «вне очереди»; все защищены — круг заново
  if (protect) {
    g.docCycle = g.docCycle || [];
    if (g.docCycle.includes(protect)) g.docJoker = true; else g.docCycle.push(protect);
    const liveNow = live.filter((x) => !g.ghosts.includes(x));
    if (liveNow.every((x) => g.docCycle.includes(x))) { g.docCycle = []; g.docJoker = false; }
  }
  // 5. выбывание
  const eliminated = live.filter((pid) => g.roles[pid] !== "mafia" && g.B[pid] >= 3);
  eliminated.forEach((pid) => g.ghosts.push(pid));
  // пойманные мафии: три выстрела (Оксана 04.12)
  const caughtNow = mafLive.filter((pid) => g.B[pid] >= 3);
  const two = mafiaIds(g).length > 1;
  // 6–8. победа
  const out = outCivil(g);
  const mafiaWins = out >= MAFIA_NEEDS[g.size];
  const allCaught = caughtNow.length === mafLive.length && mafLive.length > 0;
  // при двух мафиях пойманная выбывает открыто, игра идёт дальше
  if (two && !allCaught) caughtNow.forEach((pid) => g.ghosts.push(pid));
  let end = null;
  const caughtReason = two ? "Пойманы обе мафии" : "Мафия поймана: три выстрела";
  if (g.size === 3) {
    if (mafiaWins) end = { winner: "mafia", reason: `Мафия выбила ${out} из 3` };
    else if (allCaught) end = { winner: "city", reason: caughtReason };
  } else {
    if (allCaught) end = { winner: "city", reason: caughtReason };
    else if (mafiaWins) end = { winner: "mafia", reason: `Мафия выбила ${out} из ${g.size}` };
  }
  const guesses = {};
  live.forEach((pid) => { if (g.roles[pid] === "civil" && acts[pid]) guesses[pid] = acts[pid].target; });
  g.history.push({
    n: g.actionNo, circle: g.circle,
    protect, shot, shooter: shotBy, proposals, susp, votes, guesses, revote: g.revote ? { candidates: g.revote.candidates, votes: revoteVotes || {} } : null,
    cityChoice, cityShot, heal, dB, dP, eliminated, caught: two ? caughtNow : [],
    after: { B: { ...g.B }, P: { ...g.P } },
  });
  // число голосов против каждого — видят все (решение Оксаны 29.11); кто за кого — тайна
  const count = (vs) => { const c = {}; Object.values(vs || {}).forEach((t) => { if (t) c[t] = (c[t] || 0) + 1; }); return c; };
  g.result = {
    n: g.actionNo,
    voteHeld: voteOpen(g),
    voteCount: voteOpen(g) ? count(votes) : null,
    revoteCount: revoteVotes ? count(revoteVotes) : null,
    tie: g.revote ? g.revote.candidates : null,
    cityChoice,
    eliminated: eliminated.map((pid) => ({ id: pid, name: nameOf(g, pid), role: g.roles[pid] })),
    // пойманная мафия (при двух мафиях): объявляется всем
    caught: two ? caughtNow.map((pid) => ({ id: pid, name: nameOf(g, pid) })) : [],
  };
  g.revote = null;
  g.stage = end ? "end" : "result";
  g.end = end;
  return { ok: true };
}

// ---------- кто что видит (раздел 6 ТЗ) ----------

function publicPlayers(g) {
  // openMafia: пойманная мафия при двух мафиях — все знают, что это мафия
  return g.players.map((p) => ({ id: p.id, name: p.name, ghost: isGhost(g, p.id), openMafia: isGhost(g, p.id) && g.roles[p.id] === "mafia" }));
}

// Просьбы о защите в текущем круге: ключи req:<круг>:<игрок> (Оксана 05.12)
export function reqFor(g, inputs) {
  const pref = `req:${g.circle}:`;
  return Object.keys(inputs).filter((k) => k.startsWith(pref)).map((k) => k.slice(pref.length)).filter((x) => g.roles[x] && !isGhost(g, x));
}

function askFor(g, inputs) {
  const out = {};
  const pref = `ask:${g.circle}:`;
  Object.keys(inputs).forEach((k) => { if (k.startsWith(pref)) out[k.slice(pref.length)] = inputs[k]; });
  return out; // asker → {to, qid}
}

// Общая история разговора (решение Оксаны 30.11): фразы, нажатые на пультах
// (выступление, вопрос, ответ). Сказанное своими словами сюда не попадает —
// нажимать не обязательно. Видят все игроки и ведущий.
export function talkFor(g, inputs) {
  const out = [];
  Object.keys(inputs).forEach((k) => {
    const p = k.split(":"), v = inputs[k];
    if (!v || typeof v !== "object") return;
    if (p[0] === "say") out.push({ kind: v.kind, circle: Number(p[1]), who: p[2], to: v.to || null, es: v.es, ru: v.ru || "", t: v.t || 0 });
    if (p[0] === "ask" && v.text) out.push({ kind: "ask", circle: Number(p[1]), who: p[2], to: v.to, es: v.text, ru: v.ru || "", t: v.t || 0 });
  });
  return out.sort((a, b) => (a.circle - b.circle) || (a.t - b.t));
}

// Проверка нажатой фразы: выступление — только в свою очередь; ответ — только тому,
// кого в этом круге спросили, и только спросившему.
export function checkSay(g, pid, inputs, body) {
  if (g.stage !== "circle") return { ok: false, error: "Сейчас не круг" };
  const es = String(body.es || "").slice(0, 240).trim();
  if (!es) return { ok: false, error: "Пустая фраза" };
  const ru = String(body.ru || "").slice(0, 240);
  const mine = Object.keys(inputs).filter((k) => k.startsWith(`say:${g.circle}:${pid}:`)).length;
  if (mine >= 8) return { ok: false, error: "Хватит фраз на этот круг" };
  if (body.kind === "answer") {
    const asks = askFor(g, inputs);
    const from = String(body.to || "");
    if (!asks[from] || asks[from].to !== pid) return { ok: false, error: "Тебя сейчас не спрашивали" };
    return { ok: true, value: { kind: "answer", to: from, es, ru, t: Date.now() } };
  }
  if (g.order[g.speakerIdx] !== pid) return { ok: false, error: "Сейчас не твоя очередь" };
  return { ok: true, value: { kind: "speech", es, ru, t: Date.now() } };
}

export function playerView(g, pid, inputs) {
  const me = g.players.find((p) => p.id === pid);
  const base = {
    code: g.code, stage: g.stage, circle: g.circle, actionNo: g.actionNo, size: g.size,
    players: publicPlayers(g), order: g.order, speakerIdx: g.speakerIdx,
    voteOpen: voteOpen(g),
  };
  if (g.stage === "end") {
    return { ...base, me: me && { id: pid, name: me.name, role: g.roles[pid], ghost: isGhost(g, pid) },
      end: g.end, roles: g.roles, B: g.B, P: g.P, history: g.history.map((h) => histPublic(g, h)), result: g.result, talk: talkFor(g, inputs) };
  }
  const view = { ...base, result: g.result, talk: talkFor(g, inputs) };
  // Открытые карты в живой игре (решения Оксаны 02.12 и 04.12): у всех на картах видны общие метки
  // (выстрел мафии и подозрение детектива выглядят одинаково), защита доктора, защищённая метка (зачёркнутая + плюс),
  // метки города C, голоса последнего голосования квадратиками, выбывшие.
  // Тайной остаются: от кого метка, кто за кого голосовал, догадки мирных, роли.
  if (Object.keys(g.roles || {}).length) view.table = publicTable(g);
  if (me) {
    const last = g.history[g.history.length - 1];
    view.me = {
      id: pid, name: me.name,
      role: g.roles[pid] || null,
      ghost: isGhost(g, pid),
      B: g.B[pid] || 0, P: g.P[pid] || 0,
      // только факт, без источника; защита не показывается
      shotLast: !!(last && last.dB[pid] && g.stage === "result"),
      suspectedLast: !!(last && last.dP[pid] && g.stage === "result"),
      // личный знак «В тебя стреляли — доктор спас» (решение Оксаны 28.11): счёт не меняется,
      // кто спас и спасал ли от подозрения — не показывается
      savedLast: !!(last && last.protect === pid && (last.heal ? last.heal !== "past" : (last.shot === pid || last.susp === pid)) && g.stage === "result"),
      // «Тебя подозревали — доктор спас» (решение Оксаны 30.11: показывать — игрок видит всё, что случилось с ним)
      healedPastLast: !!(last && last.protect === pid && last.heal === "past" && g.stage === "result"),
      suspSavedLast: !!(last && last.protect === pid && last.heal === undefined && last.cityChoice === pid && g.stage === "result"),
    };
    if (g.stage === "action" && g.roles[pid] && !isGhost(g, pid)) {
      view.voteTargets = voteOpen(g) ? voteTargets(g, pid) : [];
      view.secretTargets = secretTargets(g, pid);
      if (g.roles[pid] === "doctor") view.helpReq = (g.protectReq || []).filter((x) => alive(g).includes(x));
      view.myAct = inputs[`act:${g.actionNo}:${pid}`] || null;
    }
    // две мафии: видят друг друга, чья очередь стрелять и что предложила напарница
    if (g.roles[pid] === "mafia" && mafiaIds(g).length > 1 && g.stage !== "lobby") {
      const partner = mafiaIds(g).find((x) => x !== pid);
      view.mafia = {
        partner, partnerCaught: isGhost(g, partner),
        shooter: mafiaShooter(g),
        partnerPick: g.stage === "action" && partner && !isGhost(g, partner) ? ((inputs[`act:${g.actionNo}:${partner}`] || {}).target || null) : null,
      };
    }
    if (g.stage === "action" && isGhost(g, pid)) view.ghostPressed = !!inputs[`gh:${g.actionNo}:${pid}`];
    if (g.stage === "revote") {
      view.revote = { candidates: g.revote.candidates };
      view.myRevote = inputs[`rv:${g.actionNo}:${pid}`] || null;
    }
    if (g.stage === "circle") {
      const asks = askFor(g, inputs);
      view.myAsk = asks[pid] || null;
      view.askedMe = Object.keys(asks).filter((a) => asks[a].to === pid).map((a) => ({ from: a, qid: asks[a].qid }));
      view.answered = Object.values(asks).map((a) => a.to);
      view.askTargets = askTargets(g, pid, inputs);
    }
  }
  return view;
}

// Метки на картах по порядку действий (Оксана 05.12). С источником: w — мафия, d — детектив, cs — выстрел города
// (три C), c — подозрение города, p — защита, которой нечего было снимать; снятый доктором выстрел — «ws»/«ds»/«css»
// (зачёркнутый значок и плюс). Старые записи без heal — по прежнему правилу.
const CROSS = { w: "ws", d: "ds", cs: "css" };
export function markTokens(g) {
  const marks = {}, cc = {};
  g.players.forEach((p) => { marks[p.id] = []; });
  (g.history || []).forEach((h) => {
    g.players.forEach((p) => {
      const id = p.id, m = marks[id];
      const pr = h.protect === id;
      const now = {};
      if (h.shot === id) { m.push("w"); now.shot = m.length - 1; }
      if (h.susp === id) { m.push("d"); now.susp = m.length - 1; }
      if (h.cityChoice === id && (h.heal !== undefined || !pr)) {
        cc[id] = (cc[id] || 0) + 1; m.push("c");
        if (cc[id] === 3) { for (let k = 0; k < 3; k++) { const i = m.lastIndexOf("c"); if (i >= 0) m.splice(i, 1); } m.push("cs"); now.city = m.length - 1; cc[id] = 0; }
      }
      if (!pr) return;
      if (h.heal === undefined) { // старое правило: защита закрывала всё в этом действии
        ["shot", "susp"].forEach((k) => { if (now[k] !== undefined) m[now[k]] = CROSS[m[now[k]]]; });
        if (now.shot === undefined && now.susp === undefined) m.push("p");
        return;
      }
      if (h.heal === "shot" || h.heal === "susp" || h.heal === "city") { const i = now[h.heal]; if (i !== undefined) m[i] = CROSS[m[i]]; return; }
      if (h.heal === "past") { for (let i = m.length - 1; i >= 0; i--) if (CROSS[m[i]]) { m[i] = CROSS[m[i]]; return; } }
      m.push("p");
    });
  });
  return marks;
}

export function publicTable(g) {
  // игроки не видят источник (Оксана 04.12): любой выстрел — «h», снятый доктором — «hs»
  const GEN = { w: "h", d: "h", cs: "h", ws: "hs", ds: "hs", css: "hs" };
  const src = markTokens(g), marks = {}, votes = {};
  Object.keys(src).forEach((id) => { marks[id] = src[id].map((t) => GEN[t] || t); });
  const last = (g.history || [])[g.history.length - 1];
  if (last && last.votes) Object.values(last.votes).forEach((t) => { if (t) votes[t] = (votes[t] || 0) + 1; });
  return { marks, votes, lastN: last ? last.n : 0 };
}

function histPublic(g, h) {
  return { n: h.n, circle: h.circle, protect: h.protect, shot: h.shot, shooter: h.shooter, proposals: h.proposals, caught: h.caught, susp: h.susp, votes: h.votes, guesses: h.guesses, revote: h.revote,
    cityChoice: h.cityChoice, cityShot: h.cityShot || null, heal: h.heal || null, eliminated: h.eliminated, after: h.after };
}

export function hostView(g, inputs) {
  const acts = {}, rv = {}, gh = {};
  Object.keys(inputs).forEach((k) => {
    const [kind, n, pid] = k.split(":");
    if (Number(n) !== g.actionNo) return;
    if (kind === "act") acts[pid] = inputs[k];
    if (kind === "rv") rv[pid] = inputs[k];
    if (kind === "gh") gh[pid] = true;
  });
  const { hostKey, ...rest } = g;
  return {
    ...rest,
    alive: alive(g),
    pending: pending(g, inputs),
    acts, revotes: rv, ghostPressed: gh,
    asks: g.stage === "circle" ? askFor(g, inputs) : {},
    protectReq: g.stage === "circle" ? reqFor(g, inputs) : (g.protectReq || []),
    talk: talkFor(g, inputs),
    circleDone: circleDone(g),
    mafiaNeeds: MAFIA_NEEDS[g.size] || null,
    mafiaShooter: g.stage === "action" ? mafiaShooter(g) : null,
    outCivil: outCivil(g),
    marks: Object.keys(g.roles || {}).length ? markTokens(g) : {},
  };
}

// Вопрос в круге: говорящий выбирает, кого спросить. Ответившие погашены,
// пока есть непогашенные. Фантом говорит как все: задаёт и получает вопросы, может обвинять;
// у него нет только кнопок, влияющих на игру (решение Оксаны 28.11, окончательное).
export function askTargets(g, pid, inputs) {
  if (g.stage !== "circle" || g.circle < 2) return [];
  if (g.order[g.speakerIdx] !== pid) return [];
  const asks = askFor(g, inputs);
  const answered = Object.values(asks).map((a) => a.to);
  const others = g.players.map((p) => p.id).filter((x) => x !== pid);
  const fresh = others.filter((x) => !answered.includes(x));
  return fresh.length ? fresh : others;
}
