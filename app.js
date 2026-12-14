
'use strict';
const F=[[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[-1,0,0],[1,0,0]];
const U=[[0,0,-1],[0,0,1],[0,1,0],[0,1,0],[0,1,0],[0,1,0]];
const faceNames=['Top','Bottom','Front','Back','Left','Right'];
const attrNames=['Character','Type','Background'];
const keys=['C','T','BG'];
const charNames={1:'Cat',2:'Eagle',3:'Elephant',4:'Fox',5:'Harpik',6:'Ninja',7:'Pig',8:'Robot',9:'Wizard'};
const typeNames={1:'Lava',2:'Bubblegum',3:'Diamond',4:'Hologram',5:'Gold',6:'Emerald',7:'White',8:'Purple',9:'Art'};
const bgNames={1:'Row 1',2:'Row 2',3:'Row 3',4:'Row 4',5:'Row 5',6:'Row 6',7:'Row 7',8:'Row 8',9:'Row 9'};
const $=id=>document.getElementById(id);
let D, asm, n, record, state=[], selected=0, yaw=.62, pitch=.46, auto=false, polys=[], drag=null, imageCache=new Map();
function mul(m,v){return [m[0][0]*v[0]+m[0][1]*v[1]+m[0][2]*v[2],m[1][0]*v[0]+m[1][1]*v[1]+m[1][2]*v[2],m[2][0]*v[0]+m[2][1]*v[1]+m[2][2]*v[2]]}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function add(a,b){return [a[0]+b[0],a[1]+b[1],a[2]+b[2]]}
function scale(a,s){return [a[0]*s,a[1]*s,a[2]*s]}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function coord(i,n){return [i%n,n-1-Math.floor(i/(n*n)),n-1-Math.floor(i/n)%n]}
function expose([x,y,z],n){return [y===n-1,y===0,z===n-1,z===0,x===0,x===n-1]}
function triplestr(t){return `${charNames[t[0]]} / ${typeNames[t[1]]} / ${bgNames[t[2]]}`}
function assetPath(t){return `images/faces/C${t[0]}_T${t[1]}_BG${t[2]}.png`}
function getImage(t){const path=assetPath(t);if(imageCache.has(path))return imageCache.get(path);const img=new Image();img.src=path;img.onload=()=>draw();img.onerror=()=>draw();imageCache.set(path,img);return img}
function orientationFaceMap(){return D.rotations.map(q=>F.map(v=>{let w=mul(q,v);return F.findIndex(f=>f[0]===w[0]&&f[1]===w[1]&&f[2]===w[2])}))}
let faceMap;
function option(el,value,text){const o=document.createElement('option');o.value=value;o.textContent=text;el.appendChild(o)}
function currentConfigs(){const a=+$('attribute').value, prefix=keys[a]+'-';return D.configurations.filter(r=>r.assembly===asm.id && r.designation.startsWith(prefix));}
function pstate(r){return r.placements.map(p=>({cube:p.cube,orientation:p.orientation}))}
function fillConfig(prefer){const rs=currentConfigs();$('config').innerHTML='';rs.forEach(r=>option($('config'),r.id,`${r.id} · ${r.elementary}`));const chosen=rs.find(r=>r.id===prefer)||rs[0];if(chosen)$('config').value=chosen.id;return chosen}
function loadRecord(r){record=r;state=pstate(r);selected=0;render()}
function chooseAssembly(){asm=D.assemblies.find(a=>a.id===$('assembly').value);n=asm.n;const r=fillConfig();if(r)loadRecord(r)}
function cellGrid(values, size){const wrap=document.createElement('div');wrap.className='cells';wrap.style.gridTemplateColumns=`repeat(${size},1fr)`;values.forEach(v=>{const c=document.createElement('div');c.className='cell';c.textContent=v;wrap.appendChild(c)});return wrap}
function faceGrids(){const container=$('grids');container.innerHTML='';const a=+$('attribute').value;const grids=record.grids[a];const size=asm.n*asm.n;faceNames.forEach((name,fi)=>{const box=document.createElement('div');box.className='face';const title=document.createElement('div');title.className='gridTitle';title.textContent=name;box.appendChild(title);box.appendChild(cellGrid(grids.slice(fi*size,(fi+1)*size),asm.n));container.appendChild(box)})}
function summary(){const a=+$('attribute').value;const key=keys[a];const designation={C:'Character',T:'Type',BG:'Background'}[key];$('status').textContent=`${record.id} · ${designation} ${record.designation.endsWith('-U')?'Uniform':'Sudoku'} · ${asm.id==='W'?'Whole 3×3×3':asm.id+' · 2×2×2'}`;
const sum=$('summary');
sum.innerHTML=`<div><span class="pill good">Target: ${designation}</span>${record.applicable_goals.map(g=>`<span class="pill">${g}</span>`).join('')}</div><p class="small"><b>Designation:</b> ${record.designation} &nbsp; <b>Rank:</b> ${record.rank} &nbsp; <b>Elementary:</b> ${record.elementary}</p>`;
}
function inventory(){const inv=$('inventory');inv.innerHTML='';const table=document.createElement('table');table.innerHTML='<thead><tr><th>Cube</th><th>SET</th><th>Faces</th></tr></thead>';const tb=document.createElement('tbody');D.inventory.forEach(c=>{const tr=document.createElement('tr');tr.innerHTML=`<td class="mono">${c.id}</td><td>${c.set}</td><td>${c.faces.map(t=>`${charNames[t[0]]}/${typeNames[t[1]]}/${bgNames[t[2]]}`).join('<br>')}</td>`;tb.appendChild(tr)});table.appendChild(tb);inv.appendChild(table)}
function inspect(){const box=$('inspect');const p=state[selected];const cube=D.inventory.find(c=>c.id===p.cube);box.innerHTML=`<h2>Selected cube: <span class="mono">${cube.id}</span></h2><p class="small">Position P${selected+1} · Orientation ${p.orientation} · SET ${cube.set}</p><div class="cubeFaceList">`+cube.faces.map((t,i)=>`<div><b>${faceNames[i]}</b><br>${triplestr(t)}</div>`).join('')+'</div>'}
function render(){summary();faceGrids();inspect();draw()}
function inside(x,y,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++)((poly[i][1]>y)!=(poly[j][1]>y))&&x<(poly[j][0]-poly[i][0])*(y-poly[i][1])/(poly[j][1]-poly[i][1])+poly[i][0]&&(c=!c);return c}
const canvas=$('cube'),ctx=canvas.getContext('2d');
function draw(){if(!state.length)return;const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);const ex=+$('explode').value,gap=1+ex*.55,zoom=+$('zoom').value,cam=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(cam,right),sz=Math.min(w,h)/(n*gap*1.8)*zoom,pr=v=>[w/2+sz*dot(v,right),h/2-sz*dot(v,up)],vec=v=>[sz*dot(v,right),-sz*dot(v,up)];
  polys=[];
  for(let i=0;i<state.length;i++){
    const p=state[i], q=D.rotations[p.orientation], pos=coord(i,n), center=pos.map(v=>(v-(n-1)/2)*gap);
    for(let f=0;f<6;f++){
      const normal=mul(q,F[f]), wf=faceMap[p.orientation][f];
      if(dot(normal,cam)<.001 || (!ex && !expose(pos,n)[wf])) continue;
      const fu=mul(q,U[f]), fr=cross(fu,normal), fc=add(center,scale(normal,.5));
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pr(add(fc,add(scale(fr,a*.48),scale(fu,b*.48)))));
      const cube=D.inventory.find(c=>c.id===p.cube);
      polys.push({i,f,fc,fu,fr,wf,normal,t:cube.faces[f],cube:p.cube,corners,depth:dot(fc,cam)});
    }
  }
  polys.sort((a,b)=>a.depth-b.depth);
  for(const p of polys){
    const {corners,fc,fu,fr,t,i}=p; const img=getImage(t);
    ctx.save();
    ctx.beginPath(); corners.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.closePath(); ctx.clip();
    const [cx,cy]=pr(fc),[rx,ry]=vec(fr),[ux,uy]=vec(fu);
    ctx.translate(cx,cy); ctx.transform(rx,ry,-ux,-uy,0,0);
    if(img.complete && img.naturalWidth){ ctx.drawImage(img,-.48,-.48,.96,.96); }
    else { ctx.fillStyle='#f3f1e9'; ctx.fillRect(-.48,-.48,.96,.96); ctx.fillStyle='#111827'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='bold .12px system-ui'; ctx.fillText(triplestr(t),0,0); }
    if($('ids').checked){ctx.fillStyle='rgba(0,0,0,.85)';ctx.font='.09px monospace';ctx.textAlign='right';ctx.fillText(p.cube,.44,.34)}
    ctx.restore();
    if($('outline').checked){ctx.beginPath(); corners.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.closePath(); ctx.lineWidth=i===selected?2.5:1; ctx.strokeStyle=i===selected?'#1366a5':'#4f5e6a'; ctx.stroke()}
  }
}
canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,dist:0};canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dist+=Math.abs(dx)+Math.abs(dy);yaw+=dx*.008;pitch=Math.max(-1.57,Math.min(1.57,pitch+dy*.008));drag.x=e.clientX;drag.y=e.clientY;draw()};
canvas.onpointerup=e=>{if(drag&&drag.dist<5){const b=canvas.getBoundingClientRect(),p=[...polys].reverse().find(p=>inside(e.clientX-b.left,e.clientY-b.top,p.corners));if(p){selected=p.i;inspect();draw()}}drag=null};
canvas.onwheel=e=>{e.preventDefault();$('zoom').value=Math.max(.65,Math.min(1.35,+$('zoom').value-e.deltaY*.001));draw()};
$('resetView').onclick=()=>{yaw=.62;pitch=.46;$('zoom').value=1;draw()};
$('spin').onclick=()=>{auto=!auto;$('spin').textContent=auto?'Stop rotation':'Auto rotate'};
function frame(){if(auto){yaw+=.008;draw()}requestAnimationFrame(frame)}requestAnimationFrame(frame);
new ResizeObserver(draw).observe(canvas);
['explode','zoom','ids','outline'].forEach(id=>$(id).oninput=draw);
$('assembly').onchange=chooseAssembly; $('attribute').onchange=()=>{const r=fillConfig(); if(r) loadRecord(r)}; $('load').onclick=()=>{const r=D.configurations.find(r=>r.id===$('config').value); if(r) loadRecord(r)}; $('config').onchange=()=>{$('load').click()};
async function init(){D=await fetch('data/solutions.json').then(r=>r.json()); faceMap=orientationFaceMap(); D.assemblies.forEach(a=>option($('assembly'),a.id,a.id==='W'?'Whole · 3×3×3':`${a.id} · 2×2×2`)); $('assembly').value='W'; inventory(); chooseAssembly();}
init();
