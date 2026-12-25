// Shared with the Dreamspace hub. All transforms are local to the visual rig.
// Row layout: elapsed seconds, hip height, then [x,y,z,w,confidence] per joint.
// Optional horizontal offsets live beside the rows on disk. In memory each
// row carries its own offset so sampling, trimming and smoothing stay in sync.
import { Quaternion } from "../../../lib/three.core.min.js";

export const FORMAT = "dreamspace.motion/1";
export const BONES = [
  "hips", "chest", "head",
  "leftUpperArm", "leftLowerArm", "leftHand", "rightUpperArm", "rightLowerArm", "rightHand",
  "leftUpperLeg", "leftLowerLeg", "leftFoot", "rightUpperLeg", "rightLowerLeg", "rightFoot",
];
export const WIDTH = 2 + BONES.length * 5;
export const MAX_SECONDS = 30, MAX_BYTES = 3 * 1024 * 1024;
export const MAX_SWAY = 0.25;
export const modes = ["full", "upper", "lower"];
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const valid = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;

export function joints(rig) {
  const [l, r] = rig.limbs;
  return [rig.pelvis, rig.chest, rig.head, l.arm, l.elbow, l.hand, r.arm, r.elbow, r.hand,
    l.thigh, l.shin, l.foot, r.thigh, r.shin, r.foot];
}

export function copyPose(row) {
  const copy = row.slice();
  if (row.offset) copy.offset = row.offset.slice();
  return copy;
}

// Rebuild the allowlisted shape. No source paths, script, URLs or media pass through.
export function readTake(data) {
  if (data?.format !== FORMAT || !Array.isArray(data.joints) || data.joints.length !== BONES.length ||
      data.joints.some((v, i) => v !== BONES[i])) throw Error("Choose a Dreamspace .motion.json file.");
  if (!Array.isArray(data.frames) || data.frames.length < 2 || data.frames.length > 1802) {
    throw Error("The take has no usable frames or exceeds 30 seconds.");
  }
  const offsets = data.hipOffsets;
  if (offsets !== undefined && (!Array.isArray(offsets) || offsets.length !== data.frames.length)) {
    throw Error("Invalid hip offset count.");
  }
  const q = new Quaternion();
  let time = -1;
  const frames = data.frames.map((row, index) => {
    if (!Array.isArray(row) || row.length !== WIDTH || !valid(row[0], 0, MAX_SECONDS + 0.001) ||
        row[0] - time < 0.00001 || (!index && row[0] !== 0) || !valid(row[1], 0.22, 1.32)) {
      throw Error("Invalid frame timing or hip height.");
    }
    time = row[0];
    const copy = row.slice();
    if (offsets) {
      const xz = offsets[index];
      if (!Array.isArray(xz) || xz.length !== 2 || !valid(xz[0], -MAX_SWAY, MAX_SWAY) ||
          !valid(xz[1], -MAX_SWAY, MAX_SWAY)) throw Error("Invalid hip offset.");
      copy.offset = xz.slice();
    }
    for (let n = 2; n < WIDTH; n += 5) {
      for (let j = 0; j < 4; j++) if (!valid(row[n+j], -1.001, 1.001)) throw Error("Invalid joint rotation.");
      q.fromArray(row, n);
      if (!valid(q.lengthSq(), 0.97, 1.03) || !valid(row[n+4], 0, 1)) throw Error("Invalid joint data.");
      q.normalize().toArray(copy, n);
    }
    return copy;
  });
  if (time < 0.1) throw Error("This motion is too short to play.");
  const s = data.settings || {};
  return {
    format: FORMAT, joints: BONES.slice(), frames,
    ...(offsets ? { hipOffsets: frames.map(row => row.offset) } : {}),
    name: typeof data.name === "string" && data.name.trim() ? data.name.trim().slice(0, 60) : "New take",
    settings: {
      layer: modes.includes(s.layer) ? s.layer : "full",
      blend: valid(s.blend, 0, 1) ? s.blend : 1,
      smoothing: valid(s.smoothing, 0, 1) ? s.smoothing : 0.35,
      loop: s.loop !== false,
      rate: [0.25, 0.5, 1].includes(s.rate) ? s.rate : 1,
      speed: valid(s.speed, 0, 7) ? s.speed : 0,
      tempo: valid(s.tempo, 75, 130) ? Math.round(s.tempo) : 100,
      view: ["front", "side", "follow"].includes(s.view) ? s.view : "front",
      motion: s.motion === "hub" ? "hub" : "smooth",
    },
  };
}

export async function readFile(file) {
  if (!file || file.size > MAX_BYTES) throw Error("Choose a motion file smaller than 3 MB.");
  let data;
  try { data = JSON.parse(await file.text()); }
  catch { throw Error("Couldn’t read that file. Choose a Dreamspace .motion.json export."); }
  return readTake(data);
}

function mix(a, b, t, out) {
  out[1] = a[1] + (b[1] - a[1]) * t;
  if (a.offset || b.offset) {
    out.offset ??= [0, 0];
    for (let i = 0; i < 2; i++) out.offset[i] = (a.offset?.[i] ?? 0) * (1 - t) + (b.offset?.[i] ?? 0) * t;
  } else if (out.offset) delete out.offset;
  for (let n = 2; n < WIDTH; n += 5) {
    Quaternion.slerpFlat(out, n, a, n, b, n, t);
    out[n+4] = a[n+4] + (b[n+4] - a[n+4]) * t;
  }
  return out;
}

// Symmetric time-based filtering avoids shifting a hand gesture later in its take.
export function smoothFrames(frames, amount) {
  if (!amount) return frames;
  const rows = frames.map(copyPose);
  const window = 0.014 + 0.115 * amount * amount;
  for (const dir of [1, -1]) {
    for (let i = dir > 0 ? 1 : rows.length - 2; i >= 0 && i < rows.length; i += dir) {
      const dt = Math.abs(rows[i][0] - rows[i-dir][0]);
      mix(rows[i], rows[i-dir], Math.exp(-dt / window) * Math.min(1, amount * 8), rows[i]);
    }
  }
  return rows;
}

export function sample(frames, time, out = new Array(WIDTH)) {
  let lo = 0, hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (frames[mid][0] <= time) lo = mid;
    else hi = mid;
  }
  const a = frames[lo], b = frames[hi];
  out[0] = time;
  return mix(a, b, clamp((time - a[0]) / (b[0] - a[0]), 0, 1), out);
}

// Evaluate a selected interval with a short, optional seam between the last and first poses.
export function sampleLoop(frames, time, start, end, loop, out, first) {
  const fade = Math.min(0.14, (end - start) * 0.13);
  sample(frames, time, out);
  if (loop && fade > 0 && time > end - fade) {
    const a = clamp((time - end + fade) / fade, 0, 1);
    mix(out, sample(frames, start, first), a * a * (3 - 2 * a), out);
  }
  return out;
}

export function createLayer(rig) {
  const bones = joints(rig), base = bones.map(b => b.quaternion.clone());
  const q = new Quaternion();
  const origin = rig.pelvis.position.clone();
  let active = false;
  return {
    // Restore before sampling the game's next pose. This keeps additive axes from accumulating.
    restore() {
      if (!active) return;
      for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(base[i]);
      rig.pelvis.position.copy(origin);
      active = false;
    },
    apply(row, layer, blend) {
      if (!row || !blend) return;
      active = true;
      origin.copy(rig.pelvis.position);
      if (layer !== "upper") {
        const weight = blend * row[6];
        rig.pelvis.position.y += (row[1] - origin.y) * weight;
        if (row.offset) {
          rig.pelvis.position.x += row.offset[0] * weight;
          rig.pelvis.position.z += row.offset[1] * weight;
        }
      }
      for (let i = 0; i < bones.length; i++) {
        const upper = i > 0 && i < 9;
        const b = bones[i], n = 2 + 5 * i;
        base[i].copy(b.quaternion);
        if ((layer === "upper" && !upper) || (layer === "lower" && upper)) continue;
        b.quaternion.slerp(q.fromArray(row, n), blend * row[n+4]);
      }
    },
  };
}
// Filter a live pose using elapsed wall time. Do not apply the playback filter
// twice when storing raw joint rotations.
export function follow(previous, row, dt, smoothing) {
  if (!previous || !smoothing) return copyPose(row);
  return mix(previous, row, 1 - Math.exp(-dt / (0.012 + 0.105 * smoothing * smoothing)), previous);
}
