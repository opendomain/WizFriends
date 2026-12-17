// Cube geometry shared by the viewer, scenes and clues.
// Right-handed: +x right, +y top, +z front. Face order: Top, Bottom, Front, Back, Left, Right.

export const FACE_NAMES = ['Top', 'Bottom', 'Front', 'Back', 'Left', 'Right'];
export const NORMALS = [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [-1, 0, 0], [1, 0, 0]];
export const UPS = [[0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]];

export const cross = ([a0, a1, a2], [b0, b1, b2]) => [a1 * b2 - a2 * b1, a2 * b0 - a0 * b2, a0 * b1 - a1 * b0];
export const RIGHTS = UPS.map((up, f) => cross(up, NORMALS[f]));

export const mulMatVec = (m, [x, y, z]) => m.map(([a, b, c]) => a * x + b * y + c * z);

/** Index of the face whose outward normal matches vector v (or -1). */
export const faceIndexOf = (v) =>
  NORMALS.findIndex((n) => Math.abs(n[0] - v[0]) + Math.abs(n[1] - v[1]) + Math.abs(n[2] - v[2]) < 0.2);

/** Local face of a cube (orientation matrix m) that points to world face d. */
export const localFaceOf = (m, d) => NORMALS.findIndex((n) => faceIndexOf(mulMatVec(m, n)) === d);

/** Centre of position p (1-based) in an n x n x n grid, centred on the origin. */
export const positionCenter = (n, p) => {
  const i = p - 1;
  const h = (n - 1) / 2;
  const x = i % n;
  const y = n - 1 - Math.floor(i / (n * n));
  const z = n - 1 - (Math.floor(i / n) % n);
  return [x - h, y - h, z - h];
};

/** World faces of position p that are on the outside of the assembly. */
export const exteriorFaces = (n, p) => {
  const h = (n - 1) / 2;
  const [x, y, z] = positionCenter(n, p).map((v) => v + h);
  const m = n - 1;
  return [
    [y === m, 0], [y === 0, 1], [z === m, 2], [z === 0, 3], [x === 0, 4], [x === m, 5],
  ].filter(([on]) => on).map(([, d]) => d);
};

/** Human name of a spot, e.g. "top-front-left". */
export const spotName = (n, p) => {
  const h = (n - 1) / 2;
  const [x, y, z] = positionCenter(n, p).map((v) => v + h);
  if (n === 2) return [['bottom', 'top'][y], ['back', 'front'][z], ['left', 'right'][x]].join('-');
  const words = [['bottom', 'middle', 'top'][y], ['back', 'middle', 'front'][z], ['left', 'middle', 'right'][x]];
  return words.filter((w) => w !== 'middle').join('-') || 'middle';
};

export const range1 = (count) => Array.from({ length: count }, (_, k) => k + 1);

// ---------- quaternions, for smooth turning animations ----------
export const matToQuat = (m) => {
  const t = m[0][0] + m[1][1] + m[2][2];
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return [s / 4, (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s];
  }
  if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2;
    return [(m[2][1] - m[1][2]) / s, s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s];
  }
  if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2;
    return [(m[0][2] - m[2][0]) / s, (m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s];
  }
  const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2;
  return [(m[1][0] - m[0][1]) / s, (m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4];
};

export const quatToMat = ([w, x, y, z]) => [
  [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
];

export const slerp = (a, b, t) => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  let q = b;
  if (d < 0) { q = b.map((v) => -v); d = -d; }
  if (d > 0.9995) {
    const r = a.map((v, i) => v + (q[i] - v) * t);
    const len = Math.hypot(...r);
    return r.map((v) => v / len);
  }
  const th = Math.acos(d);
  const s = Math.sin(th);
  return a.map((v, i) => (Math.sin((1 - t) * th) * v + Math.sin(t * th) * q[i]) / s);
};
