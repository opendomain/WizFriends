// Derives the 3D scene and the hint list for the current state. Scenes are plain data:
// { n, items: [{ c, o, x, y, z, hl?, dim?, lift?, anim? }], ghosts?, mask?, tag?, labels?, spin? }
import { positionCenter, range1 } from './geometry.js';
import { cluesFor, escapeHtml, shownPositions } from './clues.js';

const TRAIT_KEYS = ['C', 'T', 'BG'];
const ASSEMBLIES = ['S1', 'S2', 'S3', 'S4', 'W'];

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
  const items = shown.map((p) => {
    const [c, o] = state[p - 1];
    const [x, y, z] = positionCenter(n, p);
    const isNew = added.includes(p);
    return { c, o, x, y, z, hl: isNew ? 'all' : null, anim: isNew ? { from: [x * 2.4, y + 4, z * 2.4], delay: 70 * added.indexOf(p) } : undefined };
  });
  return { n, items, ghosts: range1(n ** 3).filter((p) => !shown.includes(p)), tag };
};

/** The solution currently open in the picker, or null. */
export const pickedPuzzle = (state, data) => {
  const { mode, asm, a, i } = state.picker;
  if (!data.steps[state.step].picker || i === null) return null;
  return { mode, asm, a, i, n: asm === 'W' ? 3 : 2, solution: data.puzzles[mode][asm][TRAIT_KEYS[a]][i] };
};

/**
 * Hints available right now: [{ label, html }]. Step hints come from data; picker hints are the clues of the
 * open puzzle.
 */
export const currentHints = (state, data) => {
  const puzzle = pickedPuzzle(state, data);
  if (puzzle) {
    return cluesFor(puzzle).map((clue) => ({ label: clue.title, html: () => clue.text(data, puzzle.solution, puzzle.a) }));
  }
  return data.steps[state.step].hints.map((h) => ({ label: h.label, html: () => h.note ?? '' }));
};

const deriveScene = (state, data) => {
  const step = data.steps[state.step];
  const puzzle = pickedPuzzle(state, data);
  if (puzzle) {
    const { n, solution, a, i, mode, asm } = puzzle;
    const clues = cluesFor(puzzle);
    const shown = shownPositions(clues, state.hint);
    if (!shown) return mixedUp(n, solution, i + 11 * a + 3 * ASSEMBLIES.indexOf(asm) + (mode === 'easy' ? 1 : 101), a);
    const before = shownPositions(clues, state.hint - 1) ?? [];
    return placed(n, solution, shown, shown.filter((p) => !before.includes(p)), a);
  }
  if (state.hint > 0 && step.hints[state.hint - 1]) return step.hints[state.hint - 1].scene;
  if (state.option !== null && step.options[state.option]) return step.options[state.option].scene;
  return step.scene;
};

// Memoised so the same state slice always yields the same scene object (the viewer caches by identity).
let lastKey = '';
let lastScene = null;
export const currentScene = (state, data) => {
  const { mode, asm, a, i } = state.picker;
  const key = [state.step, state.hint, state.option, mode, asm, a, i].join('|');
  if (key !== lastKey) {
    lastKey = key;
    lastScene = deriveScene(state, data);
  }
  return lastScene;
};

export const describePuzzle = (data, { mode, asm, a, i }) =>
  `${asm === 'W' ? 'Large cube' : escapeHtml(data.cubes.setName[asm])} &middot; ${mode === 'easy' ? 'Easy' : 'Expert'} ${escapeHtml(data.cubes.traits[a])} puzzle ${i + 1}`;
