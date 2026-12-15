import React,{useEffect,useState} from 'react'
import {HandCoins,Clock,CheckCircle2,Wallet,FileCheck2,Plus,Search,ChevronRight,ArrowUpRight,Copy,ReceiptText,Trash2,Check,Printer,Settings2,CircleX,Building2} from 'lucide-react'
import {useApp,Sheet,Empty,Confirm,ExportButtons,rupees,formatDate,formatTime} from './ui'
import './donations.css'

function statusName(s,t){
  return {pending:t('Pending dues','കുടിശ്ശിക'),review:t('In review','പരിശോധനയിൽ'),paid:t('Paid history','അടച്ചവ'),rejected:t('Declined','നിരസിച്ചത്')}[s]
}
function badge(s,t){
  return <span className={'badge '+({paid:'green',pending:'gold',review:'',rejected:'red'}[s])}>{s==='paid'?t('Paid','അടച്ചു'):s==='pending'?t('Pending','ബാക്കി'):statusName(s,t)}</span>
}
function kindName(k,t){return k==='due'?t('Due','കുടിശ്ശിക'):t('Donation','സംഭാവന')}
function when(p,lang){
  if(p.status==='pending' && p.dueDate)return formatDate(p.dueDate,lang)
  return formatDate(p.paidAt||p.createdAt,lang)
}

function Instructions({amount,title}){
  const {data,t,toast}=useApp()
  const {upiId,donationNote}=data.settings
  const href='upi://pay?pa='+encodeURIComponent(upiId)+'&pn=PARAL%20JUMA%20MASJID&cu=INR&am='+Number(amount||0).toFixed(2)+'&tn='+encodeURIComponent(title.slice(0,75))
  const copy=async()=>{
    try{await navigator.clipboard.writeText(upiId);toast(t('UPI ID copied','UPI ഐഡി പകർത്തി'))}
    catch{toast(t('Select the UPI ID to copy it.','പകർത്താൻ UPI ഐഡി തിരഞ്ഞെടുക്കുക.'),'error')}
  }
  return <div className="instructions stack">
    <h3 className="row"><Building2 size={19}/>{t('Payment instructions','പണമടയ്ക്കാനുള്ള നിർദ്ദേശങ്ങൾ')}</h3>
    {donationNote&&<p>{donationNote}</p>}
    {upiId?<><div className="toolbar"><span>{upiId}</span>
      <button type="button" className="btn white sm" onClick={copy}><Copy/>{t('Copy','പകർത്തുക')}</button></div>
      {Number(amount)>0&&<a className="btn primary" href={href}>{t('Open UPI app','UPI ആപ്പ് തുറക്കുക')}<ArrowUpRight/></a>}</>:
    !donationNote&&<p>{t('Pay at the Paral Juma Masjid office and ask for a receipt.','പാറാൽ ജുമാ മസ്ജിദ് ഓഫീസിൽ പണമടച്ച് രസീത് കൈപ്പറ്റുക.')}</p>}
    <p className="small muted">{t('After paying, enter the transaction ID or receipt number below. The office will check it before marking the payment as paid.','പണമടച്ച ശേഷം ഇടപാട് ഐഡി അല്ലെങ്കിൽ രസീത് നമ്പർ താഴെ നൽകുക. ഓഫീസ് പരിശോധിച്ച് പണമടവ് സ്ഥിരീകരിക്കും.')}</p>
  </div>
}
function PaymentForm({mode,existing,onClose,done}){
  const {data,admin,t,mutate,lang}=useApp()
  const isDue=mode==='due'||!!existing
  const [homeId,setHomeId]=useState(admin?'':String(data.user.id))
  const [title,setTitle]=useState(existing?.title||'')
  const [amount,setAmount]=useState(existing?.amount||'')
  const [dueDate,setDueDate]=useState('')
  const [reference,setReference]=useState('')
  const [busy,setBusy]=useState(false)
  const status=admin?(isDue?'pending':'paid'):'review'
  const actionLabel=admin?(isDue?t('Add due','കുടിശ്ശിക ചേർക്കുക'):t('Record donation','സംഭാവന രേഖപ്പെടുത്തുക')):t('Submit for review','പരിശോധനയ്ക്ക് സമർപ്പിക്കുക')
  const submit=async e=>{
    e.preventDefault()
    if(busy)return
    setBusy(true)
    const message=admin?(isDue?t('Due added','കുടിശ്ശിക ചേർത്തു'):t('Donation recorded','സംഭാവന രേഖപ്പെടുത്തി')):t('Payment submitted for review','പണമടവ് പരിശോധനയ്ക്ക് സമർപ്പിച്ചു')
    const payload={kind:isDue?'due':'donation',homeId:homeId==='all'?'all':Number(homeId),title,amount:Number(amount),dueDate,reference,status}
    const result=existing?await mutate('/payments/'+existing.id,'PUT',{reference,status},message):await mutate('/payments','POST',payload,message)
    setBusy(false)
    if(result)done(status)
  }
  return <form className="stack" onSubmit={submit}>
    {existing?<div className="due-info"><div>{existing.title}</div><strong>{rupees(amount,lang)}</strong></div>:<>
      {admin&&<label>{t('Household','വീട്')}
        <select value={homeId} onChange={e=>setHomeId(e.target.value)} required>
          <option value="">{t('Select a home','വീട് തിരഞ്ഞെടുക്കുക')}</option>
          {isDue&&<option value="all">{t('All households','എല്ലാ വീടുകളും')} ({data.homes.length})</option>}
          {data.homes.map(h=><option key={h.id} value={h.id}>{h.number} · {h.name}</option>)}
        </select>
      </label>}
      <label>{t('Purpose','ആവശ്യം')}
        <input placeholder={isDue?t('e.g. Monthly contribution','ഉദാ. മാസവരി'):t('e.g. Masjid fund','ഉദാ. പള്ളി ഫണ്ട്')} value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} required/>
      </label>
      <label>{t('Amount','തുക')} (₹)
        <input type="number" inputMode="decimal" min="0.01" max="99999999.99" step="0.01" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)} required/>
      </label>
      {homeId==='all'&&<p className="instructions">{t('This amount will be added to each home. Total for all homes','എല്ലാ വീടുകളിലും ഈ തുക വീതം ചേർക്കും. ആകെ തുക')} {rupees(Number(amount)*data.homes.length,lang)}</p>}
      {isDue&&<label>{t('Due date (optional)','അവസാന തീയതി (നിർബന്ധമില്ല)')}
        <input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}/>
      </label>}
    </>}
    {!admin&&<Instructions amount={amount} title={title}/>}
    {(!admin||!isDue)&&<label>{admin?t('Payment reference (optional)','പണമടവ് നമ്പർ (നിർബന്ധമില്ല)'):t('Transaction ID or receipt number','ഇടപാട് ഐഡി അല്ലെങ്കിൽ രസീത് നമ്പർ')}
      <input maxLength={250} value={reference} onChange={e=>setReference(e.target.value)} required={!admin}/>
    </label>}
    <div className="actions"><button type="button" className="btn" onClick={onClose}>{t('Cancel','റദ്ദാക്കുക')}</button><button type="submit" className="btn primary" disabled={busy}><Check/>{actionLabel}</button></div>
  </form>
}
function PaymentDetails({record,done}){
  const {t,data,admin,mutate,lang}=useApp()
  const [busy,setBusy]=useState(false)
  const [deleteOpen,setDeleteOpen]=useState(false)
  const [reference,setReference]=useState('')
  const home=data.homes.find(h=>h.id===record.homeId)
  const {id,status,kind}=record
  const isDue=kind==='due'
  async function change(next){
    if(busy)return
    setBusy(true)
    const result=await mutate('/payments/'+id,'PUT',{status:next,reference:record.reference||reference},next==='paid'?t('Payment confirmed','പണമടവ് സ്ഥിരീകരിച്ചു'):t('Status updated','നില പുതുക്കി'))
    setBusy(false)
    if(result)done(next)
  }
  async function remove(){
    if(await mutate('/payments/'+id,'DELETE',{},t('Record deleted','രേഖ നീക്കം ചെയ്തു')))done(status)
  }
  const stamp=record.paidAt||record.createdAt
  function print(){
    const a=document.querySelector('.receipt').cloneNode(true)
    a.id='printable';document.body.append(a)
    try{window.print()}finally{a.remove()}
  }
  return <div className="stack">
    <article className="receipt">
      <div className="toolbar"><strong>PARAL JUMA MASJID</strong>{badge(status,t)}</div>
      <h2>{rupees(record.amount,lang)}</h2>
      <h3>{record.title}</h3>
      <dl>
        <dt>{t('Home','വീട്')}</dt><dd>{home?.number} · {home?.name}</dd>
        <dt>{t('Type','ഇനം')}</dt><dd>{kindName(kind,t)}</dd>
        {record.dueDate&&<><dt>{t('Due date','അവസാന തീയതി')}</dt><dd>{formatDate(record.dueDate,lang)}</dd></>}
        <dt>{status==='paid'?t('Confirmed','സ്ഥിരീകരിച്ചത്'):t('Created','ചേർത്തത്')}</dt><dd>{formatDate(stamp,lang)} · {formatTime(stamp,lang)}</dd>
        {record.reference&&<><dt>{t('Reference','റഫറൻസ്')}</dt><dd>{record.reference}</dd></>}
        <dt>{t('Record ID','രേഖാ നമ്പർ')}</dt><dd>#{id}</dd>
      </dl>
    </article>
    {status==='paid'&&<button type="button" onClick={print} className="btn"><Printer/>{t('Print receipt','രസീത് പ്രിന്റ് ചെയ്യുക')}</button>}
    {status==='review'&&<p className="muted">{admin?t('Confirm the payment against your records before approving.','അംഗീകരിക്കുന്നതിന് മുമ്പ് നിങ്ങളുടെ രേഖകളുമായി ഒത്തുനോക്കുക.'):t('The office is checking your payment.','ഓഫീസ് നിങ്ങളുടെ പണമടവ് പരിശോധിക്കുന്നു.')}</p>}
    {status==='rejected'&&<p>{t('Contact the Mahallu office with your receipt to resolve this payment.','രസീതുമായി മഹല്ല് ഓഫീസിൽ ബന്ധപ്പെടുക.')}</p>}
    {admin&&<>
      {status==='pending'&&<label>{t('Payment reference (optional)','പണമടവ് നമ്പർ (നിർബന്ധമില്ല)')}<input maxLength={250} value={reference} onChange={e=>setReference(e.target.value)}/></label>}
      <div className="actions">
        {status!=='pending'&&status!=='rejected'&&<button className="btn" disabled={busy} onClick={()=>change(isDue?'pending':'rejected')}>{isDue?t('Return to pending','കുടിശ്ശികയാക്കുക'):t('Decline','നിരസിക്കുക')}</button>}
        {status!=='paid'&&<button className="btn primary" disabled={busy} onClick={()=>change('paid')}><Check/>{status==='pending'?t('Mark as paid','പണമടച്ചതായി രേഖപ്പെടുത്തുക'):t('Confirm payment','പണമടവ് സ്ഥിരീകരിക്കുക')}</button>}
      </div>
      <button type="button" className="btn remove-record" onClick={()=>setDeleteOpen(true)}><Trash2/>{t('Delete record','രേഖ നീക്കം ചെയ്യുക')}</button>
      {deleteOpen&&<Confirm title={t('Delete this record?','രേഖ നീക്കം ചെയ്യണോ?')} message={t('This will permanently remove the entry from both portals.','രണ്ട് പോർട്ടലിൽ നിന്നും ഈ വിവരം പൂർണമായി നീക്കം ചെയ്യും.')} onConfirm={remove} onClose={()=>setDeleteOpen(false)}/>}
    </>}
  </div>
}

export default function Donations(){
  const {data,t,admin,lang,go,action,clearAction}=useApp()
  const [status,setStatus]=useState('pending')
  const [query,setQuery]=useState('')
  const [dialog,setDialog]=useState(null)
  const {homes,payments}=data
  const hasRejected=payments.some(p=>p.status==='rejected')
  const tabs=['pending','review','paid',...(hasRejected?['rejected']:[])]
  const icons={pending:Clock,review:FileCheck2,paid:CheckCircle2,rejected:CircleX}
  const homeIndex=React.useMemo(()=>new Map(homes.map(h=>[h.id,h])),[homes])
  const homeFor=id=>homeIndex.get(id)
  const close=()=>setDialog(null)
  const done=next=>{setStatus(next);setQuery('');close()}
  useEffect(()=>{
    if(!action)return
    if(action.type==='payment'){
      const p=payments.find(p=>p.id===action.id)
      if(p){setStatus(p.status);setDialog(action)}
    } else if(['donate','due'].includes(action.type))setDialog(action)
    else if(tabs.includes(action.type))setStatus(action.type)
    clearAction()
  },[action,clearAction])
  useEffect(()=>{if(status==='rejected'&&!hasRejected)setStatus('pending')},[hasRejected,status])
  const record=dialog?.type==='payment'?payments.find(p=>p.id===dialog.id):null
  const apply=record?.status==='pending'&&!admin
  const header=dialog?.type==='due'?t('Add due','കുടിശ്ശിക ചേർക്കുക'):
    dialog?.type==='donate'?(admin?t('Record donation','സംഭാവന രേഖപ്പെടുത്തുക'):t('Make a donation','സംഭാവന നൽകുക')):
    apply?t('Pay due','കുടിശ്ശിക അടയ്ക്കുക'):t('Payment details','പണമടവ് വിവരങ്ങൾ')
  const tabRecords=payments.filter(p=>p.status===status)
  const matches=tabRecords.filter(p=>{
    const h=homeFor(p.homeId)
    return [p.title,h.name,h.number,p.reference].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  }).sort((a,b)=>status==='paid'?b.paidAt.localeCompare(a.paidAt):b.id-a.id)
  const homeLabel=p=>{const h=homeFor(p.homeId);return h.number+' · '+h.name}
  return <div className="stack payments-page">
    <div className="toolbar">
      <div className="row">
        {admin&&<button className="btn white" onClick={()=>setDialog({type:'due'})}><Plus/>{t('Add due','കുടിശ്ശിക ചേർക്കുക')}</button>}
        <button className="btn primary" onClick={()=>setDialog({type:'donate'})}><HandCoins/>{admin?t('Record donation','സംഭാവന രേഖപ്പെടുത്തുക'):t('Make a donation','സംഭാവന നൽകുക')}</button>
      </div>
      {admin&&<button className="btn white" onClick={()=>go('settings')}><Settings2/>{t('Payment settings','പണമടവ് ക്രമീകരണങ്ങൾ')}</button>}
    </div>
    <div className="payment-tabs">
      {tabs.map(s=>{
        const rows=payments.filter(p=>p.status===s)
        const Icon=icons[s]
        return <button key={s} className={'card '+(s===status?'chosen':'')} aria-pressed={s===status} onClick={()=>{setQuery('');setStatus(s)}}>
          <span className="row"><Icon size={18}/>{statusName(s,t)}<small>{rows.length}</small></span>
          <strong>{rupees(rows.reduce((sum,p)=>sum+p.amount,0),lang)}</strong>
        </button>
      })}
    </div>
    <div className="card stack">
      <div className="toolbar">
        <h2>{statusName(status,t)}</h2>
        {admin&&<ExportButtons title={statusName(status,t)}
          headers={[t('Home','വീട്'),t('Purpose','ആവശ്യം'),t('Type','ഇനം'),t('Amount','തുക'),t('Due date','അവസാന തീയതി'),t('Reference','റഫറൻസ്'),t('Confirmed','സ്ഥിരീകരിച്ചത്')]}
          rows={matches.map(p=>[homeLabel(p),p.title,kindName(p.kind,t),p.amount,p.dueDate,p.reference,p.paidAt&&formatDate(p.paidAt,lang)])}/>}
      </div>
      {tabRecords.length>0&&<div className="pay-search"><Search size={18}/><input type="search" value={query} placeholder={admin?t('Search homes or payments','വീടുകൾ അല്ലെങ്കിൽ പണമിടപാടുകൾ തിരയുക'):t('Search payments','പണമിടപാടുകൾ തിരയുക')} onChange={e=>setQuery(e.target.value)}/></div>}
      {matches.length?<div>
        {matches.map(p=><button className="pay-line" key={p.id} onClick={()=>setDialog({type:'payment',id:p.id})}>
          <span className="dash-icon"><ReceiptText size={22}/></span>
          <span><b>{p.title}</b><small>{admin?homeLabel(p):kindName(p.kind,t)}</small></span>
          <span>{rupees(p.amount,lang)}<small>{status==='pending'&&p.dueDate?t('Due ','അവസാന തീയതി '):''}{when(p,lang)}</small></span>
          <span className="btn sm">{status==='pending'&&!admin?t('Pay due','അടയ്ക്കുക'):status==='review'&&admin?t('Review','പരിശോധിക്കുക'):t('View','കാണുക')}<ChevronRight/></span>
        </button>)}
      </div>:<Empty icon={Wallet} title={query?t('No matching payments','പണമിടപാടുകൾ കണ്ടെത്താനായില്ല'):{
        pending:t('No pending dues','കുടിശ്ശികയില്ല'),paid:t('No confirmed payments yet','ഇതുവരെ പണമടവുകളില്ല'),review:t('No payments under review','പരിശോധിക്കാൻ പണമിടപാടുകൾ ഇല്ല')
      }[status]}/>}
    </div>
    {dialog&&<Sheet title={header} onClose={close}>
      {admin&&!homes.length?<Empty icon={Building2} title={t('Add a household first','ആദ്യം വീട് ചേർക്കുക')} action={<button className="btn primary" onClick={()=>go('directory',{type:'addHome'})}><Plus/>{t('Add home','വീട് ചേർക്കുക')}</button>}/>:
      dialog.type==='payment'&&!record?<Empty title={t('Record unavailable','രേഖ ലഭ്യമല്ല')}/>:
      record&&!apply?<PaymentDetails record={record} done={done}/>:<PaymentForm mode={dialog.type} existing={record} onClose={close} done={done}/>}
    </Sheet>}
  </div>
}
