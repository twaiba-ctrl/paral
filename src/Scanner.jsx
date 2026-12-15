import React,{useRef,useState,useEffect} from 'react'
import jsQR from 'jsqr'
import {useApp,Sheet} from './ui'
import {Camera} from 'lucide-react'
import {passId} from './PassQR'
function decode(source,width,height){
 if(!width||!height)return
 const scale=Math.min(1,1280/Math.max(width,height))
 const canvas=document.createElement('canvas');canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale)
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,canvas.width,canvas.height)
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
 return jsQR(pixels.data,pixels.width,pixels.height)?.data
}
function Reader({event}){
 const {mutate,t,data}=useApp(),video=useRef(),busy=useRef(false),last=useRef(''),handle=useRef()
 const [message,set]=useState(''),[session,retry]=useState(0)
 handle.current=async code=>{
  if(busy.current)return
  busy.current=true;last.current=code
  try{const result=await mutate('/tokens/scan','POST',{eventId:event.id,qrCode:code},null,e=>set(t(e.error,e.ml)))
   if(result)set(t('Redeemed','വിതരണം ചെയ്തു')+' · '+passId(result.token)+' · '+data.homes.find(h=>h.id===result.token.homeId)?.number+' · ×'+result.token.count)
  }finally{busy.current=false}
 }
 useEffect(()=>{let active=true,stream,timer
 async function start(){try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
 if(!active){stream.getTracks().forEach(s=>s.stop());return}
 video.current.srcObject=stream;await video.current.play()
 const scan=async()=>{if(!active)return
 try{const v=video.current;const code=decode(v,v.videoWidth,v.videoHeight)
 if(code&&code!==last.current)await handle.current(code)
 if(!code)last.current=''
 }finally{if(active)timer=setTimeout(scan,170)}}
 scan()
 }catch{if(active)set(t('Allow camera access on HTTPS, or scan a photo below.','HTTPS ൽ ക്യാമറ അനുവദിക്കുക അല്ലെങ്കിൽ ചിത്രം തിരഞ്ഞെടുക്കുക.'))}}
 start();return ()=>{active=false;clearTimeout(timer);stream?.getTracks().forEach(s=>s.stop())}
 },[event.id,session])
 return <div className="stack"><h3>{event.title}</h3><div style={{position:'relative',background:'#102b23',borderRadius:20,overflow:'hidden'}}><video ref={video} playsInline muted style={{width:'100%',height:280,objectFit:'cover'}}/><div aria-hidden style={{position:'absolute',inset:'15% 22%',border:'3px solid white',borderRadius:18}}/></div>
 <p role="status">{message||t('Point the rear camera at a token QR code.','ടോക്കണിലെ QR കോഡ് ക്യാമറയ്ക്ക് കാണിക്കുക.')}</p>
 <button className="btn" onClick={()=>{set('');retry(i=>i+1)}}>{t('Restart camera','ക്യാമറ വീണ്ടും തുറക്കുക')}</button>
 <label>{t('Scan a QR photo','QR ചിത്രം സ്കാൻ ചെയ്യുക')}<input type="file" accept="image/*" onChange={async e=>{const file=e.target.files[0];if(!file)return;e.target.value='';const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const code=decode(img,img.naturalWidth,img.naturalHeight);if(code)await handle.current(code);else set(t('No QR code found.','QR കോഡ് കണ്ടെത്തിയില്ല.'))}catch{set(t('Unable to read image.','ചിത്രം വായിക്കാനായില്ല.'))}finally{URL.revokeObjectURL(url)}}}/></label></div>
}
export function ScanButton({event}){const {t}=useApp(),[open,set]=useState(false);return <><button className="btn primary" onClick={()=>set(true)}><Camera/>{t('Scan QR','QR സ്കാൻ')}</button>{open&&<Sheet title={t('Scan and redeem','സ്കാൻ ചെയ്ത് വിതരണം ചെയ്യുക')} onClose={()=>set(false)}><Reader event={event}/></Sheet>}</>}
