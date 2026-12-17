// Application controller: loading, navigation, state transitions and rendering lifecycle.
import { createStore, watch } from './store.js';
import { configureStorage, validatedProgress, load, save } from './storage.js';
import * as act from './actions.js';
import { currentScene } from './scenes.js';
import { createViewer } from './viewer.js';
import { createUI } from './ui.js';
import { loadCore, loadImage, loadLibrary } from './data-loader.js';
import { stepIndex, writeRoute } from './navigation.js';
import { puzzleKey, filtered, recommended } from './library.js';
import { inspectionAllowed } from './hints.js';
const DEFAULT_SET_COLORS = {S1:'#c62828', S2:'#2e7d32', S3:'#1565c0', S4:'#eeeeee'};
const $=s=>document.querySelector(s);
const presets={orbit:act.DEFAULT_VIEW,front:{yaw:0,pitch:0},back:{yaw:180,pitch:0},top:{yaw:0,pitch:90},bottom:{yaw:0,pitch:-90},left:{yaw:90,pitch:0},right:{yaw:-90,pitch:0}};
const cleanColors = v=>Object.fromEntries(Object.entries(DEFAULT_SET_COLORS).map(([k,d])=>[k,typeof v?.[k]==='string'&&/^#[a-f0-9]{6}$/i.test(v[k])?v[k]:d]));
async function start(){
 const data=await loadCore(),{cubes,steps,manifest}=data;
 configureStorage(manifest);
 const sprite=await loadImage(cubes.sprite.src), reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const progress=validatedProgress(data), prefs=load('preferences',{});
 const initial=Math.max(0,stepIndex(steps,location.hash));
 if(steps[initial].picker)await loadLibrary(data,steps[initial].picker);
 const store=createStore({step:initial,action:null,view:act.DEFAULT_VIEW,sceneStartedAt:performance.now(),names:typeof prefs?.names==='boolean'?prefs.names:null,spin:false,cubeCard:null,tocOpen:innerWidth>=1200,expanded:false,explode:false,easy:{a:0,i:null,clue:0},expert:{asm:'S1',a:0,i:null,clue:0},filter:{band:'all',status:'all'},setColors:cleanColors(prefs?.setColors),...progress});
 const run=(fn,...args)=>store.update(s=>fn(s,...args));
 const ui=createUI(data);ui.buildToc(store.getState());
 let scheduled=0,lastFrame=0,frames=0,explodedSource=null,explodedScene=null;
 function displayScene(s){const scene=currentScene(s,data);if(!s.explode)return scene;if(scene!==explodedSource){explodedSource=scene;explodedScene={...scene,items:scene.items.map(it=>({...it,x:it.x*1.35,y:it.y*1.35,z:it.z*1.35,anim:undefined})),ghosts:[]};}return explodedScene;}
 function invalidate(){if(!scheduled)scheduled=requestAnimationFrame(frame);}
 const canvas=$('.viewer__canvas');
 const viewer=createViewer({canvas,sprite,cubes,reducedMotion,onInvalidate:invalidate,
 onRotate:(yaw,pitch)=>{store.update({spin:false});run(act.rotateView,yaw,pitch);$('#camera-preset').value='orbit';},onZoomBy:f=>run(act.zoomBy,f),onSetZoom:z=>run(act.setZoom,z),onReset:()=>{store.update({...act.resetView(),spin:false});$('#camera-preset').value='orbit';},onPick:c=>{const scene=currentScene(store.getState(),data);store.update({cubeCard:inspectionAllowed(scene)?c:null});}});
 function frame(now){scheduled=0;let s=store.getState();const dt=lastFrame?Math.min(50,now-lastFrame):0;lastFrame=now;
  if(s.spin&&!viewer.isDragging()){store.update({view:{...s.view,yaw:s.view.yaw+dt*.012}});s=store.getState();}
  const scene=displayScene(s);viewer.draw(scene,s.view,{names:act.namesOn(s,scene),setColors:s.setColors,startedAt:s.sceneStartedAt},now);frames++;
  const moving=!reducedMotion&&scene.items.some(it=>it.lift||(it.anim&&now-s.sceneStartedAt<(it.anim.delay??0)+750));
  if(s.spin||moving)invalidate();else lastFrame=0;
 }
 let routeGeneration=0;
 const toast=(text)=>{const box=$('.toast');box.textContent=text;box.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>box.hidden=true,3500);};
 async function goTo(index,{historyMode='push',focus=true}={}){
  const target=Math.max(0,Math.min(steps.length-1,index));const generation=++routeGeneration;
  try{if(steps[target].picker)await loadLibrary(data,steps[target].picker);if(generation!==routeGeneration)return;
   const old=store.getState();store.update({...act.goToStep(old,data,target,reducedMotion),tocOpen:innerWidth>=1200&&old.tocOpen,explode:false,expanded:false,easy:{...old.easy,clue:0},expert:{...old.expert,clue:0}});
   if(historyMode!=='none')writeRoute(steps[target].id,historyMode==='replace');
   $('#camera-preset').value='orbit';if(focus){$('#guide-title').setAttribute('tabindex','-1');$('#guide-title').focus({preventScroll:true});if(innerWidth<=820)window.scrollTo(0,0);}
  }catch(e){toast('Could not load that lesson. Try again when connected.');console.error(e);}
 }
 const jump=id=>{const i=steps.findIndex(s=>s.id===id);if(i>=0)goTo(i);};
 watch(store,s=>({step:s.step}),s=>{ui.renderStep(s);ui.renderProgress(s);});
 watch(store,s=>({step:s.step,completed:s.completed}),s=>{ui.renderToc(s);ui.renderProgress(s);ui.renderChecks(s);});
 watch(store,s=>({step:s.step,action:s.action}),ui.renderActions);
 watch(store,s=>({tocOpen:s.tocOpen}),ui.renderTocOpen);
 watch(store,s=>({checks:s.checks,seen:s.seen}),s=>{ui.renderChecks(s);ui.renderPicker(s);});
 watch(store,s=>({easy:s.easy,expert:s.expert,filter:s.filter}),ui.renderPicker);
 watch(store,s=>({setColors:s.setColors}),s=>{ui.renderSwatches(s);ui.renderSetColors(s);});
 watch(store,s=>({names:s.names,spin:s.spin,scene:currentScene(s,data),explode:s.explode,expanded:s.expanded}),s=>{
  const scene=currentScene(s,data),safe=inspectionAllowed(scene);ui.renderTools(s,act.namesOn(s,scene));
  document.body.classList.toggle('viewer-expanded',s.expanded);
  const explode=$('[data-tool=explode]');explode.disabled=!safe;explode.setAttribute('aria-pressed',String(s.explode));
  $('[data-tool=expand]').setAttribute('aria-pressed',String(s.expanded));
  $('[data-tool=spin]').disabled=reducedMotion;
  const select=$('#piece-select');select.replaceChildren(new Option(safe?'Inspect piece':'Inspection hidden',''));select.disabled=!safe;
  if(safe)scene.items.forEach((it,i)=>select.add(new Option(`Piece ${i+1} · ${cubes.setName[cubes.set[it.c]]}`,String(it.c))));
 });
 watch(store,s=>({cubeCard:s.cubeCard,step:s.step,action:s.action,easy:s.easy,expert:s.expert}),ui.renderCubeCard);
 watch(store,s=>({seen:s.seen,completed:s.completed,checks:s.checks,lastLesson:s.lastLesson,names:s.names,setColors:s.setColors}),s=>{
  save('progress',{seen:s.seen,completed:s.completed,checks:s.checks,lastLesson:s.lastLesson});save('preferences',{names:s.names,setColors:s.setColors});
 });
 store.subscribe((s,p)=>{if(s.view!==p.view||s.step!==p.step||s.action!==p.action||s.easy!==p.easy||s.expert!==p.expert||s.names!==p.names||s.spin!==p.spin||s.setColors!==p.setColors||s.sceneStartedAt!==p.sceneStartedAt||s.explode!==p.explode||s.expanded!==p.expanded)invalidate();});
 const mode=()=>steps[store.getState().step].picker;
 const tools={reset:()=>{store.update({...act.resetView(),spin:false});$('#camera-preset').value='orbit';},replay:()=>store.update(act.replay()),names:()=>run(s=>act.toggleNames(s,currentScene(s,data))),spin:()=>{if(!reducedMotion)run(act.toggleSpin);},'zoom-in':()=>run(act.zoomBy,1.2),'zoom-out':()=>run(act.zoomBy,1/1.2),'close-card':()=>store.update(act.closeCubeCard()),expand:()=>run(s=>({expanded:!s.expanded})),explode:()=>run(s=>inspectionAllowed(currentScene(s,data))?{explode:!s.explode,cubeCard:null}:{} )};
 const navs={prev:()=>goTo(store.getState().step-1),next:()=>goTo(store.getState().step+1),toc:()=>{run(act.toggleToc);if(store.getState().tocOpen)ui.el.toc.querySelector('summary')?.focus();else ui.el.tocButton.focus();},home:()=>jump('welcome'),continue:()=>jump(store.getState().lastLesson||'traits'),complete:()=>run(s=>{const id=steps[s.step].id;return {completed:s.completed.includes(id)?s.completed.filter(x=>x!==id):[...s.completed,id]};}),'hide-hints':()=>run(s=>({action:null,cubeCard:null,explode:false,easy:{...s.easy,clue:0},expert:{...s.expert,clue:0},sceneStartedAt:performance.now()})), 'reset-all':()=>{if(confirm('Reset all lesson and puzzle progress on this device?'))store.update({seen:[],completed:[],checks:{},lastLesson:null});},'reset-chapter':()=>{const key=prompt('Reset lesson completion for which chapter? start, uniform, expert, library, reference','uniform');if(!['start','uniform','expert','library','reference'].includes(key))return;run(s=>({completed:s.completed.filter(id=>steps.find(x=>x.id===id)?.chapter!==key)}));}};
 document.addEventListener('click',e=>{
  const t=e.target.closest('button,a');if(!t)return;
  if(t.matches('.toc__link')){e.preventDefault();goTo(Number(t.dataset.step));return;}
  if(t.dataset.jump){e.preventDefault();jump(t.dataset.jump);return;}
  if(t.dataset.nav){navs[t.dataset.nav]?.();return;}
  if(t.dataset.tool){tools[t.dataset.tool]?.();return;}
  if(t.dataset.action!==undefined){const s=store.getState(),k=Number(t.dataset.action);if(k>(s.action??-1)+1)return;store.update({...act.pressAction(s,k,steps[s.step].actions.length),explode:false});return;}
  if(t.dataset.clue!==undefined){const m=mode(),s=store.getState(),k=Number(t.dataset.clue);if(m&&k<=s[m].clue+1)store.update({...act.toggleClue(s,m,k),cubeCard:null,explode:false});return;}
  if(t.hasAttribute('data-solved')){const m=mode(),s=store.getState(),key=m&&puzzleKey(data,m,s[m]);if(key)run(act.toggleCheck,key);return;}
  if(t.dataset.library){const m=mode(),s=store.getState();if(!m)return;const list=filtered(data,m,s),p=t.dataset.library==='recommend'?recommended(data,m,s):list[Math.floor(Math.random()*list.length)];if(p)run(act.choosePuzzle,m,p.i);else toast('No matching unsolved puzzles. Change the filters.');}
 });
 document.addEventListener('change',({target:t})=>{
  const v=t.value;if(t.id==='camera-preset'){const p=presets[v];if(p)run(s=>({spin:false,view:{...s.view,...p}}));return;}
  if(t.id==='piece-select'){if(v&&inspectionAllowed(currentScene(store.getState(),data)))store.update({cubeCard:Number(v)});return;}
  if(t.dataset.check){run(act.toggleCheck,t.dataset.check);return;}if(t.dataset.setColor){run(act.setSetColor,t.dataset.setColor,v);return;}
  if(t.name==='band'||t.name==='status'){run(s=>({filter:{...s.filter,[t.name]:v}}));return;}
  if(t.name==='expert-assembly'){run(act.chooseAssembly,v);return;}
  const m=t.name?.match(/^(easy|expert)-(trait|puzzle)$/);if(m)run(m[2]==='trait'?act.chooseTrait:act.choosePuzzle,m[1],Number(v));
 });
 ui.el.body.addEventListener('submit',e=>e.preventDefault());
 document.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='Escape'){store.update({cubeCard:null,tocOpen:false,expanded:false});return;}if(e.target===canvas){const delta={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,8],ArrowDown:[0,-8]}[e.key];if(delta){e.preventDefault();store.update({spin:false});run(act.rotateView,...delta);}else if(e.key==='+'||e.key==='=')run(act.zoomBy,1.2);else if(e.key==='-')run(act.zoomBy,1/1.2);else if(e.key==='Home')tools.reset();return;}if(e.target.closest('input,textarea,select,summary,button,a,[contenteditable]'))return;if(e.key==='ArrowRight')navs.next();if(e.key==='ArrowLeft')navs.prev();});
 const followRoute=()=>{const i=stepIndex(steps,location.hash);if(i>=0&&i!==store.getState().step)goTo(i,{historyMode:'none'});};
 window.addEventListener('hashchange',followRoute);window.addEventListener('popstate',followRoute);
 await goTo(initial,{historyMode:'replace',focus:false});invalidate();
 // Detached diagnostic snapshots; no mutable store or solution objects exposed.
 if(new URLSearchParams(location.search).has('test'))Object.defineProperty(window,'__wizardcube',{value:Object.freeze({snapshot:()=>JSON.parse(JSON.stringify(store.getState())),frameCount:()=>frames,sceneInfo:()=>{const s=currentScene(store.getState(),data);return {mask:s.mask??null,items:s.items.length,inspect:inspectionAllowed(s)};}})});
 if('serviceWorker' in navigator&&location.protocol!=='file:'&&!new URLSearchParams(location.search).has('test'))navigator.serviceWorker.register('./service-worker.js').then(reg=>{
   const announce=()=>{if(!reg.waiting||!navigator.serviceWorker.controller)return;const box=$('.toast');box.hidden=false;box.textContent='A new WizardCube release is ready. ';const btn=document.createElement('button');btn.type='button';btn.textContent='Reload update';btn.onclick=()=>{navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});reg.waiting.postMessage('activate-update');};box.append(btn);};
   announce();reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',announce));
 }).catch(()=>{});
}
start().catch(e=>{console.error(e);$('.guide__body').textContent='WizardCube could not load its data. Serve this folder using a local web server or upload the entire folder to GitHub Pages.';});
