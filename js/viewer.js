import { faceAllowed, inspectionAllowed } from './hints.js';
// Canvas 2D renderer for the cubes (orthographic, painter's algorithm) and its pointer controls.
// The viewer owns no application state: it draws whatever scene and view it is given and reports
// gestures through callbacks.
import { NORMALS, RIGHTS, UPS, faceIndexOf, matToQuat, mulMatVec, positionCenter, quatToMat, slerp } from './geometry.js';

const DURATION = 750;
const LIGHT = (() => {
  const l = [-0.35, 0.8, 0.55];
  const len = Math.hypot(...l);
  return l.map((v) => v / len);
})();
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3);

export const createViewer = ({ canvas, sprite, cubes, reducedMotion, onRotate, onZoomBy, onSetZoom, onReset, onPick, onInvalidate = () => {} }) => {
  const ctx = canvas.getContext('2d');
  const quats = cubes.rots.map(matToQuat);
  const fits = new WeakMap();
  let size = { w: 0, h: 0, dpr: 1 };
  let hitFaces = [];
  let lastScene = null;
  let lastView = null;
  const duration = reducedMotion ? 1 : DURATION;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr);
    const h = Math.round(r.height * dpr);
    if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; }
    size = { w: r.width, h: r.height, dpr };
    onInvalidate();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const fitOf = (scene) => {
    if (fits.has(scene)) return fits.get(scene);
    const pts = [...scene.items.map(({ x, y, z }) => [x, y, z]), ...(scene.ghosts ?? []).map((p) => positionCenter(scene.n, p))];
    let fit = { c: [0, 0, 0], r: 1.5 };
    if (pts.length) {
      const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k])));
      const hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])));
      const c = lo.map((v, k) => (v + hi[k]) / 2);
      const r = Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))) + 0.62;
      fit = { c, r };
    }
    fits.set(scene, fit);
    return fit;
  };

  const viewTransform = ({ yaw, pitch }) => {
    const a = (yaw * Math.PI) / 180;
    const b = (pitch * Math.PI) / 180;
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    return ([x0, y0, z0]) => {
      const x = ca * x0 + sa * z0;
      const z = -sa * x0 + ca * z0;
      return [x, cb * y0 - sb * z, sb * y0 + cb * z];
    };
  };

  const itemPose = (it, elapsed) => {
    let p = [it.x, it.y, it.z];
    let q = quats[it.o];
    if (it.anim) {
      const k = reducedMotion ? 1 : ease((elapsed - (it.anim.delay ?? 0)) / duration);
      const f = it.anim.from;
      p = [f[0] + (it.x - f[0]) * k, f[1] + (it.y - f[1]) * k + Math.sin(Math.PI * k) * 0.9, f[2] + (it.z - f[2]) * k];
      if (it.anim.fromO !== undefined) q = slerp(quats[it.anim.fromO], quats[it.o], k);
    }
    if (it.lift) p = [p[0], p[1] + 0.7 + (reducedMotion ? 0 : Math.sin(elapsed / 300) * 0.08), p[2]];
    return { p, m: quatToMat(q) };
  };

  /** Draw one frame. opts: { names, setColors, startedAt } */
  const draw = (scene, view, { names, setColors, startedAt }, now) => {
    lastScene = scene;
    lastView = view;
    const { w: W, h: H, dpr } = size;
    if (!scene || !W) return;
    const c = ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const V = viewTransform(view);
    const fit = fitOf(scene);
    const S = (Math.min(W, H * 1.05) / (2 * fit.r)) * view.zoom;
    const cx = W / 2;
    const cy = H / 2 + 6;
    const project = (p) => {
      const v = V([p[0] - fit.c[0], p[1] - fit.c[1], p[2] - fit.c[2]]);
      return [cx + v[0] * S, cy - v[1] * S, v[2]];
    };
    const projectVec = (v) => {
      const t = V(v);
      return [t[0] * S, -t[1] * S];
    };
    const elapsed = now - startedAt;

    // soft floor shadow
    const floor = project([fit.c[0], -scene.n / 2 - 0.02, fit.c[2]]);
    const rad = S * fit.r;
    const shadow = c.createRadialGradient(floor[0], floor[1], 4, floor[0], floor[1], rad * 0.9);
    shadow.addColorStop(0, '#00000055');
    shadow.addColorStop(1, '#00000000');
    c.fillStyle = shadow;
    c.beginPath();
    c.ellipse(floor[0], floor[1], rad * 0.95, rad * 0.95 * Math.max(0.15, Math.abs(Math.sin((view.pitch * Math.PI) / 180))), 0, 0, Math.PI * 2);
    c.fill();

    const identity = cubes.rots[0];
    const list = [
      ...scene.items.map((it, idx) => ({ it, idx, pose: itemPose(it, elapsed) })),
      ...(scene.ghosts ?? []).map((p) => ({ ghost: true, pose: { p: positionCenter(scene.n, p), m: identity } })),
    ].map((e) => ({ ...e, depth: project(e.pose.p)[2] }))
      .sort((a, b) => a.depth - b.depth);

    const pulse = 1;
    const mask = scene.mask ?? null;
    const tag = names && scene.tag != null ? scene.tag : null;
    hitFaces = [];

    for (const e of list) {
      const { p, m } = e.pose;
      for (let f = 0; f < 6; f += 1) {
        const nw = mulMatVec(m, NORMALS[f]);
        const nv = V(nw);
        if (nv[2] <= 1e-6) continue;
        const uw = mulMatVec(m, UPS[f]);
        const rw = mulMatVec(m, RIGHTS[f]);
        const tl = project([0, 1, 2].map((k) => p[k] + 0.5 * nw[k] - 0.5 * rw[k] + 0.5 * uw[k]));
        const a = projectVec(rw);
        const b = projectVec(uw.map((v) => -v));
        // face drawn in a 0..100 square mapped onto its parallelogram
        c.setTransform((dpr * a[0]) / 100, (dpr * a[1]) / 100, (dpr * b[0]) / 100, (dpr * b[1]) / 100, dpr * tl[0], dpr * tl[1]);
        const light = 0.62 + 0.38 * Math.max(0, nv[0] * LIGHT[0] + nv[1] * LIGHT[1] + nv[2] * LIGHT[2]);

        if (e.ghost) {
          c.fillStyle = 'rgba(200,185,255,0.10)';
          c.fillRect(0, 0, 100, 100);
          c.strokeStyle = 'rgba(215,200,255,0.55)';
          c.lineWidth = 2;
          c.setLineDash([6, 5]);
          c.strokeRect(3, 3, 94, 94);
          c.setLineDash([]);
          continue;
        }
        const { it } = e;
        const d = faceIndexOf(nw);
        const face = cubes.inv[it.c][f];
        c.globalAlpha = it.dim ? 0.38 : 1;
        c.fillStyle = setColors[cubes.set[it.c]];
        c.fillRect(0, 0, 100, 100);
        const showSticker = faceAllowed(scene, d, it) && (!mask || d === faceIndexOf(mulMatVec(cubes.rots[it.o], NORMALS[f])));
        if (showSticker && sprite.complete && sprite.naturalWidth) {
          const ts = sprite.naturalWidth / cubes.sprite.cols;
          c.drawImage(sprite, (face.i % cubes.sprite.cols) * ts, Math.floor(face.i / cubes.sprite.cols) * ts, ts, ts, 5, 5, 90, 90);
        } else {
          c.fillStyle = 'rgba(255,255,255,0.18)';
          c.fillRect(8, 8, 84, 84);
        }
        c.fillStyle = `rgba(10,4,25,${(1 - light).toFixed(3)})`;
        c.fillRect(0, 0, 100, 100);
        if (showSticker && tag !== null) {
          const text = cubes.names[tag][face.v[tag]];
          c.font = '800 15px Nunito, system-ui, sans-serif';
          const tw = c.measureText(text).width;
          c.fillStyle = '#fff';
          c.strokeStyle = '#111';
          c.lineWidth = 1.5;
          c.beginPath();
          c.roundRect(50 - tw / 2 - 5, 7, tw + 10, 21, 6);
          c.fill();
          c.stroke();
          c.fillStyle = '#111';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(text, 50, 18);
        }
        c.strokeStyle = '#140a24';
        c.lineWidth = 2.2;
        c.strokeRect(0, 0, 100, 100);
        if (it.hl === 'all' || (Array.isArray(it.hl) && it.hl.includes(d))) {
          c.strokeStyle = `rgba(242,182,50,${(0.55 + 0.45 * pulse).toFixed(2)})`;
          c.lineWidth = 7;
          c.strokeRect(3.5, 3.5, 93, 93);
        }
        c.globalAlpha = 1;
        const quad = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([u, v]) => [tl[0] + (a[0] * u) / 100 + (b[0] * v) / 100, tl[1] + (a[1] * u) / 100 + (b[1] * v) / 100]);
        if (inspectionAllowed(scene)) hitFaces.push({ cube: it.c, quad });
      }
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const label of scene.labels ?? []) {
      const [sx, sy] = project([label.x, label.y, label.z]);
      c.font = '800 12px Nunito, system-ui, sans-serif';
      const tw = c.measureText(label.t).width;
      c.fillStyle = '#f2b632';
      c.beginPath();
      c.roundRect(sx - tw / 2 - 6, sy - 10, tw + 12, 20, 10);
      c.fill();
      c.fillStyle = '#2a1846';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label.t, sx, sy);
    }
  };

  // ---------- pointer controls ----------
  const pointers = new Map();
  let press = null;
  let pinch = null;
  let dragging = false;

  const insideQuad = ([px, py], quad) => {
    let sign = 0;
    for (let i = 0; i < 4; i += 1) {
      const [ax, ay] = quad[i];
      const [bx, by] = quad[(i + 1) % 4];
      const cr = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      if (cr === 0) continue;
      if (sign === 0) sign = Math.sign(cr);
      else if (Math.sign(cr) !== sign) return false;
    }
    return true;
  };
  const cubeAt = (clientX, clientY) => {
    const r = canvas.getBoundingClientRect();
    const pt = [clientX - r.left, clientY - r.top];
    for (let i = hitFaces.length - 1; i >= 0; i -= 1) if (insideQuad(pt, hitFaces[i].quad)) return hitFaces[i].cube;
    return null;
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    press = { x: e.clientX, y: e.clientY, moved: false };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: lastView?.zoom ?? 1 };
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch && pinch.dist > 0) {
      const [a, b] = [...pointers.values()];
      onSetZoom((pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.dist);
      if (press) press.moved = true;
      return;
    }
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) {
      press.moved = true;
      dragging = true;
      canvas.classList.add('is-dragging');
    }
    if (dragging) onRotate((e.clientX - prev.x) * 0.45, (e.clientY - prev.y) * 0.45);
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (press && !press.moved && e.type === 'pointerup') onPick(cubeAt(e.clientX, e.clientY));
      dragging = false;
      press = null;
      canvas.classList.remove('is-dragging');
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    onZoomBy(Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  canvas.addEventListener('dblclick', () => onReset());

  return {
    draw,
    isDragging: () => dragging,
    drawnFaceCount: () => hitFaces.length,
    lastScene: () => lastScene,
  };
};
