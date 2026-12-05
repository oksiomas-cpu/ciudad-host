// ============================================================
// API игры «Мафия» — отдельный файл, существующие игры (api/game.js) не трогает.
// База та же (Upstash Redis через Vercel Storage), ключи свои:
//   mafia:{code}       — состояние партии (JSON). Пишет ТОЛЬКО ведущий.
//   mafia:{code}:pl    — хеш игроков в лобби: id → {id, name, key}
//   mafia:{code}:in    — хеш нажатий игроков (атомарно по полю, без потерь
//                        при одновременных нажатиях):
//                        act:{n}:{pid} · rv:{n}:{pid} · gh:{n}:{pid} · ask:{круг}:{pid} · portrait:{pid}
// Ведущий — по hostKey, игрок — по своему личному key (публичный id ключом не является).
// Логика — api/_mafiaEngine.js.
// ЕДИНЫЙ ФАЙЛ: копии api/mafia.js и api/_mafiaEngine.js живут в ДВУХ репо
// (symulador_jugadores — пульт игрока, ciudad-host — пульт ведущего) и должны быть ИДЕНТИЧНЫ.
// ============================================================

import * as M from "./_mafiaEngine.js";

const TTL = 60 * 60 * 12; // 12 часов

function env() {
  return {
    url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
  };
}

async function cmd(arr) {
  const { url, token } = env();
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(arr),
  });
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  return d.result;
}

function flatToObj(flat) {
  const out = {};
  if (Array.isArray(flat)) { for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1]; }
  else if (flat && typeof flat === "object") Object.assign(out, flat);
  return out;
}

const K = (code) => `mafia:${code}`;
async function getGame(code) { const v = await cmd(["GET", K(code)]); return v ? JSON.parse(v) : null; }

// ---------- АРХИВ ПАРТИЙ (Оксана 05.12): партия хранится без срока ----------
// mafiaarch:g:{id} — запись партии (то, что видит ведущий: игроки, роли, метки, история, разговор);
// mafiaarch:list — список (сортировка по времени конца); mafiaarch:hks — ключи ведущих, которым открыт архив.
// Сама партия (mafia:{code}) по-прежнему живёт 12 часов. Пробные партии сами в архив не попадают.
const AK = "mafiaarch";
async function archiveGame(g, inputs, players) {
  const id = g.archived || `${g.code}-${g.created}`;
  const { hostKey, ...rest } = M.hostView(g, inputs);
  const rec = { id, savedAt: Date.now(), finished: g.end ? (g.endedAt || Date.now()) : null, game: { ...rest, players } };
  await cmd(["SET", `${AK}:g:${id}`, JSON.stringify(rec)]);
  await cmd(["ZADD", `${AK}:list`, String(g.created || Date.now()), id]);
  await cmd(["SADD", `${AK}:hks`, g.hostKey]);
  return id;
}
async function archiveAllowed(key) { return !!key && Number(await cmd(["SISMEMBER", `${AK}:hks`, String(key)])) === 1; }
async function setGame(g) { await cmd(["SET", K(g.code), JSON.stringify(g), "EX", String(TTL)]); }
async function getPlayers(code) {
  const o = flatToObj(await cmd(["HGETALL", `${K(code)}:pl`]));
  return Object.values(o).map((v) => JSON.parse(v)).sort((a, b) => a.t - b.t);
}
async function getInputs(code) {
  const o = flatToObj(await cmd(["HGETALL", `${K(code)}:in`]));
  Object.keys(o).forEach((k) => { try { o[k] = JSON.parse(o[k]); } catch (e) { /* строка */ } });
  return o;
}
async function delInput(code, field) {
  await cmd(["HDEL", `${K(code)}:in`, field]);
}
async function putInput(code, field, value) {
  await cmd(["HSET", `${K(code)}:in`, field, JSON.stringify(value)]);
  await cmd(["EXPIRE", `${K(code)}:in`, String(TTL)]);
}
const isPortraitGender = (value) => value === "f" || value === "m";

function withPortraits(players, game, inputs) {
  return players.map((player) => {
    const selected = inputs[`portrait:${player.id}`];
    // Ранее созданные пробные партии пульта ведущего.
    const demoDefault = game.demo && player.name === "Оксана" && !isBot(player.id) ? "f" : undefined;
    return { ...player, portraitGender: isPortraitGender(selected) ? selected : demoDefault };
  });
}

// ---------- пробная партия: ты + боты ----------
const BOT_NAMES = ["Ana", "Luis", "Carmen", "Diego", "Sofía", "Javier"];
const isBot = (pid) => String(pid).startsWith("bot_");
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// Боты сами жмут то, что от них ждёт текущий этап
async function botFill(g, inputs) {
  if (!g.demo) return false;
  let changed = false;
  if (g.stage === "action") {
    for (const pid of M.alive(g).filter(isBot)) {
      const f = `act:${g.actionNo}:${pid}`;
      if (inputs[f]) continue;
      const vt = M.voteTargets(g, pid), st = M.secretTargets(g, pid);
      const r = M.checkAct(g, pid, { vote: M.voteOpen(g) ? pick(vt) : null, target: pick(st) });
      if (r.ok) { await putInput(g.code, f, r.value); changed = true; }
    }
  }
  if (g.stage === "revote") {
    for (const pid of M.alive(g).filter(isBot)) {
      const f = `rv:${g.actionNo}:${pid}`;
      if (inputs[f]) continue;
      const opts = g.revote.candidates.filter((c) => c !== pid);
      if (opts.length) { await putInput(g.code, f, pick(opts)); changed = true; }
    }
  }
  // Вопрос бота в круге сам не нажимается (Оксана 05.12): в пробной партии ведущий нажимает «кого спросили», как в живой игре
  return changed;
}

const rid = (n) => Array.from({ length: n }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 31)]).join("");

export default async function handler(req, res) {
  try {
    const { url, token } = env();
    if (!url || !token) return res.status(200).json({ ok: false, error: "База не подключена к проекту" });
    const q = req.query || {};
    const body = (req.body && typeof req.body === "object") ? req.body : {};
    const action = body.action || q.action || "state";
    const code = String(body.code || q.code || "").trim();

    // ---------- создать партию (ведущий) ----------
    if (action === "create") {
      let c = "", tries = 0;
      do { c = String(Math.floor(1000 + Math.random() * 9000)); tries++; }
      while (tries < 20 && (await cmd(["EXISTS", K(c)])));
      const g = M.newGame(c, rid(12));
      await setGame(g);
      await cmd(["SADD", `${AK}:hks`, g.hostKey]);
      return res.status(200).json({ ok: true, hostKey: g.hostKey, host: M.hostView(g, {}), players: [] });
    }

    // ---------- пробная партия без кода: ты + боты, ведущий — тоже ты ----------
    if (action === "demo") {
      const size = M.SIZES.includes(Number(body.size)) ? Number(body.size) : 5;
      let c = "", tries = 0;
      do { c = String(Math.floor(1000 + Math.random() * 9000)); tries++; }
      while (tries < 20 && (await cmd(["EXISTS", K(c)])));
      const g = M.newGame(c, rid(12));
      g.demo = true;
      await setGame(g);
      const me = { id: rid(6), name: String(body.name || "").trim().slice(0, 24) || "Я", key: rid(10), t: Date.now() };
      const list = [me, ...BOT_NAMES.slice(0, size - 1).map((n, i) => ({ id: `bot_${i}`, name: `${n} 🤖`, key: rid(10), t: Date.now() + i + 1 }))];
      for (const p of list) await cmd(["HSET", `${K(c)}:pl`, p.id, JSON.stringify(p)]);
      await cmd(["EXPIRE", `${K(c)}:pl`, String(TTL)]);
      return res.status(200).json({ ok: true, code: c, hostKey: g.hostKey, playerId: me.id, key: me.key, name: me.name });
    }

    // ---------- архив партий (только для ведущего: ключ любой его настоящей комнаты) ----------
    if (action === "archive_list" || action === "archive_get") {
      const keys = (Array.isArray(body.keys) ? body.keys : [body.archKey]).map(String).slice(0, 40);
      let okKey = false;
      for (const k of keys) { if (await archiveAllowed(k)) { okKey = true; break; } }
      if (!okKey) return res.status(200).json({ ok: false, error: "Архив открывается только на пульте ведущего" });
      if (action === "archive_get") {
        const v = await cmd(["GET", `${AK}:g:${String(body.id || "")}`]);
        return res.status(200).json(v ? { ok: true, rec: JSON.parse(v) } : { ok: false, error: "Такой партии в архиве нет" });
      }
      const ids = (await cmd(["ZRANGE", `${AK}:list`, "0", "199", "REV"])) || [];
      const items = [];
      for (const id of ids) {
        const v = await cmd(["GET", `${AK}:g:${id}`]); if (!v) continue;
        const { game: x, finished, savedAt } = JSON.parse(v);
        items.push({ id, created: x.created, finished, savedAt, demo: !!x.demo, size: x.players.length, players: x.players.map((p) => p.name), winner: x.end ? x.end.winner : null, actions: (x.history || []).length });
      }
      return res.status(200).json({ ok: true, items });
    }

    if (!code) return res.status(200).json({ ok: false, error: "Нет кода игры" });
    const g = await getGame(code);
    if (!g) return res.status(200).json({ ok: false, error: "Игра с таким кодом не найдена" });

    // ---------- вход игрока ----------
    if (action === "join") {
      const name = String(body.name || "").trim().slice(0, 24);
      if (!name) return res.status(200).json({ ok: false, error: "Введи имя" });
      if (g.stage !== "lobby") return res.status(200).json({ ok: false, error: "Партия уже началась" });
      const list = await getPlayers(code);
      if (list.some((p) => p.name.toLowerCase() === name.toLowerCase())) return res.status(200).json({ ok: false, error: "Такое имя уже есть — добавь букву" });
      if (list.length >= 7) return res.status(200).json({ ok: false, error: "Комната заполнена (7 игроков)" });
      const p = { id: rid(6), name, key: rid(10), t: Date.now() };
      await cmd(["HSET", `${K(code)}:pl`, p.id, JSON.stringify(p)]);
      await cmd(["EXPIRE", `${K(code)}:pl`, String(TTL)]);
      return res.status(200).json({ ok: true, playerId: p.id, key: p.key });
    }

    // ---------- ведущий ----------
    if (body.hostKey || q.hostKey) {
      if (String(body.hostKey || q.hostKey) !== g.hostKey) return res.status(200).json({ ok: false, error: "Нет доступа ведущего" });
      let inputs = await getInputs(code);
      if (await botFill(g, inputs)) inputs = await getInputs(code);
      let r = { ok: true };
      if (action === "kick") {
        if (g.stage !== "lobby") r = { ok: false, error: "Убрать игрока можно только в лобби" };
        else await cmd(["HDEL", `${K(code)}:pl`, String(body.playerId || "")]);
      } else if (action === "start") r = M.startGame(g, await getPlayers(code));
      else if (action === "next") r = M.nextSpeaker(g);
      else if (action === "deal") r = M.deal(g);
      else if (action === "circle") r = M.nextCircle(g);
      else if (action === "act_start") { g.protectReq = M.reqFor(g, inputs); r = M.startAction(g); }
      else if (action === "ask_for") {
        // ведущий нажимает «спросил» за говорящего, если тот забыл (Оксана 05.12)
        const sp = g.order[g.speakerIdx], to = String(body.to || "");
        if (g.stage !== "circle" || g.circle < 2) r = { ok: false, error: "Вопросы — с круга 2" };
        else if (!M.askTargets(g, sp, Object.fromEntries(Object.entries(inputs).filter(([k]) => k !== `ask:${g.circle}:${sp}`))).includes(to)) r = { ok: false, error: "Этого игрока сейчас спросить нельзя" };
        else await putInput(code, `ask:${g.circle}:${sp}`, { to, qid: "", text: "", ru: "", byHost: true, t: Date.now() });
      } else if (action === "req") {
        // ведущий отмечает просьбу о защите, сказанную вслух; второе нажатие снимает отметку
        const who = String(body.playerId || ""), f = `req:${g.circle}:${who}`;
        if (g.stage !== "circle" || !g.roles[who]) r = { ok: false, error: "Отметить можно только во время круга" };
        else if (inputs[f]) await delInput(code, f);
        else await putInput(code, f, { byHost: true, t: Date.now() });
      }
      else if (action === "archive_save") { /* сохраняется ниже */ }
      else if (action === "close") r = M.closeAction(g, inputs, !!body.force);
      else if (action === "close_revote") r = M.closeRevote(g, inputs, !!body.force);
      else if (action !== "state" && action !== "archive_save") r = { ok: false, error: "Неизвестное действие" };
      if (action === "ask_for" || action === "req") inputs = await getInputs(code);
      if (r.ok && action !== "state" && action !== "kick" && action !== "ask_for" && action !== "req") {
        await setGame(g);
        if (await botFill(g, inputs)) inputs = await getInputs(code);
      }
      const roster = g.stage === "lobby" ? (await getPlayers(code)).map(({ id, name }) => ({ id, name })) : g.players;
      const players = withPortraits(roster, g, inputs);
      // архив: в конце настоящей партии — сам, один раз; по кнопке ведущего — в любой момент (в т. ч. пробную)
      const wantArch = action === "archive_save" ? g.stage !== "lobby" : (g.stage === "end" && !g.demo && !g.archived);
      if (wantArch) {
        // сбой архива не должен ломать партию: игра идёт дальше, ведущий видит ошибку
        try {
          if (g.stage === "end" && !g.endedAt) g.endedAt = Date.now();
          g.archived = await archiveGame(g, inputs, players);
          await setGame(g);
        } catch (e) { r = { ok: r.ok, error: "Архив: не сохранилось (" + e.message + ")" }; }
      } else if (action === "archive_save") r = { ok: false, error: "В лобби сохранять нечего" };
      return res.status(200).json({ ok: r.ok, error: r.error, host: { ...M.hostView(g, inputs), players }, players });
    }

    // ---------- игрок ----------
    const pid = String(body.playerId || q.playerId || "");
    const key = String(body.key || q.key || "");
    const list = await getPlayers(code);
    const me = list.find((p) => p.id === pid);
    if (!me || me.key !== key) return res.status(200).json({ ok: false, error: "Тебя нет в этой партии", gone: true });

    let r = { ok: true };
    if (action === "act") {
      r = M.checkAct(g, pid, { vote: body.vote, target: body.target });
      if (r.ok) await putInput(code, `act:${g.actionNo}:${pid}`, r.value);
    } else if (action === "revote") {
      r = M.checkRevote(g, pid, String(body.target || ""));
      if (r.ok) await putInput(code, `rv:${g.actionNo}:${pid}`, r.value);
    } else if (action === "ghost") {
      if (g.stage !== "action" || !g.ghosts.includes(pid)) r = { ok: false, error: "Сейчас не нужно" };
      else await putInput(code, `gh:${g.actionNo}:${pid}`, 1);
    } else if (action === "ask") {
      const inputs0 = await getInputs(code);
      const to = String(body.to || "");
      if (!M.askTargets(g, pid, inputs0).includes(to)) r = { ok: false, error: "Этого игрока сейчас спросить нельзя" };
      else await putInput(code, `ask:${g.circle}:${pid}`, { to, qid: String(body.qid || "").slice(0, 40), text: String(body.text || "").slice(0, 200), ru: String(body.ru || "").slice(0, 200), t: Date.now() });
    } else if (action === "say") {
      const inputs0 = await getInputs(code);
      r = M.checkSay(g, pid, inputs0, body);
      if (r.ok) await putInput(code, `say:${g.circle}:${pid}:${r.value.t}`, r.value);
      // фраза «Doctor, protégeme…» — просьба о защите (Оксана 05.12)
      if (r.ok && r.value.kind === "speech" && /prot[eé]geme/i.test(r.value.es)) await putInput(code, `req:${g.circle}:${pid}`, { t: Date.now() });
    } else if (action !== "state") r = { ok: false, error: "Неизвестное действие" };

    const inputs = await getInputs(code);
    if (action === "state" && isPortraitGender(body.portraitGender) && inputs[`portrait:${pid}`] !== body.portraitGender) {
      await putInput(code, `portrait:${pid}`, body.portraitGender);
      inputs[`portrait:${pid}`] = body.portraitGender;
    }
    let view;
    if (g.stage === "lobby") {
      view = { code: g.code, stage: "lobby", players: list.map(({ id, name }) => ({ id, name })), me: { id: pid, name: me.name } };
    } else view = M.playerView(g, pid, inputs);
    view.players = withPortraits(view.players, g, inputs);
    return res.status(200).json({ ok: r.ok, error: r.error, view });
  } catch (e) {
    return res.status(200).json({ ok: false, error: "Сбой сервера: " + e.message });
  }
}
