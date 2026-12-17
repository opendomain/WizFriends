// Versioned collection-specific persistence. Never migrate progress from an unknown inventory.
let prefix='wizardcube:v2:';
export const configureStorage = manifest => {prefix+=manifest.inventoryVersion.slice(-24)+':';};
export const load = (key, fallback) => {try {const v=JSON.parse(localStorage.getItem(prefix+key));return v===null?fallback:v;}catch{return fallback;}};
export const save = (key,value) => {try{localStorage.setItem(prefix+key,JSON.stringify(value));}catch{/* Private mode / unavailable storage */}};
export const validatedProgress = data => {
 const p=load('progress',{}); const valid=new Set(data.steps.map(s=>s.id));
 const ids=new Set([...Object.values(data.meta.easy).flat(),...Object.values(data.meta.expert).flatMap(g=>Object.values(g).flat())].map(m=>m.id));
 const list=v=>Array.isArray(v)?[...new Set(v.filter(x=>valid.has(x)))]:[];
 const checks=Object.fromEntries(Object.entries(p?.checks??{}).filter(([k,v])=>v===true&&(ids.has(k)||/^(uniform|sudoku)-(S[1-4]|W)-[0-2]$/.test(k))));
 return {seen:list(p?.seen),completed:list(p?.completed),checks,lastLesson:valid.has(p?.lastLesson)?p.lastLesson:null};
};
