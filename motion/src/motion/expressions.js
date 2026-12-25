// Solve only portable expression coefficients, wrist transforms and local bone
// directions. Image landmarks are transient guides for the camera inset.
import { Euler, Matrix4, Quaternion, Vector3 } from "../../../lib/three.core.min.js";
import { SHAPES, shapeIndex, wrists, HAND_WIDTH, detailClip } from "./detail.js";

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const coords = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

export function restFace(t = 0) {
  const row = Array(6 + SHAPES.length).fill(0);
  row[0] = t;
  row[5] = 1;
  return row;
}

function face({ shapes, matrix, points }, seconds) {
  if (matrix?.length !== 16 || !matrix.every(Number.isFinite) || !shapes?.length) return;
  const rot = new Matrix4().fromArray(matrix);
  if (rot.determinant() <= 1e-6) return;
  const row = restFace(seconds);
  new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(rot)).normalize().toArray(row, 2);
  let seen = 0;
  for (const { categoryName, score } of shapes) {
    if (!Object.hasOwn(shapeIndex, categoryName) || !Number.isFinite(score)) continue;
    row[shapeIndex[categoryName]] = clamp(score);
    seen++;
  }
  if (!seen) return;
  row[1] = 1;
  return { row, status: "face", points };
}

// Lengths from wrist to knuckle, then the three articulated segments, in
// metres. Retarget every frame to one skeleton so foreshortening and camera
// noise do not stretch the fingers.
export const lengths = [
  0.038, 0.034, 0.028, 0.023, 0.094, 0.043, 0.025, 0.020,
  0.095, 0.047, 0.029, 0.021, 0.091, 0.043, 0.027, 0.020,
  0.084, 0.034, 0.020, 0.018,
];
export const parent = joint => joint % 4 === 1 ? 0 : joint - 1;
const base = [[-24, 27, 12], [-30, 89, 0], [-8, 95, -2], [13, 90, 1], [32, 77, 6]];
const spread = [-0.68, -0.153, -0.025, 0.083, 0.225];
function poseDigits(row, side, curl, fan) {
  const sign = side ? -1 : 1, start = wrists[side] + 8;
  for (let d = 0; d < 5; d++) {
    const [x,y,z] = base[d];
    const flex = curl[d], offset = start + d * 12;
    new Vector3(x*sign, y, z).normalize().toArray(row, offset);
    for (let k = 1; k <= 3; k++) {
      const angle = d === 0 ? 0.19 + flex * (0.72 + 0.75*k) : 0.04*k + flex * [0,1.56,3.31,4.26][k];
      const splay = spread[d] * sign * (0.72 + fan * 0.52) * (1 - flex * 0.84);
      new Vector3(Math.sin(splay)+(d === 0 ? sign*flex*(k-1)*0.39 : 0), Math.cos(splay)*Math.cos(angle), Math.sin(angle))
        .normalize().toArray(row, offset + 3*k);
    }
  }
}
export function restHands(t = 0) {
  const row = Array(1 + 2 * HAND_WIDTH).fill(0);
  row[0] = t;
  wrists.forEach((n, side) => {
    row[n+1] = side ? -0.44 : 0.44;
    row[n+2] = -0.41;
    row[n+3] = 0.31;
    row[n+7] = 1;
    poseDigits(row, side, [0.08,0.04,0.05,0.075,0.12], 0.25);
  });
  return row;
}
export const handPoints = () => Array.from({ length: 21 }, () => new Vector3());
const rest = restHands();
const temp = new Vector3();

export function articulate(row, side, amount = 1, points = handPoints()) {
  const start = wrists[side] + 8;
  points[0].set(0,0,0);
  for (let j = 1; j <= 20; j++) {
    const n = start + 3*(j-1);
    const direction = points[j].fromArray(row,n);
    if (amount < 1) direction.lerp(temp.fromArray(rest,n), 1-amount);
    if (direction.lengthSq() < 1e-9) direction.fromArray(rest,n);
    direction.setLength(lengths[j-1]).add(points[parent(j)]);
  }
  return points;
}

// Keep the four finger roots on the avatar's palm when the source is
// foreshortened. The same anchors are used for the tip solve and the preview.
const open = [articulate(rest,0),articulate(rest,1)];
export function poseHand(row, side, amount = 1, points = handPoints()) {
  articulate(row,side,amount,points);
  for (const j of [5,9,13,17]) {
    const dx = (open[side][j].x-points[j].x)*0.82;
    for (let k = j; k < j+4; k++) points[k].x += dx;
  }
  return points;
}

// A small FABRIK solve preserves contact when the performer's own finger
// lengths differ from the character's. Leave the metacarpals and all
// uninvolved fingers untouched. The resulting directions travel in the take.
function placeTip(row, side, points, tip, target) {
  const base = tip-3, root = points[base].clone();
  for (let pass=0; pass<8 && points[tip].distanceToSquared(target)>1e-8; pass++) {
    points[tip].copy(target);
    for (let j=tip-1; j>=base; j--) {
      points[j].sub(points[j+1]).setLength(lengths[j]).add(points[j+1]);
    }
    points[base].copy(root);
    for (let j=base+1; j<=tip; j++) {
      points[j].sub(points[j-1]).setLength(lengths[j-1]).add(points[j-1]);
    }
  }
  for (let j=base+1; j<=tip; j++) {
    temp.subVectors(points[j],points[j-1]);
    if (temp.lengthSq() > 1e-10) temp.normalize().toArray(row,wrists[side]+8+(j-1)*3);
  }
}

function preservePinch(row, side, image, p, aspect) {
  const distance = (a,b) => Math.hypot((image[a].x-image[b].x)*aspect,image[a].y-image[b].y);
  const palm = Math.max(distance(0,9),distance(5,17),0.02);
  const length = Math.max(0.01,p[0].distanceTo(p[9]));
  let weight = 0, tip;
  for (const j of [8,12,16,20]) {
    // Fingers crossing in the image can still be far apart in depth.
    const proximity = clamp((0.23-distance(4,j)/palm)/0.15) *
      clamp((0.37-p[4].distanceTo(p[j])/length)/0.2);
    if (proximity > weight) { tip = j; weight = proximity; }
  }
  if (!weight) return;
  const hand = poseHand(row,side), gap = hand[4].distanceTo(hand[tip]);
  if (gap < 0.0015) return;
  const change = (0.5 - 0.00075/gap)*weight;
  const first = hand[4].clone().lerp(hand[tip],change);
  const second = hand[tip].clone().lerp(hand[4],change);
  placeTip(row,side,hand,4,first);
  placeTip(row,side,hand,tip,second);
}

function solveHand({ points, world }, side, row, aspect) {
  if (points?.length !== 21 || world?.length !== 21 || !world.every(coords)) return false;
  const p = world.map(({ x,y,z }) => new Vector3(x,-y,-z));
  const across = p[17].clone().sub(p[5]).multiplyScalar(side ? -1 : 1);
  const up = p[9].clone().lerp(p[13],0.38).sub(p[0]).normalize();
  const normal = new Vector3().crossVectors(across, up);
  if (normal.lengthSq() < 0.000001) return false;
  normal.normalize();
  across.crossVectors(up, normal);
  const orientation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across, up, normal)).normalize();
  const n = wrists[side];
  orientation.toArray(row, n+4);
  orientation.invert();
  for (let j = 1; j <= 20; j++) {
    const dir = temp.copy(p[j]).sub(p[parent(j)]);
    if (dir.lengthSq() < 1e-10) return false;
    dir.normalize().applyQuaternion(orientation).toArray(row, n+8+(j-1)*3);
  }
  row[n] = 1;
  row[n+1] = clamp(points[0].x*2-1, -1.25, 1.25);
  row[n+2] = clamp(1-points[0].y*2, -1.25, 1.25);
  row[n+3] = clamp(Math.hypot((points[0].x - points[9].x)*aspect, points[0].y - points[9].y), 0, 2);
  preservePinch(row,side,points,p,aspect);
  return true;
}

function handsSolver() {
  const previous = [];
  return ({ hands = [], aspect = 1 }, seconds) => {
    const detected = hands.filter(h => h.points?.length === 21 && h.points.every(coords)).slice(0,2);
    if (!detected.length || !(aspect > 0) || !Number.isFinite(aspect)) return;
    // Assign both observations together. Brief ambiguous handedness or a change
    // of detector ordering must not transfer a performance to the other wrist.
    const cost = (h, side) => {
      if (!h) return 0;
      const last = previous[side], p = h.points[0], name = h.label?.categoryName;
      const mismatch = name && name !== (side ? "Right" : "Left");
      const penalty = mismatch ? clamp(h.label.score ?? 1) * 0.29 : 0;
      if (last && seconds - last.t < 0.32) {
        return penalty + Math.min(0.6, Math.hypot(p.x-last.x, p.y-last.y));
      }
      return penalty + 0.25 + Math.abs((side ? 0.25 : 0.75) - p.x) * 0.07;
    };
    const [a,b] = detected;
    if (cost(a,0)+cost(b,1) > cost(a,1)+cost(b,0)) detected.splice(0,2,b,a);
    const points = [null,null], row = restHands(seconds);
    detected.forEach((h, side) => {
      if (!h || !solveHand(h,side,row,aspect)) return;
      points[side] = h.points;
      previous[side] = { t: seconds, x: h.points[0].x, y: h.points[0].y, row };
    });
    if (!points[0] && !points[1]) return;
    // One hand can briefly disappear behind the other. Bridge a few frames
    // before releasing that wrist. The live guides show just detections.
    wrists.forEach((n,side) => {
      const last = previous[side];
      if (points[side] || !last || seconds-last.t >= 0.225) return;
      for (let i = n+1; i < n+HAND_WIDTH; i++) row[i] = last.row[i];
      row[n] = clamp((0.225-(seconds-last.t))/0.14);
    });
    return { row, points, status: !points[0] ? "right" : !points[1] ? "left" : "both" };
  };
}
export const detailSolver = kind => ({ map: kind === "face" ? face : handsSolver() });

const ease = x => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));
const pulse = (t, a, b, fade) => ease((t-a)/fade) * ease((b-t)/fade);
const turn = (x,y,z) => new Quaternion().setFromEuler(new Euler(x,y,z));

function faceExample(t) {
  const row = restFace(t), smile = pulse(t,0.32,2.68,0.66), say = pulse(t,2.48,4.24,0.46);
  const blink = Math.max(pulse(t,0.29,0.56,0.115), pulse(t,2.15,2.44,0.12), pulse(t,3.86,4.13,0.11));
  const look = Math.sin(t*Math.PI/2.4);
  // Fixate just before the head arrives, then look back to the viewer.
  const glance = 0.77*pulse(t,0.38,1.23,0.12) - 0.73*pulse(t,2.26,3.58,0.14)
    - 0.26*look + 0.42*pulse(t,4,4.58,0.14);
  const down = 0.66*pulse(t,2.95,3.74,0.17) - 0.58*pulse(t,0.64,1.47,0.12);
  row[1] = 1;
  turn(0.065*Math.sin(t*Math.PI/1.2), 0.24*look, -0.09*smile).toArray(row,2);
  const set = (name, value) => { row[shapeIndex[name]] = clamp(value); };
  for (const side of ["Left", "Right"]) {
    set("mouthSmile"+side, smile * (side === "Left" ? 0.96 : 0.82));
    set("cheekSquint"+side, smile * 0.52);
    set("eyeSquint"+side, smile * 0.31);
    set("eyeBlink"+side, blink);
    set("browOuterUp"+side, pulse(t,0.36,1.83,0.52) * (side === "Left" ? 0.84 : 0.43));
    set("eyeLookOut"+side, side === "Left" ? glance : -glance);
    set("eyeLookIn"+side, side === "Left" ? -glance : glance);
    set("eyeLookDown"+side, down);
    set("eyeLookUp"+side, -down);
  }
  set("browInnerUp", 0.68 * say);
  set("jawOpen", 0.26 * smile + (0.41+0.28 * Math.sin(t*10)) * say);
  set("mouthPucker", 0.91 * pulse(t,2.64,3.77,0.38));
  return row;
}

function handExample(t) {
  const row = restHands(t);
  wrists.forEach((n, side) => {
    const sign = side ? -1 : 1, u = t - side*0.35;
    const gather = pulse(u,1.86,3.68,0.76), wave = pulse(u,0,4.35,0.92);
    const curl = [0,1,2,3,4].map(d => {
      const offset = (side ? d : 4-d)*0.107;
      return 0.04 + (d === 0 ? 0.51 : 0.92)*pulse(u,0.45+offset,2.20-offset,0.42) +
        ((side ? d < 2 : d > 2) ? 0.86 : 0.035) * gather;
    });
    row[n] = 1;
    row[n+1] += sign*wave*0.046;
    row[n+2] += 0.085*wave*Math.sin(2.7*u);
    turn(-0.15*wave, -sign*0.55*wave, sign*(0.075+0.18*wave*Math.sin(3.2*u))).toArray(row,n+4);
    poseDigits(row,side,curl,0.8);
    const fist = pulse(u,0.73,1.96,0.39);
    function bend(j, x, y, z, amount) {
      const start = n+8+3*(j-1);
      temp.fromArray(row,start).lerp(new Vector3(sign*x,y,z).normalize(),amount).normalize().toArray(row,start);
    }
    bend(2,-18,12,26,fist);
    bend(3,4,19,20,fist);
    bend(4,20,9,4,fist);
    if (side && gather) {
      bend(2,-21,23,12,gather);
      bend(3,-7,23,15,gather);
      bend(4,6,21,8,gather);
      bend(6,-8,34,25,gather);
      bend(7,-6,-7,23,gather);
      bend(8,-3,-19,-6,gather);
      const hand = poseHand(row,side);
      placeTip(row,side,hand,4,hand[4].clone().lerp(new Vector3(0.046,0.096,0.045),gather));
      placeTip(row,side,hand,8,hand[8].clone().lerp(new Vector3(0.046,0.0975,0.045),gather));
    }
  });
  return row;
}

export function detailExample(kind) {
  const frames = Array.from({length:145}, (_,i) => (kind === "face" ? faceExample : handExample)(i/30));
  return detailClip(kind, kind === "face" ? "A knowing smile" : "Finger waves", frames);
}
