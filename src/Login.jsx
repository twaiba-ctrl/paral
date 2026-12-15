import InstallApp from './InstallApp'
import React,{useState} from 'react'
import {ArrowRight, House, LockKeyhole, UserRound, ShieldCheck, CircleHelp, Headset} from 'lucide-react'
import {useApp,Language,Password,Logo,Sheet} from './ui'
import './login.css'

function Ornament(){
  return <div className="ornament" aria-hidden="true"><i/><svg width="30" height="30" viewBox="-16 -16 32 32" fill="none" stroke="currentColor" strokeWidth="1.3"><rect x="-9" y="-9" width="18" height="18"/><rect x="-9" y="-9" width="18" height="18" transform="rotate(45)"/><path d="M0 -6Q0 0 6 0Q0 0 0 6Q0 0 -6 0Q0 0 0 -6Z" fill="currentColor"/></svg><i/></div>
}

export default function Login(){
  const {t,mutate}=useApp()
  const [username,setUsername]=useState('')
  const [password,setPassword]=useState('')
  const [busy,setBusy]=useState(false)
  const [help,setHelp]=useState(false)
  const submit=async e=>{
    e.preventDefault()
    if(busy)return
    setBusy(true)
    await mutate('/login','POST',{username:username.trim(),password},t('Signed in successfully','ലോഗിൻ ചെയ്തു'))
    setBusy(false)
  }
  return <main className="login">
    <section className="scene" aria-label={t('Welcome','സ്വാഗതം')}>
      <img alt="" src="/masjid.webp" fetchPriority="high"/>
      <div className="scene-text">
        <Ornament/>
        <h2>{t('Assalamu Alaikum','അസ്സലാമു അലൈക്കും')}</h2>
        <p>{t('Welcome to our Mahallu community','നമ്മുടെ മഹല്ലിലേക്ക് സ്വാഗതം')}</p>
      </div>
    </section>
    <section className="signin-panel">
      <nav className="row"><InstallApp/><Language/></nav>
      <div className="signin-content">
        <div className="brand">
          <Logo/>
          <h1>PARAL JUMA MASJID</h1>
          <p>{t('Mahallu Management System','മഹല്ല് മാനേജ്മെന്റ് സംവിധാനം')}</p>
        </div>
        <form onSubmit={submit}>
          <div>
            <label htmlFor="username">{t('Username or home number','ഉപയോക്തൃനാമം അല്ലെങ്കിൽ വീട്ടു നമ്പർ')}</label>
            <div className="leading-input">
              <UserRound/>
              <input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck="false" required maxLength="50" placeholder={t('Enter your username or home number','ഉപയോക്തൃനാമം അല്ലെങ്കിൽ വീട്ടു നമ്പർ നൽകുക')} value={username} onChange={e=>setUsername(e.target.value)}/>
            </div>
          </div>
          <div>
            <label htmlFor="password">{t('Password','പാസ്‌വേഡ്')}</label>
            <div className="leading-input">
              <LockKeyhole/>
              <Password id="password" name="password" autoComplete="current-password" placeholder={t('Enter your password','പാസ്‌വേഡ് നൽകുക')} required maxLength="128" value={password} onChange={setPassword}/>
            </div>
          </div>
          <button className="signin-button" disabled={busy}>{busy?t('Signing in…','പ്രവേശിക്കുന്നു…'):t('Sign in','ലോഗിൻ ചെയ്യുക')}<ArrowRight size={20}/></button>
        </form>
        <button className="login-help" onClick={()=>setHelp(true)}><CircleHelp size={17}/>{t('Need help signing in?','ലോഗിൻ ചെയ്യാൻ സഹായം വേണോ?')}</button>
      </div>
    </section>
    {help && <Sheet title={t('Sign-in help','ലോഗിൻ സഹായം')} onClose={()=>setHelp(false)}>
      <div className="stack">
        <h3 className="row"><House/>{t('Home Portal','കുടുംബ പോർട്ടൽ')}</h3>
        <p>{t('Use your home number (for example H-101) and the password assigned by the Mahallu office. If the office assigned a separate username, enter it in the same field.','മഹല്ല് ഓഫീസ് നൽകിയ വീട്ടു നമ്പറും (ഉദാ. H-101) പാസ്‌വേഡും ഉപയോഗിക്കുക. ഓഫീസ് വേറെ ഉപയോക്തൃനാമം നൽകിയിട്ടുണ്ടെങ്കിൽ അത് നൽകുക.')}</p>
        <h3 className="row"><ShieldCheck/>{t('Admin Portal','അഡ്മിൻ പോർട്ടൽ')}</h3>
        <p>{t('Use your administrator username and password. You can change your username and password in Settings after signing in.','അഡ്മിൻ വിവരങ്ങൾ നൽകുക. പ്രവേശിച്ച ശേഷം ക്രമീകരണങ്ങളിൽ ഉപയോക്തൃനാമവും പാസ്‌വേഡും മാറ്റാം.')}</p>
        <h3 className="row"><Headset/>{t('Forgot your password?','പാസ്‌വേഡ് മറന്നോ?')}</h3>
        <p>{t('Contact the Paral Juma Masjid office to verify your identity and request a password reset. Administrators can reset household passwords in the family directory.','തിരിച്ചറിയൽ സ്ഥിരീകരിക്കാനും പാസ്‌വേഡ് പുതുക്കാനും പാറാൽ ജുമാ മസ്ജിദ് ഓഫീസുമായി ബന്ധപ്പെടുക. കുടുംബ പട്ടികയിൽ നിന്ന് കുടുംബങ്ങളുടെ പാസ്‌വേഡ് പുതുക്കാൻ അഡ്മിന് കഴിയും.')}</p>
      </div>
    </Sheet>}
  </main>
}
