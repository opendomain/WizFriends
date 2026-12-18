// DOM rendering. Every function here reads state and writes the DOM; none of them change state.
import { escapeHtml } from './clues.js';
import { currentHints, describePuzzle, pickedPuzzle } from './scenes.js';
import { solvedKey } from './actions.js';

const TRAIT_KEYS = ['C', 'T', 'BG'];
const ASSEMBLIES = ['S1', 'S2', 'S3', 'S4', 'W'];
export const PALETTE = [
  ['Red', '#c62828'], ['Green', '#2e7d32'], ['Blue', '#1565c0'], ['White', '#eeeeee'], ['Black', '#262626'],
  ['Yellow', '#f9c80e'], ['Orange', '#ef6c00'], ['Purple', '#6a1b9a'], ['Pink', '#ec407a'], ['Gray', '#8e8e8e'],
];

export const createUI = (data) => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const el = {
    toc: $('#toc'),
    tocButton: $('[data-nav="toc"]'),
    count: $('#step-count'),
    progress: $('.progress__fill'),
    prevButtons: document.querySelectorAll('[data-nav="prev"]'),
    nextButtons: document.querySelectorAll('[data-nav="next"]'),
    guide: $('#guide'),
    section: $('.guide__section'),
    title: $('.guide__title'),
    options: $('.guide__options'),
    body: $('.guide__body'),
    hints: $('.guide__hints'),
    hintList: $('.guide__hints-list'),
    canvas: $('.viewer__canvas'),
    tip: $('.viewer__tip'),
    tools: $('.tools'),
    inspect: $('[data-tool="inspect"]'),
    hintPrev: $('[data-tool="hint-prev"]'),
    hintNext: $('[data-tool="hint-next"]'),
    hintCount: $('.tools__count'),
    hintStatus: $('.hintbar__status'),
    card: $('.cube-card'),
    cardTitle: $('.cube-card__title'),
    cardGrid: $('.cube-card__grid'),
  };
  const { cubes, steps } = data;
  const { cols, rows } = cubes.sprite;
  document.documentElement.style.setProperty('--sprite-cols', String(cols));

  const setChip = (state, set) => (set ? `<span class="set-chip" data-set="${set}" style="--chip:${escapeHtml(state.setColors[set])}"></span>` : '');
  const assemblyName = (asm) => (asm === 'W' ? 'Large cube' : cubes.setName[asm]);

  /** Give every sprite thumbnail its tile position. */
  const hydrateStickers = (root) => {
    root.querySelectorAll('.sticker[data-i]').forEach((s) => {
      const i = Number(s.dataset.i);
      s.style.setProperty('--x', `${((i % cols) / (cols - 1)) * 100}%`);
      s.style.setProperty('--y', `${(Math.floor(i / cols) / (rows - 1)) * 100}%`);
    });
  };

  /** Re-render a container's HTML, keeping keyboard focus on the equivalent control. */
  const replaceKeepingFocus = (container, html) => {
    const active = document.activeElement;
    let focusKey = null;
    if (active && container.contains(active)) {
      if (active.name) focusKey = `[name="${active.name}"][value="${active.value}"]`;
      else if (active.dataset.focusKey) focusKey = `[data-focus-key="${active.dataset.focusKey}"]`;
    }
    container.innerHTML = html;
    hydrateStickers(container);
    if (focusKey) container.querySelector(focusKey)?.focus();
  };

  // ---------- contents ----------
  const buildToc = (state) => {
    let html = '';
    let section = null;
    steps.forEach((s, i) => {
      if (s.section !== section) {
        if (section !== null) html += '</ol>';
        section = s.section;
        html += `<h2 class="toc__heading">${setChip(state, s.color)}${escapeHtml(section)}</h2><ol class="toc__list">`;
      }
      html += `<li><a class="toc__link" href="#${s.id}" data-step="${i}">${escapeHtml(s.title)}</a></li>`;
    });
    el.toc.innerHTML = `${html}</ol>`;
  };

  const renderToc = (state) => {
    el.toc.querySelectorAll('.toc__link').forEach((a) => {
      const i = Number(a.dataset.step);
      const current = i === state.step;
      if (current) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
      a.classList.toggle('toc__link--seen', !current && state.seen.includes(steps[i].id));
    });
    el.toc.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest' });
  };

  const renderTocOpen = (state) => {
    el.toc.classList.toggle('is-open', state.tocOpen);
    el.tocButton.setAttribute('aria-expanded', String(state.tocOpen));
  };

  // ---------- header and step frame ----------
  const renderProgress = (state) => {
    const last = steps.length - 1;
    el.count.textContent = `Step ${state.step + 1} of ${steps.length}`;
    el.progress.style.width = `${((state.step + 1) / steps.length) * 100}%`;
    el.prevButtons.forEach((b) => { b.disabled = state.step === 0; });
    el.nextButtons.forEach((b) => { b.disabled = state.step === last; });
  };

  const renderStep = (state) => {
    const step = steps[state.step];
    el.section.innerHTML = `${setChip(state, step.color)}${escapeHtml(step.section)}`;
    el.title.textContent = step.title;
    document.title = `${step.title} - WizardCube`;
    el.body.innerHTML = step.html;
    hydrateStickers(el.body);
    el.guide.scrollTop = 0;
    renderSwatches(state);
    renderChecks(state);
    renderPicker(state);
  };

  const renderOptions = (state) => {
    const { options } = steps[state.step];
    el.options.innerHTML = options.map((o, k) =>
      `<button class="btn btn--toggle" type="button" data-option="${k}" aria-pressed="${state.option === k}">${escapeHtml(o.label)}</button>`).join('');
  };

  // ---------- hints: buttons in the 3D viewer, revealed text in the guide ----------
  const renderHints = (state) => {
    const hints = currentHints(state, data);
    const total = hints.length;
    el.hintNext.hidden = total === 0;
    el.hintPrev.hidden = total === 0;
    el.hintNext.disabled = state.hint >= total;
    el.hintPrev.disabled = state.hint === 0;
    el.hintCount.textContent = total ? `${state.hint}/${total}` : '';
    el.hintNext.setAttribute('aria-label', total ? `Next hint, ${state.hint} of ${total} shown` : 'Next hint');
    el.hintStatus.textContent = state.hint ? `Hint ${state.hint} of ${total}: ${hints[state.hint - 1].label}` : '';
    el.hints.hidden = state.hint === 0;
    el.hintList.innerHTML = hints.slice(0, state.hint).map((h, k) =>
      `<li class="guide__hint"><b>Hint ${k + 1}: ${escapeHtml(h.label)}.</b> ${h.html()}</li>`).join('');
    hydrateStickers(el.hintList);
  };

  // ---------- in-step widgets ----------
  const renderSwatches = (state) => {
    el.body.querySelectorAll('[data-swatches]').forEach((host) => {
      const set = host.dataset.swatches;
      replaceKeepingFocus(host, `<fieldset class="swatches"><legend class="visually-hidden">Color of the ${escapeHtml(cubes.setName[set])} cubes</legend>${PALETTE.map(([name, hex]) =>
        `<label class="swatch" style="--swatch:${hex}" title="${name}"><input type="radio" name="color-${set}" value="${hex}" data-set-color="${set}"${state.setColors[set] === hex ? ' checked' : ''}><span class="visually-hidden">${name}</span></label>`).join('')}</fieldset>`);
    });
  };

  /** Update every set colour chip (contents, section label) to the chosen colours. */
  const renderSetColors = (state) => {
    document.querySelectorAll('.set-chip[data-set]').forEach((chip) => chip.style.setProperty('--chip', state.setColors[chip.dataset.set]));
  };

  const renderChecks = (state) => {
    el.body.querySelectorAll('input[data-check]').forEach((box) => { box.checked = Boolean(state.checks[box.dataset.check]); });
  };

  const renderTools = (state, namesOn) => {
    el.tools.querySelector('[data-tool="names"]').setAttribute('aria-pressed', String(namesOn));
    el.tools.querySelector('[data-tool="spin"]').setAttribute('aria-pressed', String(state.spin));
    el.inspect.setAttribute('aria-pressed', String(state.inspect));
    el.canvas.classList.toggle('is-inspecting', state.inspect);
    el.tip.textContent = state.inspect
      ? 'Tap a cube to see all six of its stickers'
      : 'Drag to turn \u00b7 scroll or pinch to zoom';
  };

  const renderCubeCard = (state) => {
    const cube = state.cubeCard;
    if (cube === null) {
      if (el.card.open) el.card.close();
      return;
    }
    el.cardTitle.textContent = `${cubes.setName[cubes.set[cube]]} cube`;
    el.cardGrid.innerHTML = cubes.inv[cube].map((f) =>
      `<li class="cube-card__item"><span class="sticker sticker--big" data-i="${f.i}"></span>${escapeHtml(f.n)}</li>`).join('');
    hydrateStickers(el.cardGrid);
    if (!el.card.open) el.card.show();
  };

  // ---------- the puzzle picker ----------
  const chips = (name, legend, options, selected) =>
    `<fieldset class="picker__group"><legend class="picker__legend">${legend}</legend><div class="picker__chips">${options.map(([value, label]) =>
      `<label class="chip"><input type="radio" name="${name}" value="${value}"${String(value) === String(selected) ? ' checked' : ''}>${escapeHtml(label)}</label>`).join('')}</div></fieldset>`;

  const tile = (i, selected, solved) =>
    `<label class="tile${solved ? ' tile--solved' : ''}"><input type="radio" name="picker-puzzle" value="${i}"${selected === i ? ' checked' : ''}><span>${i + 1}</span><span class="visually-hidden">${solved ? ', solved' : ''}</span></label>`;

  const tiles = (count, selected, isSolved) => {
    const all = Array.from({ length: count }, (_, i) => i);
    if (count < 9) {
      return `<fieldset class="picker__group"><legend class="picker__legend">Solution</legend><div class="picker__grid">${all.map((i) => tile(i, selected, isSolved(i))).join('')}</div>`
        + '<p class="picker__note">Puzzle 1 is the solution from the lessons; Puzzle 2 is the other easy solution, its surprise twin.</p></fieldset>';
    }
    const third = Math.ceil(count / 3);
    const bands = [['Easier', 0, third], ['Medium', third, 2 * third], ['Harder', 2 * third, count]];
    return `<fieldset class="picker__group"><legend class="picker__legend">Puzzle</legend>${bands.map(([name, lo, hi]) =>
      `<p class="picker__band">${name} (${lo + 1}&ndash;${hi})</p><div class="picker__grid">${all.slice(lo, hi).map((i) => tile(i, selected, isSolved(i))).join('')}</div>`).join('')}</fieldset>`;
  };

  const renderPicker = (state) => {
    const host = el.body.querySelector('[data-picker-host]');
    if (!host) return;
    const { mode, asm, a, i } = state.picker;
    const list = data.puzzles[mode][asm][TRAIT_KEYS[a]];
    const keyOf = (k) => `${mode}-${asm}-${a}-${k}`;
    let html = chips('picker-mode', 'Level', [['easy', 'Easy'], ['expert', 'Expert']], mode)
      + chips('picker-assembly', 'Set or large cube', ASSEMBLIES.map((s) => [s, assemblyName(s)]), asm)
      + chips('picker-trait', 'Trait', cubes.traits.map((t, k) => [k, t]), a)
      + tiles(list.length, i, (k) => Boolean(state.checks[keyOf(k)]));
    const puzzle = pickedPuzzle(state, data);
    if (puzzle) {
      const trait = escapeHtml(cubes.traits[a]);
      const rule = mode === 'easy'
        ? `every face shows one ${trait}, all six different`
        : `every face shows ${asm === 'W' ? 'all nine' : 'four'} different ${trait}s`;
      const where = asm === 'W' ? 'Use the 27 large-cube cubes (the 5 Extra help cubes stay out).' : `Use only the 8 cubes of ${escapeHtml(cubes.setName[asm])}.`;
      const solved = Boolean(state.checks[solvedKey(state)]);
      html += `<section class="picker__detail"><h2>${describePuzzle(data, puzzle)}</h2><p>Goal: ${rule}. ${where}</p>`
        + '<p class="picker__note">The 3D view shows the cubes mixed up. Press <b>Next hint</b> there whenever you want a clue.</p>'
        + `<button class="btn btn--toggle btn--gold" type="button" data-solved data-focus-key="solved" aria-pressed="${solved}">${solved ? 'Solved! &#10003;' : 'I solved it!'}</button></section>`;
    }
    replaceKeepingFocus(host, `<form class="picker" aria-label="Puzzle picker">${html}</form>`);
  };

  return {
    el, buildToc, renderToc, renderTocOpen, renderProgress, renderStep, renderOptions, renderHints,
    renderSwatches, renderSetColors, renderChecks, renderTools, renderCubeCard, renderPicker,
  };
};
