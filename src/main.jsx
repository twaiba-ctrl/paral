import React, {useState, useEffect, useRef, useCallback} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource/manjari/400.css'
import '@fontsource/manjari/700.css'
import './styles.css'
import {AppContext,Logo} from './ui'
import {CheckCircle2, CircleAlert, RotateCcw} from 'lucide-react'
import Login from './Login'
import Portal from './Portal'

function App(){
  const [lang,setLang]=useState(()=>localStorage.getItem('pjm.lang')==='ml'?'ml':'en')
  const t=useCallback((en,ml)=>lang==='en'?en:ml,[lang])
  const [data,setData]=useState(undefined)
  const [offline,setOffline]=useState(false)
  const [notice,setNotice]=useState(null)
  const [page,setPage]=useState('dashboard')
  const [action,setAction]=useState(null)
  const clearAction=useCallback(()=>setAction(null),[])
  const timer=useRef()
  const revision=useRef(0)
  const revisionTag=useRef('')
  const current=useRef('')
  const signedIn=!!data
  const toast=useCallback((message,type='success')=>{
    setNotice({message,type})
    clearTimeout(timer.current)
    timer.current=setTimeout(()=>setNotice(null),type==='error'?5000:3300)
  },[])
  const go=useCallback((dest,details=null)=>{
    setPage(dest)
    setAction(details)
    window.scrollTo(0,0)
  },[])
  useEffect(()=>{
    localStorage.setItem('pjm.lang',lang)
    document.documentElement.lang=lang
  },[lang])

  const refresh=useCallback(async()=>{
    const id=++revision.current
    try{
      const headers=revisionTag.current?{'If-None-Match':revisionTag.current}:{}
      const res=await fetch('/api/state',{cache:'no-store',headers,signal:AbortSignal.timeout(15000)})
      if(res.status===304){
        if(id===revision.current)setOffline(false)
        return
      }
      if(!res.ok && res.status!==401) throw Error()
      const state=res.ok?await res.json():null
      if(id!==revision.current)return
      revisionTag.current=res.ok?(res.headers.get('ETag')||''):''
      const key=state?state.user.role+'-'+state.user.id:''
      if(current.current!==key){
        current.current=key
        go('dashboard')
      }
      setOffline(false)
      setData(state)
    }catch{
      if(id===revision.current)setOffline(true)
    }
  },[go])
  useEffect(()=>{
    refresh()
    const update=()=>{if(document.visibilityState==='visible')refresh()}
    const interval=setInterval(update,signedIn?5000:30000)
    document.addEventListener('visibilitychange',update)
    window.addEventListener('online',update)
    return ()=>{
      clearInterval(interval)
      window.removeEventListener('online',update)
      document.removeEventListener('visibilitychange',update)
    }
  },[signedIn,refresh])
  const isAdmin=data?.user.role==='admin'
  useEffect(()=>{
    if(import.meta.env.VITE_NETLIFY || !isAdmin || !window.EventSource)return
    const feed=new EventSource('/api/updates')
    let timer
    feed.onmessage=()=>{
      clearTimeout(timer)
      timer=setTimeout(refresh,100)
    }
    return ()=>{clearTimeout(timer);feed.close()}
  },[isAdmin,refresh,data?.user.username])
  const mutate=useCallback(async(path,method,body,message,onError)=>{
    try{
      const res=await fetch('/api'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body??{}),signal:AbortSignal.timeout(30000)})
      const result=await res.json()
      if(!res.ok){
        if(res.status===401 && path!=='/login') await refresh()
        if(onError){onError(result);return null}
        toast(t(result.error,result.ml||result.error)||t('Please check the details.','വിവരങ്ങൾ പരിശോധിക്കുക.'),'error')
        return null
      }
      if(path==='/logout'){
        ++revision.current
        current.current=''
        revisionTag.current=''
        setData(null)
        document.title='PARAL JUMA MASJID'
        go('dashboard')
      }else await refresh()
      if(message)toast(message)
      return result
    }catch{
      toast(t('Unable to connect. Check your connection and try again.','കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.'),'error')
      return null
    }
  },[t,toast,refresh,go])

  useEffect(()=>{
    let pending=false
    function invalid(e){
      e.preventDefault()
      if (pending)return
      pending=true
      queueMicrotask(()=>{pending=false})
      const field=e.target
      field.focus()
      const v=field.validity
      let msg=t('Check the highlighted field.','തിരഞ്ഞെടുത്ത വിവരങ്ങൾ പരിശോധിക്കുക.')
      if(v.valueMissing) msg=t('Please fill out this field.','ഈ ഭാഗം പൂരിപ്പിക്കുക.')
      else if(v.tooShort) msg=t('Use at least '+field.minLength+' characters.', 'കുറഞ്ഞത് '+field.minLength+' അക്ഷരങ്ങൾ വേണം.')
      else if(v.rangeUnderflow) msg=t('Minimum allowed value is ','കുറഞ്ഞ മൂല്യം ')+field.min
      else if(v.rangeOverflow) msg=t('Maximum allowed value is ','പരമാവധി മൂല്യം ')+field.max
      toast(msg,'error')
    }
    document.addEventListener('invalid',invalid,true)
    return ()=>document.removeEventListener('invalid',invalid,true)
  },[t,toast])
  const value={data,admin:data?.user.role==='admin',t,lang,setLang,mutate,toast,go,page,action,clearAction,refresh}
  return <AppContext.Provider value={value}>
    {data===undefined?<div className="opening"><Logo/>{offline?<button className="btn" onClick={refresh}><RotateCcw/>{t('Connection failed. Retry','വീണ്ടും ശ്രമിക്കുക')}</button>:<span className="loader"/>}</div>:
    data?<Portal key={data.user.role+data.user.id}/>:<Login/>}
    {offline && data!==undefined && <button className="offline btn" onClick={refresh}><RotateCcw/>{t('Disconnected · Retry','കണക്ഷൻ നഷ്ടപ്പെട്ടു · വീണ്ടും ശ്രമിക്കുക')}</button>}
    {notice && <button type="button" className={'toast '+notice.type} role="alert" onClick={()=>setNotice(null)}>{notice.type==='error'?<CircleAlert/>:<CheckCircle2/>}{notice.message}</button>}
  </AppContext.Provider>
}
createRoot(document.getElementById('root')).render(<App/>)
