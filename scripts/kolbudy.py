"""Edition-specific importer for PKS Gdańsk. Pass the output of pdftotext -layout on the Nov 2 PDF."""
import gzip,json,re,datetime as dt,sys,pathlib
pages=pathlib.Path(sys.argv[1]).read_text().split('\f')
ztm=json.load(gzip.open('public/data/ZTM.bin'))['stops']
fixed={'Kolbudy, Szkoła':(54.276932,18.477277),'Lublewo Gdańskie':(54.284019,18.499629),'Lublewo Gdańskie, Polna':(54.282388,18.490755),'Lublewo Gdańskie, Konwaliowa':(54.289817,18.51389),'Bąkowo':(54.293517,18.531453)}
stops=[];extra=[];patterns=[];rides=[];days=[];routes={}
urban={s[0]:s[1:3] for s in ztm}
def station(raw,inbound):
 side=' 01' if inbound else ' 02'
 name=raw.replace(' 02/01',side).replace('Gdańsk, ','').replace('Kowale, ','Kowale ')
 if 'Os. Świętokrzyskie' in name:name='Osiedle Świętokrzyskie'+side
 if name=='Dworzec Autobusowy':name='Dworzec PKS 03'
 if name=='Wieżycka' or name.startswith('Kowale '):name+=side
 if name.startswith('Jankowo '):name='Jankowo Conradiego Pętla 01'
 if name in fixed:
  lat,lon=fixed[name]
  town=name.split(',')[0]
 elif name in urban:
  lat,lon=urban[name]
  town='Kowale' if name.startswith('Kowale') else 'Jankowo' if name.startswith('Jankowo') else 'Gdańsk'
 else:
  # No guessed coordinates. These calls are available in the timetable only.
  for i,s in enumerate(extra):
   if s[0]==name:return -1-i
  extra.append([name,None,None,'PKS-X'+str(len(extra))])
  return -len(extra)
 for i,s in enumerate(stops):
  if s[0]==name:return i
 idx=len(stops)
 stops.append([name,lat,lon,'PKS'+str(idx),town])
 return idx

def columns(text,cols):
 entries=[[] for _ in cols]
 for row in text:
  if not re.search(r'\d+:\d\d',row):continue
  content=re.sub(r'^[- /0-9<>]+','',row)
  cells=list(re.finditer(r'(?<!\S)(?:[-<>]|\d?\d:\d\d)(?=\s|$)',content))
  name=content[:cells[0].start()].strip()
  used=set()
  for j,m in enumerate(cells):
   if ':' not in m[0]:continue
   if len(cells)==len(cols):col=j
   else:
    # Rows with empty cells keep the horizontal position of their own column.
    centre=len(row)-len(content)+(m.start()+m.end())/2
    delta=lambda i:abs(cols[i][0]+1.5-centre)
    col=min(range(len(cols)),key=delta)
    assert delta(col)<3.5,(name,col)
   assert col not in used
   used.add(col)
   h,minute=map(int,m[0].split(':'))
   entries[col].append((name,(h or 24)*3600+minute*60))
 return entries

for page in [0,2,4,5,6,7]:
 inbound=page>=5
 text=pages[page].splitlines()
 cols=[(m.start(),m.group()) for m in re.finditer(r'85[46]',next(l for l in text if 'Linia' in l))]
 legend=next(l for l in text if 'Oznaczenie' in l)
 if page in (0,2):text.extend(pages[page+1].splitlines())
 entries=columns(text,cols)
 for col,(x,line) in enumerate(cols):
  code=legend[x-1:x+4].strip()
  cal=[]
  for d in range(30):
   date=dt.date(2026,12,14)+dt.timedelta(days=d)
   day=date.strftime('%Y%m%d')
   if day in ['20261224','20261225','20261231','20270101']:continue
   weekday=6 if day in ['20261226','20270106'] else date.weekday()
   if page in [4,7]:
    if weekday!=5+(col>=12):continue
   else:
    if weekday>=5:continue
    holiday='20261223'<=day<='20261231'
    if (code=='S' and holiday) or (code=='Q' and not holiday):continue
   cal.append(day)

  events=entries[col]
  trip='PKS'+str(page)+'_'+str(col)
  if any(b[1]<a[1] for a,b in zip(events,events[1:])):
   print('Pominięto kurs z niespójnymi godzinami',trip)
   continue
  assert len(events)>=2
  if cal not in days:days.append(cal)
  routes[line]=['PKS',line,'bus']
  start=events[0][1]
  times=[]
  for i,(name,t) in enumerate(events):
   times.extend([station(name,inbound),t-start,t-start,2 if not i else 1 if i==len(events)-1 else 0,i])
  rides.append([len(patterns),days.index(cal),start,trip,''])
  patterns.append([line,events[-1][0],'',times])
print('PKS',len(stops),len(extra),len(rides),[len(x) for x in days])
assert len(rides)==111
with gzip.open('public/data/PKS.bin','wt') as f:json.dump(dict(source='PKS',date=dt.datetime.now(dt.timezone.utc).isoformat(),modified='2026-11-02',first='20261214',last='20270112',days=days,stops=stops,extra=extra,routes=routes,patterns=patterns,rides=rides,shapes={}),f)
