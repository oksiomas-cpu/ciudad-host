// ============================================================
// «Мафия» · пульт ведущего внутри общего пульта ведущего Ciudad.
// Выбирается в списке игр (картридж «Мафия»). Игроки входят в своём
// обычном пульте игрока по коду комнаты.
// Сервер: api/mafia.js + api/_mafiaEngine.js (такие же копии в symulador_jugadores).
// ============================================================
import React, { useEffect, useState } from "react";
import { Art, Avatar, Marks, playerIdentity } from "./mafia-ui.jsx";

const C = {
  cream: "#edf5ee", creamDeep: "#e0eee3", card: "#FFFFFF",
  ink: "#173c30", inkSoft: "#465f54",
  gold: "#669681", goldDeep: "#315d4b", goldSoft: "#d9ebde",
  raspberry: "#356d55", raspberryDeep: "#25503d",
  emerald: "#27654b", emeraldDeep: "#214f3e", line: "#bfd2c2", ghost: "#8C8C99",
};
const SERIF = "system-ui, sans-serif";
const ROLE = {
  mafia: { name: "Мафия", icon: "🔫", color: C.raspberry },
  doctor: { name: "Доктор", icon: "🩺", color: C.emerald },
  detective: { name: "Детектив", icon: "🕵️", color: C.goldDeep },
  civil: { name: "Мирный", icon: "🏠", color: C.inkSoft },
};
// Сайт пульта игрока (для пробной партии: «открыть мой пульт игрока»). Для проверки можно подменить ?player=...
const PLAYER_SITE = (() => {
  try { const p = new URLSearchParams(window.location.search).get("player"); if (p && /^https:\/\//.test(p)) return p.replace(/\/$/, ""); } catch (e) { /* ничего */ }
  return "https://symulador-jugadores.vercel.app";
})();
const KEY = "mafia_host_v1";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
const playerName = (player) => {
  const name = player?.name || "?";
  return player?.id?.startsWith("bot_") ? name.replace(/ 🤖$/, "") : name;
};
const save = (v) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch (e) { /* ничего */ } };
async function api(payload) {
  try {
    const r = await fetch("/api/mafia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    return await r.json();
  } catch (e) { return { ok: false, error: "Нет связи — пробуем ещё раз" }; }
}

function Block({ stripe, children, style }) {
  return (
    <div style={{ background: C.card, borderRadius: 14, overflow: "hidden", boxShadow: "0 2px 10px rgba(61,43,31,0.08)", border: `1px solid ${C.line}`, display: "flex", marginBottom: 16, ...style }}>
      <div style={{ width: 7, background: stripe, flexShrink: 0 }} />
      <div style={{ padding: "16px 18px", flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}
function Btn({ children, onClick, bg = C.gold, color = "#fff", disabled, style }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{ background: disabled ? "#b0c7b7" : bg, color, border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 16, fontWeight: 600, cursor: disabled ? "default" : "pointer", fontFamily: SERIF, width: "100%", marginTop: 10, ...style }}>{children}</button>
  );
}
const h2 = { fontSize: 17, fontWeight: 700, margin: "0 0 6px", color: C.ink };
const pHint = { fontSize: 13, color: C.inkSoft, margin: "4px 0 0", lineHeight: 1.5 };

const STEPS = [
  { id: "lobby", label: "Лобби" }, { id: "c1", label: "Круг 1 · визитки" }, { id: "roles", label: "Ранжир" },
  { id: "c2", label: "Круг 2 · «я не мафия»" }, { id: "action", label: "Действие" }, { id: "result", label: "Итог" },
  { id: "c3", label: "Круг 3+ · вопросы" }, { id: "end", label: "Конец" },
];
function stepOf(h) {
  if (!h) return "lobby";
  if (h.stage === "circle") return h.circle === 1 ? "c1" : h.circle === 2 ? "c2" : "c3";
  if (h.stage === "revote") return "action";
  return h.stage;
}

export default function MafiaHost({ onBack }) {
  const [conn, setConn] = useState(load);
  const [h, setH] = useState(null);
  const [lobby, setLobby] = useState([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState(5);
  const [copied, setCopied] = useState(false);

  async function create(demo) {
    setBusy(true); setErr("");
    const d = await api(demo ? { action: "demo", size, name: "Оксана" } : { action: "create" });
    setBusy(false);
    if (!d.ok) { setErr(d.error || "Не получилось"); return; }
    const c = demo
      ? { code: d.code, hostKey: d.hostKey, demo: { playerId: d.playerId, key: d.key, name: d.name } }
      : { code: d.host.code, hostKey: d.hostKey };
    save(c); setConn(c);
  }
  function reset() { save(null); setConn(null); setH(null); setLobby([]); }
  async function cmd(action, extra = {}) {
    setBusy(true);
    const d = await api({ action, code: conn.code, hostKey: conn.hostKey, ...extra });
    setBusy(false);
    if (d.host) { setH(d.host); setLobby(d.players || []); }
    setErr(d.ok ? "" : (d.error || ""));
  }

  useEffect(() => {
    if (!conn) return;
    let dead = false;
    const tick = async () => {
      const d = await api({ action: "state", code: conn.code, hostKey: conn.hostKey });
      if (dead) return;
      if (d.host) { setH(d.host); setLobby(d.players || []); }
      else if (/не найдена/.test(d.error || "")) reset();
    };
    tick();
    const t = setInterval(tick, 2000);
    return () => { dead = true; clearInterval(t); };
  }, [conn && conn.code]);

  const header = (
    <header className="mf-header">
      <div><div className="mf-kicker">La Ciudad de los Sentidos</div><h1>Мафия · Пульт ведущего</h1>
      {h && h.size > 0 && <div style={{ fontSize: 13, marginTop: 5 }}>{h.size} игроков · мафии нужно выбить {h.mafiaNeeds} · город ловит мафию тремя метками подозрения</div>}</div>
    </header>
  );
  const cur = stepOf(h);
  const stepper = (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", marginBottom: 16 }}>
      {STEPS.map((s) => {
        const on = s.id === cur;
        return <span key={s.id} style={{ fontSize: 12.5, padding: "5px 10px", borderRadius: 20, background: on ? C.raspberry : C.card, color: on ? "#fff" : C.inkSoft, border: `1px solid ${on ? C.raspberry : C.line}`, fontWeight: on ? 700 : 400 }}>{s.label}</span>;
      })}
    </div>
  );
  const footer = (
    <div style={{ textAlign: "center", marginTop: 24 }}>
      <button onClick={onBack} style={{ background: "none", border: "none", color: C.inkSoft, fontSize: 13, textDecoration: "underline", cursor: "pointer", fontFamily: SERIF }}>← Выбрать другую игру</button>
      {conn && <button onClick={() => { if (window.confirm("Закрыть эту партию на пульте?")) reset(); }} style={{ background: "none", border: "none", color: C.inkSoft, fontSize: 13, textDecoration: "underline", cursor: "pointer", fontFamily: SERIF, marginLeft: 16 }}>Сбросить партию</button>}
    </div>
  );

  // ---------- нет комнаты ----------
  if (!conn) return (
    <div className="mf-page mf-host"><div className="mf-wrap">
      {header}{stepper}
      <Block stripe={C.raspberry}>
        <h2 className="mf-label"><Art name="mark-question" /> Комната Zoom-игры</h2>
        <p style={pHint}>Создай комнату — получишь код. Игроки вводят его в своём пульте игрока, как в других играх. Составы: 3, 4, 5, 6 или 7 игроков (на 7 — две мафии).</p>
        <Btn bg={C.raspberry} disabled={busy} onClick={() => create(false)}>{busy ? "Создаю..." : "✦ Создать комнату"}</Btn>
        {err && <p style={{ ...pHint, color: C.raspberry }}>{err}</p>}
      </Block>
      <Block stripe={C.gold}>
        <h2 className="mf-label"><Art name="role-civil" /> Пробная партия с ботами</h2>
        <p style={pHint}>Чтобы посмотреть игру одной: ты — один из игроков, остальные — боты, которые сами выступают и нажимают. Ведёшь здесь, свой пульт игрока откроешь кнопкой.</p>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {[3, 4, 5, 6, 7].map((n) => <button key={n} onClick={() => setSize(n)} style={{ flex: 1, padding: 10, borderRadius: 10, border: `1.5px solid ${size === n ? C.gold : C.line}`, background: size === n ? C.goldSoft : "#fff", fontFamily: SERIF, fontSize: 15, cursor: "pointer" }}>{n} игроков</button>)}
        </div>
        <Btn bg={C.goldDeep} disabled={busy} onClick={() => create(true)}>Начать пробную партию</Btn>
      </Block>
      {footer}
    </div></div>
  );
  if (!h) return <div className="mf-page mf-host"><div className="mf-wrap">{header}<Block stripe={C.gold}>Загружаю комнату {conn.code}…</Block></div></div>;

  const pl = h.stage === "lobby" ? lobby : h.players;
  const nm = (id) => playerName(pl.find((p) => p.id === id));
  const ghost = (id) => (h.ghosts || []).includes(id);
  const dealt = Object.keys(h.roles || {}).length > 0;
  const errBox = err ? <p style={{ ...pHint, color: C.raspberry }}>{err}</p> : null;
  const myPultLink = conn.demo ? `${PLAYER_SITE}/?mafia&code=${conn.code}&pid=${conn.demo.playerId}&k=${conn.demo.key}` : null;

  // ---------- комната (код) ----------
  const roomBlock = (
    <Block stripe={C.raspberry}>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 13, color: C.inkSoft }}>Код игры — продиктуй или кинь в чат Zoom:</div>
        <div style={{ fontSize: h.stage === "lobby" ? 44 : 26, fontWeight: 800, letterSpacing: 8, color: C.raspberry, margin: "4px 0" }}>{conn.code}</div>
        <div style={{ fontSize: 13, color: C.inkSoft }}>Игроки: пульт игрока → «живая игра» → этот код.</div>
      </div>
      {myPultLink && (
        <a href={myPultLink} target="_blank" rel="noreferrer" style={{ display: "block", textAlign: "center", marginTop: 10, padding: 12, borderRadius: 10, background: C.goldSoft, color: C.ink, fontWeight: 700, textDecoration: "none" }}>👤 Открыть мой пульт игрока (пробная партия)</a>
      )}
    </Block>
  );

  // ---------- что пришло каждому игроку (иконки на карточках) ----------
  const last = h.history && h.history.length ? h.history[h.history.length - 1] : null;
  const showLast = (h.stage === "result" || h.stage === "end") && last;
  const incoming = {};
  const add = (id, k, n = 1) => { if (!id) return; incoming[id] = incoming[id] || {}; incoming[id][k] = (incoming[id][k] || 0) + n; };
  if (h.stage === "action" || h.stage === "revote") {
    Object.keys(h.acts || {}).forEach((pid) => {
      const a = h.acts[pid], r = h.roles[pid];
      if (a.vote) add(a.vote, "vote");
      // две мафии: выстрел — у той, чья очередь; предложение напарницы видно строкой в «Сейчас»
      if (r === "mafia" && (!h.mafiaShooter || h.mafiaShooter === pid)) add(a.target, "shot");
      if (r === "doctor") add(a.target, "protect");
      if (r === "detective") add(a.target, "susp");
      if (r === "civil") add(a.target, "guess");
    });
    Object.values(h.revotes || {}).forEach((t) => add(t, "revote"));
  } else if (false && showLast) {
    add(last.shot, "shot"); add(last.protect, "protect"); add(last.susp, "susp");
    Object.values(last.votes || {}).forEach((t) => add(t, "vote"));
    Object.values(last.guesses || {}).forEach((t) => add(t, "guess"));
  } else if (h.stage === "circle") {
    Object.keys(h.asks || {}).forEach((a) => add(h.asks[a].to, "ask"));
  }
  const gained = {};
  if (showLast) {
    Object.keys(last.dB || {}).forEach((id) => { gained[id] = { ...(gained[id] || {}), B: last.dB[id] }; });
    Object.keys(last.dP || {}).forEach((id) => { gained[id] = { ...(gained[id] || {}), P: last.dP[id] }; });
  }
  const justOut = showLast ? (last.eliminated || []) : [];
  const speaker = h.stage === "circle" && !h.circleDone ? h.order[h.speakerIdx] : null;
  // Как в «Мафии на уроке» (Оксана 01.12): на карте ведущего видно всё — раны, защиты, спас, метки детектива (D) и города (C), голоса квадратиками
  const marksOf = (pid) => { const out = []; (h.history || []).forEach((x) => {
    if (x.shot === pid) out.push(x.protect === pid ? "saved" : "w"); else if (x.protect === pid) out.push("p");
    if (x.susp === pid && x.protect !== pid) out.push("d");
    if (x.cityChoice === pid && x.protect !== pid) out.push("c"); }); return out; };
  const lastH = h.history && h.history.length ? h.history[h.history.length - 1] : null;
  const votesOn = {}; if (lastH && lastH.votes) Object.values(lastH.votes).forEach((t) => { if (t) votesOn[t] = (votesOn[t] || 0) + 1; });
  const docCycle = (h.docCycle || []).filter((x) => (h.alive || []).includes(x));

  // ---------- СЦЕНАРИЙ ВЕДУЩЕГО (Оксана 02.12): что сейчас происходит, что сказать столу, кто что делает ----------
  const ROLE_TASK = { mafia: "выстрел", doctor: "защита", detective: "подозрение", civil: "тайная догадка" };
  const ROLE_HELP = {
    mafia: "нажать игрока, в которого стреляет",
    doctor: "нажать игрока, которого защищает",
    detective: "нажать игрока, которому ставит подозрение",
    civil: "нажать игрока, которого считает мафией (тайная догадка)",
  };
  const list = (ids) => ids.map(nm).join(", ");
  const Say = ({ children }) => <div style={{ fontSize: 19, lineHeight: 1.5, margin: "8px 0", padding: "10px 14px", background: "#fff", borderLeft: `5px solid ${GREEN}`, borderRadius: "0 10px 10px 0", color: BLACK }}>🗣 «{children}»</div>;
  const Line = ({ children, strong }) => <div style={{ fontSize: 16, lineHeight: 1.5, margin: "5px 0", fontWeight: strong ? 700 : 400, color: BLACK }}>{children}</div>;
  const Order = ({ ids, cur, done }) => <ol style={{ margin: "6px 0 4px", paddingLeft: 26, fontSize: 17, lineHeight: 1.6 }}>
    {ids.map((id, i) => {
      const ask = h.asks && h.asks[id];
      const st = i < done ? "✓" : i === cur ? "▶" : "";
      return <li key={id} style={{ fontWeight: i === cur ? 800 : 400, color: i < done ? "#6b7d73" : BLACK, background: i === cur ? "#e3f6ef" : "transparent", borderRadius: 6, padding: "0 6px" }}>
        {st} {nm(id)}{ghost(id) ? " (выбыл, говорит без голоса)" : ""}{ask ? <span style={{ color: BLUE, fontWeight: 700 }}> — спросил(а) {nm(ask.to)}</span> : null}
      </li>;
    })}
  </ol>;
  const Script = ({ title, children }) => (
    <Block stripe={GREEN} style={{ border: `2px solid ${GREEN}` }}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, color: GREEN, textTransform: "uppercase" }}>🎙 Сценарий ведущего</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: BLACK, margin: "4px 0 6px", lineHeight: 1.2 }}>{title}</div>
      {errBox}
      {children}
    </Block>
  );
  const tasks = {}; // что делает каждый игрок сейчас (строка на карте)
  let now = null;
  const mafsAlive = Object.keys(h.roles || {}).filter((x) => h.roles[x] === "mafia" && (h.alive || []).includes(x));

  if (h.stage === "lobby") {
    const n = pl.length;
    pl.forEach((p) => { tasks[p.id] = { text: "✓ вошёл(а)", ok: true }; });
    now = <Script title={`Сбор игроков · вошли ${n}`}>
      <Say>Добрый вечер! Откройте пульт игрока, нажмите «Живая игра» и введите код {conn.code}.</Say>
      <Line>Вошли: <b>{n ? list(pl.map((p) => p.id)) : "пока никого"}</b>. Нужно от 3 до 7 игроков.</Line>
      <Line>Когда все вошли — нажми кнопку. Начнётся круг 1: каждый представится.</Line>
      <Btn bg={GREEN} disabled={busy || !(n >= 3 && n <= 7)} onClick={() => cmd("start")}>{n >= 3 && n <= 7 ? "▶ Начать: круг 1 · визитки" : "Нужно от 3 до 7 игроков"}</Btn>
    </Script>;
  } else if (h.stage === "circle") {
    const idx = h.circleDone ? h.order.length : h.speakerIdx;
    h.order.forEach((id, i) => {
      const ask = h.asks && h.asks[id];
      const asked = Object.keys(h.asks || {}).filter((a) => h.asks[a].to === id);
      let text = i < idx ? "✓ выступил(а)" : i === idx ? (h.circle === 1 ? "▶ говорит: визитка" : "▶ говорит и задаёт вопрос") : `ждёт очереди · № ${i + 1}`;
      if (ask) text += ` · спросил(а) ${nm(ask.to)}`;
      if (asked.length) text += ` · отвечает: ${list(asked)}`;
      tasks[id] = { text, ok: i < idx, wait: i === idx };
    });
    const intro = h.circle === 1
      ? "Начинаем. Ролей пока нет. Каждый по очереди представляется: как зовут, кто вы, чем занимаетесь. Вопросов в этом круге нет."
      : h.circle === 2
        ? "Круг второй: «Я не мафия, потому что…». Каждый по очереди объясняет, почему он не мафия, и задаёт один вопрос одному игроку. Спрошенный отвечает сразу."
        : `Круг ${h.circle}. Каждый по очереди выступает: защищает себя, поддерживает кого-то или обвиняет — и задаёт один вопрос. Спрошенный отвечает сразу. Можно открыть свою карту: «Я доктор», «Я детектив» — но мафия тоже может так сказать.`;
    const sp = h.circleDone ? null : h.order[h.speakerIdx];
    const nextId = h.circleDone ? null : h.order[h.speakerIdx + 1];
    const spAsk = sp && h.asks && h.asks[sp];
    now = <Script title={h.circleDone ? `Круг ${h.circle}: все выступили` : `Круг ${h.circle} · говорит ${nm(sp)}`}>
      {h.speakerIdx === 0 && !h.circleDone && <Say>{intro}</Say>}
      <Line strong>Порядок выступления:</Line>
      <Order ids={h.order} cur={h.circleDone ? -1 : h.speakerIdx} done={idx} />
      {sp && <Say>{nm(sp)}, ваша очередь.{h.circle >= 2 ? " После выступления — ваш вопрос." : ""}</Say>}
      {sp && h.circle >= 2 && <Line>{spAsk ? <>❓ <b>{nm(sp)}</b> спрашивает <b>{nm(spAsk.to)}</b> → теперь отвечает <b>{nm(spAsk.to)}</b>.</> : <>❓ {nm(sp)} ещё не выбрал(а), кого спросить. Если растерялся(лась) — подскажи: «Нажмите карточку игрока, тему и вопрос».</>}</Line>}
      {!h.circleDone && <Btn bg={GREEN} disabled={busy} onClick={() => cmd("next")}>{nextId ? `${nm(sp)} закончил(а) → говорит ${nm(nextId)}` : `${nm(sp)} закончил(а) → круг окончен`}</Btn>}
      {h.circleDone && h.circle === 1 && <>
        <Say>Все представились. Сейчас раздаю роли. Посмотрите в свой пульт — там ваша роль. Никому её не показывайте и не говорите вслух.</Say>
        <Btn bg={C.raspberry} disabled={busy} onClick={() => cmd("deal")}>🎲 Раздать роли</Btn>
      </>}
      {h.circleDone && h.circle >= 2 && <>
        <Say>Все выступили. Сейчас действие {h.actionNo + 1}. Все смотрим в пульт и тайно нажимаем. Никому не говорите, что нажали.</Say>
        <Btn bg={C.raspberry} disabled={busy} onClick={() => cmd("act_start")}>👁 Начать действие {h.actionNo + 1} — глаза в пульт</Btn>
      </>}
    </Script>;
  } else if (h.stage === "roles") {
    const by = (r) => Object.keys(h.roles).filter((x) => h.roles[x] === r);
    pl.forEach((p) => { tasks[p.id] = { text: "смотрит свою роль в пульте", wait: true }; });
    now = <Script title="Роли розданы">
      <Say>Роли розданы. Каждый тайно смотрит в пульт. Роль не говорите и не показывайте.{by("mafia").length > 1 ? " Мафий две, они знают друг друга." : ""} Если забыли роль — кнопка «Моя роль» вверху пульта.</Say>
      <Line>Только для тебя: мафия — <b>{list(by("mafia"))}</b>; доктор — <b>{list(by("doctor"))}</b>; детектив — <b>{list(by("detective"))}</b>{by("civil").length ? <>; мирные — <b>{list(by("civil"))}</b></> : null}.</Line>
      <Say>Сейчас круг второй: каждый скажет, почему он не мафия, и задаст один вопрос.</Say>
      <Btn bg={GREEN} disabled={busy} onClick={() => cmd("circle")}>▶ Начать круг 2 · «Я не мафия»</Btn>
    </Script>;
  } else if (h.stage === "action" || h.stage === "revote") {
    const live = h.alive, done = live.length - h.pending.length;
    const voteOn = h.stage === "action" && h.actionNo >= 2;
    live.forEach((id) => {
      const r = h.roles[id], waiting = h.pending.includes(id);
      if (ghost(id)) { tasks[id] = { text: "выбыл(а): нажимает «Я фантом»" }; return; }
      if (h.stage === "revote") { tasks[id] = waiting ? { text: "⏳ переголосовывает", wait: true } : { text: "✅ проголосовал(а)", ok: true }; return; }
      const what = (voteOn ? "голос + " : "") + (r === "mafia" && mafsAlive.length > 1 && h.mafiaShooter !== id ? "предлагает цель" : ROLE_TASK[r]);
      tasks[id] = waiting ? { text: `⏳ ${what}`, wait: true } : { text: `✅ нажал(а): ${what}`, ok: true };
    });
    const waitIds = h.pending;
    now = <Script title={h.stage === "action" ? `Действие ${h.actionNo} · глаза в пульт` : `Переголосование: ${h.revote.candidates.map(nm).join(" или ")}`}>
      {h.stage === "action" ? <Say>Действие {h.actionNo}. {voteOn ? "Сначала голос города: нажмите того, кого считаете мафией. Потом — тайный ход своей роли." : "В первом действии голосования нет: только тайный ход своей роли."} Нажимайте молча.</Say>
        : <Say>Голоса разделились поровну: {h.revote.candidates.map(nm).join(" и ")}. Каждый из них говорит одну фразу в свою защиту. Потом все нажимают в пульте: кто из них получит метку.</Say>}
      <div style={{ fontSize: 30, fontWeight: 800, margin: "4px 0" }}>✅ {done} из {live.length}</div>
      {h.stage === "action" && <div style={{ fontSize: 15.5, lineHeight: 1.6, margin: "4px 0 6px" }}>
        {Object.keys(h.roles).filter((id) => live.includes(id) && !ghost(id)).map((id) => {
          const r = h.roles[id], a = h.acts && h.acts[id];
          return <div key={id}><b>{ROLE[r].name}</b> {nm(id)}: {a ? <>{a.vote ? <>голос → <b>{nm(a.vote)}</b>; </> : null}{r === "mafia" && mafsAlive.length > 1 && h.mafiaShooter !== id ? "предлагает цель" : ROLE_TASK[r]} → <b>{nm(a.target)}</b> ✅</> : <span style={{ color: RED, fontWeight: 700 }}>ещё не нажал(а)</span>}</div>;
        })}
      </div>}
      {h.stage === "action" && mafsAlive.length > 1 && h.mafiaShooter && <Line>🔫 Сейчас стреляет <b>{nm(h.mafiaShooter)}</b>, вторая мафия только предлагает цель.</Line>}
      {h.stage === "action" && !mafsAlive.some((x) => h.acts && h.acts[x]) && <Line strong><span style={{ color: RED }}>⏳ Ждём мафию: без выстрела действие не закрыть.</span></Line>}
      {waitIds.length > 0 && <div style={{ background: "#fff4d6", borderRadius: 10, padding: "8px 12px", margin: "8px 0" }}>
        <Line strong>Ещё не нажали: {list(waitIds)}</Line>
        {waitIds.map((id) => <Line key={id}>Если {nm(id)} запутался(лась), подскажи: {h.stage === "revote" ? "нажать одного из двух игроков" : <>{voteOn ? "сначала нажать голос, потом " : ""}{ROLE_HELP[h.roles[id]]}</>}. Карточки — внизу пульта.</Line>)}
      </div>}
      {waitIds.length === 0 && <Line strong>Все нажали — подсчитывай итог.</Line>}
      <Btn bg={GREEN} disabled={busy || h.pending.length > 0} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote")}>Подсчитать итог</Btn>
      <Btn bg="#fff" color={C.ink} style={{ border: `1.5px solid ${C.line}`, fontSize: 14 }} disabled={busy} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote", { force: true })}>Закрыть принудительно (обрыв связи)</Btn>
    </Script>;
  } else if (h.stage === "result" || h.stage === "end") {
    const res = h.result;
    pl.forEach((p) => { tasks[p.id] = { text: "слушает итог, смотрит свой пульт" }; });
    const voteLine = !res.voteHeld ? "В этом действии голосования не было." : res.cityChoice ? `Голосование: больше всех голосов против ${nm(res.cityChoice)} — получает чёрную метку.` : "Голосование: большинства нет — метку никто не получает.";
    now = <>
      {h.stage === "end" && <Block stripe={C.raspberry}><div style={{ textAlign: "center", fontSize: 26, fontWeight: 800 }}>{h.end.winner === "mafia" ? "🔫 Победила мафия" : "🏙 Победил город"}</div>
        <div style={{ textAlign: "center", fontSize: 16, marginTop: 4 }}>Мафия: <b>{list(Object.keys(h.roles).filter((x) => h.roles[x] === "mafia"))}</b>. {h.end.reason || ""}</div></Block>}
      <Script title={h.stage === "end" ? "Конец партии · объяви" : `Итог действия ${h.actionNo} · объяви`}>
        <Say>{voteLine}</Say>
        {res.eliminated.map((e) => <Say key={e.id}>{playerName(e)} выбывает. {playerName(e)} — {ROLE[e.role].name.toLowerCase()}. {playerName(e)}, скажите: «Me han eliminado. Yo era…». Дальше вы говорите, но не голосуете.</Say>)}
        {(res.caught || []).map((e) => <Say key={"c" + e.id}>Поймана мафия: {playerName(e)}! Вторая мафия ещё за столом. {playerName(e)} больше не стреляет и не голосует, но говорит — открыто, как мафия.</Say>)}
        {!res.eliminated.length && !(res.caught || []).length && <Line>Никто не выбыл.</Line>}
        <Say>Каждый смотрит в свой пульт: там видно, что случилось с ним.</Say>
        {h.stage === "result" && <>
          <Say>Сейчас круг {h.circle + 1}: выступления и вопросы.</Say>
          <Btn bg={GREEN} disabled={busy} onClick={() => cmd("circle")}>▶ Начать круг {h.circle + 1}</Btn>
        </>}
        {h.stage === "end" && <><Say>Спасибо за игру! В пульте у каждого — кто был кем и слова партии.</Say><Btn bg={C.raspberry} onClick={reset}>Новая партия</Btn></>}
      </Script>
    </>;
  }

  const table = (
    <Block stripe={C.gold}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}>
        <h2 style={h2}>Стол ведущего</h2>
        <span style={{ fontSize: 12, color: C.inkSoft }}>видишь только ты</span>
      </div>
      <Legend />
      {dealt && <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 6 }}>На карте: два счётчика (раны и подозрения), под ними метки по порядку действий, квадратики — голоса последнего голосования. Внизу карты — что игрок делает сейчас.</div>}
      {dealt && <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 6 }}>🩺 Доктор в этом круге уже защитил: <b>{docCycle.length ? docCycle.map(nm).join(", ") : "никого"}</b>{h.docJoker ? " · вне очереди уже защищал" : ""}. Себя — когда захочет, кроме первого действия; никого два действия подряд.</div>}
      <div className="mf-host-grid" style={{ marginTop: 10 }}>
        {pl.map((p, seat) => (
          <PlayerCard key={p.id} identity={playerIdentity(p, seat)} name={playerName(p)} role={h.roles && h.roles[p.id]} ghost={ghost(p.id)}
            B={dealt ? h.B[p.id] : 0} P={dealt ? h.P[p.id] : 0} dealt={dealt}
            speaking={speaker === p.id} queueNo={h.stage === "circle" ? h.order.indexOf(p.id) + 1 : null}
            pending={(h.stage === "action" || h.stage === "revote") ? (h.pending.includes(p.id) ? "wait" : (h.alive.includes(p.id) ? "done" : null)) : null}
            incoming={incoming[p.id]} gained={gained[p.id]} out={justOut.includes(p.id)}
            candidate={h.stage === "revote" && h.revote.candidates.includes(p.id)}
            marks={dealt ? marksOf(p.id) : []} votes={votesOn[p.id] || 0}
            task={tasks[p.id]}
            onKick={h.stage === "lobby" ? () => cmd("kick", { playerId: p.id }) : null} />
        ))}
      </div>
    </Block>
  );

  // Разговор (30.11): фразы, нажатые на пультах игроков; новые сверху. Сказанное своими словами сюда не попадает.
  const talk = h.talk && h.talk.length > 0 && (
    <Block stripe={C.goldDeep}>
      <h2 style={h2}>💬 Разговор · фразы с пультов ({h.talk.length})</h2>
      <div style={{ fontSize: 13, color: C.inkSoft, marginBottom: 4 }}>Сказанное своими словами сюда не попадает.</div>
      {[...h.talk].reverse().slice(0, 40).map((x, i) => (
        <div key={i} style={{ padding: "5px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 14.5 }}>
          <b>{x.kind === "ask" ? `${nm(x.who)} → ${nm(x.to)}` : x.kind === "answer" ? `${nm(x.who)} отвечает ${nm(x.to)}` : nm(x.who)}</b>
          <span style={{ color: C.inkSoft }}> · круг {x.circle}</span>: <span lang="es">{x.es}</span>
        </div>
      ))}
    </Block>
  );

  const history = h.history && h.history.length > 0 && (
    <Block stripe={C.inkSoft}>
      <h2 style={h2}>📜 История действий</h2>
      {h.history.map((x) => (
        <div key={x.n} style={{ padding: "8px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 14.5, lineHeight: 1.5 }}>
          <b>Действие {x.n}</b> (после круга {x.circle})<br />
          <Badge t="p" size={18} /> защита: {x.protect ? nm(x.protect) : "—"} · <Badge t="w" size={18} /> выстрел: {x.shot ? nm(x.shot) : "—"} · <Badge t="d" size={18} /> детектив: {x.susp ? nm(x.susp) : "—"} · <Badge t="c" size={18} /> город: {x.cityChoice ? nm(x.cityChoice) : (Object.keys(x.votes || {}).length ? "нет большинства" : "без голосования")}
          {x.guesses && Object.keys(x.guesses).length > 0 && <><br />❓ догадки мирных: {Object.keys(x.guesses).map((id) => `${nm(id)} → ${nm(x.guesses[id])}`).join(", ")}</>}
          {x.eliminated.length > 0 && <><br />👻 выбыл: {x.eliminated.map(nm).join(", ")}</>}
          {(x.caught || []).length > 0 && <><br />🎯 поймана мафия: {x.caught.map(nm).join(", ")}</>}
        </div>
      ))}
    </Block>
  );

  return (
    <div className="mf-page mf-host"><div className="mf-wrap">
      {header}{stepper}
      {now}
      {table}
      {roomBlock}
      {talk}
      {history}
      {footer}
    </div></div>
  );
}

// Чёткие метки (Оксана 02.12: картинки меток бледные, ведущему их не видно) — как в «Мафии в классе»
const RED = "#d8342c", BLACK = "#14221d", GREEN = "#1f7a4d", BLUE = "#2f6db5";
function Badge({ t, size = 22 }) {
  const base = { display: "inline-grid", placeItems: "center", width: size, height: size, borderRadius: "50%", fontStyle: "normal", fontWeight: 800, fontSize: Math.round(size * 0.58), fontFamily: "system-ui, sans-serif", lineHeight: 1, verticalAlign: "middle", flexShrink: 0 };
  if (t === "w") return <i title="рана" style={{ ...base, background: RED }} />;
  if (t === "s") return <i title="подозрение" style={{ ...base, background: BLACK }} />;
  if (t === "p") return <i title="защита доктора" style={{ ...base, background: GREEN, color: "#fff" }}>+</i>;
  if (t === "saved") return <span title="выстрел, но доктор спас" style={{ display: "inline-flex", alignItems: "center", gap: 1 }}><span style={{ position: "relative", display: "inline-flex" }}><i style={{ ...base, background: RED, opacity: 0.45 }} /><i style={{ position: "absolute", left: -2, right: -2, top: size / 2 - 1.5, height: 3, background: BLACK, transform: "rotate(-35deg)" }} /></span><i style={{ ...base, background: GREEN, color: "#fff" }}>+</i></span>;
  if (t === "d") return <i title="метка детектива" style={{ ...base, background: BLACK, color: "#fff" }}>D</i>;
  if (t === "c") return <i title="метка города" style={{ ...base, background: BLACK, color: "#fff", borderRadius: 5 }}>C</i>;
  if (t === "v") return <i title="голос" style={{ ...base, width: size * 0.7, height: size * 0.7, borderRadius: 4, border: `3px solid ${BLACK}`, background: "#fff" }} />;
  if (t === "g") return <i title="догадка мирного" style={{ ...base, background: "#fff", border: `2.5px solid ${BLACK}`, color: BLACK }}>?</i>;
  if (t === "q") return <i title="вопрос" style={{ ...base, background: BLUE, color: "#fff" }}>?</i>;
  if (t === "ghost") return <span title="выбыл" style={{ fontSize: size * 0.9 }}>👻</span>;
  return null;
}
function Counters({ B, P }) {
  const one = (t, n, label) => <span title={label} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 14, border: `1.5px solid ${n ? BLACK : "#c9d6cc"}`, background: "#fff", fontWeight: 800, fontSize: 17, color: BLACK }}><Badge t={t} size={18} />{n}</span>;
  return <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 4 }}>{one("w", B || 0, "раны")}{one("s", P || 0, "подозрения")}</div>;
}

const th = { fontSize: 12, color: C.goldDeep, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" };

// ---------- иконки меток (картинки позже нарисуем — меняются здесь) ----------
const MARK = {
  shot: { b: "w", label: "в него стреляют" },
  protect: { b: "p", label: "его защищают" },
  susp: { b: "d", label: "подозрение детектива" },
  vote: { b: "v", label: "голоса города" },
  revote: { b: "v", label: "голоса переголосования" },
  guess: { b: "g", label: "догадки мирных" },
  ask: { b: "q", label: "его спросили" },
};

function Legend() {
  const entries = [["w", "рана"], ["s", "подозрение (счётчик)"], ["p", "защита доктора"], ["saved", "выстрел, но доктор спас"], ["d", "метка детектива"], ["c", "метка города"], ["v", "голос"], ["g", "догадка мирного"], ["q", "вопрос"], ["ghost", "выбыл"]];
  return <div className="mf-legend" style={{ fontSize: 13, gap: "6px 12px" }}>{entries.map(([t, label]) => <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Badge t={t} size={18} /> {label}</span>)}</div>;
}

// Метки на карте (как в классе): рана, защита, выстрел со спасением, D — детектив, C — город
function MarkRow({ marks, votes }) {
  if (!marks.length && !votes) return null;
  return <div style={{ display: "flex", flexWrap: "wrap", gap: 4, justifyContent: "center", marginTop: 6, alignItems: "center" }}>
    {marks.map((t, i) => <Badge key={i} t={t} size={24} />)}
    {votes > 0 && <span title="голоса последнего голосования" style={{ display: "inline-flex", gap: 2, marginLeft: 4 }}>{Array.from({ length: votes }, (_, i) => <Badge key={i} t="v" size={20} />)}</span>}
  </div>;
}

function PlayerCard({ identity, name, role, ghost, B, P, dealt, speaking, queueNo, pending, incoming, gained, out, candidate, onKick, marks = [], votes = 0, task }) {
  const R = role ? ROLE[role] : null;
  return (
    <div className={`mf-host-seat${speaking ? " is-speaking" : ""}${ghost ? " is-ghost" : ""}${candidate ? " is-candidate" : ""}`}>
        <div className="mf-host-status">
          {queueNo ? <span>№ {queueNo}</span> : null}
          {speaking ? <strong>Говорит</strong> : pending === "done" ? <strong>Готов</strong> : pending === "wait" ? <span>Ожидаем</span> : null}
          {onKick && <button onClick={onKick} aria-label={`Убрать игрока: ${name}`}>✕</button>}
        </div>
        <div className="mf-host-portrait">
          <Avatar identity={identity} ghost={ghost} />
        </div>
        <div className="mf-host-name" style={{ fontSize: 17 }}>{name}</div>
        {R && <div className="mf-host-role">{R.name}{ghost ? (role === "mafia" ? " · поймана" : " · фантом") : ""}</div>}
        {dealt && <Counters B={B} P={P} />}
        {dealt && <MarkRow marks={marks} votes={votes} />}
        {(gained && (gained.B || gained.P)) || out ? (
          <div style={{ marginTop: 4, fontSize: 16, fontWeight: 800 }}>
            {gained && gained.B ? <span style={{ color: RED, display: "inline-flex", alignItems: "center", gap: 3 }}>+{gained.B}<Badge t="w" size={18} /></span> : null}
            {gained && gained.P ? <span style={{ color: BLACK, display: "inline-flex", alignItems: "center", gap: 3, marginLeft: 6 }}>+{gained.P}<Badge t="s" size={18} /></span> : null}
            {out ? <span style={{ color: BLACK, marginLeft: 6 }}>👻 Выбыл</span> : null}
          </div>
        ) : null}
        {incoming && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, justifyContent: "center", marginTop: 6 }}>
            {Object.keys(MARK).filter((k) => incoming[k]).map((k) => (
              <span key={k} title={MARK[k].label} style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 15, padding: "2px 7px", borderRadius: 12, background: "#fff", border: `1.5px solid ${BLACK}`, fontWeight: 800, color: BLACK }}>
                <Badge t={MARK[k].b} size={20} />{incoming[k] > 1 ? `×${incoming[k]}` : ""}
              </span>
            ))}
          </div>
        )}
        {task && <div style={{ marginTop: 6, fontSize: 13.5, fontWeight: 700, lineHeight: 1.3, padding: "4px 6px", borderRadius: 8, background: task.ok ? "#e3f6ef" : task.wait ? "#fff4d6" : "#f1f4f1", color: BLACK }}>{task.text}</div>}
    </div>
  );
}

