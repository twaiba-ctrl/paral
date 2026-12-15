import React,{useEffect,useRef,useState} from 'react'
import {ArrowLeft,House,Mail,Send,Search} from 'lucide-react'
import {useApp,formatDate,formatTime} from './ui'
import './messenger.css'

function Chat({home,summary,onBack}){
 const {admin,t,lang,mutate,toast}=useApp()
 const [rows,setRows]=useState([]),[more,setMore]=useState(false),[draft,setDraft]=useState(''),[sending,setSending]=useState(false),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0)
 const log=useRef(null), sequence=useRef(0)
 const endpoint='/chats/'+home.id
 const title=admin?[home.name,home.number].filter(Boolean).join(' · '):t('Mahallu office','മഹല്ല് ഓഫീസ്')
 function merge(list){setRows(old=>Array.from(new Map([...old,...list].map(m=>[m.id,m])).values()).sort((a,b)=>a.id-b.id))}
 useEffect(()=>{
   const controller=new AbortController()
   async function update(){
     try{
       const r=await fetch('/api'+endpoint,{signal:controller.signal,cache:'no-store'})
       if(!r.ok)throw Error()
       const page=await r.json()
       if(controller.signal.aborted)return
       const el=log.current, nearBottom=!sequence.current||el.scrollHeight-el.scrollTop-el.clientHeight<100
       if(!sequence.current)setMore(page.more)
       merge(page.messages);sequence.current=page.messages.at(-1)?.id||0;setFailed(false)
       if(nearBottom)requestAnimationFrame(()=>{if(el)el.scrollTop=el.scrollHeight})
       if(summary?.unread&&sequence.current&&document.visibilityState==='visible')await mutate(endpoint+'/read','PUT',{through:sequence.current})
     }catch{if(!controller.signal.aborted)setFailed(true)}
   }
   update()
   document.addEventListener('visibilitychange',update)
   return ()=>{controller.abort();document.removeEventListener('visibilitychange',update)}
 },[endpoint,summary?.latestId,summary?.unread,retry,mutate])
 async function older(){
   const el=log.current,top=el.scrollHeight
   try{const r=await fetch('/api'+endpoint+'?before='+rows[0].id);if(!r.ok)throw Error()
     const page=await r.json();merge(page.messages);setMore(page.more);requestAnimationFrame(()=>{el.scrollTop+=el.scrollHeight-top})
   }catch{toast(t('Could not load earlier messages.','പഴയ സന്ദേശങ്ങൾ ലഭിച്ചില്ല.'),'error')}
 }
 async function send(e){
   e.preventDefault();if(!draft.trim()||sending)return
   setSending(true)
   try{if(await mutate(endpoint,'POST',{body:draft.trim()})){setDraft('');setRetry(n=>n+1);if(log.current)log.current.scrollTop=log.current.scrollHeight}}
   finally{setSending(false)}
 }
 return <section className="chat-pane"><header>{admin&&<button className="icon-btn" aria-label={t('Conversations','സംഭാഷണങ്ങൾ')} onClick={onBack}><ArrowLeft/></button>}<span className="chat-avatar"><House/></span><h2>{title}</h2></header>
 <div ref={log} className="chat-log" aria-live="polite">
 {more&&<button className="btn sm" onClick={older}>{t('Earlier messages','പഴയ സന്ദേശങ്ങൾ')}</button>}
 {failed&&<button className="btn" onClick={()=>setRetry(n=>n+1)}>{t('Connection failed · Retry','വീണ്ടും ശ്രമിക്കുക')}</button>}
 {!failed&&!rows.length&&<p className="chat-empty">{t('Start the conversation','ആദ്യ സന്ദേശം അയയ്ക്കുക')}</p>}
 {rows.map((m,i)=><React.Fragment key={m.id}>{(!i||formatDate(rows[i-1].createdAt,lang)!==formatDate(m.createdAt,lang))&&<small className="chat-day">{formatDate(m.createdAt,lang)}</small>}
 <div className={'chat-bubble '+(m.sender===(admin?'admin':'home')?'mine':'')}><p>{m.body}</p><small>{formatTime(m.createdAt,lang)}</small></div></React.Fragment>)}</div>
 <form className="chat-compose" onSubmit={send}><textarea aria-label={t('Message','സന്ദേശം')} placeholder={t('Write a message…','സന്ദേശം എഴുതുക…')} rows="2" maxLength="4000" disabled={sending} value={draft} onChange={e=>setDraft(e.target.value)}/><button className="btn primary" disabled={sending||!draft.trim()}><Send/>{t('Send','അയയ്ക്കുക')}</button></form></section>
}

export default function Messenger(){
 const {data,admin,t}=useApp(),[selected,setSelected]=useState(null),[q,setQ]=useState('')
 const summaries=new Map(data.conversations.map(s=>[s.homeId,s]))
 const home=admin?data.homes.find(h=>h.id===selected):data.homes[0]
 const homes=data.homes.filter(h=>(h.name+' '+h.number).toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>(summaries.get(b.id)?.latestId||0)-(summaries.get(a.id)?.latestId||0)||a.number.localeCompare(b.number))
 return <div className={'messenger '+(admin?'office ':'family ')+(home?'open':'')}>
 {admin&&<aside className="chat-list"><h2>{t('Conversations','സംഭാഷണങ്ങൾ')}</h2><label className="row"><Search size={18}/><input type="search" aria-label={t('Search households','വീടുകൾ തിരയുക')} placeholder={t('Search households','വീടുകൾ തിരയുക')} value={q} onChange={e=>setQ(e.target.value)}/></label>
 {homes.map(h=><button className={h.id===selected?'selected':''} key={h.id} onClick={()=>setSelected(h.id)}><span className="chat-avatar"><House/></span><span><strong>{h.name||h.number}</strong><small>{h.number} · {summaries.get(h.id)?.preview||t('Start chat','ചാറ്റ് തുടങ്ങുക')}</small></span>{!!summaries.get(h.id)?.unread&&<b>{summaries.get(h.id).unread}</b>}</button>)}
 {!homes.length&&<p>{t('No households found','വീടുകൾ കണ്ടെത്തിയില്ല')}</p>}</aside>}
 {home?<Chat key={home.id} home={home} summary={summaries.get(home.id)} onBack={()=>setSelected(null)}/>:<div className="chat-welcome"><Mail/><h3>{t('Choose a household','ഒരു വീട് തിരഞ്ഞെടുക്കുക')}</h3></div>}</div>
}
