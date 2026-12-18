// State transitions. Each function takes the current state (and data where needed) and returns a patch.
// Nothing here touches the DOM.

export const DEFAULT_VIEW = Object.freeze({ yaw: -33, pitch: 26, zoom: 1 });
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 4;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const now = () => performance.now();

export const goToStep = (state, data, index, reducedMotion) => {
  const step = clamp(index, 0, data.steps.length - 1);
  const { id, scene } = data.steps[step];
  return {
    step,
    hint: 0,
    option: null,
    view: DEFAULT_VIEW,
    sceneStartedAt: now(),
    cubeCard: null,
    tocOpen: false,
    spin: Boolean(scene.spin) && !reducedMotion,
    seen: state.seen.includes(id) ? state.seen : [...state.seen, id],
  };
};

// ---------- hints (revealed one at a time from the 3D viewer) and independent view options ----------
export const nextHint = (state, total) => (state.hint < total ? { hint: state.hint + 1, option: null, sceneStartedAt: now(), cubeCard: null } : null);
export const previousHint = (state) => (state.hint > 0 ? { hint: state.hint - 1, sceneStartedAt: now(), cubeCard: null } : null);
export const pressOption = (state, k) => ({ option: state.option === k ? null : k, hint: 0, sceneStartedAt: now(), cubeCard: null });

// ---------- viewer ----------
/** Trait names on stickers: the user's choice wins, otherwise the scene decides. */
export const namesOn = (state, scene) => state.names ?? (scene?.tag != null);
export const toggleNames = (state, scene) => ({ names: !namesOn(state, scene) });
export const toggleSpin = (state) => ({ spin: !state.spin });
export const toggleInspect = (state) => ({ inspect: !state.inspect, cubeCard: null });
export const resetView = () => ({ view: DEFAULT_VIEW });
export const replay = () => ({ sceneStartedAt: now() });
export const rotateView = (state, dYaw, dPitch) => ({
  view: { ...state.view, yaw: state.view.yaw + dYaw, pitch: clamp(state.view.pitch + dPitch, -85, 85) },
});
export const zoomBy = (state, factor) => ({ view: { ...state.view, zoom: clamp(state.view.zoom * factor, ZOOM_MIN, ZOOM_MAX) } });
export const setZoom = (state, zoom) => ({ view: { ...state.view, zoom: clamp(zoom, ZOOM_MIN, ZOOM_MAX) } });
export const openCubeCard = (state, cube) => (state.inspect ? { cubeCard: cube } : null);
export const closeCubeCard = () => ({ cubeCard: null });
export const toggleToc = (state) => ({ tocOpen: !state.tocOpen });

// ---------- puzzle picker: { mode: 'easy' | 'expert', asm: 'S1'..'S4' | 'W', a: trait index, i: puzzle index } ----------
const pick = (state, patch, extra = {}) => ({ picker: { ...state.picker, ...patch }, hint: 0, sceneStartedAt: now(), cubeCard: null, ...extra });
export const chooseMode = (state, mode) => pick(state, { mode, i: null });
export const chooseAssembly = (state, asm) => pick(state, { asm, i: null }, { view: DEFAULT_VIEW });
export const chooseTrait = (state, a) => pick(state, { a, i: null });
export const choosePuzzle = (state, i) => pick(state, { i }, { view: DEFAULT_VIEW, spin: false });

export const solvedKey = ({ picker: { mode, asm, a, i } }) => `${mode}-${asm}-${a}-${i}`;
export const toggleCheck = (state, key) => ({ checks: { ...state.checks, [key]: !state.checks[key] } });
export const setSetColor = (state, set, color) => ({ setColors: { ...state.setColors, [set]: color } });
