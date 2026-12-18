// WizardCube - learn to play. Entry point: loads data, owns the store, wires events, runs the draw loop.
import { createStore, watch } from './store.js';
import { load, loadLegacy, save } from './storage.js';
import * as act from './actions.js';
import { currentHints, currentScene } from './scenes.js';
import { createViewer } from './viewer.js';
import { createUI } from './ui.js';

const DEFAULT_SET_COLORS = { S1: '#c62828', S2: '#2e7d32', S3: '#1565c0', S4: '#eeeeee' };
const SPIN_SPEED = 0.012; // degrees per millisecond

const fetchJson = async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
};

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error(`Could not load ${src}`));
  img.src = src;
});

/** Older versions stored solved puzzles as easy-<trait>-<i> (large cube) and expert-<asm>-<trait>-<i>. */
const migrateChecks = (checks) => Object.fromEntries(Object.entries(checks).map(([key, value]) =>
  [/^easy-\d+-\d+$/.test(key) ? key.replace(/^easy-/, 'easy-W-') : key, value]));

const initialState = (data) => {
  const legacy = loadLegacy();
  return {
    step: 0,
    hint: 0,
    option: null,
    inspect: false,
    view: act.DEFAULT_VIEW,
    sceneStartedAt: performance.now(),
    names: null,
    spin: false,
    cubeCard: null,
    tocOpen: false,
    picker: { mode: 'easy', asm: 'S1', a: 0, i: null },
    setColors: { ...DEFAULT_SET_COLORS, ...load('setColors', legacy.setColors ?? {}) },
    seen: load('seen', legacy.seen ?? []).filter((id) => data.steps.some((s) => s.id === id)),
    checks: migrateChecks({ ...legacy.checks, ...load('checks', {}) }),
  };
};

const start = async () => {
  const [cubes, steps, puzzles] = await Promise.all(['data/cubes.json', 'data/steps.json', 'data/puzzles.json'].map(fetchJson));
  const sprite = await loadImage(cubes.sprite.src);
  const data = { cubes, steps, puzzles };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stepIndexOf = (hash) => Math.max(0, steps.findIndex((s) => s.id === hash.replace(/^#/, '')));
  const startIndex = stepIndexOf(location.hash); // read before any render rewrites the address
  const store = createStore({ ...initialState(data), step: startIndex });
  const run = (fn, ...args) => store.update((state) => fn(state, ...args));
  const goTo = (index) => run((state) => act.goToStep(state, data, index, reducedMotion));

  const ui = createUI(data);
  ui.buildToc(store.getState());

  const canvas = document.querySelector('.viewer__canvas');
  const viewer = createViewer({
    canvas,
    sprite,
    cubes,
    reducedMotion,
    onRotate: (dYaw, dPitch) => run(act.rotateView, dYaw, dPitch),
    onZoomBy: (factor) => run(act.zoomBy, factor),
    onSetZoom: (zoom) => run(act.setZoom, zoom),
    onReset: () => store.update(act.resetView()),
    onPick: (cube) => run((s) => (cube === null ? act.closeCubeCard() : act.openCubeCard(s, cube))),
  });

  // ---------- state -> DOM ----------
  watch(store, (s) => ({ step: s.step }), (s) => {
    ui.renderStep(s);
    ui.renderProgress(s);
    if (location.hash.slice(1) !== steps[s.step].id) history.replaceState(null, '', `#${steps[s.step].id}`);
  });
  watch(store, (s) => ({ step: s.step, seen: s.seen }), ui.renderToc);
  watch(store, (s) => ({ step: s.step, option: s.option }), ui.renderOptions);
  watch(store, (s) => ({ step: s.step, hint: s.hint, picker: s.picker }), ui.renderHints);
  watch(store, (s) => ({ tocOpen: s.tocOpen }), ui.renderTocOpen);
  watch(store, (s) => ({ checks: s.checks }), (s) => { ui.renderChecks(s); ui.renderPicker(s); });
  watch(store, (s) => ({ picker: s.picker }), ui.renderPicker);
  watch(store, (s) => ({ setColors: s.setColors }), (s) => { ui.renderSwatches(s); ui.renderSetColors(s); });
  watch(store, (s) => ({ names: s.names, spin: s.spin, inspect: s.inspect, scene: currentScene(s, data) }), (s) => ui.renderTools(s, act.namesOn(s, currentScene(s, data))));
  watch(store, (s) => ({ cubeCard: s.cubeCard }), ui.renderCubeCard);
  watch(store, (s) => ({ setColors: s.setColors, seen: s.seen, checks: s.checks }), (s) => {
    save('setColors', s.setColors);
    save('seen', s.seen);
    save('checks', s.checks);
  });

  // ---------- events (delegated) ----------
  const tools = {
    reset: () => store.update(act.resetView()),
    replay: () => store.update(act.replay()),
    names: () => run((s) => act.toggleNames(s, currentScene(s, data))),
    spin: () => run(act.toggleSpin),
    inspect: () => run(act.toggleInspect),
    'hint-next': () => run((s) => act.nextHint(s, currentHints(s, data).length)),
    'hint-prev': () => run(act.previousHint),
    'zoom-in': () => run(act.zoomBy, 1.2),
    'zoom-out': () => run(act.zoomBy, 1 / 1.2),
    'close-card': () => store.update(act.closeCubeCard()),
  };
  const navs = {
    prev: () => goTo(store.getState().step - 1),
    next: () => goTo(store.getState().step + 1),
    toc: () => run(act.toggleToc),
  };

  document.addEventListener('click', (event) => {
    const target = event.target;
    const link = target.closest('.toc__link');
    if (link) {
      event.preventDefault();
      goTo(Number(link.dataset.step));
      return;
    }
    const nav = target.closest('[data-nav]');
    if (nav) { navs[nav.dataset.nav]?.(); return; }
    const tool = target.closest('[data-tool]');
    if (tool) { tools[tool.dataset.tool]?.(); return; }
    const option = target.closest('[data-option]');
    if (option) { run(act.pressOption, Number(option.dataset.option)); return; }
    if (target.closest('[data-solved]')) run((s) => act.toggleCheck(s, act.solvedKey(s)));
  });

  const pickerFields = {
    'picker-mode': (v) => run(act.chooseMode, v),
    'picker-assembly': (v) => run(act.chooseAssembly, v),
    'picker-trait': (v) => run(act.chooseTrait, Number(v)),
    'picker-puzzle': (v) => run(act.choosePuzzle, Number(v)),
  };
  ui.el.body.addEventListener('change', ({ target }) => {
    if (target.dataset.check) run(act.toggleCheck, target.dataset.check);
    else if (target.dataset.setColor) run(act.setSetColor, target.dataset.setColor, target.value);
    else pickerFields[target.name]?.(target.value);
  });
  ui.el.body.addEventListener('submit', (event) => event.preventDefault());

  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      store.update({ cubeCard: null, tocOpen: false });
      return;
    }
    if (event.target.closest('input, textarea, select, summary, [contenteditable]')) return;
    if (event.key === 'ArrowRight') navs.next();
    else if (event.key === 'ArrowLeft') navs.prev();
  });
  window.addEventListener('hashchange', () => {
    const index = stepIndexOf(location.hash);
    if (index !== store.getState().step) goTo(index);
  });

  // ---------- draw loop ----------
  let lastFrame = performance.now();
  const frame = (now) => {
    const before = store.getState();
    if (before.spin && !viewer.isDragging()) store.update({ view: { ...before.view, yaw: before.view.yaw + (now - lastFrame) * SPIN_SPEED } });
    lastFrame = now;
    const state = store.getState();
    const scene = currentScene(state, data);
    viewer.draw(scene, state.view, { names: act.namesOn(state, scene), setColors: state.setColors, startedAt: state.sceneStartedAt }, now);
    requestAnimationFrame(frame);
  };

  goTo(startIndex);
  requestAnimationFrame(frame);

  // Read-only hooks for the automated browser tests (only with ?test in the address).
  if (new URLSearchParams(location.search).has('test')) {
    Object.defineProperty(window, '__wizardcube', { value: Object.freeze({ store, data, viewer, currentScene, currentHints }) });
  }
};

start().catch((error) => {
  const body = document.querySelector('.guide__body');
  body.innerHTML = '<p class="card"><b>The puzzle data could not be loaded.</b> If you opened <code>index.html</code> straight from your computer, '
    + 'start a small web server in this folder instead (for example <code>python3 -m http.server</code>) and open '
    + '<code>http://localhost:8000</code>.</p>';
  console.error(error);
});
