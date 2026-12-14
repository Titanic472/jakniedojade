"""Build the offline overview map. Requires mapbox-vector-tile, z12 OpenFreeMap tiles."""
from pathlib import Path
import json, gzip, mapbox_vector_tile as m,sys,collections
layers={'wood':0,'grass':1,'sand':2,'industrial':3,'lake':4,'stream':5,'rail':6,'minor':7,'tertiary':8,'secondary':9,'primary':10,'trunk':11,'motorway':11,'runway':12}
keep={};places={};refs={}
def paths(c):
 if not c or isinstance(c[0],int):return
 if isinstance(c[0][0],int):yield [n for p in c for n in p[:2]];return
 for a in c:yield from paths(a)
for p in sorted(Path(sys.argv[1]).glob('*.pbf')):
 x,y=map(int,p.stem.split('-'))
 data=m.decode(p.read_bytes(),default_options={"y_coord_down":True})
 geo=[[] for _ in range(13)]
 for k,v in data.items():
  if k not in ('landcover','landuse','water','transportation','waterway','place','aeroway','transportation_name'):continue
  for f in v['features']:
   g=f['geometry'];prop=f['properties'];c=g['coordinates'];cl=prop.get('class')
   if not c:continue
   if k=='place':
    if cl in ['city','town','suburb','village','hamlet'] and prop.get('name') and 0<=c[0]<4096 and 0<=c[1]<4096:
     places[(x,y,*c)]=[prop['name'],cl,x*4096+c[0],y*4096+c[1],prop.get('rank',16)]
    continue
   if k=='transportation_name':
    r=prop.get('ref','')
    if r and len(r)<5 and cl in ['primary','trunk','motorway','secondary']:
     cc=next(paths(c),[])
     if len(cc)>3:refs[(x,y,r)]=[r,x*4096+cc[0],y*4096+cc[1]]
    continue
   if k=='water':cl='lake'
   if k=='waterway':cl='stream'
   if k=='landuse' and cl in ('cemetery','stadium','park'):cl='grass'
   if cl not in layers:continue
   geo[layers[cl]].extend(paths(c))
 keep[p.stem]=geo
out=Path('public/data')
out.joinpath('coast.bin').write_bytes(gzip.compress(json.dumps([keep,list(places.values()),list(refs.values())],ensure_ascii=False,separators=(',',':')).encode(),compresslevel=7))
print(len(keep),len(places),len(refs),out.joinpath('coast.bin').stat().st_size)
