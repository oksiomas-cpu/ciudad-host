// ============================================================
// «Мафия» · пульт ведущего внутри общего пульта ведущего Ciudad.
// Выбирается в списке игр (картридж «Мафия»). Игроки входят в своём
// обычном пульте игрока по коду комнаты.
// Сервер: api/mafia.js + api/_mafiaEngine.js (такие же копии в symulador_jugadores).
// ============================================================
import React, { useEffect, useState } from "react";
import { Art, Avatar, Marks, playerIdentity } from "./mafia-ui.jsx";

// номер круга на экране: визитки без номера, дальше круг N = действие N (внутренний круг 2 → «Круг 1»)
const rnEs = (c) => (c === 1 ? "Presentaciones" : `Ronda ${c - 1}`);
const rnRu = (c) => (c === 1 ? "Визитки" : `Круг ${c - 1}`);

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

// «A o B»; перед словом на o-/ho- по-испански «u»
function oEs(names) { return names.reduce((acc, x, i) => i === 0 ? x : `${acc} ${/^h?o/i.test(x) ? "u" : "o"} ${x}`, ""); }

const STEPS = [
  { id: "lobby", label: "Entrada", ru: "сбор игроков" }, { id: "c1", label: "Presentaciones", ru: "визитки" }, { id: "roles", label: "Roles", ru: "раздача ролей" },
  { id: "c2", label: "Ronda 1 · «No soy de la mafia»", ru: "круг 1 · «я не мафия»" }, { id: "action", label: "Acción", ru: "действие" }, { id: "result", label: "Resultado", ru: "итог" },
  { id: "c3", label: "Ronda 2+ · preguntas", ru: "круг 2+ · вопросы" }, { id: "end", label: "Fin", ru: "конец" },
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
  const [arch, setArch] = useState(null); // архив: null | "list" | id партии

  async function create(demo) {
    setBusy(true); setErr("");
    const d = await api(demo ? { action: "demo", size, name: "Оксана" } : { action: "create" });
    setBusy(false);
    if (!d.ok) { setErr(d.error || "Не получилось"); return; }
    addArchKey(d.hostKey);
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
  useEffect(() => { if (conn) addArchKey(conn.hostKey); }, [conn && conn.hostKey]);

  // ---------- архив партий ----------
  if (arch === "list") return <MafiaArchiveList onOpen={(id) => setArch(id)} onBack={() => setArch(null)} />;
  if (arch) return <MafiaArchiveGame id={arch} onBack={() => setArch("list")} />;

  const header = (
    <header className="mf-header">
      <div><div className="mf-kicker">La Ciudad de los Sentidos</div><h1>Мафия · Пульт ведущего</h1>
      {h && h.size > 0 && <div style={{ fontSize: 13, marginTop: 5 }}>{h.size} игроков · мафии нужно выбить {h.mafiaNeeds} · три выстрела — выбыл (мафия — поймана) · выстрел детектива = выстрел мафии · три подозрения города = один выстрел</div>}</div>
    </header>
  );
  const cur = stepOf(h);
  const stepper = (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", marginBottom: 16 }}>
      {STEPS.map((s) => {
        const on = s.id === cur;
        return <span key={s.id} style={{ fontSize: 12.5, padding: "5px 10px", borderRadius: 20, background: on ? C.raspberry : C.card, color: on ? "#fff" : C.inkSoft, border: `1px solid ${on ? C.raspberry : C.line}`, fontWeight: on ? 700 : 400, textAlign: "center", lineHeight: 1.25 }}><span lang="es">{s.label}</span><br /><span style={{ fontSize: 10.5, fontWeight: 400, opacity: 0.85 }}>{s.ru}</span></span>;
      })}
    </div>
  );
  const footer = (
    <div style={{ textAlign: "center", marginTop: 24 }}>
      <button onClick={onBack} style={{ background: "none", border: "none", color: C.inkSoft, fontSize: 13, textDecoration: "underline", cursor: "pointer", fontFamily: SERIF }}>← Выбрать другую игру</button>
      <button onClick={() => setArch("list")} style={{ background: "none", border: "none", color: C.inkSoft, fontSize: 13, textDecoration: "underline", cursor: "pointer", fontFamily: SERIF, marginLeft: 16 }}>📚 Архив партий</button>
      {conn && h && h.stage !== "lobby" && h.stage !== "end" && <button onClick={() => cmd("archive_save")} style={{ background: "none", border: "none", color: C.inkSoft, fontSize: 13, textDecoration: "underline", cursor: "pointer", fontFamily: SERIF, marginLeft: 16 }}>{h.archived ? "💾 Обновить в архиве" : "💾 Сохранить в архив сейчас"}</button>}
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
      <Block stripe={C.inkSoft}>
        <h2 className="mf-label">📚 Архив партий</h2>
        <p style={pHint}>Сыгранные партии: картинка карт в конце, кто что говорил по кругам, итог каждого действия. Партия попадает сюда сама, когда заканчивается.</p>
        <Btn bg={C.inkSoft} onClick={() => setArch("list")}>Открыть архив</Btn>
      </Block>
      {footer}
    </div></div>
  );
  if (!h) return <div className="mf-page mf-host"><div className="mf-wrap">{header}<Block stripe={C.gold}>Загружаю комнату {conn.code}…</Block></div></div>;

  const pl = h.stage === "lobby" ? lobby : h.players;
  const nm = (id) => playerName(pl.find((p) => p.id === id));
  // пойманная мафия при одной мафии в конце партии тоже показывается выбывшей (Оксана 04.12)
  const ghost = (id) => (h.ghosts || []).includes(id) || (h.stage === "end" && h.roles && h.roles[id] === "mafia" && ((h.B || {})[id] || 0) >= 3);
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
  // Метки на картах ведущего — считает движок (Оксана 05.12): w мафия, d детектив, cs выстрел города, c подозрение,
  // ws/ds/css — выстрел, снятый доктором (зачёркнут + плюс), p — защита, которой нечего было снимать
  const marksOf = (pid) => (h.marks && h.marks[pid]) || [];
  const lastH = h.history && h.history.length ? h.history[h.history.length - 1] : null;
  const votesOn = {}; if (lastH && lastH.votes) Object.values(lastH.votes).forEach((t) => { if (t) votesOn[t] = (votesOn[t] || 0) + 1; });
  const docCycle = (h.docCycle || []).filter((x) => (h.alive || []).includes(x));

  // ---------- СЦЕНАРИЙ ВЕДУЩЕГО (Оксана 02.12): что сейчас происходит, что сказать столу, кто что делает ----------
  const ROLE_TASK = { mafia: "выстрел", doctor: "защита", detective: "выстрел детектива", civil: "тайная догадка" };
  const ROLE_HELP = {
    mafia: "нажать игрока, в которого стреляет",
    doctor: "нажать игрока, которого защищает",
    detective: "нажать игрока, в которого стреляет",
    civil: "нажать игрока, которого считает мафией (тайная догадка)",
  };
  const list = (ids) => ids.map(nm).join(", ");
  // Реплика ведущего (Оксана 02.12): игра идёт на испанском — фраза по-испански крупно, под ней русский перевод мелко
  const Say = ({ es, ru }) => <div style={{ margin: "8px 0", padding: "10px 14px", background: "#fff", borderLeft: `5px solid ${GREEN}`, borderRadius: "0 10px 10px 0", color: BLACK }}>
    <div lang="es" style={{ fontSize: 21, lineHeight: 1.45, fontWeight: 600 }}>🗣 {es}</div>
    {ru && <div style={{ fontSize: 14, lineHeight: 1.4, color: "#5b6b62", marginTop: 4 }}>{ru}</div>}
  </div>;
  const ROLE_ES = { mafia: "mafia", doctor: "doctor", detective: "detective", civil: "ciudadano" };
  // Сценарий целиком по-испански, русский мелко под ним (Оксана 05.12)
  const Ru = ({ children }) => <div style={{ fontSize: 13, lineHeight: 1.35, fontWeight: 400, color: "#5b6b62", marginTop: 1 }}>{children}</div>;
  const Line = ({ children, strong, ru }) => <div style={{ fontSize: 16, lineHeight: 1.5, margin: "5px 0", fontWeight: strong ? 700 : 400, color: BLACK }}><span lang="es">{children}</span>{ru && <Ru>{ru}</Ru>}</div>;
  const Bt = ({ es, ru }) => <><span lang="es">{es}</span><span style={{ display: "block", fontSize: 12.5, fontWeight: 400, opacity: 0.85, marginTop: 2 }}>{ru}</span></>;
  const ROLE_ES_CAP = { mafia: "Mafia", doctor: "Doctor", detective: "Detective", civil: "Ciudadano" };
  const ROLE_TASK_ES = { mafia: "disparo", doctor: "protección", detective: "disparo del detective", civil: "sospecha secreta" };
  const ROLE_HELP_ES = {
    mafia: "pulsar la tarjeta del jugador al que dispara",
    doctor: "pulsar la tarjeta del jugador al que protege",
    detective: "pulsar la tarjeta del jugador al que dispara",
    civil: "pulsar la tarjeta del jugador que cree que es de la mafia (sospecha secreta)",
  };
  const Order = ({ ids, cur, done }) => <ol style={{ margin: "6px 0 4px", paddingLeft: 26, fontSize: 17, lineHeight: 1.6 }}>
    {ids.map((id, i) => {
      const ask = h.asks && h.asks[id];
      const st = i < done ? "✓" : i === cur ? "▶" : "";
      return <li key={id} style={{ fontWeight: i === cur ? 800 : 400, color: i < done ? "#6b7d73" : BLACK, background: i === cur ? "#e3f6ef" : "transparent", borderRadius: 6, padding: "0 6px" }}>
        {st} {nm(id)}{ghost(id) ? <> (fuera del juego: habla, pero no vota) <small style={{ color: "#5b6b62", fontWeight: 400 }}>выбыл, говорит без голоса</small></> : ""}{ask ? <span style={{ color: BLUE, fontWeight: 700 }}> — ha preguntado a {nm(ask.to)} <small style={{ fontWeight: 400 }}>· спросил(а)</small></span> : null}
      </li>;
    })}
  </ol>;
  // Заголовок этапа (Оксана 05.12): крупно по-испански, русский мелко под ним
  const Script = ({ title, ru, children }) => (
    <Block stripe={GREEN} style={{ border: `2px solid ${GREEN}` }}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, color: GREEN, textTransform: "uppercase" }}>🎙 Guion del narrador · сценарий ведущего</div>
      <div lang="es" style={{ fontSize: 24, fontWeight: 800, color: BLACK, margin: "4px 0 0", lineHeight: 1.2 }}>{title}</div>
      {ru && <div style={{ fontSize: 14, color: "#5b6b62", margin: "2px 0 6px" }}>{ru}</div>}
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
    now = <Script title={`Entran los jugadores · ${n}`} ru={`Сбор игроков · вошли ${n}`}>
      <Say es={`¡Hola a todos! Abrid vuestra consola de jugador y escribid el código ${conn.code}.`} ru={`Всем привет! Откройте пульт игрока («Живая игра») и введите код ${conn.code}.`} />
      <Line ru={`Вошли: ${n ? list(pl.map((p) => p.id)) : "пока никого"}. Нужно от 3 до 7 игроков.`}>Han entrado: <b>{n ? list(pl.map((p) => p.id)) : "todavía nadie"}</b>. Hacen falta de 3 a 7 jugadores.</Line>
      <Line ru="Когда все вошли — нажми кнопку. Начнутся визитки: каждый представится.">Cuando hayan entrado todos, pulsa el botón. Empiezan las presentaciones: cada uno se presenta.</Line>
      <Btn bg={GREEN} disabled={busy || !(n >= 3 && n <= 7)} onClick={() => cmd("start")}>{n >= 3 && n <= 7 ? <Bt es="▶ Empezar: presentaciones" ru="Начать: визитки" /> : <Bt es="Hacen falta de 3 a 7 jugadores" ru="Нужно от 3 до 7 игроков" />}</Btn>
    </Script>;
  } else if (h.stage === "circle") {
    const idx = h.circleDone ? h.order.length : h.speakerIdx;
    h.order.forEach((id, i) => {
      const ask = h.asks && h.asks[id];
      const asked = Object.keys(h.asks || {}).filter((a) => h.asks[a].to === id);
      let text = i < idx ? "✓ выступил(а)" : i === idx ? (h.circle === 1 ? "▶ говорит: визитка" : "▶ говорит и задаёт вопрос") : `выступает ${i + 1}-м`;
      if (ask) text += ` · спросил(а) ${nm(ask.to)}`;
      if (asked.length) text += ` · отвечает: ${list(asked)}`;
      tasks[id] = { text, ok: i < idx, wait: i === idx };
    });
    const intro = h.circle === 1
      ? { es: "Empezamos. Todavía no hay roles. Cada uno se presenta, por turnos: cómo se llama, quién es y a qué se dedica. En esta ronda no hay preguntas.",
          ru: "Начинаем. Ролей пока нет. Каждый по очереди представляется: как его зовут, кто он и чем занимается. В этом круге вопросов нет." }
      : h.circle === 2
        ? { es: "Primera ronda: «No soy de la mafia porque…». Cada uno, por turnos, explica por qué no es de la mafia y hace una pregunta a otro jugador. Quien recibe la pregunta contesta enseguida.",
            ru: "Первый круг: «Я не мафия, потому что…». Каждый по очереди объясняет, почему он не мафия, и задаёт вопрос другому игроку. Кого спросили — отвечает сразу." }
        : { es: `${rnEs(h.circle)}. Cada uno, por turnos, se defiende, apoya a alguien o acusa a alguien, y hace una pregunta. Quien recibe la pregunta contesta enseguida. Ahora podéis abrir vuestra carta: «Soy el doctor», «Soy el detective»… Pero cuidado: la mafia también puede decirlo.`,
            ru: `${rnRu(h.circle)}. Каждый по очереди защищается, поддерживает кого-то или обвиняет — и задаёт вопрос. Кого спросили — отвечает сразу. Теперь можно открыть свою карту: «Я доктор», «Я детектив»… Но осторожно: мафия тоже может так сказать.` };
    const sp = h.circleDone ? null : h.order[h.speakerIdx];
    const nextId = h.circleDone ? null : h.order[h.speakerIdx + 1];
    const spAsk = sp && h.asks && h.asks[sp];
    now = <Script title={h.circleDone ? `${rnEs(h.circle)}: ya han hablado todos` : `${rnEs(h.circle)} · habla ${nm(sp)}`} ru={h.circleDone ? `${rnRu(h.circle)}: все выступили` : `${rnRu(h.circle)} · говорит ${nm(sp)}`}>
      {h.circle === 1 && h.speakerIdx === 0 && !h.circleDone && <Say es="¡Bienvenidos a La Ciudad de los Sentidos! Hoy la ciudad no está tranquila: entre nosotros se esconde la mafia. Hablad, preguntad y escuchad con atención: solo así la ciudad puede descubrir quién miente." ru="Добро пожаловать в Город Чувств! Сегодня в городе неспокойно: среди нас прячется мафия. Говорите, спрашивайте и внимательно слушайте: только так город сможет узнать, кто лжёт." />}
      {h.speakerIdx === 0 && !h.circleDone && <Say es={intro.es} ru={intro.ru} />}
      <Line strong ru="Порядок выступления">Orden de intervención:</Line>
      <Order ids={h.order} cur={h.circleDone ? -1 : h.speakerIdx} done={idx} />
      {sp && <Say es={`${nm(sp)}, te toca.${h.circle >= 2 ? " Después, haz tu pregunta." : ""}`} ru={`${nm(sp)}, твоя очередь.${h.circle >= 2 ? " Потом задай свой вопрос." : ""}`} />}
      {sp && h.circle >= 2 && <>
        {spAsk
          ? <Say es={`${nm(sp)} pregunta a ${nm(spAsk.to)}. ${nm(spAsk.to)}, contesta, por favor.`} ru={`${nm(sp)} спрашивает ${nm(spAsk.to)}. ${nm(spAsk.to)}, ответь, пожалуйста.`} />
          : <><Line ru={`${nm(sp)} ещё не выбрал(а), кого спросить. Если растерялся(лась) — скажи:`}>❓ {nm(sp)} todavía no ha elegido a quién preguntar. Si no sabe qué hacer, dile:</Line>
            <Say es="Pulsa la tarjeta de un jugador, después el tema y la pregunta." ru="Нажми карточку игрока, потом тему и вопрос." /></>}
        {/* Оксана 05.12: кнопки всегда видны (живая игра и пробная партия) — не нажал, нажал не того или не умеет — нажимает ведущий; у спрошенного открываются подсказки */}
        <Line ru={spAsk ? "Если вопрос был другому — нажми, кого спросили на самом деле:" : `${nm(sp)} спросил(а) вслух, но не нажал(а)? Нажми сама, кого спросили:`}>{spAsk ? "¿Ha preguntado a otra persona? Pulsa a quién ha preguntado de verdad:" : <>¿{nm(sp)} ha preguntado en voz alta y no ha pulsado? Pulsa tú a quién ha preguntado:</>}</Line>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "4px 0 10px" }}>
          {(() => { const others = h.order.filter((x) => x !== sp); const ans = Object.keys(h.asks || {}).filter((a) => a !== sp).map((a) => h.asks[a].to); const fresh = others.filter((x) => !ans.includes(x));
            return (fresh.length ? fresh : others).map((id) => { const on = !!(spAsk && spAsk.to === id);
              return <button key={id} disabled={busy || on} onClick={() => cmd("ask_for", { to: id })} style={{ padding: "8px 14px", borderRadius: 10, border: `2px solid ${BLUE}`, background: on ? BLUE : "#fff", color: on ? "#fff" : BLUE, fontSize: 16, fontWeight: 700, cursor: on ? "default" : "pointer" }}>{on ? "✓ " : "💬 "}{nm(id)}</button>; }); })()}
        </div>
      </>}
      {sp && h.circle >= 2 && <>
        {/* Оксана 05.12: просьба о защите, сказанная вслух, — ведущий отмечает; доктор может защитить этого игрока вне очереди */}
        <Line ru="Кто-то попросил доктора о защите вслух? Отметь его (ещё раз — снять):">🩺 ¿Alguien ha pedido protección al doctor en voz alta? Márcalo (otra vez — se quita):</Line>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "4px 0 10px" }}>
          {h.alive.filter((x) => !ghost(x)).map((id) => { const on = (h.protectReq || []).includes(id);
            return <button key={id} disabled={busy} onClick={() => cmd("req", { playerId: id })} style={{ padding: "8px 14px", borderRadius: 10, border: `2px solid ${GREEN}`, background: on ? GREEN : "#fff", color: on ? "#fff" : GREEN, fontSize: 16, fontWeight: 700, cursor: "pointer" }}>{on ? "✓ " : ""}{nm(id)}</button>; })}
        </div>
      </>}
      {!h.circleDone && <Btn bg={GREEN} disabled={busy} onClick={() => cmd("next")}>{nextId ? <Bt es={`${nm(sp)} ha terminado → habla ${nm(nextId)}`} ru={`${nm(sp)} закончил(а) → говорит ${nm(nextId)}`} /> : <Bt es={`${nm(sp)} ha terminado → se acaba la ronda`} ru={`${nm(sp)} закончил(а) → круг окончен`} />}</Btn>}
      {h.circleDone && h.circle === 1 && <>
        <Say es="Ya os habéis presentado todos. Ahora reparto los roles." ru="Все представились. Сейчас раздаю роли." />
        <Btn bg={C.raspberry} disabled={busy} onClick={() => cmd("deal")}><Bt es="🎲 Repartir los roles" ru="Раздать роли" /></Btn>
      </>}
      {h.circleDone && h.circle >= 2 && <>
        <Say es="Ya habéis hablado todos." ru="Все выступили." />
        <Btn bg={C.raspberry} disabled={busy} onClick={() => cmd("act_start")}><Bt es={`👁 Empezar la acción ${h.actionNo + 1} · ojos en la consola`} ru={`Начать действие ${h.actionNo + 1} — глаза в пульт`} /></Btn>
      </>}
    </Script>;
  } else if (h.stage === "roles") {
    const by = (r) => Object.keys(h.roles).filter((x) => h.roles[x] === r);
    pl.forEach((p) => { tasks[p.id] = { text: "смотрит свою роль в пульте", wait: true }; });
    now = <Script title="Reparto de roles" ru="Роли розданы">
      <Say es={`Ya tenéis los roles. Cada uno mira su consola en secreto. No digáis vuestro rol ni lo enseñéis.${by("mafia").length > 1 ? " Hay dos miembros de la mafia y se conocen." : ""} Si olvidáis vuestro rol, pulsad el botón de arriba.`} ru={`Роли розданы. Каждый тайно смотрит в пульт. Не говорите свою роль и не показывайте её.${by("mafia").length > 1 ? " Мафий двое, они знают друг друга." : ""} Если забыли роль — кнопка «Моя роль» вверху.`} />
      <Line ru="Только для тебя, вслух не читать: мафия, доктор, детектив, мирные">🔒 Solo para ti: mafia — <b>{list(by("mafia"))}</b>; doctor — <b>{list(by("doctor"))}</b>; detective — <b>{list(by("detective"))}</b>{by("civil").length ? <>; ciudadanos — <b>{list(by("civil"))}</b></> : null}.</Line>
      <Btn bg={GREEN} disabled={busy} onClick={() => cmd("circle")}><Bt es="▶ Empezar la ronda 1 · «No soy de la mafia»" ru="Начать круг 1 · «Я не мафия»" /></Btn>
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
    now = <Script title={h.stage === "action" ? `Acción ${h.actionNo} · ojos en la consola` : `Desempate: ${oEs(h.revote.candidates.map(nm))}`} ru={h.stage === "action" ? `Действие ${h.actionNo} · глаза в пульт` : `Переголосование: ${h.revote.candidates.map(nm).join(" или ")}`}>
      {h.stage === "action"
        ? (voteOn
          ? <Say es={`Acción ${h.actionNo}. Primero, el voto de la ciudad: pulsad la tarjeta de quien creéis que es de la mafia. Después, el movimiento secreto de vuestro rol. Pulsad en silencio.`} ru={`Действие ${h.actionNo}. Сначала голос города: нажмите того, кого считаете мафией. Потом — тайный ход вашей роли. Нажимайте молча.`} />
          : <Say es="Acción 1. En la primera acción no hay votación: solo el movimiento secreto de vuestro rol. Pulsad en silencio y no digáis qué habéis pulsado." ru="Действие 1. В первом действии голосования нет: только тайный ход вашей роли. Нажимайте молча и не говорите, что нажали." />)
        : <Say es={`Hay empate entre ${h.revote.candidates.map(nm).join(" y ")}. Cada uno dice una frase para defenderse. Después votáis otra vez en la consola: ¿quién recibe la marca?`} ru={`Ничья между ${h.revote.candidates.map(nm).join(" и ")}. Каждый из них говорит одну фразу в свою защиту. Потом все снова голосуют в пульте: кто получит метку?`} />}
      <div style={{ fontSize: 30, fontWeight: 800, margin: "4px 0" }}>✅ {done} de {live.length} <span style={{ fontSize: 14, fontWeight: 400, color: "#5b6b62" }}>нажали {done} из {live.length}</span></div>
      {h.stage === "action" && <div style={{ fontSize: 15.5, lineHeight: 1.6, margin: "4px 0 6px" }}>
        {Object.keys(h.roles).filter((id) => live.includes(id) && !ghost(id)).map((id) => {
          const r = h.roles[id], a = h.acts && h.acts[id];
          const prop = r === "mafia" && mafsAlive.length > 1 && h.mafiaShooter !== id;
          return <div key={id} style={{ marginBottom: 2 }}><span lang="es"><b>{ROLE_ES_CAP[r]}</b> {nm(id)}: {a ? <>{a.vote ? <>voto → <b>{nm(a.vote)}</b>; </> : null}{prop ? "propone un objetivo" : ROLE_TASK_ES[r]} → <b>{nm(a.target)}</b> ✅</> : <span style={{ color: RED, fontWeight: 700 }}>todavía no ha pulsado</span>}</span>
            <Ru>{ROLE[r].name} {nm(id)}: {a ? <>{a.vote ? `голос → ${nm(a.vote)}; ` : ""}{prop ? "предлагает цель" : ROLE_TASK[r]} → {nm(a.target)}</> : "ещё не нажал(а)"}</Ru></div>;
        })}
      </div>}
      {h.stage === "action" && mafsAlive.length > 1 && h.mafiaShooter && <Line ru={`Сейчас стреляет ${nm(h.mafiaShooter)}, вторая мафия только предлагает цель.`}>🔫 Ahora dispara <b>{nm(h.mafiaShooter)}</b>; la otra mafia solo propone un objetivo.</Line>}
      {h.stage === "action" && !mafsAlive.some((x) => h.acts && h.acts[x]) && <Line strong ru="Ждём мафию: без выстрела действие не закрыть."><span style={{ color: RED }}>⏳ Esperamos a la mafia: sin disparo no se puede cerrar la acción.</span></Line>}
      {waitIds.length > 0 && <div style={{ background: "#fff4d6", borderRadius: 10, padding: "8px 12px", margin: "8px 0" }}>
        <Line strong ru={`Ещё не нажали: ${list(waitIds)}`}>Todavía no han pulsado: {list(waitIds)}</Line>
        {waitIds.map((id) => <div key={id}>
          <Say es={h.stage === "revote" ? `${nm(id)}, mira tu consola y pulsa la tarjeta de uno de los dos jugadores.` : `${nm(id)}, mira tu consola: ${voteOn ? "primero el voto, después tu movimiento secreto" : "pulsa tu movimiento secreto"}. Las tarjetas están abajo.`}
            ru={h.stage === "revote" ? `${nm(id)}, посмотри в пульт и нажми одного из двух игроков.` : `${nm(id)}, посмотри в пульт: ${voteOn ? "сначала голос, потом твой тайный ход" : "нажми свой тайный ход"}. Карточки внизу.`} />
          {h.stage !== "revote" && <Line ru={`Только для тебя: ${nm(id)} — ${ROLE[h.roles[id]].name.toLowerCase()}, ему нужно ${ROLE_HELP[h.roles[id]]}.`}>🔒 Solo para ti: el rol de {nm(id)} es {ROLE_ES[h.roles[id]]}; tiene que {ROLE_HELP_ES[h.roles[id]]}.</Line>}
        </div>)}
      </div>}
      {waitIds.length === 0 && <Line strong ru="Все нажали — подсчитывай итог.">Ya han pulsado todos: calcula el resultado.</Line>}
      <Btn bg={GREEN} disabled={busy || h.pending.length > 0} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote")}><Bt es="Calcular el resultado" ru="Подсчитать итог" /></Btn>
      <Btn bg="#fff" color={C.ink} style={{ border: `1.5px solid ${C.line}`, fontSize: 14 }} disabled={busy} onClick={() => cmd(h.stage === "action" ? "close" : "close_revote", { force: true })}><Bt es="Cerrar a la fuerza (si se corta la conexión)" ru="Закрыть принудительно (обрыв связи)" /></Btn>
    </Script>;
  } else if (h.stage === "result" || h.stage === "end") {
    const res = h.result;
    pl.forEach((p) => { tasks[p.id] = { text: "слушает итог, смотрит свой пульт" }; });
    const voteLine = !res.voteHeld ? { es: "En esta acción no ha habido votación.", ru: "В этом действии голосования не было." }
      : res.cityChoice ? { es: `Votación: ${nm(res.cityChoice)} tiene más votos y recibe la marca C de la ciudad.`, ru: `Голосование: больше всех голосов у ${nm(res.cityChoice)} — получает метку города C.` }
      : { es: "Votación: no hay mayoría. Nadie recibe la marca.", ru: "Голосование: большинства нет. Метку никто не получает." };
// Итог действия в столбик (Оксана 02.12): ведущий читает по строчкам, пока игроки рассматривают метки на картах
const X = last || {};
const N_F = (n) => ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete"][n] || String(n);
const N_M = (n) => ["cero", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete"][n] || String(n);
const disparos = (n) => `${N_M(n)} ${n === 1 ? "disparo" : "disparos"}`;
const sospechas = (n) => `${N_F(n)} ${n === 1 ? "sospecha" : "sospechas"}`;
const vystr = (n) => (n === 1 ? "выстрел" : `${["", "", "два", "три", "четыре"][n] || n} выстрела`);
const votos = (n) => `${N_M(n)} ${n === 1 ? "voto" : "votos"}`;
const chron = [];
// Оксана 04.12: вслух не говорим, кто стрелял — мафия или детектив; порядок строк — по местам за столом
const hitN = {}; [X.shot, X.susp].forEach((id) => { if (id) hitN[id] = (hitN[id] || 0) + 1; });
pl.map((p) => p.id).filter((id) => hitN[id]).forEach((id) => {
chron.push({ es: `${nm(id)} recibe ${disparos(hitN[id])}.`, ru: `${nm(id)} получает ${vystr(hitN[id])}.` });
});
// Оксана 05.12: доктор снимает один выстрел — этого действия (и выстрел города тоже) или прошлого; строка после голосования
const docLines = [];
if (X.protect) {
{ const chron = docLines;
if (X.heal && X.heal !== "past") chron.push({
es: `El doctor ha llegado a tiempo: le quita un disparo a ${nm(X.protect)}. En su tarjeta: un disparo tachado y la marca verde del doctor.`,
ru: `Доктор успел: снимает с ${nm(X.protect)} один выстрел. На карте: зачёркнутый выстрел и зелёный плюс доктора.` });
else if (X.heal === "past") chron.push({
es: `El doctor ha curado a ${nm(X.protect)}: le quita un disparo anterior. En su tarjeta: un disparo tachado y la marca verde del doctor.`,
ru: `Доктор вылечил ${nm(X.protect)}: снимает один прошлый выстрел. На карте: зачёркнутый выстрел и зелёный плюс доктора.` });
else chron.push({
es: `El doctor ha protegido a ${nm(X.protect)}. En su tarjeta: la marca verde del doctor.`,
ru: `Доктор защитил ${nm(X.protect)}. На карте: зелёный плюс доктора.` });
} }
const vc = {}; Object.values(X.votes || {}).forEach((t) => { if (t) vc[t] = (vc[t] || 0) + 1; });
const vIds = Object.keys(vc).sort((a, b) => vc[b] - vc[a]);
if (!res.voteHeld) chron.push({ es: "En esta acción no ha habido votación.", ru: "В этом действии голосования не было." });
else {
if (vIds.length) chron.push({
es: `Votos de la ciudad: ${vIds.map((id) => `${nm(id)}, ${votos(vc[id])}`).join("; ")}.`,
ru: `Голоса города: ${vIds.map((id) => `${nm(id)} — ${vc[id]}`).join("; ")}.` });
if (res.cityChoice) chron.push({
es: `${nm(res.cityChoice)} tiene más votos y recibe la marca C de la ciudad.`,
ru: `Больше всех голосов у ${nm(res.cityChoice)} — получает метку города C.` });
else chron.push({ es: "No hay mayoría: nadie recibe la marca de la ciudad.", ru: "Большинства нет: метку города никто не получает." });
if (X.cityShot) chron.push({
es: `${nm(X.cityShot)} ya tiene tres sospechas de la ciudad: se convierten en un disparo.`,
ru: `У ${nm(X.cityShot)} три подозрения города — они превращаются в один выстрел.` });
}
docLines.forEach((d) => chron.push(d));
const stand = (h.alive || []).filter((id) => (h.B[id] || 0) + (h.P[id] || 0) > 0);
const sayStand = (id) => [h.B[id] ? disparos(h.B[id]) : null, h.P[id] ? `${sospechas(h.P[id])} de la ciudad` : null].filter(Boolean).join(" y ");
const ruStand = (id) => [h.B[id] ? `выстрелов ${h.B[id]}` : null, h.P[id] ? `подозрений города ${h.P[id]}` : null].filter(Boolean).join(", ");
if (stand.length) chron.push({
es: `Ahora en la mesa: ${stand.map((id) => `${nm(id)}, ${sayStand(id)}`).join("; ")}.`,
ru: `Сейчас за столом: ${stand.map((id) => `${nm(id)} — ${ruStand(id)}`).join("; ")}.` });
(h.alive || []).filter((id) => !ghost(id) && (h.B[id] || 0) === 2).forEach((id) => chron.push({
es: `¡Cuidado, ${nm(id)}! Ya tienes dos disparos: con uno más quedas fuera del juego.`,
ru: `Осторожно, ${nm(id)}! У тебя уже два выстрела: ещё один — и ты выбываешь.` }));
const chronicle = <>
<div style={{ margin: "6px 0 10px", padding: "8px 12px", borderRadius: 10, background: "#f1f4f1", fontSize: 15, color: BLACK }}><span lang="es">🔒 Solo para ti, no lo leas en voz alta: la mafia ha disparado a <b style={{ color: RED }}>{X.shot ? nm(X.shot) : "—"}</b> · el detective ha disparado a <b>{X.susp ? nm(X.susp) : "—"}</b> · el doctor ha protegido a <b style={{ color: GREEN }}>{X.protect ? nm(X.protect) : "—"}</b></span><Ru>Только для тебя, вслух не читать: мафия стреляла в {X.shot ? nm(X.shot) : "—"} · детектив стрелял в {X.susp ? nm(X.susp) : "—"} · доктор защитил {X.protect ? nm(X.protect) : "—"}</Ru></div>
<Line ru="Читай по строчкам, пока игроки рассматривают метки на своих картах:">📰 Lee línea por línea mientras los jugadores miran las marcas de sus cartas:</Line>
{chron.map((c, i) => <Say key={"ch" + i} es={c.es} ru={c.ru} />)}
</>;
    now = <>
      {h.stage === "end" && <Block stripe={C.raspberry}><div style={{ textAlign: "center", fontSize: 26, fontWeight: 800 }}>{h.end.winner === "mafia" ? "🔫 Победила мафия" : "🏙 Победил город"}</div>
        {(() => { const mf = Object.keys(h.roles).filter((x) => h.roles[x] === "mafia"); const two = mf.length > 1;
          return <Say es={`¡Se acabó la partida! ${h.end.winner === "mafia" ? "La mafia ha engañado a la ciudad: ¡ha ganado la mafia!" : "La ciudad ha descubierto a la mafia: ¡ha ganado la ciudad!"} ${two ? "Los de la mafia eran" : "La mafia era"}: ${list(mf)}.`}
            ru={`Партия окончена! ${h.end.winner === "mafia" ? "Мафия обманула город: победила мафия!" : "Город раскрыл мафию: победил город!"} Мафия: ${list(mf)}.`} />; })()}
        <div style={{ textAlign: "center", fontSize: 16, marginTop: 4 }}>Мафия: <b>{list(Object.keys(h.roles).filter((x) => h.roles[x] === "mafia"))}</b>. {h.end.reason || ""}</div></Block>}
      <Script title={h.stage === "end" ? "Fin de la partida" : `Resultado de la acción ${h.actionNo}`} ru={h.stage === "end" ? "Конец партии · объяви" : `Итог действия ${h.actionNo} · объяви`}>
        {chronicle}
        {res.eliminated.map((e) => <Say key={e.id} es={`${playerName(e)} queda fuera del juego. Su rol era: ${ROLE_ES[e.role]}. ${playerName(e)}, di: «Me han eliminado. Yo era…». Sigues hablando con nosotros, pero ya no votas.`} ru={`${playerName(e)} выбывает. Роль: ${ROLE[e.role].name.toLowerCase()}. ${playerName(e)}, скажи: «Меня выбили. Я был(а)…». Ты дальше говоришь с нами, но уже не голосуешь.`} />)}
        {(res.caught || []).map((e) => <Say key={"c" + e.id} es={`¡Hemos atrapado a un miembro de la mafia: ${playerName(e)}! El otro sigue en la mesa. ${playerName(e)} ya no dispara ni vota, pero sigue hablando, ahora abiertamente como mafia.`} ru={`Поймана мафия: ${playerName(e)}! Вторая мафия ещё за столом. ${playerName(e)} больше не стреляет и не голосует, но говорит — уже открыто, как мафия.`} />)}
        {!res.eliminated.length && !(res.caught || []).length && <Say es="Nadie queda fuera del juego." ru="Никто не выбыл." />}
        <Say es="Mirad vuestra consola: allí veis qué os ha pasado a cada uno." ru="Посмотрите в пульт: там видно, что случилось с каждым из вас." />
        {h.stage === "result" && <>
          <Btn bg={GREEN} disabled={busy} onClick={() => cmd("circle")}><Bt es={`▶ Empezar la ronda ${h.circle}`} ru={`Начать круг ${h.circle}`} /></Btn>
        </>}
        {h.stage === "end" && <><Say es="¡Gracias a todos por jugar y por hablar en español! En vuestra consola veis quién era quién y las palabras de la partida. ¡Hasta la próxima partida en La Ciudad de los Sentidos!" ru="Спасибо всем за игру и за то, что говорили по-испански! В пульте у каждого — кто был кем и слова партии. До следующей партии в Городе Чувств!" /><div style={{ fontSize: 14, color: C.inkSoft, margin: "8px 0 0" }}>{h.archived ? "✓ Партия сохранена в архив" : h.demo ? "Пробная партия сама в архив не попадает." : "Сохраняю партию в архив…"}</div>
          {!h.archived && h.demo && <Btn bg={C.inkSoft} disabled={busy} onClick={() => cmd("archive_save")}>💾 Сохранить пробную партию в архив</Btn>}
          {h.archived && <Btn bg={C.inkSoft} onClick={() => setArch(h.archived)}>📚 Открыть партию в архиве</Btn>}
          <Btn bg={C.raspberry} onClick={reset}><Bt es="Nueva partida" ru="Новая партия" /></Btn></>}
      </Script>
    </>;
  }

  const table = (
    <Block stripe={C.gold}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}>
        <h2 style={h2}>Стол ведущего</h2>
        <span style={{ fontSize: 12, color: C.inkSoft }}>видишь только ты</span>
      </div>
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
      {dealt && <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 8 }}>🩺 Доктор в этом круге уже защитил: <b>{docCycle.length ? docCycle.map(nm).join(", ") : "никого"}</b>{h.docJoker ? " · вне очереди уже защищал" : ""}{(h.protectReq || []).length ? <> · просят защиты: <b>{h.protectReq.map(nm).join(", ")}</b></> : null}. Себя — кроме первого действия и не подряд; без просьбы никого два действия подряд; по просьбе — вне очереди и даже подряд, раз за круг.</div>}
      <details className="mf-host-legend" style={{ marginTop: 8 }}>
        <summary style={{ fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>Что значат значки</summary>
        <div style={{ marginTop: 6 }}><Legend /></div>
        {dealt && <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 6 }}>Кто стрелял, видишь только ты. Три выстрела — выбыл. Пустые квадратики — голоса последнего голосования; три C — выстрел города.</div>}
      </details>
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
      {/* Две колонки (Оксана 05.12): слева крупные карты, закреплены; справа весь текст ведущего, прокручивается */}
      <div className={`mf-host-cols mf-host-n${Math.min(Math.max(pl.length, 3), 7)}`}>
        <div className="mf-host-left">{table}</div>
        <div className="mf-host-right">
          {now}
          {roomBlock}
          {talk}
          {history}
          {footer}
        </div>
      </div>
    </div></div>
  );
}

// Чёткие метки (Оксана 02.12: картинки меток бледные, ведущему их не видно) — как в «Мафии в классе»
const RED = "#d8342c", BLACK = "#14221d", GREEN = "#1f7a4d", BLUE = "#2f6db5", HIT = "#6b4a3a";
function Badge({ t, size = 22 }) {
  const base = { display: "inline-grid", placeItems: "center", width: size, height: size, borderRadius: "50%", fontStyle: "normal", fontWeight: 800, fontSize: Math.round(size * 0.58), fontFamily: "system-ui, sans-serif", lineHeight: 1, verticalAlign: "middle", flexShrink: 0 };
  if (t === "w") return <i title="выстрел мафии" style={{ ...base, background: RED }} />;
  if (t === "s") return <i title="подозрение" style={{ ...base, background: BLACK }} />;
  if (t === "p") return <i title="защита доктора" style={{ ...base, background: GREEN, color: "#fff" }}>+</i>;
  if (t === "saved") return <span title="выстрел, но доктор спас" style={{ display: "inline-flex", alignItems: "center", gap: 1 }}><span style={{ position: "relative", display: "inline-flex" }}><i style={{ ...base, background: RED, opacity: 0.45 }} /><i style={{ position: "absolute", left: -2, right: -2, top: size / 2 - 1.5, height: 3, background: BLACK, transform: "rotate(-35deg)" }} /></span><i style={{ ...base, background: GREEN, color: "#fff" }}>+</i></span>;
  if (t === "h") return <i title="выстрел: мафии или детектива — не видно" style={{ ...base, background: HIT }} />;
  if (t === "hs") return <span title="выстрел, но доктор защитил" style={{ display: "inline-flex", alignItems: "center", gap: 1 }}><span style={{ position: "relative", display: "inline-flex" }}><i style={{ ...base, background: HIT, opacity: 0.45 }} /><i style={{ position: "absolute", left: -2, right: -2, top: "45%", height: 3, background: BLACK, transform: "rotate(-40deg)" }} /></span><i style={{ ...base, background: GREEN, color: "#fff" }}>+</i></span>;
  if (t === "ws" || t === "ds") { const dd = t === "ds"; return <span title={dd ? "выстрел детектива, доктор защитил" : "выстрел мафии, доктор защитил"} style={{ display: "inline-flex", alignItems: "center", gap: 1 }}><span style={{ position: "relative", display: "inline-flex" }}><i style={{ ...base, background: dd ? BLACK : RED, color: "#fff", opacity: 0.4 }}>{dd ? "D" : ""}</i><i style={{ position: "absolute", left: -2, right: -2, top: "45%", height: 3, background: BLACK, transform: "rotate(-40deg)" }} /></span><i style={{ ...base, background: GREEN, color: "#fff" }}>+</i></span>; }
  if (t === "css") return <span title="выстрел города, доктор снял" style={{ display: "inline-flex", alignItems: "center", gap: 1 }}><span style={{ position: "relative", display: "inline-flex" }}><i style={{ ...base, background: "#5b6670", color: "#fff", opacity: 0.4 }}>C</i><i style={{ position: "absolute", left: -2, right: -2, top: "45%", height: 3, background: BLACK, transform: "rotate(-40deg)" }} /></span><i style={{ ...base, background: GREEN, color: "#fff" }}>+</i></span>;
  if (t === "cs") return <i title="три подозрения города = выстрел города" style={{ ...base, background: "#5b6670", color: "#fff" }}>C</i>;
  if (t === "d") return <i title="выстрел детектива" style={{ ...base, background: BLACK, color: "#fff" }}>D</i>;
  if (t === "c") return <i title="метка города" style={{ ...base, background: BLACK, color: "#fff", borderRadius: 5 }}>C</i>;
  if (t === "v") return <i title="голос" style={{ ...base, width: size * 0.7, height: size * 0.7, borderRadius: 4, border: `3px solid ${BLACK}`, background: "#fff" }} />;
  if (t === "g") return <i title="догадка мирного" style={{ ...base, background: "#fff", border: `2.5px solid ${BLACK}`, color: BLACK }}>?</i>;
  if (t === "q") return <i title="вопрос" style={{ ...base, background: BLUE, color: "#fff" }}>?</i>;
  if (t === "ghost") return <span title="выбыл" style={{ fontSize: size * 0.9 }}>👻</span>;
  return null;
}
function Counters({ B, P }) {
  return <div style={{ marginTop: 4, fontSize: 15, fontWeight: 800, color: BLACK, lineHeight: 1.35, textAlign: "center" }}>
    <div style={{ color: (B || 0) >= 2 ? RED : BLACK }}>Выстрелы: {B || 0} из 3</div>
    <div style={{ fontWeight: 600, fontSize: 13.5 }}>Подозрения города: {P || 0} из 3</div>
  </div>;
}

const th = { fontSize: 12, color: C.goldDeep, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" };

// ---------- иконки меток (картинки позже нарисуем — меняются здесь) ----------
const MARK = {
  shot: { b: "w", label: "в него стреляет мафия" },
  protect: { b: "p", label: "его защищают" },
  susp: { b: "d", label: "в него стреляет детектив" },
  vote: { b: "v", label: "голоса города" },
  revote: { b: "v", label: "голоса переголосования" },
  guess: { b: "g", label: "догадки мирных" },
  ask: { b: "q", label: "его спросили" },
};

function Legend() {
  const entries = [["w", "выстрел мафии"], ["d", "выстрел детектива"], ["c", "подозрение города"], ["cs", "три подозрения города = выстрел"], ["ws", "доктор снял выстрел мафии"], ["ds", "доктор снял выстрел детектива"], ["css", "доктор снял выстрел города"], ["p", "доктор защитил, снимать было нечего"], ["v", "голос"], ["g", "догадка мирного"], ["q", "вопрос"], ["ghost", "выбыл"]];
  return <div className="mf-legend" style={{ fontSize: 13, gap: "6px 12px" }}>{entries.map(([t, label]) => <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Badge t={t} size={18} /> {label}</span>)}</div>;
}

// Метки на карте (как в классе): рана, защита, выстрел со спасением, D — детектив, C — город
function MarkRow({ marks, votes }) {
  if (!marks.length && !votes) return null;
  return <div style={{ display: "flex", flexWrap: "wrap", gap: 4, justifyContent: "center", marginTop: 6, alignItems: "center" }}>
    {marks.map((t, i) => <Badge key={i} t={t} size={28} />)}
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
        {dealt && <MarkRow marks={marks} votes={votes} />}
        {out ? (
          <div style={{ marginTop: 4, fontSize: 16, fontWeight: 800 }}>
            <span style={{ color: BLACK }}>👻 Выбыл</span>
          </div>
        ) : null}
        {/* второй ряд «что нажимают сейчас» убран (Оксана 05.12): на карте только то, что уже случилось */}
        {task && <div style={{ marginTop: 6, fontSize: 13.5, fontWeight: 700, lineHeight: 1.3, padding: "4px 6px", borderRadius: 8, background: task.ok ? "#e3f6ef" : task.wait ? "#fff4d6" : "#f1f4f1", color: BLACK }}>{task.text}</div>}
    </div>
  );
}


// ============================================================
// АРХИВ ПАРТИЙ (Оксана 05.12): партия сохраняется сама в конце (настоящая, не пробная)
// или по кнопке ведущего. В архиве — ники игроков, с которыми они вошли, картинка карт
// в конце (как на пульте ведущего), диалог по кругам (нажатые фразы), итог каждого действия.
// Открывается только на пульте ведущего: ключи его комнат лежат в этом браузере.
// ============================================================
const ARCH_KEYS = "mafia_arch_v1";
export function archKeys() { try { return JSON.parse(localStorage.getItem(ARCH_KEYS)) || []; } catch (e) { return []; } }
export function addArchKey(k) { if (!k) return; try { const a = archKeys().filter((x) => x !== k); a.unshift(k); localStorage.setItem(ARCH_KEYS, JSON.stringify(a.slice(0, 30))); } catch (e) { /* ничего */ } }
const fmtDate = (t) => new Date(t).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
const fmtTime = (t) => new Date(t).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
const ROLE_RU = { mafia: "мафия", doctor: "доктор", detective: "детектив", civil: "мирный" };

function ArchHeader({ onBack, back }) {
  return (
    <header className="mf-header">
      <div><div className="mf-kicker">La Ciudad de los Sentidos</div><h1>Мафия · Архив партий</h1></div>
      <button onClick={onBack} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: "8px 12px", fontFamily: SERIF, fontSize: 14, cursor: "pointer", color: C.ink }}>{back}</button>
    </header>
  );
}

export function MafiaArchiveList({ onOpen, onBack }) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState("");
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    (async () => {
      const keys = archKeys();
      if (!keys.length) { setItems([]); return; }
      const d = await api({ action: "archive_list", keys });
      if (d.ok) setItems(d.items); else { setErr(d.error || "Не получилось"); setItems([]); }
    })();
  }, []);
  const shown = (items || []).filter((x) => demo || !x.demo);
  return (
    <div className="mf-page mf-host"><div className="mf-wrap">
      <ArchHeader onBack={onBack} back="← К пульту" />
      <Block stripe={C.gold}>
        {items === null && <div>Загружаю архив…</div>}
        {err && <p style={{ ...pHint, color: C.raspberry }}>{err}</p>}
        {items && !shown.length && !err && <div style={{ fontSize: 15 }}>Пока здесь пусто. Партия попадает сюда сама, когда заканчивается.</div>}
        {shown.map((x) => (
          <button key={x.id} onClick={() => onOpen(x.id)} style={{ all: "unset", cursor: "pointer", display: "block", width: "100%", boxSizing: "border-box", padding: "12px 4px", borderBottom: `1px solid ${C.line}` }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: C.ink }}>{fmtDate(x.created)}, {fmtTime(x.created)}{x.demo ? " · пробная" : ""}</div>
            <div style={{ fontSize: 14.5, color: C.inkSoft, marginTop: 2 }}>{x.size} игроков: {x.players.join(", ")} · {x.winner === "mafia" ? "победила мафия" : x.winner === "city" ? "победил город" : "не закончена"} · действий: {x.actions}</div>
          </button>
        ))}
        {(items || []).some((x) => x.demo) && <label style={{ display: "block", marginTop: 10, fontSize: 13, color: C.inkSoft }}><input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} /> показывать пробные партии</label>}
      </Block>
    </div></div>
  );
}

function gameText(g) {
  const nm = (id) => playerName(g.players.find((p) => p.id === id)) || "—";
  const out = [`Мафия · партия ${fmtDate(g.created)}, ${fmtTime(g.created)} · ${g.players.length} игроков`,
    `Итог: ${g.end ? (g.end.winner === "mafia" ? "победила мафия" : "победил город") + " — " + g.end.reason : "не закончена"}`,
    "Роли: " + g.players.map((p) => `${playerName(p)} — ${ROLE_RU[g.roles[p.id]] || "?"}`).join(", "), ""];
  const circles = [...new Set([...(g.talk || []).map((x) => x.circle), ...(g.history || []).map((h) => h.circle)])].sort((a, b) => a - b);
  circles.forEach((c) => {
    out.push(`— ${rnRu(c)} —`);
    (g.talk || []).filter((x) => x.circle === c).forEach((x) => out.push(`${nm(x.who)}${x.kind === "ask" ? ` → ${nm(x.to)} (вопрос)` : x.kind === "answer" ? ` → ${nm(x.to)} (ответ)` : ""}: ${x.es}${x.ru ? `  [${x.ru}]` : ""}`));
    (g.history || []).filter((h) => h.circle === c).forEach((h) => {
      const v = Object.entries(h.votes || {}).filter(([, b]) => b).map(([a, b]) => `${nm(a)}→${nm(b)}`).join(", ");
      const rv = h.revote ? Object.entries(h.revote.votes || {}).filter(([, b]) => b).map(([a, b]) => `${nm(a)}→${nm(b)}`).join(", ") : "";
      out.push(`Действие ${h.n}: доктор защитил ${h.protect ? nm(h.protect) : "—"}; мафия стреляла в ${h.shot ? nm(h.shot) : "—"}; детектив стрелял в ${h.susp ? nm(h.susp) : "—"}; голоса: ${v || "нет"}${rv ? `; переголосование: ${rv}` : ""}; город выбрал: ${h.cityChoice ? nm(h.cityChoice) : "никого"}; выбыли: ${(h.eliminated || []).map(nm).join(", ") || "никто"}`);
    });
    out.push("");
  });
  return out.join("\n");
}

export function MafiaArchiveGame({ id, onBack }) {
  const [rec, setRec] = useState(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const frame = React.useRef(null);
  useEffect(() => {
    (async () => {
      const d = await api({ action: "archive_get", keys: archKeys(), id });
      if (d.ok) setRec(d.rec); else setErr(d.error || "Не получилось");
    })();
  }, [id]);
  const wrap = (body) => <div className="mf-page mf-host"><div className="mf-wrap"><ArchHeader onBack={onBack} back="← К списку партий" />{body}</div></div>;
  if (err) return wrap(<Block stripe={C.raspberry}><p style={{ color: C.raspberry }}>{err}</p></Block>);
  if (!rec) return wrap(<Block stripe={C.gold}>Загружаю партию…</Block>);
  const g = rec.game, pl = g.players, n = pl.length;
  const nm = (pid) => playerName(pl.find((p) => p.id === pid)) || "—";
  const ghost = (pid) => (g.ghosts || []).includes(pid) || (g.stage === "end" && g.roles[pid] === "mafia" && ((g.B || {})[pid] || 0) >= 3);
  const lastH = (g.history || [])[g.history.length - 1];
  const votesOn = {}; if (lastH && lastH.votes) Object.values(lastH.votes).forEach((t) => { if (t) votesOn[t] = (votesOn[t] || 0) + 1; });
  const winEs = g.end ? (g.end.winner === "mafia" ? "Gana la mafia" : "Gana la ciudad") : "Partida sin terminar";
  const winRu = g.end ? (g.end.winner === "mafia" ? "Победила мафия" : "Победил город") : "Партия не закончена";
  const circles = [...new Set([...(g.talk || []).map((x) => x.circle), ...(g.history || []).map((h) => h.circle)])].sort((a, b) => a - b);
  const date = new Date(g.created).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
  const cols = n <= 4 ? 2 : n <= 6 ? 3 : 4;
  async function savePng() {
    setSaving(true);
    try {
      const { toPng } = await import("./html-to-image.vendor.js");
      const url = await toPng(frame.current, { pixelRatio: 2, backgroundColor: "#edf5ee" });
      const a = document.createElement("a"); a.download = `mafia-${new Date(g.created).toISOString().slice(0, 10)}-${g.code}.png`; a.href = url; a.click();
    } catch (e) { setErr("Картинка не сохранилась: " + e.message); }
    setSaving(false);
  }
  function saveText() {
    const a = document.createElement("a"); a.download = `mafia-${new Date(g.created).toISOString().slice(0, 10)}-${g.code}.txt`;
    a.href = URL.createObjectURL(new Blob([gameText(g)], { type: "text/plain;charset=utf-8" })); a.click();
  }
  const stat = pl.map((p) => ({ p, s: (g.talk || []).filter((x) => x.who === p.id && x.kind === "speech").length, q: (g.talk || []).filter((x) => x.who === p.id && x.kind === "ask").length, a: (g.talk || []).filter((x) => x.who === p.id && x.kind === "answer").length }));
  const td = { padding: "7px 10px", borderTop: `1px solid ${C.line}` };
  const row = (label, val) => <div style={{ display: "flex", gap: 8, padding: "2px 0", fontSize: 15 }}><span style={{ minWidth: 160, color: C.inkSoft }}>{label}</span><b style={{ fontWeight: 600 }}>{val}</b></div>;
  const pairs = (o) => { const by = {}; Object.entries(o || {}).forEach(([a, b]) => { if (b) (by[b] = by[b] || []).push(a); }); return Object.entries(by).map(([b, a]) => `${nm(b)} ← ${a.map(nm).join(", ")}`).join(" · "); };
  return wrap(<>
    <Block stripe={C.raspberry}>
      <div style={{ fontSize: 22, fontWeight: 800 }}>Партия {fmtDate(g.created)}, {fmtTime(g.created)}{rec.finished ? `–${fmtTime(rec.finished)}` : ""}</div>
      <div style={{ fontSize: 15, color: C.inkSoft, marginTop: 4 }}>{n} игроков · действий: {(g.history || []).length} · {winRu.toLowerCase()}{g.end && g.end.reason ? ` — ${g.end.reason.toLowerCase()}` : ""}{g.demo ? " · пробная" : ""}</div>
    </Block>

    <Block stripe={C.gold}>
      <h2 style={h2}>Последний кадр</h2>
      <div ref={frame} style={{ background: C.cream, borderRadius: 16, padding: 16, maxWidth: cols * 210 + 40 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
          <div><div style={{ fontSize: 20, fontWeight: 800, color: C.ink }}>La Ciudad de los Sentidos · Mafia</div><div style={{ fontSize: 14, color: C.inkSoft }}>{date} · {n} jugadores</div></div>
          <div style={{ textAlign: "right" }}><div lang="es" style={{ fontSize: 20, fontWeight: 800, color: g.end && g.end.winner === "mafia" ? RED : GREEN }}>{winEs}</div><div style={{ fontSize: 12.5, color: C.inkSoft }}>{winRu}</div></div>
        </div>
        <div className={`mf-host-grid mf-arch-grid`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 10 }}>
          {pl.map((p, seat) => <PlayerCard key={p.id} identity={playerIdentity(p, seat)} name={playerName(p)} role={g.roles[p.id]} ghost={ghost(p.id)} dealt marks={(g.marks || {})[p.id] || []} votes={votesOn[p.id] || 0} />)}
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
        <Btn style={{ width: "auto" }} disabled={saving} onClick={savePng}>{saving ? "Сохраняю…" : "⬇ Скачать картинку"}</Btn>
        <Btn style={{ width: "auto" }} bg="#fff" color={C.goldDeep} onClick={saveText}>⬇ Скачать текст партии</Btn>
      </div>
      <details style={{ marginTop: 8 }}><summary style={{ fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>Что значат значки</summary><div style={{ marginTop: 6 }}><Legend /></div></details>
    </Block>

    <Block stripe={C.goldDeep}>
      <h2 style={h2}>Кто сколько говорил</h2>
      <table style={{ borderCollapse: "collapse", fontSize: 15, width: "100%" }}>
        <thead><tr>{["Игрок", "Роль", "Выступления", "Задал вопросов", "Ответил"].map((x) => <th key={x} style={{ textAlign: "left", padding: "6px 10px", fontSize: 13, color: C.inkSoft }}>{x}</th>)}</tr></thead>
        <tbody>{stat.map(({ p, s, q, a }) => <tr key={p.id}><td style={{ ...td, fontWeight: 700 }}>{playerName(p)}</td><td style={td}>{ROLE_RU[g.roles[p.id]]}</td><td style={td}>{s}</td><td style={td}>{q}</td><td style={td}>{a}</td></tr>)}</tbody>
      </table>
    </Block>

    <Block stripe={C.inkSoft}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <h2 style={{ ...h2, margin: 0 }}>Ход партии по кругам</h2>
        <button onClick={() => setOpen(open.size ? new Set() : new Set(circles))} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, padding: "6px 10px", fontFamily: SERIF, cursor: "pointer", color: C.ink }}>{open.size ? "Свернуть всё" : "Развернуть всё"}</button>
      </div>
      {circles.map((c) => {
        const talk = (g.talk || []).filter((x) => x.circle === c), acts = (g.history || []).filter((h) => h.circle === c), on = open.has(c);
        return (
          <div key={c} style={{ borderTop: `1px solid ${C.line}`, marginTop: 8 }}>
            <button onClick={() => setOpen((s) => { const x = new Set(s); x.has(c) ? x.delete(c) : x.add(c); return x; })} style={{ all: "unset", cursor: "pointer", display: "flex", justifyContent: "space-between", width: "100%", padding: "10px 0", fontWeight: 800, fontSize: 17, color: C.ink }}>
              <span>{c === 1 ? "Визитки" : c === 2 ? "Круг 1 · «я не мафия»" : rnRu(c)}</span>
              <span style={{ fontSize: 13.5, fontWeight: 500, color: C.inkSoft }}>фраз: {talk.length}{acts.length ? " · действие" : ""} {on ? "▲" : "▼"}</span>
            </button>
            {on && <div style={{ paddingBottom: 10 }}>
              {!talk.length && <div style={{ fontSize: 14, color: C.inkSoft }}>Нажатых фраз нет — говорили своими словами.</div>}
              {talk.map((x, i) => (
                <div key={i} style={{ padding: "6px 0", borderTop: i ? `1px dashed ${C.line}` : "none", marginLeft: x.kind === "answer" ? 22 : 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: x.kind === "ask" ? BLUE : C.inkSoft }}>{x.kind === "ask" ? `${nm(x.who)} → ${nm(x.to)} · вопрос` : x.kind === "answer" ? `${nm(x.who)} → ${nm(x.to)} · ответ` : nm(x.who)}</div>
                  <div lang="es" style={{ fontSize: 17, color: C.ink }}>{x.es || "(спросил вслух, ведущий отметил)"}</div>
                  {x.ru && <div style={{ fontSize: 13, color: C.inkSoft }}>{x.ru}</div>}
                </div>
              ))}
              {acts.map((h) => (
                <div key={h.n} style={{ marginTop: 10, padding: "10px 12px", borderRadius: 10, background: "#f6faf6", border: `1px solid ${C.line}` }}>
                  <div style={{ fontWeight: 800, marginBottom: 4 }}>Действие {h.n}</div>
                  {row("Доктор защитил", h.protect ? nm(h.protect) : "—")}
                  {row("Мафия стреляла в", h.shot ? nm(h.shot) : "—")}
                  {row("Детектив стрелял в", h.susp ? nm(h.susp) : "—")}
                  {Object.keys(h.votes || {}).length > 0 && row("Голоса города", pairs(h.votes) || "—")}
                  {h.revote && row("Переголосование", pairs(h.revote.votes) || "—")}
                  {Object.keys(h.guesses || {}).length > 0 && row("Догадки мирных", Object.entries(h.guesses).map(([a, b]) => `${nm(a)} думает на ${nm(b)}`).join(" · "))}
                  {row("Город выбрал", h.cityChoice ? nm(h.cityChoice) : "никого")}
                  {(h.eliminated || []).length > 0 && row("Выбыли", h.eliminated.map((x) => `${nm(x)} (${ROLE_RU[g.roles[x]]})`).join(", "))}
                  {(h.caught || []).length > 0 && row("Поймана мафия", h.caught.map(nm).join(", "))}
                </div>
              ))}
            </div>}
          </div>
        );
      })}
      <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 8 }}>Записаны только фразы, нажатые на пультах. Сказанное своими словами не записывается.</div>
    </Block>
  </>);
}
