// Face and hands use independent takes. Body rows and the hub reader stay unchanged.
import { Quaternion, Vector3 } from "../../../lib/three.core.min.js";
import { FORMAT, MAX_BYTES, MAX_SECONDS, readTake } from "./player.js";

export const SHAPES = [
  "_neutral", "browDownLeft", "browDownRight", "browInnerUp",
  "browOuterUpLeft", "browOuterUpRight", "cheekPuff", "cheekSquintLeft",
  "cheekSquintRight", "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft",
  "eyeLookDownRight", "eyeLookInLeft", "eyeLookInRight", "eyeLookOutLeft",
  "eyeLookOutRight", "eyeLookUpLeft", "eyeLookUpRight", "eyeSquintLeft",
  "eyeSquintRight", "eyeWideLeft", "eyeWideRight", "jawForward",
  "jawLeft", "jawOpen", "jawRight", "mouthClose",
  "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight",
  "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight",
  "mouthPressLeft", "mouthPressRight", "mouthPucker", "mouthRight",
  "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
  "mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight",
  "mouthUpperUpLeft", "mouthUpperUpRight", "noseSneerLeft", "noseSneerRight",
];
export const DIGITS = ["thumb", "index", "middle", "ring", "little"];
export const HAND_JOINTS = ["wrist", ...DIGITS.flatMap(d =>
  (d === "thumb" ? ["CMC","MCP","IP","Tip"] : ["MCP","PIP","DIP","Tip"]).map(j => d + j))];
export const formats = { body: FORMAT, face: "dreamspace.face/1", hands: "dreamspace.hands/1" };
export const names = { body: "Body", face: "Face", hands: "Hands" };
export const kindOf = take => Object.keys(formats).find(kind => formats[kind] === take?.format);
export const shapeIndex = Object.fromEntries(SHAPES.map((key, i) => [key, i + 6]));
export const HAND_WIDTH = 68;
export const wrists = [1, 1 + HAND_WIDTH];
const width = { face: SHAPES.length + 6, hands: 1 + 2 * HAND_WIDTH };
const clamp = v => Math.min(1, Math.max(0, v));
const valid = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
const range = (x, fallback) => valid(x, 0, 1) ? x : fallback;
const round = v => +v.toFixed(5) || 0; // JSON has only one representation of zero.
const rotations = { face: [2], hands: wrists.map(base => base+4) };
const weights = { face: [1], hands: wrists };

export function detailClip(kind, name, frames, settings) {
  const gaze = kind === "face" && frames.some(row => row.gaze) ?
    frames.map(row => row.gaze ?? null) : undefined;
  return readAnimation({ format: formats[kind], name, frames, settings,
    channels: kind === "face" ? SHAPES : HAND_JOINTS, gaze });
}

export async function readAnimationFile(file) {
  if (!file || file.size > MAX_BYTES) throw Error("Choose a motion file smaller than 3 MB.");
  let data;
  try { data = JSON.parse(await file.text()); }
  catch { throw Error("Choose a Dreamspace .motion.json export."); }
  return readAnimation(data);
}

export function readAnimation(data) {
  const kind = kindOf(data);
  if (!kind || kind === "body") return readTake(data);
  const channels = kind === "face" ? SHAPES : HAND_JOINTS;
  if (!Array.isArray(data.channels) || data.channels.length !== channels.length ||
      !channels.every((v,i) => data.channels[i] === v)) throw Error("Unknown animation channels.");
  if (!Array.isArray(data.frames) || data.frames.length < 2 || data.frames.length > 1802) {
    throw Error("The take needs at least two frames and can last up to 30 seconds.");
  }
  if (data.gaze !== undefined && (kind !== "face" || !Array.isArray(data.gaze) ||
      data.gaze.length !== data.frames.length)) throw Error("Invalid screen gaze track.");
  let last = -1, seen = false;
  const frames = data.frames.map((row, i) => {
    if (!Array.isArray(row) || row.length !== width[kind] || !row.every(Number.isFinite) ||
        !valid(row[0], 0, MAX_SECONDS) || row[0] - last < 0.00001 || (!i && row[0] !== 0)) {
      throw Error("Invalid frame timing or channel count.");
    }
    last = row[0];
    for (const base of weights[kind]) {
      if (!valid(row[base], 0, 1)) throw Error("Invalid tracking weight.");
      if (row[base]) seen = true;
    }
    for (const n of rotations[kind]) {
      if (!valid(Math.hypot(...row.slice(n,n+4)), 0.99, 1.01)) throw Error("Invalid orientation.");
    }
    if (kind === "face") {
      if (!row.slice(6).every(v => valid(v, 0, 1))) throw Error("Invalid facial expression.");
    } else {
      for (const n of wrists) {
        if (!valid(row[n+1], -1.25, 1.25) || !valid(row[n+2], -1.25, 1.25) ||
            !valid(row[n+3], 0, 2)) throw Error("Invalid wrist position.");
        for (let j = n+8; j < n+HAND_WIDTH; j += 3) {
          if (!valid(Math.hypot(row[j], row[j+1], row[j+2]), 0.99, 1.01)) throw Error("Invalid finger direction.");
        }
      }
    }
    const copy = row.map(round);
    if (data.gaze && data.gaze[i] !== null) {
      const p = data.gaze[i];
      if (!row[1] || !Array.isArray(p) || p.length !== 2 || !p.every(v => valid(v,0,1))) {
        throw Error("Invalid screen gaze sample.");
      }
      copy.gaze = p.map(round);
    }
    return copy;
  });
  if (!seen || last < 0.1) throw Error("No tracked frames in this selection. Include some movement and try again.");
  const s = data.settings ?? {};
  return {
    format: formats[kind], channels: channels.slice(), frames,
    ...(data.gaze ? { gaze: frames.map(row => row.gaze ?? null) } : {}),
    name: typeof data.name === "string" && data.name.trim() ? data.name.trim().slice(0, 60) : names[kind] + " take",
    settings: {
      blend: range(s.blend, 1), smoothing: range(s.smoothing, 0.28), loop: s.loop !== false,
      rate: [0.25, 0.5, 1].includes(s.rate) ? s.rate : 1,
    },
  };
}

export function fadeDetail(kind, row, factor = 0) {
  for (const i of weights[kind]) row[i] *= factor;
  if (row.gaze) delete row.gaze;
  return row;
}

export function copyDetail(row) {
  const copy = row.slice();
  if (row.gaze) copy.gaze = row.gaze.slice();
  return copy;
}

// Never infer a gaze target through a blink, a missing face or a long gap.
// The exported positions already include temporal filtering during capture.
function sampleGaze(a,b,t,out) {
  const p = a.gaze, q = b.gaze;
  if (p && q && Math.abs(a[0]-b[0]) < 0.23) {
    out.gaze = p.map((v,i) => v+(q[i]-v)*t);
  } else if (p && t <= 0.00001) out.gaze = p.slice();
  else if (q && t >= 0.99999) out.gaze = q.slice();
  else if (out.gaze) delete out.gaze;
}

const unit = new Vector3(), target = new Vector3(), rotation = new Quaternion();
function mix(kind, a, b, t, out) {
  out.length = width[kind];
  for (const n of weights[kind]) {
    const q = n + (kind === "face" ? 1 : 4);
    // An invisible hand carries no orientation. Keep the visible pose
    // through a fade instead of rotating toward an arbitrary hidden pose.
    const f = !a[n] ? 1 : !b[n] ? 0 : t;
    out[n] = a[n] + (b[n] - a[n]) * t;
    for (let i = n+1; i < q; i++) out[i] = a[i] + (b[i] - a[i]) * f;
    Quaternion.slerpFlat(out, q, a, q, b, q, f);
    rotation.fromArray(out,q).normalize().toArray(out,q);
    if (kind === "face") {
      for (let i = 6; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * f;
    } else {
      for (let j = n+8; j < n+HAND_WIDTH; j += 3) {
        unit.fromArray(a,j);
        target.fromArray(b,j);
        if (unit.dot(target) < -0.95) {
          // A rare half-turn cannot be averaged as a zero-length segment.
          rotation.setFromUnitVectors(unit.normalize(), target.normalize());
          unit.applyQuaternion(rotation.slerp(identity, 1-f));
        } else unit.lerp(target, f);
        unit.normalize().toArray(out, j);
      }
    }
  }
  return out;
}
const identity = new Quaternion();

export function sampleDetail(kind, rows, time, out = []) {
  let i = 0, j = rows.length - 1;
  while (i + 1 < j) {
    const mid = (i+j) >>> 1;
    if (rows[mid][0] <= time) i = mid;
    else j = mid;
  }
  out[0] = time;
  const t = clamp((time - rows[i][0]) / (rows[j][0] - rows[i][0]));
  if (kind === "face") sampleGaze(rows[i],rows[j],t,out);
  return mix(kind, rows[i], rows[j], t, out);
}

export function loopDetail(kind, rows, time, start, end, loop, out, first) {
  sampleDetail(kind, rows, time, out);
  const fade = Math.min(0.14, (end-start)*0.13);
  if (loop && fade > 0 && time > end - fade) {
    const t = clamp((time-end+fade) / fade);
    mix(kind, out, sampleDetail(kind, rows, start, first), t*t*(3-2*t), out);
  }
  return out;
}

export function trimDetail(kind, rows, from, to) {
  const middle = rows.filter(row => row[0] > from + 0.0001 && row[0] < to - 0.0001);
  return [sampleDetail(kind, rows, from), ...middle, sampleDetail(kind, rows, to)].map(row => {
    const copy = copyDetail(row);
    copy[0] = round(row[0] - from);
    return copy;
  });
}

export function smoothDetail(kind, rows, amount) {
  if (!amount) return rows;
  const copy = rows.map(copyDetail);
  const window = 0.009 + 0.095 * amount * amount;
  for (const d of [1, -1]) {
    for (let i = d > 0 ? 1 : copy.length - 2; i >= 0 && i < copy.length; i += d) {
      const dt = Math.abs(copy[i][0] - copy[i-d][0]);
      mix(kind, copy[i], copy[i-d], Math.exp(-dt/window) * Math.min(1, amount*8), copy[i]);
    }
  }
  return copy;
}

export function followDetail(kind, previous, row, dt, amount) {
  if (!previous || !amount) return row.slice();
  return mix(kind, previous, row, 1 - Math.exp(-dt/(0.009 + 0.09 * amount * amount)), previous);
}

export function detailMovement(kind, a, b) {
  let total = 0;
  for (const n of weights[kind]) {
    const q = n + (kind === "face" ? 1 : 4);
    let dot = 0;
    for (let i = q; i < q+4; i++) dot += a[i]*b[i];
    let delta = 2*Math.acos(clamp(Math.abs(dot)));
    const stop = kind === "face" ? a.length : n+HAND_WIDTH;
    for (let i = q+4; i < stop; i++) delta += Math.abs(b[i] - a[i]) * (kind === "face" ? 0.7 : 0.07);
    if (kind === "hands") delta += Math.hypot(b[n+1]-a[n+1], b[n+2]-a[n+2]);
    total += delta * Math.min(a[n], b[n]);
  }
  return total;
}
