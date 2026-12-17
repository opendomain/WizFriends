export const TRAITS = ['C','T','BG'];
export const groupOf = (data, mode, p) => mode === 'easy' ? data.meta.easy[TRAITS[p.a]] : data.meta.expert[p.asm][TRAITS[p.a]];
export const puzzleKey = (data, mode, p, index = p.i) => groupOf(data,mode,p)?.[index]?.id ?? null;
export const entries = (data, mode, state) => groupOf(data,mode,state[mode]).map((m,i)=>({...m,i,solved:!!state.checks[m.id]}));
export const filtered = (data,mode,state) => entries(data,mode,state).filter(m=>(state.filter.band==='all'||m.band===state.filter.band)&&(state.filter.status==='all'||(state.filter.status==='solved')===m.solved));
export const recommended = (data,mode,state) => filtered(data,mode,state).filter(m=>!m.solved).sort((a,b)=>a.score-b.score||a.i-b.i)[0];
export const libraryCount = (data, checks) => {
 const all = [...Object.values(data.meta.easy).flat(), ...Object.values(data.meta.expert).flatMap(g=>Object.values(g).flat())];
 return all.filter(m=>checks[m.id]).length;
};
