#!/usr/bin/env python3
"""Migrate a v1 WizardCube site's generated data to v2. Requires bs4.
Usage: python tools/upgrade_data.py /path/to/unpacked/v1/site
The source inventory, artwork and arrangements are never regenerated.
"""
import json, hashlib, sys, collections, itertools, shutil
from pathlib import Path
from bs4 import BeautifulSoup, NavigableString, Tag
root=Path(__file__).resolve().parents[1]; source=Path(sys.argv[1]); dst=root/'data'
def read(name): return json.loads((source/'data'/name).read_text())
def write(name,d): (dst/name).write_text(json.dumps(d,ensure_ascii=False,separators=(',',':'))+'\n')
def digest(d): return hashlib.sha256(json.dumps(d,sort_keys=True,separators=(',',':')).encode()).hexdigest()
c=read('cubes.json'); steps=read('steps.json'); easy=read('puzzles-easy.json'); expert=read('puzzles-expert.json')
N=[(0,1,0),(0,-1,0),(0,0,1),(0,0,-1),(-1,0,0),(1,0,0)]
fm=[[N.index(tuple(sum(row[i]*v[i] for i in range(3)) for row in r)) for v in N] for r in c['rots']]
inv={int(k):v for k,v in c['inv'].items()}; sets={int(k):v for k,v in c['set'].items()}
world={i:[[faces[f.index(d)]['v'] for d in range(6)] for f in fm] for i,faces in inv.items()}
def exterior(n,p):
 x=p%n;y=n-1-p//(n*n);z=n-1-p//n%n
 return [d for d,on in enumerate([y==n-1,y==0,z==n-1,z==0,x==0,x==n-1]) if on]
def patterns(n,state):
 out=[[[] for _ in N] for _ in range(3)]
 for p,(i,o) in enumerate(state):
  for d in exterior(n,p):
   for a,v in enumerate(world[i][o][d]): out[a][d].append(v)
 return out
def goal(faces):
 if all(len(set(f))==1 for f in faces) and len({f[0] for f in faces})==6:return 'U'
 if all(len(set(f))==len(f) for f in faces):return 'S'
 return '-'
def meta(records,mode,asm,a):
 n=3 if asm=='W' else 2; pool=list(range(1,28)) if n==3 else [i for i in inv if sets[i]==asm]
 ex=[exterior(n,p) for p in range(n**3)]
 # Number of alternative piece/rotation candidates for each exact target slot.
 # Count distinct pieces, not orientations; hidden middle excluded.
 signatures={}
 for dirs in set(map(tuple,ex)):
  if not dirs:continue
  counter=collections.Counter()
  for i in pool:
   counter.update({tuple(world[i][o][d][a] for d in dirs) for o in range(24)})
  signatures[dirs]=counter
 out=[]
 for rec in records:
  st=rec['state'] if mode=='easy' else rec
  assert sorted(i for i,o in st)==sorted(pool)
  goals=[goal(f) for f in patterns(n,st)]
  assert goals[a]==('U' if mode=='easy' else 'S') and sum(g!='-' for g in goals)==1
  if mode=='easy':assert rec['pal']==[f[0] for f in patterns(n,st)[a]]
  counts=[signatures[tuple(dirs)][tuple(world[i][o][d][a] for d in dirs)] for (i,o),dirs in zip(st,ex) if dirs]
  score=round(sum(counts)/len(counts),4)
  out.append({'id':f'{mode}-{asm}-{a}-{digest(st)[:20]}','score':score})
 assert len({r['id'] for r in out})==len(out)
 # Rank within each mode/assembly/trait. Ties may cross band boundaries.
 for rank,i in enumerate(sorted(range(len(out)),key=lambda i:(out[i]['score'],out[i]['id']))):out[i]['band']=['lower','middle','higher'][min(2,rank*3//len(out))]
 return out
metadata={'easy':{},'expert':{}}
for a,t in enumerate(['C','T','BG']):metadata['easy'][t]=meta(easy[t],'easy','W',a)
for asm,group in expert.items():metadata['expert'][asm]={t:meta(group[t],'expert',asm,a) for a,t in enumerate(['C','T','BG'])}
# Exact palette feasibility, not an exhaustive exclusive-state count. Canonical rotations.
palettes=[]
for p in itertools.permutations(range(1,10),6):
 if all(p<=tuple(p[f.index(d)] for d in range(6)) for f in fm):palettes.append(p)
assert len(palettes)==2520
counts={}
for a,t in enumerate(['C','T','BG']):
 pool=list(range(1,28)); ex=[tuple(exterior(3,p)) for p in range(27)]
 maps={}
 for dirs in set(ex):
  lookup=collections.defaultdict(list)
  for i in pool:
   for sig in {tuple(world[i][o][d][a] for d in dirs) for o in range(24)}:lookup[sig].append(i)
  maps[dirs]=lookup
 def feasible(pal):
  cand=[maps[dirs].get(tuple(pal[d] for d in dirs),[]) for dirs in ex]
  if not all(cand):return False
  match={}
  def augment(p,seen):
   for i in cand[p]:
    if i in seen:continue
    seen.add(i)
    if i not in match or augment(match[i],seen): match[i]=p;return True
   return False
  return all(augment(p,set()) for p in sorted(range(27),key=lambda p:len(cand[p])))
 counts[t]=sum(feasible(p) for p in palettes)
print('Exact target-only whole palettes',counts)
# Avoid unsupported exhaustive/extrapolated claims in the published tutorial.
for s in steps:
 if s['id']=='welcome':s['html']='''<p>WizardCube is a hands-on picture puzzle. Each set contains eight separate cubes. Every sticker has a Character, Type and Background.</p><p>Learn with one set, then combine four sets into a 27-piece large cube.</p><h3>How to navigate</h3><ul class="list-how"><li>Use Back and Next to move between lessons, or Chapters to jump anywhere.</li><li>Drag the 3D picture to turn it, scroll or pinch to zoom. Use the camera menu for a particular face.</li><li>Replay demonstrates the placement; Names labels the current trait. Gold outlines highlight pieces.</li><li>Reveal hints only when needed. Hidden answer faces cannot be inspected.</li><li>Mark a lesson complete or a physical puzzle solved. Your progress stays in this browser.</li></ul>'''
 if s['id']=='uniform-replay':s['html']=f'''<p class="lead">There is more than one way to win.</p><p>Try the two featured Uniform solutions per trait for each set and the large cube. The alternate set palettes are on the Answers page.</p><p>The designated 27 cubes support {counts['C']} Character, {counts['T']} Type and {counts['BG']} Background ordered palettes up to global rotation. These are target-trait feasibility counts; not every extra palette has been checked for exclusivity.</p><p>The library includes 50 independently verified exclusive Uniform arrangements per trait. Use the buttons for the top of each second featured solution.</p>'''
 if s['id']=='expert':
  soup=BeautifulSoup(s['html'],'html.parser')
  for p in soup.find_all('p'):
   if 'trillion' in p.get_text() or 'grains of sand' in p.get_text():p.clear();p.append('Small sets are a warm-up before the large cube. The library contains 50 verified exclusive Sudoku arrangements for every set and trait, and 50 per trait for the whole cube. Total possible Sudoku counts have not been established.')
  s['html']=str(soup)
 if s.get('picker'):
  s['html']=s['html'].replace('They are ordered from easier to harder.','Use the difficulty filter to explore relative target-position ambiguity. These are estimates, not playtested difficulty ratings.').replace('every one using a different group of six values, so no two are alike','each with a verified arrangement').replace('On a set, no two puzzles use the same groups of four values on their faces; on the large cube, no two have the same six center values.','Each entry is a verified exclusive arrangement.')
# preserve existing content as a structured, allow-listed DOM tree. No raw HTML at runtime.
TAGS=set('b span li p ul td div details summary label input figure figcaption th tr br h3 kbd table thead tbody caption h2 strong ol em'.split()); ATTRS={'class','data-i','type','data-check','scope','data-swatches','data-picker-host'}
def node(n):
 if isinstance(n,NavigableString):return str(n)
 assert isinstance(n,Tag) and n.name in TAGS,n
 attrs={k:' '.join(v) if isinstance(v,list) else v for k,v in n.attrs.items() if k in ATTRS}
 return {'tag':n.name,**({'attrs':attrs} if attrs else {}),**({'children':[node(ch) for ch in n.children]} if n.contents else {})}
scenes={}
def scene_id(scene):
 key='scene-'+digest(scene)[:20];scenes[key]=scene;return key
for s in steps:
 s['content']=[node(n) for n in BeautifulSoup(s.pop('html'),'html.parser').contents]
 s['sceneId']=scene_id(s.pop('scene'))
 for a in s['actions']:a['sceneId']=scene_id(a.pop('scene'))
 # stable chapter groups
 s['chapter']='library' if s.get('picker') else 'start' if s['section']=='Start' else 'uniform' if s['section'].startswith('Easy') else 'expert' if s['section'].startswith('Expert') else 'reference'
write('steps.json',steps);write('scenes.json',scenes);write('puzzle-meta.json',metadata)
manifest={'product':'WizardCube','collectionId':'L1','inventoryVersion':'sha256:'+digest(c),'artworkVersion':'sha256:'+hashlib.sha256((source/'images/stickers.jpg').read_bytes()).hexdigest(),'applicationVersion':'2.0.0','schemaVersion':2,'guideVersion':'uploaded-site-v2','counts':{'lessons':len(steps),'uniform':150,'sudoku':750},'wholePaletteCounts':counts,'difficultyMethod':'Mean number of distinct physical cubes that can match the exact target trait values at a non-hidden position, considering all proper rotations. Relative thirds within each group; higher means more candidates, not proven harder.','source':'WizardCube_Learn_site.zip'}
write('manifest.json',manifest);print(len(steps),len(scenes),'scenes; 900 arrangements validated')
