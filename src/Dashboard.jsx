import {Reminder,CommunityCharts} from './Community'
import React from 'react'
import {House, UsersRound, CalendarDays, ContactRound, ArrowUpRight, ArrowRight, HandCoins, Megaphone, Ticket, ChevronRight, Plus, CalendarPlus, Home, Clock3, Utensils, UserRoundPlus, CirclePlus, BadgeIndianRupee} from 'lucide-react'
import {useApp,formatDate,formatTime,rupees} from './ui'
import {isOpen} from './Events'
import './dashboard.css'

function Metric({icon:Icon,title,count,theme,onClick}){
  return <button className={'metric '+theme} onClick={onClick}>
    <span className="metric-label"><Icon size={18}/>{title}</span>
    <span className="metric-arrow"><ArrowUpRight size={17}/></span>
    <strong>{count}</strong>
    <span className="bars" aria-hidden="true">{Array.from({length:54},(_,i)=><i key={i} style={{height:Math.round(7+Math.sin(i*.153)**2*8+Math.cos(i*.45)**2*9+(i%9===0?7:0))}}/>)}</span>
  </button>
}

function MoneySummary(){
  const {t,go,data,admin,lang}=useApp()
  return <section className="card money-summary">
    <div className="toolbar"><h2>{t('Donations & dues','സംഭാവനകളും കുടിശ്ശികയും')}</h2><button className="icon-btn" onClick={()=>go('donations')} aria-label={t('View payments','പണമിടപാടുകൾ കാണുക')}><ArrowUpRight/></button></div>
    <div className="account-figures">
      {['pending','paid'].map(status=><button key={status} onClick={()=>go('donations',{type:status})}>
        <span><i/>{status==='pending'?t('Pending dues','കുടിശ്ശിക'):t('Total paid','ആകെ അടച്ചത്')}</span>
        <strong>{rupees(data.payments.filter(p=>p.status===status).reduce((sum,p)=>sum+p.amount,0),lang)}</strong>
      </button>)}
    </div>
    <div className="row">
      <button className="btn sm" onClick={()=>go('donations',{type:admin?'review':'paid'})}>{admin?t('Review payments','പണമടവ് പരിശോധിക്കുക'):t('Paid history','അടച്ച വിവരങ്ങൾ')}<ArrowRight/></button>
      <button className="btn sm primary" onClick={()=>go('donations',{type:admin?'due':'donate'})}>{admin?<Plus/>:<HandCoins/>}{admin?t('Add due','കുടിശ്ശിക ചേർക്കുക'):t('Donate','സംഭാവന നൽകുക')}</button>
    </div>
  </section>
}

function TokensCard({active}){
  const {t,go,data,admin,lang}=useApp()
  const pass=data.tokens.find(k=>k.eventId===active?.id)
  const total=data.tokens.filter(k=>k.eventId===active?.id).reduce((v,k)=>v+k.count,0)
  return <section className="card token-snapshot">
    <div className="toolbar"><h2>{t('Food tokens','ഭക്ഷണ ടോക്കണുകൾ')}</h2>
      <button className="btn sm" onClick={()=>go('tokens')}>{t('View all','എല്ലാം കാണുക')}<ArrowRight/></button>
    </div>
    {active?<div className="active-meal">
      <div className="row"><span className="dash-icon gold"><Ticket/></span><div>
        <h3>{active.title}</h3>
        <p className="small muted">{admin?t(total+' tokens requested',total+' ടോക്കണുകൾ ആവശ്യപ്പെട്ടു'):pass?t(pass.count+' tokens',pass.count+' ടോക്കണുകൾ'):t('Apply by ','അവസാന സമയം ')+formatDate(active.deadline,lang)+' · '+formatTime(active.deadline,lang)}</p>
      </div></div>
      <button className="btn primary" onClick={()=>go('tokens',{type:'token',id:active.id})}><Ticket/>{admin?t('Track requests','അപേക്ഷകൾ കാണുക'):pass?t('View food token pass','ടോക്കൺ പാസ് കാണുക'):t('Apply for food token','ഭക്ഷണ ടോക്കണിന് അപേക്ഷിക്കുക')}</button>
    </div>:<div className="dash-blank"><Utensils/><p>{t('No active food tokens','നിലവിൽ ഭക്ഷണ ടോക്കണുകളില്ല')}</p>
      {admin&&<button onClick={()=>go('events',{type:'release'})}>{t('Create a programme with tokens','ടോക്കണുള്ള പരിപാടി സൃഷ്ടിക്കുക')}<ArrowRight size={15}/></button>}
    </div>}
  </section>
}
export default function Dashboard(){
  const {data,admin,t,go,lang}=useApp()
  const now=Date.now()
  const home=data.homes[0]
  const dateOf=e=>Date.parse(e.date+'T'+e.time+'+05:30')
  const upcoming=data.events.filter(e=>e.kind==='event'&&dateOf(e)>now).sort((a,b)=>dateOf(a)-dateOf(b))
  const notices=data.events.filter(e=>e.kind==='notice')
  const active=upcoming.find(e=>isOpen(e)&&(admin||!data.tokens.some(k=>k.eventId===e.id)))||
    upcoming.find(e=>data.tokens.some(k=>k.eventId===e.id))
  const shortcuts=admin?[
    [House,t('Add home','വീട് ചേർക്കുക'),'directory','addHome'],
    [CalendarPlus,t('New event','പുതിയ പരിപാടി'),'events','addEvent'],
    [Megaphone,t('Post notice','അറിയിപ്പ് നൽകുക'),'events','addNotice'],
    [BadgeIndianRupee,t('Add due','കുടിശ്ശിക ചേർക്കുക'),'donations','due']
  ]:[
    [UserRoundPlus,t('Add member','അംഗത്തെ ചേർക്കുക'),'directory','addMember'],
    [CalendarDays,t('Events','പരിപാടികൾ'),'events'],
    [Ticket,t('Food tokens','ഭക്ഷണ ടോക്കണുകൾ'),'tokens'],
    [HandCoins,t('Donate','സംഭാവന നൽകുക'),'donations','donate']
  ]
  const pending=data.payments.filter(p=>p.status==='pending').length
  return <div className={'overview '+(admin?'':'family-dash')}>
    <section className="card overview-hero">
      <div className="hero-inner">
        <div className="mahallu-name">PARAL JUMA MASJID</div>
        <h2>{admin?t('Mahallu overview','മഹല്ല് അവലോകനം'):t('My household','എന്റെ വീട്')}</h2>
        <p>{admin?t('Admin Portal','അഡ്മിൻ പോർട്ടൽ'):home.number+' · '+home.name}</p>
        <button className="btn primary" onClick={()=>go('directory')}><ContactRound/>{admin?t('Family directory','കുടുംബ പട്ടിക'):t('View family','കുടുംബം കാണുക')}<ArrowRight/></button>
      </div>
    </section>
    <section className="card shortcuts">
      <h2>{t('Quick actions','ദ്രുത സേവനങ്ങൾ')}</h2>
      <div>{shortcuts.map(([Icon,label,dest,type])=><button key={label} onClick={()=>go(dest,type?{type}:null)}><Icon/><span>{label}</span></button>)}</div>
    </section>
    <div className="metrics">
      <Metric theme="jade" icon={admin?House:UsersRound} title={admin?t('Total homes','ആകെ വീടുകൾ'):t('Family members','കുടുംബാംഗങ്ങൾ')} count={admin?data.homes.length:data.members.length} onClick={()=>go('directory')}/>
      <Metric theme="amber" icon={admin?UsersRound:Clock3} title={admin?t('Total members','ആകെ അംഗങ്ങൾ'):t('Pending dues','കുടിശ്ശിക')} count={admin?data.members.length:pending} onClick={()=>admin?go('directory',{type:'members'}):go('donations',{type:'pending'})}/>
    </div>
    {!admin&&<Reminder/>}
    <MoneySummary/>
    <section className="card event-snapshot">
      <div className="toolbar"><h2>{t('Upcoming events','വരാനിരിക്കുന്ന പരിപാടികൾ')}</h2>
        <button className="btn sm" onClick={()=>go('events')}>{t('View all','എല്ലാം കാണുക')}<ArrowRight/></button>
      </div>
      {upcoming.length?upcoming.slice(0,3).map(e=><button key={e.id} className="post-row" onClick={()=>go('events',{type:'event',id:e.id})}>
        <span className="mini-calendar"><small>{formatDate(e.date,lang,{month:'short'})}</small>{e.date.slice(-2)}</span>
        <span>{e.title}<small>{formatTime(e.time,lang)}{e.venue?' · '+e.venue:''}</small></span><ChevronRight/>
      </button>):<div className="dash-blank"><CalendarDays/><p>{t('No upcoming events','വരാനിരിക്കുന്ന പരിപാടികൾ ഇല്ല')}</p>{admin&&<button onClick={()=>go('events',{type:'addEvent'})}>{t('Add event','പരിപാടി ചേർക്കുക')}<CirclePlus size={16}/></button>}</div>}
    </section>
    <TokensCard active={active}/>
    {admin&&<CommunityCharts/>}
    <section className="card notice-snapshot">
      <div className="toolbar"><h2>{t('Latest notices','പുതിയ അറിയിപ്പുകൾ')}</h2>
        {admin?<button className="btn sm" onClick={()=>go('events',{type:'addNotice'})}><Plus/>{t('Post notice','അറിയിപ്പ് നൽകുക')}</button>:
        <button className="btn sm" onClick={()=>go('events')}>{t('View all','എല്ലാം കാണുക')}<ArrowRight/></button>}
      </div>
      {notices.length?notices.slice(0,3).map(e=><button key={e.id} className="post-row" onClick={()=>go('events',{type:'event',id:e.id})}>
        {e.poster?<img src={e.poster} alt=""/>:<span className="dash-icon"><Megaphone/></span>}
        <span>{e.title}<small>{e.description||formatDate(e.createdAt,lang)}</small></span><ChevronRight/>
      </button>):<div className="dash-blank"><Megaphone/><p>{t('No announcements yet','അറിയിപ്പുകൾ ഇല്ല')}</p></div>}
    </section>
  </div>
}
