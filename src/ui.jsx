import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Download, Printer, Trash2, Inbox, Languages, Eye, EyeOff } from 'lucide-react'

export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)
export const locale = lang => lang === 'ml' ? 'ml-IN' : 'en-IN'
const zone = 'Asia/Kolkata'

function asDate(value) {
  if (typeof value !== 'string') return new Date(value)
  if (/^\d{2}:\d{2}$/.test(value)) value = '2000-01-01T' + value
  if (value.length === 10) value += 'T00:00'
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(value)) value += '+05:30'
  return new Date(value)
}
export function formatDate(value, lang = 'en', options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return '—'
  return asDate(value).toLocaleDateString(locale(lang), { ...options, timeZone: zone })
}
export function formatTime(value, lang = 'en') {
  if (!value) return '—'
  return asDate(value).toLocaleTimeString(locale(lang), { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: zone })
}
export function rupees(value, lang = 'en') {
  const amount=Math.round(value*100)/100
  return new Intl.NumberFormat(locale(lang), { style: 'currency', currency: 'INR', minimumFractionDigits: Number.isInteger(amount)?0:2, maximumFractionDigits: 2 }).format(amount)
}
export function Logo() {
  return <span className="logo"><img alt="PARAL JUMA MASJID" src="/logo.jpg" /></span>
}

export function Language({compact=false}) {
  const {lang,setLang,t}=useApp()
  return <button type="button" className={'language' + (compact?' compact':'')} aria-label={t('Switch to Malayalam','Switch to English')} onClick={()=>setLang(lang==='en'?'ml':'en')}>
    <Languages size={19} strokeWidth={1.8}/><span lang={t('ml','en')}>{t('മലയാളം','English')}</span>
  </button>
}
export function Password({value,onChange, ...props}) {
  const [show,setShow]=useState(false)
  const {t}=useApp()
  return <div className="password-wrap">
    <input type={show?'text':'password'} {...props} value={value} onChange={e=>onChange(e.target.value)} />
    <button type="button" className="icon-btn" onClick={()=>setShow(!show)} aria-label={show?t('Hide password','പാസ്‌വേഡ് മറയ്ക്കുക'):t('Show password','പാസ്‌വേഡ് കാണിക്കുക')}>{show?<EyeOff/>:<Eye/>}</button>
  </div>
}

function Dialog({children,label,onClose,position='side'}) {
  const ref=useRef(null)
  const callback=useRef(onClose)
  callback.current=onClose
  useEffect(()=>{
    const prior=document.activeElement
    const element=ref.current
    document.body.style.overflow='hidden'
    element.focus({preventScroll:true})
    function trap(e){
      if (element.parentNode !== Array.from(document.querySelectorAll('.backdrop')).at(-1)) return
      if(e.key==='Escape' && !e.defaultPrevented) callback.current()
      if(e.key!=='Tab')return
      const targets=Array.from(element.querySelectorAll('a[href],button,input,select,textarea,[tabindex="0"]')).filter(el=>!el.disabled && el.getClientRects().length)
      const first=targets[0], last=targets.at(-1)
      if(e.shiftKey && [first,element].includes(document.activeElement)){ e.preventDefault();last?.focus() }
      else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus()}
    }
    document.addEventListener('keydown',trap)
    return ()=>{
      document.removeEventListener('keydown',trap)
      if(!document.querySelector('.backdrop'))document.body.style.overflow=''
      prior?.focus({preventScroll:true})
    }
  },[])
  return createPortal(<div className={'backdrop '+position} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section className="dialog" role="dialog" aria-modal="true" aria-label={label} tabIndex="-1" ref={ref}>{children}</section>
  </div>,document.body)
}

export function Sheet({title,onClose,wide=false,footer,children}) {
  const {t}=useApp()
  return <Dialog position={wide?'side wide':'side'} onClose={onClose} label={typeof title==='string'?title:undefined}>
    <header className="sheet-heading"><h2>{title}</h2><Language compact/><button type="button" className="icon-btn" aria-label={t('Close','അടയ്ക്കുക')} onClick={onClose}><X/></button></header>
    <div className="sheet-content">{children}</div>
    {footer && <footer className="sheet-footer">{footer}</footer>}
  </Dialog>
}

export function Confirm({title,message,onClose,onConfirm,label}) {
  const {t}=useApp()
  const [busy,setBusy]=useState(false)
  return <Dialog position="center" label={title} onClose={()=>!busy&&onClose()}>
    <div className="stack"><span className="warning-icon"><Trash2/></span><h2>{title}</h2><p className="muted">{message}</p>
      <div className="actions">
        <button className="btn" type="button" disabled={busy} onClick={onClose}>{t('Cancel','റദ്ദാക്കുക')}</button>
        <button className="btn danger" type="button" disabled={busy} onClick={async()=>{setBusy(true);try{await onConfirm()}finally{setBusy(false)}}}>{label||t('Delete','നീക്കം ചെയ്യുക')}</button>
      </div>
    </div>
  </Dialog>
}

export function Empty({icon:Icon=Inbox,title,description,action}) {
  return <div className="empty">
    <span className="empty-icon"><Icon size={25}/></span>
    <h3>{title}</h3>{description && <p className="muted">{description}</p>}{action}
  </div>
}

function csvCell(value) {
  let text=String(value??'')
  if (/^\s*[=+@\-\t\r]/.test(text)) text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
}
export function downloadCSV(title,headers,rows=[]){
    const csv=[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')
    const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8;'}))
    const link=document.createElement('a')
    link.href=url;link.download=title+'.csv';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
}
export function ExportButtons({title,headers,rows}) {
  const {t,toast}=useApp()
  function download(){
    downloadCSV(title,headers,rows)
    toast(t('CSV exported','CSV കയറ്റുമതി ചെയ്തു'))
  }
  function print(){
    const area=document.createElement('article')
    area.id='printable'
    const heading=document.createElement('h1')
    heading.textContent='PARAL JUMA MASJID · '+title
    const table=document.createElement('table')
    ;[headers,...rows].forEach((row,i)=>{
      const tr=i===0?table.createTHead().insertRow():table.tBodies[0].insertRow()
      row.forEach(cell=>{
        const el=document.createElement(i?'td':'th')
        el.textContent=String(cell??'')
        tr.append(el)
      })
      if(i===0)table.createTBody()
    })
    area.append(heading,table)
    document.body.append(area)
    try{window.print()}finally{area.remove()}
  }
  return <div className="row export-buttons">
    <button className="btn sm" disabled={!rows.length} type="button" onClick={download}><Download/>{t('Export CSV','CSV ഡൗൺലോഡ്')}</button>
    <button className="btn sm" disabled={!rows.length} type="button" onClick={print}><Printer/>{t('Print','പ്രിന്റ്')}</button>
  </div>
}
