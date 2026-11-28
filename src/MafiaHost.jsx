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
  detective: { name: "Детектив", icon: "🔍", color: C.goldDeep },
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
        <div style={{ fontSize: 44, fontWeight: 800, letterSpacing: 8, color: C.raspberry, margin: "4px 0" }}>{conn.code}</div>
        <div style={{ fontSize: 13, color: C.inkSoft }}>Игроки: пульт игрока → «живая игра» → этот код.</div>
      </div>
      {myPultLink && (
        <a href={myPultLink} target="_blank" rel="noreferrer" style={{ display: "block", textAlign: "center", marginTop: 10, padding: 12, borderRadius: 10, background: C.goldSoft, color: C.ink, fontWeight: 700, textDecoration: "none" }}>👤 Открыть мой пульт игрока (пробная партия)</a>
      )}
    </Block>
  );

  // ---------- стол ведущего: роли и метки ----------
  const table = (
    <Block stripe={C.gold}>
      <h2 style={h2}>🃏 Стол ведущего — видишь только ты</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto auto", gap: "6px 12px", alignItems: "center", marginTop: 8, fontSize: 15 }}>
        <span style={th}>Игрок</span><span style={th}>Роль</span><span style={{ ...th, textAlign: "center" }}>💥</span><span style={{ ...th, textAlign: "center" }}>🔍</span>
        {pl.map((p) => {
          const r = h.roles && h.roles[p.id];
          return (
            <React.Fragment key={p.id}>
              <span style={{ fontWeight: 700, color: ghost(p.id) ? C.ghost : C.ink }}>
                {ghost(p.id) ? "👻 " : ""}{p.name}
                {h.stage === "lobby" && <button onClick={() => cmd("kick", { playerId: p.id })} title="Убрать" style={{ background: "none", border: "none", color: C.inkSoft, cursor: "pointer", marginLeft: 6 }}>✕</button>}
              </span>
              <span style={{ color: r ? ROLE[r].color : C.inkSoft, fontWeight: r ? 700 : 400 }}>{r ? `${ROLE[r].icon} ${ROLE[r].name}` : "— после Ранжира"}</span>
              <span style={{ textAlign: "center", fontWeight: 700 }}>{dealt ? h.B[p.id] : "·"}</span>
              <span style={{ textAlign: "center", fontWeight: 700 }}>{dealt ? h.P[p.id] : "·"}</span>
            </React.Fragment>
          );
        })}
      </div>
      <p style={{ ...pHint, marginTop: 10 }}>💥 — выстрелы мафии. 🔍 — подозрения: детектива и города (большинство голосов). Выбывает: 💥 ≥ 1 и 💥 + 🔍 ≥ 3. Мафия поймана: 🔍 у мафии = 3.</p>
      {h.stage === "lobby" && <p style={pHint}>Вошли {pl.length}/7.</p>}
    </Block>
  );

  // ---------- что делать сейчас ----------
  let now = null;
  if (h.stage === "lobby") {
    const n = pl.length;
    now = <Block stripe={C.emerald}>
      <h2 style={h2}>Сейчас: лобби</h2>
      <p style={pHint}>Ждём игроков. Начать можно при 3, 5 или 7.</p>
      {errBox}
      <Btn bg={C.emerald} disabled={busy || ![3, 5, 7].includes(n)} onClick={() => cmd("start")}>{[3, 5, 7].includes(n) ? "▶ Круг 1 · визитки" : `Вошли ${n} — нужно 3, 5 или 7`}</Btn>
    </Block>;
  } else if (h.stage === "circle") {
    const sp = h.order[h.speakerIdx];
    now = <Block stripe={C.emerald}>
      <h2 style={h2}>Сейчас: круг {h.circle}{h.circle === 1 ? " · визитки (ролей ещё нет)" : h.circle === 2 ? " · «я не мафия, потому что…»" : " · вопросы"}</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
        {h.order.map((id, i) => <span key={id} style={{ padding: "5px 10px", borderRadius: 20, fontSize: 14, background: i === h.speakerIdx ? C.raspberry : i < h.speakerIdx ? C.creamDeep : "#fff", color: i === h.speakerIdx ? "#fff" : i < h.speakerIdx ? C.inkSoft : C.ink, border: `1px solid ${C.line}` }}>{i + 1}. {ghost(id) ? "👻 " : ""}{nm(id)}</span>)}
      </div>
      <div style={{ marginTop: 10, fontSize: 18, fontWeight: 700 }}>{h.circleDone ? "Все выступили." : `🎤 Говорит: ${nm(sp)}${h.roles[sp] ? ` (${ROLE[h.roles[sp]].name})` : ""}`}</div>
      {Object.keys(h.asks).length > 0 && <div style={{ marginTop: 8 }}>{Object.keys(h.asks).map((a) => <div key={a} style={{ fontSize: 14.5 }}>❓ {nm(a)} → {nm(h.asks[a].to)}{h.asks[a].text ? `: ${h.asks[a].text}` : " (устно)"}</div>)}</div>}
      {errBox}
      {!h.circleDone && <Btn bg={C.emerald} disabled={busy} onClick={() => cmd("next")}>Следующий ▶</Btn>}
      {h.circleDone && h.circle === 1 && <Btn bg={C.raspberry} disabled={busy} onClick={() => cmd("deal")}>🎲 Ранжир — раздать роли</Btn>}
      {h.circleDone && h.circle >= 2 && <Btn bg={C.raspberry} disabled={busy} onClick={() => cmd("act_start")}>▶ Действие {h.actionNo + 1}: все опускают глаза в пульт</Btn>}
    </Block>;
  } else if (h.stage === "roles") {
    now = <Block stripe={C.emerald}>
      <h2 style={h2}>Сейчас: Ранжир</h2>
      <p style={pHint}>Роли разданы случайно и ушли на пульты: каждый видит только свою. Все роли — в столе ведущего ниже.</p>
      <Btn bg={C.emerald} disabled={busy} onClick={() => cmd("circle")}>▶ Круг 2 · «я не мафия»</Btn>
    </Block>;
  } else if (h.stage === "action" || h.stage === "revote") {
    const live = h.alive, done = live.length - h.pending.length;
    now = <Block stripe={C.emerald}>
      <h2 style={h2}>{h.stage === "action" ? `Сейчас: действие ${h.actionNo}` : "Сейчас: переголосование"} · нажали {done} из {live.length}</h2>
      {h.stage === "action" && h.actionNo === 1 && <p style={pHint}>В первом действии голосования нет — только тайные ходы.</p>}
      {h.stage === "revote" && <p style={pHint}>Поровну голосов у: <b>{h.revote.candidates.map(nm).join(", ")}</b>. Каждый говорит одну фразу в свою защиту, потом все переголосовывают только между ними.</p>}
      <div style={{ marginTop: 8 }}>
        {live.map((id) => {
          const a = h.acts[id], r = h.roles[id];
          const verb = r === "mafia" ? "стреляет в" : r === "doctor" ? "защищает" : r === "detective" ? "подозревает" : "считает мафией";
          return <div key={id} style={{ padding: "4px 0", fontSize: 15 }}>
            {h.pending.includes(id) ? "⏳" : "✅"} <b>{nm(id)}</b> <span style={{ color: ROLE[r].color }}>{ROLE[r].icon}</span>
            {a && <span style={{ color: C.inkSoft }}> · {a.vote ? `голос → ${nm(a.vote)} · ` : ""}{verb} {nm(a.target)}</span>}
            {h.stage === "revote" && h.revotes[id] && <span style={{ color: C.inkSoft }}> · переголос → {nm(h.revotes[id])}</span>}
          </div>;
        })}
      </div>
      {errBox}
      <Btn bg={C.emerald} disabled={busy || h.pending.length > 0} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote")}>Подсчитать итог</Btn>
      <Btn bg="#fff" color={C.ink} style={{ border: `1.5px solid ${C.line}` }} disabled={busy} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote", { force: true })}>Закрыть принудительно (обрыв связи)</Btn>
    </Block>;
  } else if (h.stage === "result" || h.stage === "end") {
    const last = h.history[h.history.length - 1];
    now = <>
      {h.stage === "end" && <Block stripe={C.raspberry}><div style={{ textAlign: "center", fontSize: 24, fontWeight: 700 }}>{h.end.winner === "mafia" ? "🔫 Победила мафия" : "🏙 Победил город"}</div><p style={{ ...pHint, textAlign: "center" }}>{h.end.reason}. Всем на пультах открылись роли и вся история.</p></Block>}
      <Block stripe={C.emerald}>
        <h2 style={h2}>📣 Объяви всем</h2>
        <div style={{ fontSize: 17, lineHeight: 1.6 }}>
          {!h.result.voteHeld ? "Голосования не было." : h.result.cityChoice ? <>Город выбрал: <b>{nm(h.result.cityChoice)}</b></> : "Большинства нет — метки города нет."}
          {h.result.eliminated.map((e) => <div key={e.id}>👻 Выбывает <b>{e.name}</b> — {ROLE[e.role].name}. Теперь фантом: говорит, но не отмечает.</div>)}
          {!h.result.eliminated.length && <div>Никто не выбыл.</div>}
        </div>
        {last && <p style={{ ...pHint, marginTop: 8 }}>Только для тебя: 🩺 защита — {last.protect ? nm(last.protect) : "—"} · 🔫 выстрел — {last.shot ? nm(last.shot) : "—"} · 🔍 детектив — {last.susp ? nm(last.susp) : "—"}</p>}
        {h.stage === "result" && <Btn bg={C.emerald} disabled={busy} onClick={() => cmd("circle")}>▶ Круг {h.circle + 1} · вопросы</Btn>}
        {h.stage === "end" && <Btn bg={C.raspberry} onClick={reset}>Новая партия</Btn>}
      </Block>
    </>;
  }

  const history = h.history && h.history.length > 0 && (
    <Block stripe={C.inkSoft}>
      <h2 style={h2}>📜 История действий</h2>
      {h.history.map((x) => (
        <div key={x.n} style={{ padding: "8px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 14.5, lineHeight: 1.5 }}>
          <b>Действие {x.n}</b> (после круга {x.circle})<br />
          🩺 {x.protect ? nm(x.protect) : "—"} · 🔫 {x.shot ? nm(x.shot) : "—"} · 🔍 {x.susp ? nm(x.susp) : "—"} · 🗳 {x.cityChoice ? nm(x.cityChoice) : (Object.keys(x.votes || {}).length ? "нет большинства" : "без голосования")}
          {x.guesses && Object.keys(x.guesses).length > 0 && <><br />🏠 догадки мирных: {Object.keys(x.guesses).map((id) => `${nm(id)} → ${nm(x.guesses[id])}`).join(", ")}</>}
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
