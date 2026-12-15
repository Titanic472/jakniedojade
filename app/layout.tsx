import './globals.css'
export const metadata = {
 title: 'JAKNIE – planer podróży',
 description:'Podróżuj, jak Ci się nie śniło. Zaplanuj przejazd przez Trójmiasto i okolice.',
 icons:{icon:'/favicon.svg'}
}
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="pl" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:`try{const m=JSON.parse(localStorage.getItem('jaknie-theme')||'"system"');document.documentElement.dataset.theme=(m==='dark'||m==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}catch{}`}}/><link rel="stylesheet" href="/leaflet.css"/><link rel="preload" href="/manrope.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/></head><body>{children}</body></html>
}
