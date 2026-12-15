import React,{useState} from 'react'
import {useApp,formatTime} from './ui'
import {choices} from './directoryModel'
export function CommunityCharts(){
 const {data,t}=useApp()
 const charts=[['marital','Marital status','വൈവാഹിക നില'],['gender','Gender','ലിംഗം'],['age','Age groups','പ്രായവിഭാഗം'],['occupation','Occupations','തൊഴിൽ'],['islamicEducation','Islamic education','ഇസ്‌ലാമിക വിദ്യാഭ്യാസം'],['education','School education','സ്കൂൾ വിദ്യാഭ്യാസം']]
 return <section className="card" style={{gridColumn:'1/-1'}}><h2>{t('Community statistics','മഹല്ല് സ്ഥിതിവിവരങ്ങൾ')}</h2><div className="directory-cards">{charts.filter(([key])=>!data.settings.removedFields.includes('member.'+key)).map(([key,en,ml])=>{
 const counts=new Map()
 for(const person of data.members){let value=person[key];if(key==='age'&&value!==''&&value!=null)value=value<6?'0–5':value<18?'6–17':value<35?'18–34':value<60?'35–59':'60+'
 const option=choices[key]?.find(([k])=>k===value);if(option)value=t(...option)
 value=String(value??'').trim()||t('Unspecified','നൽകിയിട്ടില്ല');counts.set(value,(counts.get(value)||0)+1)}
 return <article className="house-box" key={key}><h3>{t(en,ml)}</h3>{!counts.size&&<small>{t('No members registered','അംഗങ്ങളില്ല')}</small>}{[...counts].sort((a,b)=>b[1]-a[1]).map(([label,n])=><div key={label}><div className="toolbar"><span>{label}</span><strong>{n}</strong></div><div style={{height:7,background:'#deede6',borderRadius:9}}><div style={{height:'100%',width:(100*n/data.members.length)+'%',background:'#167d5c',borderRadius:9}}/></div></div>)}</article>
 })}</div></section>
}
export function Reminder(){
 const {data,t,lang,go,mutate,toast}=useApp(),[enabled,set]=useState(false)
 const date=new Date(Date.now()+19800000).toISOString().slice(0,10)
 const events=data.events.filter(e=>e.kind==='event'&&e.date===date&&Date.parse(e.endAt+'+05:30')>Date.now())
 async function enable(){try{
 if(!('Notification' in window)||!('serviceWorker' in navigator))throw Error()
 if(await Notification.requestPermission()!=='granted')throw Error()
 await navigator.serviceWorker.register('/reminders-sw.js');const reg=await navigator.serviceWorker.ready
 const {key}=await (await fetch('/api/reminders/key')).json()
 const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
 const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes})
 if(await mutate('/reminders/device','POST',{subscription:sub.toJSON(),lang},t('Programme reminders enabled','ഓർമ്മപ്പെടുത്തൽ അനുവദിച്ചു')))set(true)
 }catch{toast(t('Allow notifications on a supported HTTPS browser.','HTTPS ബ്രൗസറിൽ അറിയിപ്പുകൾ അനുവദിക്കുക.'),'error')}}
 return <section className="card stack" style={{gridColumn:'1/-1'}}><div className="toolbar"><h2>{t('Programme reminders','പരിപാടി ഓർമ്മപ്പെടുത്തൽ')}</h2><button className="btn" disabled={enabled} onClick={enable}>{enabled?t('Enabled','അനുവദിച്ചു'):t('Enable phone reminders','മൊബൈൽ അറിയിപ്പുകൾ അനുവദിക്കുക')}</button></div>{events.length?events.map(e=><button className="result" key={e.id} onClick={()=>go('events',{type:'event',id:e.id})}>{t('Today','ഇന്ന്')} · {e.title} · {formatTime(e.time,lang)} · {e.venue}</button>):<small>{t('No programmes today','ഇന്ന് പരിപാടികൾ ഇല്ല')}</small>}</section>
}
