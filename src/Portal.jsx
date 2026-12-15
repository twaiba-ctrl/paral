import React,{useEffect,useState} from 'react'
import {LayoutGrid,House,UsersRound,CalendarDays,Ticket,HandCoins,Settings,LogOut,Bell,Search,ChevronRight,UserRound, Megaphone,ArrowLeft} from 'lucide-react'
import {useApp,Logo,Language,Sheet,Empty,formatDate} from './ui'
import Messenger from './Messenger'
import {MessageCircle} from 'lucide-react'
import Directory from './Directory'
import {Events,Tokens} from './Events'
import Dashboard from './Dashboard'
import Donations from './Donations'
import SettingsPage from './Settings'
import './portal.css'

const pages={messages:Messenger,dashboard:Dashboard,directory:Directory,events:Events,tokens:Tokens,donations:Donations,settings:SettingsPage}
function resultsFor(data,admin,t){
  const {homes,members,events,payments}=data
  const homeById=new Map(homes.map(h=>[h.id,h]))
  const titles=new Map(events.map(e=>[e.id,e.title]))
  return [
    ...homes.map(h=>({key:'h'+h.id,title:h.name,note:[h.number,h.ward,h.phone].filter(Boolean).join(' · '),icon:House,dest:'directory',action:{type:'home',id:h.id}})),
    ...members.map(m=>({key:'m'+m.id,title:m.name,note:[homeById.get(m.homeId)?.name,m.phone].filter(Boolean).join(' · '),icon:UserRound,dest:'directory',action:{type:'home',id:m.homeId}})),
    ...events.map(e=>({key:'e'+e.id,title:e.title,note:e.kind==='event'?e.venue:t('Notice','അറിയിപ്പ്'),icon:e.kind==='event'?CalendarDays:Megaphone,dest:'events',action:{type:'event',id:e.id},notify:!admin,created:e.createdAt})),
    ...payments.map(p=>({key:'p'+p.id+p.status,title:p.title,note:[homeById.get(p.homeId)?.number,t('Donations & dues','സംഭാവനകളും കുടിശ്ശികയും')].join(' · '),icon:HandCoins,dest:'donations',action:{type:'payment',id:p.id},notify:admin?p.status==='review':true,created:p.paidAt||p.createdAt})),
    ...data.tokens.map(k=>({key:'t'+k.id+k.redeemed,title:titles.get(k.eventId),note:[homeById.get(k.homeId)?.number,t('Food tokens','ഭക്ഷണ ടോക്കണുകൾ'),k.count].join(' · '),icon:Ticket,dest:'tokens',action:{type:'token',id:k.eventId},notify:admin||k.redeemed,created:k.createdAt}))
  ]
}

export default function Portal(){
  const {data,admin,page,t,lang,go,mutate}=useApp()
  // Account for deadlines even when the server returns an unchanged view.
  const [,tick]=useState(0)
  useEffect(()=>{
    const update=()=>tick(n=>n+1)
    const timer=setInterval(update,15000)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}
  },[])
  const nav=[
    ['dashboard',LayoutGrid,t('Dashboard','ഡാഷ്ബോർഡ്')],
    ['directory',admin?UsersRound:House,admin?t('Family directory','കുടുംബ പട്ടിക'):t('My family','എന്റെ കുടുംബം')],
    ['events',CalendarDays,t('Events & notices','പരിപാടികളും അറിയിപ്പുകളും')],
    ['tokens',Ticket,t('Food tokens','ഭക്ഷണ ടോക്കണുകൾ')],
    ['donations',HandCoins,t('Donations & dues','സംഭാവനകളും കുടിശ്ശികയും')],
    ['messages',MessageCircle,t('Messages','സന്ദേശങ്ങൾ')],
    ['settings',Settings,t('Settings','ക്രമീകരണങ്ങൾ')]
  ]
  const [dialog,setDialog]=useState('')
  const shortLabels=t(['Home','Family','Events','Tokens','Dues','Chat','Settings'],['ഹോം','കുടുംബം','പരിപാടി','ടോക്കൺ','പണം','ചാറ്റ്','അക്കൗണ്ട്'])
  const [query,setQuery]=useState('')
  const title=nav.find(([key])=>key===page)[2]
  const [leaving,setLeaving]=useState(false)
  const logOut=async()=>{
    setLeaving(true)
    await mutate('/logout','POST',{},t('Signed out','ലോഗൗട്ട് ചെയ്തു'))
    setLeaving(false)
  }
  const key='pjm.seen.'+data.user.role+data.user.id
  const [seen,setSeen]=useState(()=>localStorage.getItem(key)||'')
  const entries=React.useMemo(()=>resultsFor(data,admin,t),[data,admin,t])
  const notifications=entries.filter(x=>x.notify).sort((a,b)=>b.created.localeCompare(a.created)).slice(0,30)
  const marker=notifications.map(x=>x.key).join(' ')
  const searchTitle=t('Search','തിരയുക')
  const bellTitle=t('Notifications','അറിയിപ്പുകൾ')
  const handleBell=()=>{
    setSeen(marker)
    localStorage.setItem(key,marker)
    setDialog('bell')
  }
  const search=()=>{setQuery('');setDialog('search')}
  const q=query.trim().toLowerCase()
  const results=dialog==='bell'?notifications:[
    ...nav.map(([key,icon,title])=>({key,title,icon,dest:key})),
    ...(q?entries:[])
  ].filter(item=>(item.title+' '+(item.note||'')).toLowerCase().includes(q)).slice(0,50)
  useEffect(()=>{
    const keydown=e=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('.backdrop')){
        e.preventDefault();search()
      }
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[])
  useEffect(()=>{document.title=title+' · PARAL JUMA MASJID'},[title])
  const Page=pages[page]
  const name=admin?data.user.username:(data.homes[0]?.name||data.homes[0]?.number)
  const hour=Number(new Date().toLocaleString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}))
  const greeting=hour<12?t('Good morning','സുപ്രഭാതം'):hour<17?t('Good afternoon','ശുഭ മധ്യാഹ്നം'):t('Good evening','ശുഭ സായാഹ്നം')
  const logoutLabel=t('Sign out','ലോഗൗട്ട് ചെയ്യുക')
  return <div className="portal">
    <nav className="rail" aria-label={t('Main navigation','പ്രധാന മെനു')}>
      <button className="rail-brand" aria-label="PARAL JUMA MASJID" onClick={()=>go('dashboard')}><Logo/></button>
      <div className="rail-items">
        {nav.map(([key,Icon,label],i)=><button type="button" className={'rail-btn '+(page===key?'active':'')} data-tip={label} aria-label={label} aria-current={page===key?'page':undefined} key={key} onClick={()=>go(key)}><Icon/>{key==='messages'&&data.conversations.some(c=>c.unread>0)&&<i className="chat-dot"/>}<span>{shortLabels[i]}</span></button>)}
      </div>
      <button className="rail-btn rail-exit" aria-label={logoutLabel} data-tip={logoutLabel} disabled={leaving} data-logout onClick={logOut}><LogOut/></button>
    </nav>
    <main className="portal-main">
      <div className="mobile-brand">
        <button onClick={()=>go('dashboard')}><Logo/>PARAL JUMA MASJID</button>
        <Language compact/>
      </div>
      <div className="portal-head">
        <div className="page-heading">
          {page==='dashboard'?<>
            <p>{formatDate(new Date(),lang,{weekday:'long',day:'numeric',month:'long'})}</p>
            <h1>{greeting}, {name}</h1>
          </>:<>
            <button className="crumb" onClick={()=>go('dashboard')}><ArrowLeft size={14}/>{t('Dashboard','ഡാഷ്ബോർഡ്')}</button>
            <h1>{title}</h1>
          </>}
        </div>
        <div className="head-actions">
          <button className="global-search" aria-label={searchTitle} onClick={search}><Search size={18}/><span>{t('Search anything…','തിരയുക…')}</span><kbd>Ctrl K</kbd></button>
          <Language/>
          <button className="bell" aria-label={bellTitle} onClick={handleBell}><Bell/>{!!marker&&seen!==marker&&<i/>}</button>
          <button className="user-avatar" aria-label={t('Profile settings','പ്രൊഫൈൽ ക്രമീകരണങ്ങൾ')} onClick={()=>go('settings')}><UserRound/></button>
        </div>
      </div>
      <Page key={page}/>
    </main>
    {dialog && <Sheet title={dialog==='search'?searchTitle:bellTitle} onClose={()=>setDialog('')}>
      <div className="stack">
        {dialog==='search'&&<input ref={el=>{if(el && !el.dataset.ready){el.dataset.ready='true';setTimeout(()=>el.focus(),80)}}} type="search" aria-label={searchTitle} placeholder={t('Search by name, number or title','പേര്, നമ്പർ, ശീർഷകം എന്നിവ തിരയുക')} value={query} onChange={e=>setQuery(e.target.value)}/>}
        <div>{results.map(({key,title,note,icon:Icon,dest,action})=><button key={key} className="result" onClick={()=>{setDialog('');go(dest,action)}}>
          <Icon/><span>{title}{note&&<small>{note}</small>}</span><ChevronRight size={18}/>
        </button>)}</div>
        {!results.length&&<Empty icon={dialog==='search'?Search:Bell} title={dialog==='search'?t('No results','ഫലങ്ങളൊന്നുമില്ല'):t('No notifications yet','പുതിയ അറിയിപ്പുകൾ ഇല്ല')}/>}
      </div>
    </Sheet>}
  </div>
}
