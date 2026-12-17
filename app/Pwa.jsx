'use client'
import React,{useEffect,useRef,useState} from 'react'
import {Download,Share,WifiOff,EllipsisVertical,LoaderCircle} from 'lucide-react'
import {Sheet} from './ui'

function device(){
 const ua=navigator.userAgent||''
 if(/iP(hone|ad|od)/.test(ua)||/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)return 'ios'
 if(/Android/.test(ua))return 'android'
 if(/Macintosh/.test(ua)&&/Safari/.test(ua)&&!/Chrome|Edg|Firefox/.test(ua))return 'mac'
 return 'desktop'
}

export function usePwa(){
 const [visible,show]=useState(false),[busy,setBusy]=useState(false)
 const [guide,guideFor]=useState(''),[offline,setOffline]=useState(false)
 const prompt=useRef(null)
 useEffect(()=>{
   const media=window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)')
   const installed=()=>{prompt.current=null;show(false);guideFor('')}
   const display=()=>media.matches||navigator.standalone?installed():show(true)
   const connection=()=>setOffline(navigator.onLine===false)
   const before=event=>{event.preventDefault();prompt.current=event}
   // Hand over any install request that arrived before React hydrated.
   if(window.jakniePrompt){prompt.current=window.jakniePrompt;delete window.jakniePrompt}
   if(window.jaknieCapture)window.removeEventListener?.('beforeinstallprompt',window.jaknieCapture)
   delete window.jaknieCapture
   display();connection()
   const listeners={appinstalled:installed,beforeinstallprompt:before,online:connection,offline:connection}
   for(const [name,fn] of Object.entries(listeners))window.addEventListener?.(name,fn)
   media.addEventListener?.('change',display)
   if(process.env.NODE_ENV==='production'&&navigator.serviceWorker&&window.isSecureContext){
     navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'})
       .catch(()=>{/* The online planner also works without storage permission. */})
   }
   return ()=>{
     for(const [name,fn] of Object.entries(listeners))window.removeEventListener?.(name,fn)
     media.removeEventListener?.('change',display)
   }
 },[])

 async function install(){
   if(busy)return
   const event=prompt.current
   setBusy(true)
   try{
     if(typeof navigator.install==='function'){
       await navigator.install()
       show(false)
     }else if(event){
       prompt.current=null
       const result=await event.prompt()
       const choice=await event.userChoice||result
       if(choice?.outcome==='accepted')show(false)
     }else guideFor(device())
   }catch(error){
     if(error?.name!=='AbortError')guideFor(device())
   }finally{setBusy(false)}
 }
 return {visible,install,busy,offline,guide,close:()=>guideFor('')}
}

export function InstallButton({pwa}){
 if(!pwa.visible||pwa.offline)return null
 return <button className="installApp" onClick={pwa.install} disabled={pwa.busy}>
  {pwa.busy?<LoaderCircle className="spin" size={17}/>:<Download size={17}/>}Zainstaluj JAKNIE
 </button>
}

export function OfflineNotice(){
 return <div className="offlineNotice" role="status"><WifiOff size={17}/>Bez sieci · dane na żywo mogą być nieaktualne</div>
}

export function InstallGuide({pwa}){
 if(!pwa.guide)return null
 return <Sheet title="Zainstaluj JAKNIE" close={pwa.close}>
  <div className="installIntro"><img width="54" height="54" src="/icons/app-192.png" alt=""/><b>Otwieraj planer prosto z ikony.</b></div>
  <ol className="installSteps">
   {pwa.guide==='ios'?<>
    <li>Otwórz tę stronę w <b>Safari</b>.</li>
    <li>Stuknij <Share size={17} aria-hidden="true"/> <b>Udostępnij</b>, a potem <b>Do ekranu głównego</b>.</li>
    <li>Jeśli widzisz przełącznik <b>Otwórz jako aplikację www</b>, włącz go. Stuknij <b>Dodaj</b>.</li>
   </>:pwa.guide==='android'?<>
    <li>Otwórz tę stronę w <b>Chrome</b>.</li>
    <li>W menu <EllipsisVertical size={18} aria-label="Więcej"/> wybierz <b>Dodaj do ekranu głównego</b> lub <b>Zainstaluj aplikację</b>.</li>
    <li>Potwierdź instalację JAKNIE.</li>
   </>:pwa.guide==='mac'?<>
    <li>W Safari wybierz <b>Plik</b>, a następnie <b>Dodaj do Docka</b>.</li>
    <li>Potwierdź przyciskiem <b>Dodaj</b>.</li>
   </>:<>
    <li>Otwórz stronę w <b>Chrome</b> lub <b>Edge</b>.</li>
    <li>Kliknij ikonę instalacji w pasku adresu lub poszukaj opcji instalacji w menu przeglądarki.</li>
    <li>Wybierz <b>Zainstaluj</b>.</li>
   </>}
  </ol>
  <p className="note">Jeśli nie widzisz tej opcji, sprawdź, czy JAKNIE jest już na urządzeniu, lub otwórz stronę poza trybem prywatnym.</p>
 </Sheet>
}
