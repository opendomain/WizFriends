// DOM rendering. Every function here reads state and writes the DOM; none of them change state.
import { EASY_CLUES, escapeHtml, expertClues } from './clues.js';
import { renderContent } from './content.js';
import { filtered, entries, puzzleKey, libraryCount } from './library.js';
import { inspectionAllowed } from './hints.js';
import { currentScene } from './scenes.js';

const TRAIT_KEYS = ['C', 'T', 'BG'];
const ASSEMBLIES = ['S1', 'S2', 'S3', 'S4', 'W'];
const BANDS = [['lower','Lower ambiguity'],['middle','Moderate ambiguity'],['higher','Higher ambiguity']];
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
    actions: $('.guide__actions'),
    body: $('.guide__body'),
    tools: $('.tools'),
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
    const focusKey = active && container.contains(active)
      ? (active.name ? (active.tagName==='SELECT' ? `[name="${active.name}"]` : `[name="${active.name}"][value="${active.value}"]`) : active.dataset.focusKey ? `[data-focus-key="${active.dataset.focusKey}"]` : null)
      : null;
    container.innerHTML = html;
    hydrateStickers(container);
    if (focusKey) container.querySelector(focusKey)?.focus({preventScroll:true});
  };

  // ---------- contents ----------
  const buildToc = (state) => {
    const groups = [['start','Getting started'],['uniform','Uniform challenges'],['expert','Expert Sudoku'],['library','Puzzle library'],['reference','Progress & reference']];
    el.toc.innerHTML = `<div class="toc__intro"><b>Your learning path</b><small>Choose any lesson</small></div>` + groups.map(([key,title]) => {
      const indexes=steps.map((s,i)=>[s,i]).filter(([s])=>s.chapter===key);
      const sections=[...new Set(indexes.map(([s])=>s.section))];
      return `<details class="chapter" data-chapter="${key}"><summary>${title}<span>${indexes.length}</span></summary>${sections.map(section=>`<details class="subchapter"><summary>${escapeHtml(section.replace('Easy: ','').replace('Expert: ',''))}</summary><ol class="toc__list">${indexes.filter(([s])=>s.section===section).map(([s,i])=>`<li><a class="toc__link" href="#${s.id}" data-step="${i}">${escapeHtml(s.title)}</a></li>`).join('')}</ol></details>`).join('')}</details>`;
    }).join('')+`<p class="toc__version">Collection L1 · ${data.manifest.inventoryVersion.slice(-8)}<br>Learn v${data.manifest.applicationVersion}</p>`;
  };
  const renderToc = (state) => {
    el.toc.querySelectorAll('.toc__link').forEach(a=>{
      const i=Number(a.dataset.step), current=i===state.step;
      if(current){a.setAttribute('aria-current','step');let parent=a.closest('details');while(parent){parent.open=true;parent=parent.parentElement.closest('details');}}
      else a.removeAttribute('aria-current');
      a.classList.toggle('toc__link--seen',state.completed.includes(steps[i].id));
    });
  };
  const renderTocOpen = state=>{
    el.toc.classList.toggle('is-open',state.tocOpen);
    el.tocButton.setAttribute('aria-expanded',String(state.tocOpen));
    document.body.classList.toggle('toc-open',state.tocOpen);
    el.toc.inert=!state.tocOpen;
  };

  // ---------- header and step frame ----------
  const renderProgress = (state) => {
    const last = steps.length - 1;
    el.count.textContent = `Step ${state.step + 1} of ${steps.length}`;
    el.progress.style.width = `${state.completed.length / steps.length * 100}%`;
    el.progress.parentElement.setAttribute("aria-valuenow",String(state.completed.length));
    const complete=document.querySelector("[data-nav=complete]");complete.setAttribute("aria-pressed",String(state.completed.includes(steps[state.step].id)));complete.textContent=state.completed.includes(steps[state.step].id)?"Lesson complete ✓":"Mark lesson complete";
    el.prevButtons.forEach((b) => { b.disabled = state.step === 0; });
    el.nextButtons.forEach((b) => { b.disabled = state.step === last; });
  };

  const renderStep = (state) => {
    const step = steps[state.step];
    el.section.innerHTML = `${setChip(state, step.color)}${escapeHtml(step.section)}`;
    el.title.textContent = step.id==='welcome' ? 'Welcome to WizardCube' : step.title;
    document.title = `${step.title} - WizardCube`;
    renderContent(el.body,step.content);
    document.body.classList.toggle('is-home',step.id==='welcome');
    document.querySelector('.mobile-lesson').textContent=step.section+' · '+step.title;
    if(step.id==='welcome'){
      const hero=document.createElement('div');hero.className='home-actions';
      hero.innerHTML=`<p class="eyebrow">THE WIZARDCUBE LEARNING EXPERIENCE</p><h2>Learn. Build. Master.</h2><p>Four sets. Three traits. Hundreds of challenges.</p><button class="btn home-primary" data-jump="traits">Start learning →</button><button class="btn btn--outline" data-nav="continue" ${state.lastLesson?'':'disabled'}>Continue learning</button><button class="btn btn--outline" data-jump="uniform-picker">Explore 900 puzzles</button><button class="btn btn--outline" data-jump="checklist">My achievements</button>`;
      el.body.prepend(hero);
    }
    if(step.id==='checklist'){
      const stats=document.createElement('div');stats.id='achievement-summary';el.body.prepend(stats);renderAchievement(state);
      const controls=document.createElement('div');controls.className='progress-controls';controls.innerHTML='<button class="btn btn--outline" data-nav="reset-chapter">Reset learning chapter</button> <button class="btn btn--outline" data-nav="reset-all">Reset all progress</button>';el.body.append(controls);
    }
    hydrateStickers(el.body);
    el.guide.scrollTop = 0;
    renderSwatches(state);
    renderChecks(state);
    renderPicker(state);
  };

  const renderActions = (state) => {
    const { actions } = steps[state.step];
    const active=document.activeElement?.dataset.action;
    el.actions.innerHTML = actions.length
      ? `<span class="guide__actions-label">Help &amp; hints:</span>${actions.map((a, k) =>
        `<button class="btn btn--toggle" type="button" data-action="${k}" aria-pressed="${state.action === k}" ${k>0 && (state.action??-1)<k-1 ? "disabled" : ""}>${escapeHtml(a.label)}</button>`).join('')}`
      : '';
    if(actions.length)el.actions.insertAdjacentHTML('beforeend','<button class="btn btn--outline" data-nav="hide-hints">Hide hints</button>');
    if(active!=null)el.actions.querySelector(`[data-action="${active}"]`)?.focus();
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

  const renderAchievement = state=>{const host=$('#achievement-summary');if(host)host.innerHTML=`<div class="achievement-stats"><div><strong>${state.completed.length}/75</strong><small>Lessons completed</small></div><div><strong>${state.seen.length}/75</strong><small>Lessons visited</small></div><div><strong>${libraryCount(data,state.checks)}/900</strong><small>Library puzzles solved</small></div><div><strong>${Object.keys(state.checks).filter(k=>/^(uniform|sudoku)-/.test(k)&&state.checks[k]).length}/30</strong><small>Core challenges solved</small></div></div>`;};
  const renderChecks = (state) => {
    renderAchievement(state);
    el.body.querySelectorAll('input[data-check]').forEach((box) => { box.checked = Boolean(state.checks[box.dataset.check]); });
  };

  const renderTools = (state, namesOn) => {
    el.tools.querySelector('[data-tool="names"]').setAttribute('aria-pressed', String(namesOn));
    el.tools.querySelector('[data-tool="spin"]').setAttribute('aria-pressed', String(state.spin));
  };

  const renderCubeCard = (state) => {
    const cube = state.cubeCard;
    if (cube === null || !inspectionAllowed(currentScene(state,data))) {
      if (el.card.open) el.card.close();
      return;
    }
    el.cardTitle.textContent = `${cubes.setName[cubes.set[cube]]} cube`;
    el.cardGrid.innerHTML = cubes.inv[cube].map((f) =>
      `<li class="cube-card__item"><span class="sticker sticker--big" data-i="${f.i}"></span>${escapeHtml(f.n)}</li>`).join('');
    hydrateStickers(el.cardGrid);
    if (!el.card.open) el.card.show();
  };

  // ---------- puzzle pickers ----------
  const radioChips = (name, legend, options, selected) =>
    `<fieldset class="picker__group"><legend class="picker__legend">${legend}</legend><div class="picker__chips">${options.map(([value, label]) =>
      `<label class="chip"><input type="radio" name="${name}" value="${value}"${String(value) === String(selected) ? ' checked' : ''}>${escapeHtml(label)}</label>`).join('')}</div></fieldset>`;

  const puzzleTiles = (mode,state) => {
    const selected=state[mode].i, visible=filtered(data,mode,state), total=entries(data,mode,state);
    return `<div class="library-switch"><button class="btn btn--toggle" type="button" data-jump="uniform-picker" aria-pressed="${mode==='easy'}">Uniform</button><button class="btn btn--toggle" type="button" data-jump="sudoku-picker" aria-pressed="${mode==='expert'}">Sudoku</button></div><div class="library-filters"><label>Difficulty estimate<select name="band"><option value="all">All bands</option>${BANDS.map(([v,t])=>`<option value="${v}" ${state.filter.band===v?'selected':''}>${t}</option>`).join('')}</select></label><label>Status<select name="status">${['all','unsolved','solved'].map(v=>`<option value="${v}" ${state.filter.status===v?'selected':''}>${v}</option>`).join('')}</select></label></div><p class="picker__band">${total.filter(m=>m.solved).length} / ${total.length} solved · ${visible.length} shown</p><div class="library-shortcuts"><button type="button" class="btn btn--outline" data-library="recommend">Recommended next</button><button type="button" class="btn btn--outline" data-library="random">Random puzzle</button></div><fieldset class="picker__group"><legend class="picker__legend">Choose puzzle</legend>${BANDS.map(([band,label])=>{const rows=visible.filter(m=>m.band===band).sort((a,b)=>a.score-b.score||a.i-b.i);return rows.length?`<p class="picker__band">${label}</p><div class="picker__grid">${rows.map(m=>`<label class="tile${m.solved?' tile--solved':''}" title="Mean matching pieces: ${m.score}"><input type="radio" name="${mode}-puzzle" value="${m.i}" ${selected===m.i?'checked':''}><span>${m.i+1}</span><span class="visually-hidden">${m.solved?', solved':''}</span></label>`).join('')}</div>`:'';}).join('')||'<p>No matching puzzles.</p>'}</fieldset>`;
  };

  const clueDetail = (mode, title, goal, clues, count, render, solved) =>
    `<section class="picker__detail" aria-live="polite"><h2>${title}</h2><p>${goal} Open clues one at a time:</p>`
    + `<div class="picker__clue-buttons">${clues.map((c, k) =>
      `<button class="btn btn--toggle" type="button" data-clue="${k + 1}" data-focus-key="${mode}-clue-${k + 1}" aria-pressed="${k < count}" ${k>count?"disabled":""}>Clue ${k + 1}</button>`).join('')}</div>`
    + `<button type="button" class="btn btn--outline" data-nav="hide-hints">Hide clues</button><ol class="picker__clues">${clues.slice(0, count).map((c, k) => `<li class="picker__clue"><b>Clue ${k + 1}: ${c.title}.</b> ${render(c)}</li>`).join('')}</ol>`
    + `<button class="btn btn--toggle btn--gold" type="button" data-solved data-focus-key="${mode}-solved" aria-pressed="${solved}">${solved ? 'Solved! &#10003;' : 'I solved it!'}</button></section>`;

  const renderPicker = (state) => {
    const host = el.body.querySelector('[data-picker-host]');
    if (!host) return;
    const mode = host.dataset.pickerHost;
    if(!data[mode]){host.textContent="Loading puzzle library…";return;}
    const traits = cubes.traits.map((t, k) => [k, t]);
    let html = '';
    if (mode === 'easy') {
      const { a, i, clue } = state.easy;
      const list = data.easy[TRAIT_KEYS[a]];
      html += radioChips('easy-trait', 'Trait', traits, a);
      html += puzzleTiles('easy',state);
      if (i !== null) {
        const trait = escapeHtml(cubes.traits[a]);
        html += clueDetail('easy', `${trait} puzzle ${i + 1}`, `Goal: every face shows one ${trait}, six different ones.`, EASY_CLUES, clue,
          (c) => c.text(data, list[i], a), Boolean(state.checks[puzzleKey(data,'easy',state.easy)]));
      }
    } else {
      const { asm, a, i, clue } = state.expert;
      const list = data.expert[asm][TRAIT_KEYS[a]];
      html += radioChips('expert-assembly', 'Set or large cube', ASSEMBLIES.map((s) => [s, assemblyName(s)]), asm);
      html += radioChips('expert-trait', 'Trait', traits, a);
      html += puzzleTiles('expert',state);
      if (i !== null) {
        const trait = escapeHtml(cubes.traits[a]);
        const where = asm === 'W' ? 'Use the 27 large-cube cubes (the 5 Extra help cubes stay out).' : `Use only the 8 cubes of ${escapeHtml(cubes.setName[asm])}.`;
        const goal = `Goal: every face shows ${asm === 'W' ? 'all nine' : 'four'} different ${trait}s. ${where}`;
        html += clueDetail('expert', `${escapeHtml(assemblyName(asm))} &middot; ${trait} Expert puzzle ${i + 1}`, goal, expertClues(asm), clue,
          (c) => c.text(data, list[i], a), Boolean(state.checks[puzzleKey(data,'expert',state.expert)]));
      }
    }
    replaceKeepingFocus(host, `<form class="picker" data-picker="${mode}" aria-label="${mode === 'easy' ? 'Easy' : 'Expert'} puzzle picker">${html}</form>`);
  };

  return { el, buildToc, renderToc, renderTocOpen, renderProgress, renderStep, renderActions, renderSwatches, renderSetColors, renderChecks, renderTools, renderCubeCard, renderPicker };
};
