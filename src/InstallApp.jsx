import React,{useEffect,useState} from 'react'
import {Download} from 'lucide-react'
import {Sheet,useApp} from './ui'
let promptEvent=null
const update=()=>window.dispatchEvent(new Event('pjm-install-change'))
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;update()})
window.addEventListener('appinstalled',()=>{promptEvent=null;update()})
if('serviceWorker' in navigator && window.isSecureContext)navigator.serviceWorker.register('/reminders-sw.js').catch(()=>{})
export default function InstallApp(){
 const {t}=useApp(),[help,setHelp]=useState(false),[,render]=useState(0)
 useEffect(()=>{const handler=()=>render(n=>n+1);window.addEventListener('pjm-install-change',handler);return ()=>window.removeEventListener('pjm-install-change',handler)},[])
 if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone)return null
 async function install(){
   if(!promptEvent){setHelp(true);return}
   const event=promptEvent;promptEvent=null
   try{await event.prompt();await event.userChoice}catch{setHelp(true)}
 }
 const title=t('Install app','ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക')
 return <><button type="button" className="btn sm" onClick={install}><Download/>{title}</button>{help&&<Sheet title={title} onClose={()=>setHelp(false)}><div className="stack">
 <h3>Android · Chrome</h3><p>{t('Open the browser menu and choose Install app or Add to Home screen.','ബ്രൗസർ മെനുവിൽ ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക അല്ലെങ്കിൽ ഹോം സ്ക്രീനിലേക്ക് ചേർക്കുക തിരഞ്ഞെടുക്കുക.')}</p>
 <h3>iPhone · Safari</h3><p>{t('Tap Share, then Add to Home Screen. Choose Open as Web App if shown.','പങ്കിടുക അമർത്തി ഹോം സ്ക്രീനിലേക്ക് ചേർക്കുക തിരഞ്ഞെടുക്കുക.')}</p>
 <h3>Windows · Chrome / Edge</h3><p>{t('Open this page in Chrome or Edge and choose the install icon in the address bar or the install option in the browser menu.','Chrome അല്ലെങ്കിൽ Edge ബ്രൗസറിൽ തുറന്ന് വിലാസപ്പട്ടിയിലോ മെനുവിലോ ഇൻസ്റ്റാൾ തിരഞ്ഞെടുക്കുക.')}</p>
 </div></Sheet>}</>
}