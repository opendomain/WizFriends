// Clue series for the two puzzle pickers. Each clue has a title, a text builder and,
// optionally, the positions to show in 3D (clues are cumulative: the latest clue with positions wins).
import { FACE_NAMES, exteriorFaces, localFaceOf, positionCenter, range1, spotName } from './geometry.js';

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

export const stickerRef = (data, cube, lf) => {
  const face = data.cubes.inv[cube][lf];
  return `<span class="sticker-ref"><span class="sticker" data-i="${face.i}"></span><b>${escapeHtml(face.n)}</b></span>`;
};

const uniq = (list) => [...new Set(list)];
const positionsBy = (n, test) => range1(n ** 3).filter((p) => test(positionCenter(n, p), exteriorFaces(n, p)));
const BIG = {
  all: range1(27),
  centers: positionsBy(3, (_, ex) => ex.length === 1),
  corners: positionsBy(3, (_, ex) => ex.length === 3),
  top: positionsBy(3, ([, y]) => y > 0.5),
  topFrontRight: positionsBy(3, ([x, y, z]) => y > 0.5 || z > 0.5 || x > 0.5),
};

const valueName = (data, a, v) => `<b>${escapeHtml(data.cubes.names[a][v])}</b>`;

/** "<spot>: <sticker> on top, <sticker> facing you" for a list of positions. */
const cubeList = (data, n, state, positions) => {
  const items = positions.map((p) => {
    const [cube, o] = state[p - 1];
    const m = data.cubes.rots[o];
    const ex = exteriorFaces(n, p);
    const vertical = ex.find((d) => d < 2);
    const facing = ex.find((d) => d === 2 || d === 3);
    const facingText = facing === undefined ? '' : `, ${stickerRef(data, cube, localFaceOf(m, facing))} facing ${facing === 2 ? 'you' : 'the back'}`;
    return `<li><b>${spotName(n, p)}</b>: ${stickerRef(data, cube, localFaceOf(m, vertical))} on ${FACE_NAMES[vertical].toLowerCase()}${facingText}</li>`;
  });
  return `<ul class="list-cubes">${items.join('')}</ul>`;
};

/** Values of trait a on each outside face of an assembly. */
const faceValues = (data, n, state, a) => {
  const out = FACE_NAMES.map(() => []);
  range1(n ** 3).forEach((p) => {
    const [cube, o] = state[p - 1];
    exteriorFaces(n, p).forEach((d) => out[d].push(data.cubes.inv[cube][localFaceOf(data.cubes.rots[o], d)].v[a]));
  });
  return out;
};

// ---------- easy: large cube, Uniform ----------
export const EASY_CLUES = [
  {
    title: 'The six values',
    text: (data, pz, a) => {
      const used = uniq(pz.pal).sort((x, y) => x - y);
      const unused = range1(9).filter((v) => !pz.pal.includes(v));
      return `This puzzle uses these six ${escapeHtml(data.cubes.traits[a])}s: ${used.map((v) => valueName(data, a, v)).join(', ')}. `
        + `The other three (${unused.map((v) => escapeHtml(data.cubes.names[a][v])).join(', ')}) do not appear on the outside.`;
    },
  },
  {
    title: 'Opposite faces',
    text: (data, { pal }, a) => `Opposite faces: ${valueName(data, a, pal[0])} is opposite ${valueName(data, a, pal[1])}, `
      + `${valueName(data, a, pal[2])} is opposite ${valueName(data, a, pal[3])}, and ${valueName(data, a, pal[4])} is opposite ${valueName(data, a, pal[5])}.`,
  },
  {
    title: 'Which face is which',
    text: (data, { pal }, a) => `${FACE_NAMES.map((f, d) => `${f} ${valueName(data, a, pal[d])}`).join(', ')}. The picture shows the six center cubes in place.`,
    shown: () => BIG.centers,
  },
  {
    title: 'The 8 corners',
    text: (data, pz) => `Corner cubes:${cubeList(data, 3, pz.state, BIG.corners)}`,
    shown: () => uniq([...BIG.centers, ...BIG.corners]),
  },
  { title: 'The top layer', text: () => 'The whole top layer is in place. Build the middle and bottom layers to match.', shown: () => uniq([...BIG.centers, ...BIG.corners, ...BIG.top]) },
  { title: 'Front and right too', text: () => 'Now the front and right layers are in place as well. Only a few back-left-bottom cubes are left.', shown: () => uniq([...BIG.centers, ...BIG.corners, ...BIG.topFrontRight]) },
  { title: 'The whole answer', text: () => 'Here is the complete solution. Turn it to check every face.', shown: () => BIG.all },
];

// ---------- expert: Sudoku on a set (n = 2) or the large cube (n = 3) ----------
const EXPERT_SET_CLUES = [
  {
    title: 'Which values on each face',
    text: (data, state, a) => {
      const rows = faceValues(data, 2, state, a).map((vals, d) =>
        `<li><b>${FACE_NAMES[d]}</b>: ${[...vals].sort((x, y) => x - y).map((v) => escapeHtml(data.cubes.names[a][v])).join(', ')}</li>`);
      return `Each face uses these four ${escapeHtml(data.cubes.traits[a])}s:<ul class="list-cubes">${rows.join('')}</ul>`;
    },
  },
  { title: 'The first corner', text: (data, state) => `The top-front-left cube:${cubeList(data, 2, state, [1])}`, shown: () => [1] },
  { title: 'The front pair', text: (data, state) => `Next to it, top-front-right:${cubeList(data, 2, state, [2])}`, shown: () => [1, 2] },
  { title: 'The top layer', text: (data, state) => `The two back cubes of the top layer:${cubeList(data, 2, state, [3, 4])}`, shown: () => [1, 2, 3, 4] },
  { title: 'The whole answer', text: () => 'Here is the complete solution. Turn it to check every face.', shown: () => range1(8) },
];

const EXPERT_BIG_CLUES = [
  {
    title: 'The six centers',
    text: (data, state, a) => {
      const centerValue = (d) => {
        const p = BIG.centers.find((q) => exteriorFaces(3, q)[0] === d);
        const [cube, o] = state[p - 1];
        return data.cubes.inv[cube][localFaceOf(data.cubes.rots[o], d)].v[a];
      };
      return `The middle sticker of each face: ${FACE_NAMES.map((f, d) => `${f} ${valueName(data, a, centerValue(d))}`).join(', ')}. The picture shows the six center cubes in place.`;
    },
    shown: () => BIG.centers,
  },
  { title: 'The 8 corners', text: (data, state) => `Corner cubes:${cubeList(data, 3, state, BIG.corners)}`, shown: () => uniq([...BIG.centers, ...BIG.corners]) },
  { title: 'The top layer', text: () => 'The whole top layer is in place.', shown: () => uniq([...BIG.centers, ...BIG.corners, ...BIG.top]) },
  { title: 'Front and right too', text: () => 'Now the front and right layers are in place as well.', shown: () => uniq([...BIG.centers, ...BIG.corners, ...BIG.topFrontRight]) },
  { title: 'The whole answer', text: () => 'Here is the complete solution. Turn it to check every face.', shown: () => BIG.all },
];

export const expertClues = (assembly) => (assembly === 'W' ? EXPERT_BIG_CLUES : EXPERT_SET_CLUES);

/** Positions shown after opening `count` clues (null = nothing placed yet). */
export const shownPositions = (clues, count) => {
  for (let k = count - 1; k >= 0; k -= 1) if (clues[k].shown) return clues[k].shown();
  return null;
};
export const previouslyShown = (clues, count) => shownPositions(clues, count - 1) ?? [];
