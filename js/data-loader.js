export async function fetchJson(path) {
 const r=await fetch(path); if(!r.ok)throw Error(`${path}: HTTP ${r.status}`);return r.json();
}
export const loadImage = src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Artwork could not be loaded'));img.src=src;});
export async function loadCore() {
 const [cubes,steps,scenes,meta,manifest]=await Promise.all(['cubes','steps','scenes','puzzle-meta','manifest'].map(n=>fetchJson(`data/${n}.json`)));
 if(manifest.schemaVersion!==2||steps.length!==manifest.counts.lessons||new Set(steps.map(s=>s.id)).size!==steps.length||Object.keys(cubes.inv).length!==32)throw Error('Invalid collection manifest');
 for(const step of steps){step.scene=scenes[step.sceneId];if(!step.scene||!Array.isArray(step.content))throw Error('Invalid lesson');for(const a of step.actions){a.scene=scenes[a.sceneId];if(!a.scene)throw Error('Invalid hint');}}
 return {cubes,steps,meta,manifest,easy:null,expert:null};
}
const pending=new Map();
export async function loadLibrary(data, mode) {
 if(data[mode])return data[mode];
 if(!pending.has(mode))pending.set(mode,fetchJson(`data/puzzles-${mode}.json`).then(p=>{data[mode]=p;return p;}).finally(()=>pending.delete(mode)));
 return pending.get(mode);
}
