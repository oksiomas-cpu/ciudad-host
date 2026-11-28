// ============================================================
// «Мафия» · пульт ведущего внутри общего пульта ведущего Ciudad.
// Выбирается в списке игр (картридж «Мафия»). Игроки входят в своём
// обычном пульте игрока по коду комнаты.
// Сервер: api/mafia.js + api/_mafiaEngine.js (такие же копии в symulador_jugadores).
// ============================================================
import React, { useEffect, useState } from "react";

const C = {
  cream: "#FAF3E6", creamDeep: "#F3E8D2", card: "#FFFFFF",
  ink: "#3D2B1F", inkSoft: "#6B5544",
  gold: "#C9A24B", goldDeep: "#A67C2E", goldSoft: "#EBD9A8",
  raspberry: "#A81B3E", raspberryDeep: "#7E1430",
  emerald: "#16795B", emeraldDeep: "#0F5E47", line: "#E6D6B8", ghost: "#8C8C99",
};
const SERIF = "Georgia, 'Iowan Old Style', 'Times New Roman', serif";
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
    <button onClick={onClick} disabled={disabled} style={{ background: disabled ? "#D8CBB4" : bg, color, border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 16, fontWeight: 600, cursor: disabled ? "default" : "pointer", fontFamily: SERIF, width: "100%", marginTop: 10, ...style }}>{children}</button>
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

  const wrap = { minHeight: "100vh", background: `radial-gradient(120% 80% at 50% 0%, ${C.cream} 0%, ${C.creamDeep} 100%)`, fontFamily: SERIF, color: C.ink, padding: "18px 14px 60px", boxSizing: "border-box" };
  const maxw = { maxWidth: 620, margin: "0 auto" };
  const header = (
    <div style={{ textAlign: "center", marginBottom: 14 }}>
      <div style={{ fontSize: 12, letterSpacing: "2px", color: C.goldDeep, fontWeight: 600 }}>LA CIUDAD DE LOS SENTIDOS</div>
      <div style={{ fontSize: 26, fontWeight: 700 }}>🎭 Мафия · Пульт ведущего</div>
      {h && h.size > 0 && <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 2 }}>{h.size} игроков · мафии нужно выбить {h.mafiaNeeds} · город ловит мафию тремя 🔍</div>}
    </div>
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
    <div style={wrap}><div style={maxw}>
      {header}{stepper}
      <Block stripe={C.raspberry}>
        <h2 style={h2}>🎮 Комната Zoom-игры</h2>
        <p style={pHint}>Создай комнату — получишь код. Игроки вводят его в своём пульте игрока, как в других играх. Составы: 3, 5 или 7 игроков.</p>
        <Btn bg={C.raspberry} disabled={busy} onClick={() => create(false)}>{busy ? "Создаю..." : "✦ Создать комнату"}</Btn>
        {err && <p style={{ ...pHint, color: C.raspberry }}>{err}</p>}
      </Block>
      <Block stripe={C.gold}>
        <h2 style={h2}>🎭 Пробная партия с ботами</h2>
        <p style={pHint}>Чтобы посмотреть игру одной: ты — один из игроков, остальные — боты, которые сами выступают и нажимают. Ведёшь здесь, свой пульт игрока откроешь кнопкой.</p>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {[3, 5, 7].map((n) => <button key={n} onClick={() => setSize(n)} style={{ flex: 1, padding: 10, borderRadius: 10, border: `1.5px solid ${size === n ? C.gold : C.line}`, background: size === n ? C.goldSoft : "#fff", fontFamily: SERIF, fontSize: 15, cursor: "pointer" }}>{n} игроков</button>)}
        </div>
        <Btn bg={C.goldDeep} disabled={busy} onClick={() => create(true)}>Начать пробную партию</Btn>
      </Block>
      {footer}
    </div></div>
  );
  if (!h) return <div style={wrap}><div style={maxw}>{header}<Block stripe={C.gold}>Загружаю комнату {conn.code}…</Block></div></div>;

  const pl = h.stage === "lobby" ? lobby : h.players;
  const nm = (id) => (pl.find((p) => p.id === id) || {}).name || "?";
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
      if (r === "mafia") add(a.target, "shot");
      if (r === "doctor") add(a.target, "protect");
      if (r === "detective") add(a.target, "susp");
      if (r === "civil") add(a.target, "guess");
    });
    Object.values(h.revotes || {}).forEach((t) => add(t, "revote"));
  } else if (showLast) {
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

  const table = (
    <Block stripe={C.gold}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}>
        <h2 style={h2}>🃏 Стол ведущего</h2>
        <span style={{ fontSize: 12, color: C.inkSoft }}>видишь только ты</span>
      </div>
      <Legend />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(165px, 1fr))", gap: 10, marginTop: 10 }}>
        {pl.map((p) => (
          <PlayerCard key={p.id} name={p.name} role={h.roles && h.roles[p.id]} ghost={ghost(p.id)}
            B={dealt ? h.B[p.id] : 0} P={dealt ? h.P[p.id] : 0} dealt={dealt}
            speaking={speaker === p.id} queueNo={h.stage === "circle" ? h.order.indexOf(p.id) + 1 : null}
            pending={(h.stage === "action" || h.stage === "revote") ? (h.pending.includes(p.id) ? "wait" : (h.alive.includes(p.id) ? "done" : null)) : null}
            incoming={incoming[p.id]} gained={gained[p.id]} out={justOut.includes(p.id)}
            candidate={h.stage === "revote" && h.revote.candidates.includes(p.id)}
            onKick={h.stage === "lobby" ? () => cmd("kick", { playerId: p.id }) : null} />
        ))}
      </div>
    </Block>
  );

  // ---------- что делать сейчас (одна кнопка) ----------
  let now = null;
  const NowBox = ({ icon, title, children }) => (
    <Block stripe={C.emerald}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ fontSize: 40 }}>{icon}</div>
        <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.25 }}>{title}</div>
      </div>
      {errBox}
      {children}
    </Block>
  );
  if (h.stage === "lobby") {
    const n = pl.length;
    now = <NowBox icon="🚪" title={`Лобби · вошли ${n}`}>
      <Btn bg={C.emerald} disabled={busy || ![3, 5, 7].includes(n)} onClick={() => cmd("start")}>{[3, 5, 7].includes(n) ? "▶ Круг 1 · визитки" : "Нужно 3, 5 или 7"}</Btn>
    </NowBox>;
  } else if (h.stage === "circle") {
    now = <NowBox icon={h.circleDone ? "✅" : "🎤"} title={h.circleDone ? `Круг ${h.circle}: все выступили` : `Круг ${h.circle} · говорит ${nm(speaker)}`}>
      {!h.circleDone && <Btn bg={C.emerald} disabled={busy} onClick={() => cmd("next")}>Следующий ▶</Btn>}
      {h.circleDone && h.circle === 1 && <Btn bg={C.raspberry} disabled={busy} onClick={() => cmd("deal")}>🎲 Ранжир — раздать роли</Btn>}
      {h.circleDone && h.circle >= 2 && <Btn bg={C.raspberry} disabled={busy} onClick={() => cmd("act_start")}>👁 Действие {h.actionNo + 1} — глаза в пульт</Btn>}
    </NowBox>;
  } else if (h.stage === "roles") {
    now = <NowBox icon="🎲" title="Роли разданы">
      <Btn bg={C.emerald} disabled={busy} onClick={() => cmd("circle")}>▶ Круг 2 · «я не мафия»</Btn>
    </NowBox>;
  } else if (h.stage === "action" || h.stage === "revote") {
    const live = h.alive, done = live.length - h.pending.length;
    now = <NowBox icon={h.stage === "action" ? "👁" : "⚖️"} title={<>{h.stage === "action" ? `Действие ${h.actionNo}` : `Переголосование: ${h.revote.candidates.map(nm).join(" / ")}`}<div style={{ fontSize: 30, marginTop: 4 }}>✅ {done} / {live.length}</div></>}>
      <Btn bg={C.emerald} disabled={busy || h.pending.length > 0} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote")}>Подсчитать итог</Btn>
      <Btn bg="#fff" color={C.ink} style={{ border: `1.5px solid ${C.line}`, fontSize: 14 }} disabled={busy} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote", { force: true })}>Закрыть принудительно (обрыв связи)</Btn>
    </NowBox>;
  } else if (h.stage === "result" || h.stage === "end") {
    now = <>
      {h.stage === "end" && <Block stripe={C.raspberry}><div style={{ textAlign: "center", fontSize: 44 }}>{h.end.winner === "mafia" ? "🔫" : "🏙"}</div><div style={{ textAlign: "center", fontSize: 24, fontWeight: 700 }}>{h.end.winner === "mafia" ? "Победила мафия" : "Победил город"}</div></Block>}
      <NowBox icon="📣" title="Объяви всем">
        <div style={{ fontSize: 22, lineHeight: 1.5, marginTop: 8 }}>
          <div>🗳 {!h.result.voteHeld ? "—" : h.result.cityChoice ? <b>{nm(h.result.cityChoice)}</b> : "нет большинства"}</div>
          {h.result.eliminated.map((e) => <div key={e.id}>👻 <b>{e.name}</b> {ROLE[e.role].icon} {ROLE[e.role].name}</div>)}
        </div>
        {h.stage === "result" && <Btn bg={C.emerald} disabled={busy} onClick={() => cmd("circle")}>▶ Круг {h.circle + 1} · вопросы</Btn>}
        {h.stage === "end" && <Btn bg={C.raspberry} onClick={reset}>Новая партия</Btn>}
      </NowBox>
    </>;
  }

  const history = h.history && h.history.length > 0 && (
    <Block stripe={C.inkSoft}>
      <h2 style={h2}>📜 История действий</h2>
      {h.history.map((x) => (
        <div key={x.n} style={{ padding: "8px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 14.5, lineHeight: 1.5 }}>
          <b>Действие {x.n}</b> (после круга {x.circle})<br />
          🛡 {x.protect ? nm(x.protect) : "—"} · 🎯 {x.shot ? nm(x.shot) : "—"} · 🔍 {x.susp ? nm(x.susp) : "—"} · 🗳 {x.cityChoice ? nm(x.cityChoice) : (Object.keys(x.votes || {}).length ? "нет большинства" : "без голосования")}
          {x.guesses && Object.keys(x.guesses).length > 0 && <><br />❓ догадки мирных: {Object.keys(x.guesses).map((id) => `${nm(id)} → ${nm(x.guesses[id])}`).join(", ")}</>}
          {x.eliminated.length > 0 && <><br />👻 выбыл: {x.eliminated.map(nm).join(", ")}</>}
        </div>
      ))}
    </Block>
  );

  return (
    <div style={wrap}><div style={maxw}>
      {header}{stepper}
      {roomBlock}
      {now}
      {table}
      {history}
      {footer}
    </div></div>
  );
}

const th = { fontSize: 12, color: C.goldDeep, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" };

// ---------- иконки меток (картинки позже нарисуем — меняются здесь) ----------
const MARK = {
  shot: { icon: "🎯", label: "выстрел", color: C.raspberry },
  protect: { icon: "🛡", label: "защита", color: C.emerald },
  susp: { icon: "🔍", label: "подозрение", color: C.goldDeep },
  vote: { icon: "🗳", label: "голос города", color: C.ink },
  revote: { icon: "⚖️", label: "переголос", color: C.ink },
  guess: { icon: "❓", label: "догадка мирного", color: C.inkSoft },
  ask: { icon: "💬", label: "вопрос", color: C.inkSoft },
};

function Legend() {
  const it = (icon, label) => <span key={label} style={{ whiteSpace: "nowrap" }}><span style={{ fontSize: 17 }}>{icon}</span> {label}</span>;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", fontSize: 12.5, color: C.inkSoft, marginTop: 6 }}>
      {it("💥", "рана")}{it("🔍", "подозрение")}{it("🎯", "выстрел")}{it("🛡", "защита")}{it("🗳", "голос")}{it("❓", "догадка")}{it("👻", "фантом")}
    </div>
  );
}

// Шкала до выбывания: 3 ячейки, заполняются 💥 и 🔍
function Pips({ B, P, mafia }) {
  const cells = [];
  for (let i = 0; i < B; i++) cells.push("💥");
  for (let i = 0; i < P; i++) cells.push("🔍");
  while (cells.length < 3) cells.push(null);
  return (
    <div style={{ display: "flex", gap: 4, justifyContent: "center", margin: "6px 0 2px" }} title={mafia ? "мафию ловят тремя 🔍" : "выбывает: 💥 и всего 3"}>
      {cells.map((c, i) => (
        <span key={i} style={{ width: 30, height: 30, borderRadius: 8, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 18, background: c ? (c === "💥" ? "#FBE3E9" : "#FFF3D6") : C.cream, border: `1.5px ${c ? "solid" : "dashed"} ${c ? (c === "💥" ? C.raspberry : C.gold) : C.line}` }}>{c || ""}</span>
      ))}
    </div>
  );
}

function PlayerCard({ name, role, ghost, B, P, dealt, speaking, queueNo, pending, incoming, gained, out, candidate, onKick }) {
  const R = role ? ROLE[role] : null;
  const band = ghost ? C.ghost : R ? R.color : C.line;
  return (
    <div style={{
      position: "relative", background: ghost ? "#F1F1F4" : "#fff", borderRadius: 14, overflow: "hidden",
      border: `${speaking || candidate || out ? 3 : 1.5}px solid ${out ? C.ghost : speaking ? C.raspberry : candidate ? C.gold : C.line}`,
      boxShadow: speaking ? "0 0 0 4px rgba(168,27,62,0.15)" : "0 2px 8px rgba(61,43,31,0.06)", opacity: ghost && !out ? 0.75 : 1,
    }}>
      <div style={{ height: 8, background: band }} />
      <div style={{ padding: "8px 10px 10px", textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 22 }}>
          <span style={{ fontSize: 13, color: C.inkSoft, fontWeight: 700 }}>{queueNo ? `#${queueNo}` : ""}</span>
          <span style={{ fontSize: 20 }}>{speaking ? "🎤" : pending === "done" ? "✅" : pending === "wait" ? "⏳" : ""}</span>
          {onKick && <button onClick={onKick} title="Убрать" style={{ background: "none", border: "none", color: C.inkSoft, cursor: "pointer", fontSize: 15 }}>✕</button>}
        </div>
        <div style={{ fontSize: 44, lineHeight: 1.1 }}>{ghost ? "👻" : R ? R.icon : "🎭"}</div>
        <div style={{ fontSize: 17, fontWeight: 800, color: ghost ? C.ghost : C.ink, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
        {R && <div style={{ fontSize: 12, fontWeight: 700, color: band, letterSpacing: 0.5, textTransform: "uppercase" }}>{R.name}</div>}
        {dealt && <Pips B={B} P={P} mafia={role === "mafia"} />}
        {(gained && (gained.B || gained.P)) || out ? (
          <div style={{ marginTop: 4, fontSize: 16, fontWeight: 800 }}>
            {gained && gained.B ? <span style={{ color: C.raspberry }}>+💥 </span> : null}
            {gained && gained.P ? <span style={{ color: C.goldDeep }}>+{gained.P > 1 ? gained.P : ""}🔍 </span> : null}
            {out ? <span style={{ color: C.ghost }}>👻 выбыл</span> : null}
          </div>
        ) : null}
        {incoming && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, justifyContent: "center", marginTop: 6 }}>
            {Object.keys(MARK).filter((k) => incoming[k]).map((k) => (
              <span key={k} title={MARK[k].label} style={{ fontSize: 15, padding: "2px 7px", borderRadius: 12, background: C.cream, border: `1px solid ${C.line}`, fontWeight: 700, color: MARK[k].color }}>
                {MARK[k].icon}{incoming[k] > 1 ? `×${incoming[k]}` : ""}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
