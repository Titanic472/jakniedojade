"""Edition-specific importer for PKS Gdańsk. Pass the output of pdftotext -layout on the Nov 2 PDF."""
import gzip,json,re,datetime as dt,sys,pathlib
pages=pathlib.Path(sys.argv[1]).read_text().split('\f')
ztm=json.load(gzip.open('public/data/ZTM.bin'))['stops']
fixed={'Kolbudy, Szkoła':(54.276932,18.477277),'Lublewo Gdańskie':(54.284019,18.499629),'Lublewo Gdańskie, Polna':(54.282388,18.490755),'Lublewo Gdańskie, Konwaliowa':(54.289817,18.51389),'Bąkowo':(54.293517,18.531453)}
stops=[];patterns=[];rides=[];days=[];routes={}
def station(name):
 if name in fixed:
  lat,lon=fixed[name]
  town=name.split(',')[0]
 else:
  _,lat,lon,*_=next(s for s in ztm if name==s[0])
  town='Kowale' if name.startswith('Kowale') else 'Gdańsk'
 for i,s in enumerate(stops):
  if s[0]==name:return i
 idx=len(stops)
 stops.append([name,lat,lon,'PKS'+str(idx),town])
 return idx
for page in [0,2,4,5,6,7]:
 inbound=page>=5
 text=pages[page].splitlines()
 cols=[(m.start(),m.group()) for m in re.finditer(r'85[46]',next(l for l in text if 'Linia' in l))]
 legend=next(l for l in text if 'Oznaczenie' in l)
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
  events=[]
  for l in text:
   name=None
   for stop in fixed:
    if stop=='Lublewo Gdańskie' and 'Gdańskie,' in l:continue
    if stop=='Bąkowo' and 'Bąkowo,' in l:continue
    if stop in l:name=stop
   if 'Dworzec PKS' in l or 'Dworzec Autobusowy' in l:name='Dworzec PKS 03'
   for n in ['Dworzec Główny 13','Śródmieście SKM 03','Brama Wyżynna 03','Orląt Lwowskich 02','Świętokrzyska 01']:
    if n in l:name=n
   for n in ['Toruńska','Zaroślak','Sandomierska','Ptasia','Platynowa','Niepołomicka','Wieżycka']:
    if 'Gdańsk, '+n in l:name=n+(' 01' if inbound else ' 02')
   for n in ['Osiedle Olimp','Starowiejska','Kasztelańska']:
    if 'Kowale, '+n in l:name='Kowale '+n+(' 01' if inbound else ' 02')
   if not name:continue
   m=re.search(r'(\d\d?):(\d\d)',l[x-2:x+5])
   if not m:continue
   time=int(m[1])*3600+int(m[2])*60
   events.append((station(name),time))
  if len(events)<2 or stops[events[0][0]][0]!=('Kolbudy, Szkoła' if inbound else 'Dworzec PKS 03') or stops[events[-1][0]][0]!=('Dworzec PKS 03' if inbound else 'Kolbudy, Szkoła'):continue
  if any(b[1]<a[1] for a,b in zip(events,events[1:])):continue
  if cal not in days:days.append(cal)
  routes[line]=['PKS',line,'bus']
  start=events[0][1]
  times=[]
  for i,(idx,t) in enumerate(events):times.extend([idx,t-start,t-start,2 if not i else 1 if i==len(events)-1 else 0,i])
  rides.append([len(patterns),days.index(cal),start,'PKS'+str(page)+'_'+str(col),''])
  patterns.append([line,'Gdańsk, Dworzec PKS' if inbound else 'przez Kolbudy, Szkoła','',times])
print('PKS',len(stops),len(rides),[len(x) for x in days])
assert len(rides)>=70
with gzip.open('public/data/PKS.bin','wt') as f:json.dump(dict(source='PKS',date=dt.datetime.now(dt.timezone.utc).isoformat(),modified='2026-11-02',first='20261214',last='20270112',days=days,stops=stops,routes=routes,patterns=patterns,rides=rides,shapes={}),f)
