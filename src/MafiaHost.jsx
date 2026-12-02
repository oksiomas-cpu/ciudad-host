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
  // Как в «Мафии на уроке» (Оксана 01.12): на карте ведущего видно всё — раны, защиты, спас, метки детектива (D) и города (C), голоса квадратиками
  const marksOf = (pid) => { const out = []; (h.history || []).forEach((x) => {
    if (x.shot === pid) out.push(x.protect === pid ? "saved" : "w"); else if (x.protect === pid) out.push("p");
    if (x.susp === pid && x.protect !== pid) out.push("d");
    if (x.cityChoice === pid && x.protect !== pid) out.push("c"); }); return out; };
  const lastH = h.history && h.history.length ? h.history[h.history.length - 1] : null;
  const votesOn = {}; if (lastH && lastH.votes) Object.values(lastH.votes).forEach((t) => { if (t) votesOn[t] = (votesOn[t] || 0) + 1; });
  const docCycle = (h.docCycle || []).filter((x) => (h.alive || []).includes(x));

  const table = (
    <Block stripe={C.gold}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}>
        <h2 style={h2}>Стол ведущего</h2>
        <span style={{ fontSize: 12, color: C.inkSoft }}>видишь только ты</span>
      </div>
      <Legend />
      {dealt && <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 6 }}>Под счётчиками — метки по порядку действий: рана, зачёркнутая рана + щит (доктор спас), щит (защита), D — детектив, C — город; квадратики — голоса последнего голосования.</div>}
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
        {icon && <div style={{ fontSize: 40, flexShrink: 0 }}>{icon}</div>}
        <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.25 }}>{title}</div>
      </div>
      {errBox}
      {children}
    </Block>
  );
  if (h.stage === "lobby") {
    const n = pl.length;
    now = <NowBox icon="🚪" title={`Лобби · вошли ${n}`}>
      <Btn bg={C.emerald} disabled={busy || !(n >= 3 && n <= 7)} onClick={() => cmd("start")}>{n >= 3 && n <= 7 ? "▶ Круг 1 · визитки" : "Нужно от 3 до 7 игроков"}</Btn>
    </NowBox>;
  } else if (h.stage === "circle") {
    const speakerSeat = pl.findIndex((player) => player.id === speaker);
    now = <NowBox icon={h.circleDone ? "✅" : speakerSeat >= 0 ? <Avatar identity={playerIdentity(pl[speakerSeat], speakerSeat)} ghost={ghost(speaker)} /> : null}
      title={h.circleDone ? `Круг ${h.circle}: все выступили` : `Круг ${h.circle} · говорит ${nm(speaker)}`}>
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
      {h.stage === "action" && (() => {
        const mafs = Object.keys(h.roles || {}).filter((x) => h.roles[x] === "mafia" && live.includes(x));
        const anyMaf = mafs.some((x) => h.acts && h.acts[x]);
        return <div style={{ fontSize: 15, margin: "6px 0" }}>
          {mafs.length > 1 && h.mafiaShooter && <div>🔫 Стреляет по очереди: <b>{nm(h.mafiaShooter)}</b>{mafs.filter((x) => x !== h.mafiaShooter).map((x) => <span key={x}> · {nm(x)} предлагает: <b>{h.acts && h.acts[x] ? nm(h.acts[x].target) : "—"}</b></span>)}</div>}
          {!anyMaf && <div style={{ color: C.raspberry, fontWeight: 700 }}>⏳ Ждём мафию: без выстрела действие не закрыть</div>}
        </div>;
      })()}
      <Btn bg={C.emerald} disabled={busy || h.pending.length > 0} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote")}>Подсчитать итог</Btn>
      <Btn bg="#fff" color={C.ink} style={{ border: `1.5px solid ${C.line}`, fontSize: 14 }} disabled={busy} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote", { force: true })}>Закрыть принудительно (обрыв связи)</Btn>
    </NowBox>;
  } else if (h.stage === "result" || h.stage === "end") {
    now = <>
      {h.stage === "end" && <Block stripe={C.raspberry}><div style={{ textAlign: "center" }}><Art name={h.end.winner === "mafia" ? "role-mafia" : "role-civil"} size={64} /></div><div style={{ textAlign: "center", fontSize: 24, fontWeight: 700 }}>{h.end.winner === "mafia" ? "Победила мафия" : "Победил город"}</div></Block>}
      <NowBox icon="📣" title="Объяви всем">
        <div style={{ fontSize: 22, lineHeight: 1.5, marginTop: 8 }}>
          <div><Art name="mark-vote" /> {!h.result.voteHeld ? "—" : h.result.cityChoice ? <b>{nm(h.result.cityChoice)}</b> : "нет большинства"}</div>
          {h.result.eliminated.map((e) => <div key={e.id}><Art name="role-ghost" /> <b>{playerName(e)}</b> <Art name={`role-${e.role}`} /> {ROLE[e.role].name}</div>)}
          {(h.result.caught || []).map((e) => <div key={"c" + e.id} style={{ fontWeight: 800 }}><Art name="role-mafia" /> Поймана мафия: <b>{playerName(e)}</b>! Вторая мафия ещё за столом.</div>)}
        </div>
        {h.stage === "result" && <Btn bg={C.emerald} disabled={busy} onClick={() => cmd("circle")}>▶ Круг {h.circle + 1} · вопросы</Btn>}
        {h.stage === "end" && <Btn bg={C.raspberry} onClick={reset}>Новая партия</Btn>}
      </NowBox>
    </>;
  }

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
          <Art name="mark-shield" size={21} /> {x.protect ? nm(x.protect) : "—"} · <Art name="mark-wound" size={21} /> {x.shot ? nm(x.shot) : "—"} · <Art name="mark-suspect" size={21} /> {x.susp ? nm(x.susp) : "—"} · <Art name="mark-vote" size={21} /> {x.cityChoice ? nm(x.cityChoice) : (Object.keys(x.votes || {}).length ? "нет большинства" : "без голосования")}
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
      {roomBlock}
      {now}
      {table}
      {talk}
      {history}
      {footer}
    </div></div>
  );
}

const th = { fontSize: 12, color: C.goldDeep, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" };

// ---------- иконки меток (картинки позже нарисуем — меняются здесь) ----------
const MARK = {
  shot: { icon: "mark-wound", label: "выстрел", color: C.raspberry },
  protect: { icon: "mark-shield", label: "защита", color: C.emerald },
  susp: { icon: "mark-suspect", label: "подозрение", color: C.goldDeep },
  vote: { icon: "mark-vote", label: "голос города", color: C.ink },
  revote: { icon: "mark-revote", label: "переголос", color: C.ink },
  guess: { icon: "mark-guess", label: "догадка мирного", color: C.inkSoft },
  ask: { icon: "mark-question", label: "вопрос", color: C.inkSoft },
};

function Legend() {
  const entries = [["mark-wound", "рана"], ...Object.values(MARK).map(({ icon, label }) => [icon, label]), ["role-ghost", "фантом"]];
  return <div className="mf-legend">{entries.map(([icon, label]) => <span key={label}><Art name={icon} size={20} /> {label}</span>)}</div>;
}

// Метки на карте (как в классе): рана, защита, выстрел со спасением, D — детектив, C — город
function MarkRow({ marks, votes }) {
  const badge = (txt, sq) => <i style={{ display: "inline-grid", placeItems: "center", width: 22, height: 22, borderRadius: sq ? 5 : "50%", background: C.ink, color: "#fff", fontStyle: "normal", font: "800 12px system-ui, sans-serif" }}>{txt}</i>;
  if (!marks.length && !votes) return null;
  return <div style={{ display: "flex", flexWrap: "wrap", gap: 3, justifyContent: "center", marginTop: 5, alignItems: "center" }}>
    {marks.map((t, i) => <span key={i} title={{ w: "рана", saved: "выстрел, но доктор спас", p: "доктор защитил", d: "метка детектива", c: "метка города" }[t]}>
      {t === "w" ? <Art name="mark-wound" size={22} /> : t === "saved" ? <span style={{ display: "inline-flex", position: "relative" }}><span style={{ opacity: 0.6, position: "relative" }}><Art name="mark-wound" size={22} /><i style={{ position: "absolute", left: -1, right: -1, top: 10, height: 2.5, background: C.ink, transform: "rotate(-35deg)" }} /></span><Art name="mark-shield" size={22} /></span> : t === "p" ? <Art name="mark-shield" size={22} /> : badge(t === "d" ? "D" : "C", t === "c")}</span>)}
    {votes > 0 && <span title="голоса последнего голосования" style={{ display: "inline-flex", gap: 2, marginLeft: 4 }}>{Array.from({ length: votes }, (_, i) => <i key={i} style={{ width: 11, height: 11, border: `2px solid ${C.inkSoft}`, borderRadius: 3, display: "inline-block" }} />)}</span>}
  </div>;
}

function PlayerCard({ identity, name, role, ghost, B, P, dealt, speaking, queueNo, pending, incoming, gained, out, candidate, onKick, marks = [], votes = 0 }) {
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
          {R && <Art name={`role-${role}`} size={34} />}
        </div>
        <div className="mf-host-name">{name}</div>
        {R && <div className="mf-host-role">{R.name}{ghost ? (role === "mafia" ? " · поймана" : " · фантом") : ""}</div>}
        {dealt && <Marks wounds={B} suspicions={P} />}
        {dealt && <MarkRow marks={marks} votes={votes} />}
        {(gained && (gained.B || gained.P)) || out ? (
          <div style={{ marginTop: 4, fontSize: 16, fontWeight: 800 }}>
            {gained && gained.B ? <span style={{ color: C.raspberry }}>+{gained.B}<Art name="mark-wound" size={20} /></span> : null}
            {gained && gained.P ? <span style={{ color: C.goldDeep }}>+{gained.P}<Art name="mark-suspect" size={20} /></span> : null}
            {out ? <span style={{ color: C.ghost }}><Art name="role-ghost" size={20} /> Выбыл</span> : null}
          </div>
        ) : null}
        {incoming && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, justifyContent: "center", marginTop: 6 }}>
            {Object.keys(MARK).filter((k) => incoming[k]).map((k) => (
              <span key={k} title={MARK[k].label} style={{ fontSize: 15, padding: "2px 7px", borderRadius: 12, background: C.cream, border: `1px solid ${C.line}`, fontWeight: 700, color: MARK[k].color }}>
                <Art name={MARK[k].icon} size={22} />{incoming[k] > 1 ? `×${incoming[k]}` : ""}
              </span>
            ))}
          </div>
        )}
    </div>
  );
}

