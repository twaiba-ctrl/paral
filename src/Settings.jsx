import InstallApp from './InstallApp'
import { useState } from 'react'
import { ArrowRight, Check, HandCoins, House, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { Password, useApp } from './ui'
import './settings.css'

function SignOut({ disabled }) {
  const { t, mutate } = useApp()
  const [leaving, setLeaving] = useState(false)
  async function logout() {
    setLeaving(true)
    await mutate('/logout', 'POST', {}, t('Signed out', 'ലോഗൗട്ട് ചെയ്തു'))
    setLeaving(false)
  }
  return <button type="button" data-logout className="btn sm account-exit" disabled={disabled || leaving} onClick={logout}>
    <LogOut />{t('Sign out', 'ലോഗൗട്ട് ചെയ്യുക')}
  </button>
}

function Profile() {
  const { admin, data, t, toast, mutate } = useApp()
  const [username, setUsername] = useState(data.user.username)
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [reset, setReset] = useState(0)

  async function save(event) {
    event.preventDefault()
    if (busy) return
    if (username.trim().length < 2) {
      return toast(t('Use at least 2 characters for your username.', 'ഉപയോക്തൃനാമത്തിന് കുറഞ്ഞത് 2 അക്ഷരങ്ങൾ വേണം.'), 'error')
    }
    if (password !== confirm) {
      event.currentTarget.elements.confirmPassword.focus()
      return toast(t('The new passwords do not match.', 'പുതിയ പാസ്‌വേഡുകൾ പൊരുത്തപ്പെടുന്നില്ല.'), 'error')
    }
    if (password && password.trim().length < 4) {
      return toast(t('Use at least 4 characters for your password.', 'പാസ്‌വേഡിന് കുറഞ്ഞത് 4 അക്ഷരങ്ങൾ വേണം.'), 'error')
    }
    setBusy(true)
    const saved = await mutate('/profile', 'PUT', {
      username: username.trim(), currentPassword: current, password,
    }, t('Profile updated.', 'പ്രൊഫൈൽ പുതുക്കി.'))
    setBusy(false)
    if (saved) {
      setUsername(username.trim())
      setCurrent('')
      setPassword('')
      setConfirm('')
      setReset(value => value + 1)
    }
  }

  return <form className="card stack account-profile" onSubmit={save}>
    <div className="toolbar">
      <header className="row account-heading">
        <span><UserRound /></span>
        <div>
          <h2>{t('My profile', 'എന്റെ പ്രൊഫൈൽ')}</h2>
          <p className="small muted">{admin ? t('Admin Portal', 'അഡ്മിൻ പോർട്ടൽ') : t('Home Portal', 'കുടുംബ പോർട്ടൽ')}</p>
        </div>
      </header>
      <SignOut disabled={busy} />
    </div>
    <div className="stack account-fields" key={reset}>
      <label>{t('Username', 'ഉപയോക്തൃനാമം')}
        <input readOnly={!admin} name="username" value={username} onChange={e => setUsername(e.target.value)}
          minLength={2} maxLength={50} required autoComplete="username" autoCapitalize="none"
          spellCheck={false} disabled={busy} />
      </label>
      <div>
        <label htmlFor="currentPassword">{t('Current password', 'നിലവിലെ പാസ്‌വേഡ്')}</label>
        <Password id="currentPassword" name="currentPassword" value={current} onChange={setCurrent}
          autoComplete="current-password" maxLength={128} required disabled={busy} />
      </div>
      <div className="account-new-password">
        <div>
          <label htmlFor="newPassword">{t('New password', 'പുതിയ പാസ്‌വേഡ്')}</label>
          <Password id="newPassword" name="newPassword" value={password} onChange={setPassword}
            minLength={4} maxLength={128} autoComplete="new-password" disabled={busy} required={!!confirm} />
        </div>
        <div>
          <label htmlFor="confirmPassword">{t('Confirm new password', 'പുതിയ പാസ്‌വേഡ് വീണ്ടും നൽകുക')}</label>
          <Password id="confirmPassword" name="confirmPassword" value={confirm} onChange={setConfirm}
            minLength={4} maxLength={128} autoComplete="new-password" disabled={busy} required={!!password} />
        </div>
      </div>
      <p className="small muted account-hint">
        {t('Leave both new password fields blank to keep your current password.', 'നിലവിലെ പാസ്‌വേഡ് നിലനിർത്താൻ പുതിയ പാസ്‌വേഡിനുള്ള രണ്ട് ഇടങ്ങളും ഒഴിച്ചിടുക.')}
      </p>
    </div>
    <div className="row account-security">
      <ShieldCheck size={20} />
      <p className="small">{t('Saving changes signs you out on other devices.', 'മാറ്റങ്ങൾ സംരക്ഷിക്കുമ്പോൾ മറ്റു ഉപകരണങ്ങളിൽ നിന്ന് ലോഗൗട്ട് ചെയ്യും.')}</p>
    </div>
    <div className="actions">
      <button type="submit" className="btn primary" disabled={busy || (username.trim() === data.user.username && !password && !confirm)}>
        <Check />{busy ? t('Saving…', 'സംരക്ഷിക്കുന്നു…') : t('Save profile', 'പ്രൊഫൈൽ സംരക്ഷിക്കുക')}
      </button>
    </div>
  </form>
}

function PaymentSettings() {
  const { data, t, toast, mutate } = useApp()
  const { settings } = data
  const [upiId, setUpiId] = useState(settings.upiId)
  const [note, setNote] = useState(settings.donationNote)
  const [busy, setBusy] = useState(false)
  const changed = upiId.trim() !== settings.upiId || note.trim() !== settings.donationNote

  async function save(event) {
    event.preventDefault()
    if (busy) return
    if (upiId.trim() && !/^[\w.-]+@[A-Za-z0-9.-]+$/.test(upiId.trim())) {
      event.currentTarget.elements.upiId.focus()
      return toast(t('Enter a valid UPI ID.', 'ശരിയായ UPI ഐഡി നൽകുക.'), 'error')
    }
    setBusy(true)
    await mutate('/settings', 'PUT', { upiId: upiId.trim(), donationNote: note.trim() },
      t('Payment settings saved.', 'പണമടയ്ക്കൽ ക്രമീകരണങ്ങൾ സംരക്ഷിച്ചു.'))
    setBusy(false)
  }

  return <form className="card stack account-payments" onSubmit={save}>
    <header className="row account-heading">
      <span><HandCoins /></span>
      <h2>{t('Payment settings', 'പണമടയ്ക്കൽ ക്രമീകരണങ്ങൾ')}</h2>
    </header>
    <p className="muted">{t('Families see these details when donating or paying dues.', 'സംഭാവനയും കുടിശ്ശികയും അടയ്ക്കുമ്പോൾ കുടുംബങ്ങൾക്ക് ഈ വിവരങ്ങൾ കാണാം.')}</p>
    <label>{t('UPI ID', 'UPI ഐഡി')}
      <input name="upiId" value={upiId} onChange={e => setUpiId(e.target.value)} autoCapitalize="none"
        autoComplete="off" spellCheck={false} placeholder="name@bank" maxLength={255} disabled={busy} />
    </label>
    <label>{t('Payment instructions', 'പണമടയ്ക്കാനുള്ള നിർദേശങ്ങൾ')}
      <textarea name="donationNote" rows={5} value={note} onChange={e => setNote(e.target.value)} maxLength={1000}
        placeholder={t('How can families pay or contact the office?', 'പണമടയ്ക്കാനോ ഓഫീസുമായി ബന്ധപ്പെടാനോ ഉള്ള വിവരങ്ങൾ നൽകുക.')} disabled={busy} />
    </label>
    <p className="muted small account-hint">
      {t('Check each payment against your bank records before marking it paid.', 'പണം ലഭിച്ചതായി രേഖപ്പെടുത്തുന്നതിന് മുമ്പ് ബാങ്ക് ഇടപാടുകൾ പരിശോധിക്കുക.')}
    </p>
    <div className="actions">
      <button type="submit" className="btn primary" disabled={busy || !changed}>
        <Check />{busy ? t('Saving…', 'സംരക്ഷിക്കുന്നു…') : t('Save payment settings', 'ക്രമീകരണങ്ങൾ സംരക്ഷിക്കുക')}
      </button>
    </div>
  </form>
}

function MasjidProfile() {
  const { data, t, mutate } = useApp()
  const saved = data.settings.masjid
  const [details, setDetails] = useState(saved)
  const [busy, setBusy] = useState(false)
  const changed = Object.keys(saved).some(key => details[key].trim() !== saved[key])
  function control(key) {
    return { name: key, value: details[key], disabled: busy,
      onChange: event => setDetails({ ...details, [key]: event.target.value }) }
  }
  async function save(event) {
    event.preventDefault()
    if (busy || !changed) return
    setBusy(true)
    await mutate('/settings/masjid', 'PUT', details, t('Masjid details saved.', 'മസ്ജിദ് വിവരങ്ങൾ സംരക്ഷിച്ചു.'))
    setBusy(false)
  }
  return <form className="card stack" onSubmit={save}>
    <header className="row account-heading"><span><House /></span><h2>{t('Masjid details','മസ്ജിദ് വിവരങ്ങൾ')}</h2></header>
    <label>{t('Masjid name','മസ്ജിദിന്റെ പേര്')}<input {...control('masjidName')} required maxLength={160}/></label>
    <label>{t('Registration number','രജിസ്ട്രേഷൻ നമ്പർ')}<input {...control('registrationNumber')} maxLength={100}/></label>
    <label>{t('Office address','ഓഫീസ് വിലാസം')}<textarea {...control('officeAddress')} rows={3} maxLength={1000}/></label>
    <label>{t('Office phone','ഓഫീസ് ഫോൺ നമ്പർ')}<input {...control('officePhone')} type="tel" maxLength={40}/></label>
    <label>{t('Office email','ഓഫീസ് ഇമെയിൽ')}<input {...control('officeEmail')} type="email" maxLength={254}/></label>
    <div className="actions"><button className="btn primary" disabled={busy || !changed}><Check/>{t('Save masjid details','മസ്ജിദ് വിവരങ്ങൾ സംരക്ഷിക്കുക')}</button></div>
  </form>
}

function Household() {
  const { data, t, go } = useApp()
  const home = data.homes[0]
  return <section className="card stack account-home">
    <header className="row account-heading">
      <span><House /></span>
      <div>
        <p className="small muted">{t('My family', 'എന്റെ കുടുംബം')}</p>
        <h2>{home.name}</h2>
      </div>
    </header>
    <div className="account-house-number">
      <p className="muted small">{t('Home number', 'വീട്ടു നമ്പർ')}</p>
      <strong>{home.number}</strong>
    </div>
    <p className="muted">
      {t('Your login is assigned by the office. You can change your password here.', 'ഉപയോക്തൃനാമം ഓഫീസ് നൽകുന്നതാണ്. പാസ്‌വേഡ് ഇവിടെ മാറ്റാം.')}
    </p>
    <div><button className="btn" type="button" onClick={() => go('directory')}>
      {t('View family details', 'കുടുംബ വിവരങ്ങൾ കാണുക')}<ArrowRight />
    </button></div>
  </section>
}

export default function Settings() {
  const { admin, data } = useApp()
  return <div className="account-grid">
    <Profile key={data.user.username} />
    {admin && <MasjidProfile key={JSON.stringify(data.settings.masjid)} />}
    {admin ? <PaymentSettings key={JSON.stringify([data.settings.upiId,data.settings.donationNote])} /> : <Household />}
    <div className="card"><InstallApp/></div>
  </div>
}
