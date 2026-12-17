import { hintIndex } from './hints.js';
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
    action: null,
    view: DEFAULT_VIEW,
    sceneStartedAt: now(),
    cubeCard: null,
    tocOpen: false,
    lastLesson: id === "welcome" ? state.lastLesson : id,
    spin: Boolean(scene.spin) && !reducedMotion,
    seen: state.seen.includes(id) ? state.seen : [...state.seen, id],
  };
};

export const pressAction = (state, k, count) => ({ action: hintIndex((state.action ?? -1)+1,k+1,count,true), sceneStartedAt: now(), cubeCard: null });

/** Trait names on stickers: the user's choice wins, otherwise the scene decides. */
export const namesOn = (state, scene) => state.names ?? (scene?.tag != null);
export const toggleNames = (state, scene) => ({ names: !namesOn(state, scene) });
export const toggleSpin = (state) => ({ spin: !state.spin });
export const resetView = () => ({ view: DEFAULT_VIEW });
export const replay = () => ({ sceneStartedAt: now() });
export const rotateView = (state, dYaw, dPitch) => ({
  view: { ...state.view, yaw: state.view.yaw + dYaw, pitch: clamp(state.view.pitch + dPitch, -90, 90) },
});
export const zoomBy = (state, factor) => ({ view: { ...state.view, zoom: clamp(state.view.zoom * factor, ZOOM_MIN, ZOOM_MAX) } });
export const setZoom = (state, zoom) => ({ view: { ...state.view, zoom: clamp(zoom, ZOOM_MIN, ZOOM_MAX) } });

export const openCubeCard = (cube) => ({ cubeCard: cube });
export const closeCubeCard = () => ({ cubeCard: null });
export const toggleToc = (state) => ({ tocOpen: !state.tocOpen });

// ---------- puzzle pickers ('easy' = 3x3x3 Uniform, 'expert' = Sudoku for sets or the large cube) ----------
export const chooseTrait = (state, mode, a) => ({ [mode]: { ...state[mode], a, i: null, clue: 0 }, cubeCard: null, sceneStartedAt: now() });
export const chooseAssembly = (state, asm) => ({ expert: { ...state.expert, asm, i: null, clue: 0 }, cubeCard: null, sceneStartedAt: now(), view: DEFAULT_VIEW });
export const choosePuzzle = (state, mode, i) => ({ [mode]: { ...state[mode], i, clue: 0 }, cubeCard: null, sceneStartedAt: now(), view: DEFAULT_VIEW, spin: false });
export const toggleClue = (state, mode, k) => {
  const { clue } = state[mode];
  return { [mode]: { ...state[mode], clue: hintIndex(clue,k,7) }, cubeCard: null, sceneStartedAt: now() };
};

export const toggleCheck = (state, key) => ({ checks: { ...state.checks, [key]: !state.checks[key] } });
export const setSetColor = (state, set, color) => ({ setColors: { ...state.setColors, [set]: color } });
