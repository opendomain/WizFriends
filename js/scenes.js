// Derives the 3D scene for the current state. Scenes are plain data:
// { n, items: [{ c, o, x, y, z, hl?, dim?, lift?, anim? }], ghosts?, mask?, tag?, labels?, spin? }
import { positionCenter, range1 } from './geometry.js';
import { EASY_CLUES, expertClues, previouslyShown, shownPositions } from './clues.js';

const seededRandom = (seed) => {
  let r = seed * 9301 + 49297;
  return () => (r = (r * 9301 + 49297) % 233280) / 233280;
};

/** The cubes of a solution mixed up (random spots and turns), dropping in. */
const mixedUp = (n, state, seed, tag) => {
  const rnd = seededRandom(seed);
  const cubes = state.map(([c]) => c);
  for (let k = cubes.length - 1; k > 0; k -= 1) {
    const j = Math.floor(rnd() * (k + 1));
    [cubes[k], cubes[j]] = [cubes[j], cubes[k]];
  }
  const items = range1(n ** 3).map((p, k) => {
    const [x, y, z] = positionCenter(n, p);
    return { c: cubes[k], o: Math.floor(rnd() * 24), x, y, z, anim: { from: [x * 3, y + 5, z * 3], delay: 22 * k } };
  });
  return { n, items, tag };
};

/** Positions `shown` of a solution in place; `added` ones are outlined and fly in. */
const placed = (n, state, shown, added, tag) => {
  const set = new Set(shown);
  const items = shown.map((p) => {
    const [c, o] = state[p - 1];
    const [x, y, z] = positionCenter(n, p);
    const isNew = added.includes(p);
    return { c, o, x, y, z, hl: isNew ? 'all' : null, anim: isNew ? { from: [x * 2.4, y + 4, z * 2.4], delay: 40 * added.indexOf(p) } : undefined };
  });
  return { n, items, ghosts: range1(n ** 3).filter((p) => !set.has(p)), tag };
};

const pickerScene = (n, state, clues, clueCount, seed, tag) => {
  const shown = shownPositions(clues, clueCount);
  if (!shown) return mixedUp(n, state, seed, tag);
  const before = new Set(previouslyShown(clues, clueCount));
  return placed(n, state, shown, shown.filter((p) => !before.has(p)), tag);
};

const TRAIT_KEYS = ['C', 'T', 'BG'];
const ASSEMBLIES = ['S1', 'S2', 'S3', 'S4', 'W'];

const deriveScene = (state, data) => {
  const step = data.steps[state.step];
  if (step.picker === 'easy' && state.easy.i !== null) {
    const { a, i, clue } = state.easy;
    const puzzle = data.easy[TRAIT_KEYS[a]][i];
    return pickerScene(3, puzzle.state, EASY_CLUES, clue, i + 7 * a + 1, a);
  }
  if (step.picker === 'expert' && state.expert.i !== null) {
    const { asm, a, i, clue } = state.expert;
    const solution = data.expert[asm][TRAIT_KEYS[a]][i];
    const n = asm === 'W' ? 3 : 2;
    return pickerScene(n, solution, expertClues(asm), clue, i + 11 * a + 3 * ASSEMBLIES.indexOf(asm) + 1, a);
  }
  if (state.action !== null && step.actions[state.action]) return step.actions[state.action].scene;
  return step.scene;
};

// Memoised so the same state slice always yields the same scene object (the viewer caches by identity).
let lastKey = '';
let lastData = null;
let lastScene = null;
export const currentScene = (state, data) => {
  const { easy, expert } = state;
  const key = [state.step, state.action, easy.a, easy.i, easy.clue, expert.asm, expert.a, expert.i, expert.clue].join('|');
  if (key !== lastKey || data !== lastData) {
    lastData = data;
    lastKey = key;
    lastScene = deriveScene(state, data);
  }
  return lastScene;
};
