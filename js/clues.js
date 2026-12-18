// Clue series for the puzzle picker. Each clue has a title, a text builder and, optionally, the positions
// to show in 3D. Clues are cumulative: the latest clue with positions decides what is placed.
import { FACE_NAMES, exteriorFaces, localFaceOf, positionCenter, range1, spotName } from './geometry.js';

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

export const stickerRef = (data, cube, lf) => {
  const face = data.cubes.inv[cube][lf];
  return `<span class="sticker-ref"><span class="sticker" data-i="${face.i}"></span><b>${escapeHtml(face.n)}</b></span>`;
};

const uniq = (list) => [...new Set(list)];
const cell = (n, p) => positionCenter(n, p).map((v) => v + (n - 1) / 2); // integer x, y, z
const big = (test) => range1(27).filter((p) => test(...cell(3, p)));
const CENTERS = range1(27).filter((p) => exteriorFaces(3, p).length === 1);

/** Large cube, three cubes at a time: top face by rows, then the rest of the front face, then the rest of the right face. */
const BIG_GROUPS = [
  ['Top face: back row', big((x, y, z) => y === 2 && z === 0)],
  ['Top face: middle row', big((x, y, z) => y === 2 && z === 1)],
  ['Top face: front row', big((x, y, z) => y === 2 && z === 2)],
  ['Front face: middle row', big((x, y, z) => y === 1 && z === 2)],
  ['Front face: bottom row', big((x, y, z) => y === 0 && z === 2)],
  ['Right face: middle row', big((x, y, z) => x === 2 && y === 1 && z < 2)],
  ['Right face: bottom row', big((x, y, z) => x === 2 && y === 0 && z < 2)],
];

const valueName = (data, a, v) => `<b>${escapeHtml(data.cubes.names[a][v])}</b>`;

/** "<spot>: <sticker> on top, <sticker> facing you" for each position. */
const cubeList = (data, n, state, positions) => {
  const items = positions.filter((p) => exteriorFaces(n, p).length).map((p) => {
    const [cube, o] = state[p - 1];
    const m = data.cubes.rots[o];
    const ex = exteriorFaces(n, p);
    const main = ex.find((d) => d < 2) ?? ex[0];
    const facing = ex.find((d) => (d === 2 || d === 3) && d !== main);
    const facingText = facing === undefined ? '' : `, ${stickerRef(data, cube, localFaceOf(m, facing))} facing ${facing === 2 ? 'you' : 'the back'}`;
    return `<li><b>${spotName(n, p)}</b>: ${stickerRef(data, cube, localFaceOf(m, main))} on ${FACE_NAMES[main].toLowerCase()}${facingText}</li>`;
  });
  return `<ul class="list-cubes">${items.join('')}</ul>`;
};

/** Values of trait a on each outside face. */
const faceValues = (data, n, state, a) => {
  const out = FACE_NAMES.map(() => []);
  range1(n ** 3).forEach((p) => {
    const [cube, o] = state[p - 1];
    exteriorFaces(n, p).forEach((d) => out[d].push(data.cubes.inv[cube][localFaceOf(data.cubes.rots[o], d)].v[a]));
  });
  return out;
};
const palette = (data, n, state, a) => faceValues(data, n, state, a).map((vals) => vals[0]);

const setPlacements = [
  { title: 'First corner', text: (data, st) => `The top-front-left cube:${cubeList(data, 2, st, [1])}`, shown: [1] },
  { title: 'The pair', text: (data, st) => `Next to it, top-front-right:${cubeList(data, 2, st, [2])}`, shown: [1, 2] },
  { title: 'Top layer', text: (data, st) => `The two back cubes of the top layer:${cubeList(data, 2, st, [3, 4])}`, shown: [1, 2, 3, 4] },
  { title: 'Whole answer', text: () => 'Here is the complete solution. Turn it to check every face.', shown: range1(8) },
];

const bigPlacements = (start) => {
  let shown = [...start];
  const out = BIG_GROUPS.map(([title, group]) => {
    const added = group.filter((p) => !shown.includes(p));
    shown = uniq([...shown, ...group]);
    const snapshot = [...shown];
    return { title, text: (data, st) => `${added.length === 1 ? 'One more cube' : `${['', '', 'Two', 'Three'][added.length]} more cubes`} (outlined):${cubeList(data, 3, st, added)}`, shown: snapshot };
  });
  out.push({ title: 'Whole answer', text: () => 'Here is the complete solution. Turn it to check every face.', shown: range1(27) });
  return out;
};

const CLUES = {
  'easy-set': [
    {
      title: 'Which value on each face',
      text: (data, st, a) => `${FACE_NAMES.map((f, d) => `${f} ${valueName(data, a, palette(data, 2, st, a)[d])}`).join(', ')}.`,
    },
    ...setPlacements,
  ],
  'expert-set': [
    {
      title: 'Which values on each face',
      text: (data, st, a) => {
        const rows = faceValues(data, 2, st, a).map((vals, d) =>
          `<li><b>${FACE_NAMES[d]}</b>: ${[...vals].sort((x, y) => x - y).map((v) => escapeHtml(data.cubes.names[a][v])).join(', ')}</li>`);
        return `Each face uses these four ${escapeHtml(data.cubes.traits[a])}s:<ul class="list-cubes">${rows.join('')}</ul>`;
      },
    },
    ...setPlacements,
  ],
  'easy-big': [
    {
      title: 'The six values',
      text: (data, st, a) => {
        const pal = palette(data, 3, st, a);
        const used = uniq(pal).sort((x, y) => x - y);
        const unused = range1(9).filter((v) => !pal.includes(v));
        return `This puzzle uses these six ${escapeHtml(data.cubes.traits[a])}s: ${used.map((v) => valueName(data, a, v)).join(', ')}. `
          + `The other three (${unused.map((v) => escapeHtml(data.cubes.names[a][v])).join(', ')}) do not appear on the outside.`;
      },
    },
    {
      title: 'Opposite faces',
      text: (data, st, a) => {
        const pal = palette(data, 3, st, a);
        return `${valueName(data, a, pal[0])} is opposite ${valueName(data, a, pal[1])}, ${valueName(data, a, pal[2])} is opposite `
          + `${valueName(data, a, pal[3])}, and ${valueName(data, a, pal[4])} is opposite ${valueName(data, a, pal[5])}.`;
      },
    },
    {
      title: 'Which face is which',
      text: (data, st, a) => `${FACE_NAMES.map((f, d) => `${f} ${valueName(data, a, palette(data, 3, st, a)[d])}`).join(', ')}. The six center cubes are now in place.`,
      shown: CENTERS,
    },
    ...bigPlacements(CENTERS),
  ],
  'expert-big': [
    {
      title: 'The six centers',
      text: (data, st, a) => {
        const centerValue = (d) => {
          const p = CENTERS.find((q) => exteriorFaces(3, q)[0] === d);
          const [cube, o] = st[p - 1];
          return data.cubes.inv[cube][localFaceOf(data.cubes.rots[o], d)].v[a];
        };
        return `The middle sticker of each face: ${FACE_NAMES.map((f, d) => `${f} ${valueName(data, a, centerValue(d))}`).join(', ')}. The six center cubes are now in place.`;
      },
      shown: CENTERS,
    },
    ...bigPlacements(CENTERS),
  ],
};

export const cluesFor = ({ mode, asm }) => CLUES[`${mode}-${asm === 'W' ? 'big' : 'set'}`];

/** Positions placed after `count` clues (null = nothing placed yet). */
export const shownPositions = (clues, count) => {
  for (let k = count - 1; k >= 0; k -= 1) if (clues[k].shown) return clues[k].shown;
  return null;
};
