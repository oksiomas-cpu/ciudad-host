import React from "react";
import "./mafia-ui.css";

export const art = (name) => `/ui/mafia/${name}.png`;
const seatTones = ["jade", "blue", "rose", "ochre", "lilac", "plum", "aqua"];
const feminine = ["waves", "bun", "bob", "braids"];
const masculine = ["part", "crop", "curls", "shaved"];
const demoIdentities = [
  { portrait: "bun", tone: "rose" },    // Ana
  { portrait: "crop", tone: "blue" },   // Luis
  { portrait: "bob", tone: "lilac" },   // Carmen
  { portrait: "curls", tone: "ochre" }, // Diego
  { portrait: "braids", tone: "aqua" }, // Sofía
  { portrait: "shaved", tone: "plum" }, // Javier
];

export function playerIdentity(player, seat) {
  const bot = player?.id?.match(/^bot_([0-5])$/);
  if (bot) return demoIdentities[Number(bot[1])];

  const index = Math.max(0, seat);
  const tone = seatTones[index % seatTones.length];
  const options = player?.portraitGender === "f" ? feminine : player?.portraitGender === "m" ? masculine : null;
  return { tone, portrait: options ? options[index % options.length] : "neutral" };
}

const portraits = {
  neutral: ["M16 6l8 10-8 10-8-10z"],
  waves: ["M8 12c0-5 3-8 8-8s8 4 8 9c0 4 2 6 2 10-2 1-4 1-6 0m-8 0c-2 1-4 1-6 0 0-3 2-4 2-8m2 0c4 0 7-2 8-5 1 2 2 4 4 5 0 5-3 8-6 8s-6-3-6-8", "M12 24v2m8-2v2M5 30c2-4 5-4 7-4l4 3 4-3c2 0 5 0 7 4"],
  bun: ["M12 7a4 4 0 1 1 8 0m-12 8v-2a8 8 0 0 1 16 0v2m-14 0c3-1 6-4 6-6 2 3 4 5 6 6-1 5-3 8-6 8s-5-3-6-8", "M12 23v2m8-2v2M5 30c1-3 4-5 7-5l4 3 4-3c3 0 6 2 7 5"],
  crop: ["M9 14v-3c0-4 4-6 8-6h4l-1 3 3 1v5m-14 0c3-1 6-3 8-5 1 3 3 4 6 5v3c0 3-4 7-7 7s-7-4-7-7z", "M12 23v3l4 2 4-2v-3M5 30c1-3 4-4 7-4m8 0c3 0 6 1 7 4"],
  bob: ["M10 24H6l2-5v-6c0-5 3-8 8-8s8 3 8 8v6l2 5h-4m-12-9c4-1 6-3 8-5 1 2 2 4 4 5 0 5-3 8-6 8s-6-3-6-8", "M5 30c2-4 5-4 8-5m6 0c3 1 6 1 8 5m-14-6 3 3 3-3"],
  curls: ["M9 14c-3-2-1-5 1-5-1-3 3-5 5-3 2-3 5-2 6 1 3-1 5 2 3 4 2 2 1 4-1 4m-14-1v3c0 4 4 7 7 7s7-3 7-7v-3c-2 0-4-1-5-3-2 3-5 3-9 3", "M12 23v3h8v-3M5 30c1-3 4-4 7-4m8 0c3 0 6 1 7 4"],
  braids: ["M9 15v-2a7 7 0 0 1 14 0v2m-14 0c3 0 5-2 7-5 2 3 4 5 7 5 0 5-4 8-7 8s-7-3-7-8m0 2c-1 3-4 4-3 6l1 2-2 2m18-10c1 3 4 4 3 6l-1 2 2 2", "M10 27l3-2m6 0 3 2M8 30l2-3m12 0 2 3m-11-5 3 3 3-3"],
  shaved: ["M9 14c0-6 3-9 7-9s7 3 7 9m-14 0c-2 0-2 4 0 4 1 3 4 6 7 6s6-3 7-6c2 0 2-4 0-4", "M12 23v3m8-3v3M5 30c2-3 5-4 7-4m8 0c2 0 5 1 7 4m-15-4 4 3 4-3"],
  part: ["M9 15V9c1-3 4-5 8-5l6 1-1 4 1 2v4m-14 0 5-5 3-3c0 4 2 7 6 8v2c0 3-3 7-7 7s-7-4-7-7z", "M12 23v3l4 2 4-2v-3M5 30l2-3 5-1m8 0 5 1 2 3"],
};

export function Art({ name, size = 28, label }) {
  return <img className="mf-art" src={art(name)} width={size} height={size} alt={label || ""} />;
}

export function Avatar({ seat = 0, ghost = false, identity }) {
  const { tone, portrait } = identity || playerIdentity(null, seat);
  return (
    <span aria-hidden="true" className={`mf-avatar mf-avatar-contour${ghost ? " is-ghost" : ""}`} data-tone={tone}>
      <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        {portraits[portrait].map((path) => <path key={path} d={path} />)}
      </svg>
    </span>
  );
}

export function Seat({ name, seat, ghost, selected, disabled, onClick, current, identity }) {
  const content = <><Avatar seat={seat} ghost={ghost} identity={identity} /><span className="mf-seat-name">{name}</span></>;
  const className = "mf-seat" + (selected || current ? " is-selected" : "");
  return onClick
    ? <button className={className} disabled={disabled} aria-pressed={!!selected} onClick={onClick}>{content}</button>
    : <div className={className} aria-current={current || undefined}>{content}</div>;
}

export function Marks({ wounds, suspicions }) {
  return <span className="mf-marks">
    <span aria-label={`Раны: ${wounds ?? 0}`}><Art name="mark-wound" size={24} />{wounds ?? 0}</span>
    <span aria-label={`Подозрения: ${suspicions ?? 0}`}><Art name="mark-suspect" size={24} />{suspicions ?? 0}</span>
  </span>;
}
