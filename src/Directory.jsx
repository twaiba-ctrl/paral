import {columns,directoryModel,standard,label as standardLabel,visible} from './directoryModel'
import {downloadCSV} from './ui'
import { useEffect, useState } from 'react'
import {
  ArrowLeft, ChevronLeft, ChevronRight, Copy, Eye, EyeOff, House,
  KeyRound, ListFilter, Pencil, Plus, Search, Settings2, Trash2, UserRound, UsersRound
} from 'lucide-react'
import { useApp, Sheet, Confirm, Empty, ExportButtons } from './ui'
import './directory.css'

const names = {
  number: ['Home number', 'വീട്ടുനമ്പർ'],
  name: ['House name', 'വീട്ടുപേര്'],
  address: ['Address', 'വിലാസം'],
  ward: ['Ward', 'വാർഡ്'],
  phone: ['Primary contact', 'പ്രധാന ഫോൺ നമ്പർ'],
  financial: ['Financial status', 'സാമ്പത്തിക സ്ഥിതി'],
  zakat: ['Zakat status', 'സകാത്ത് നില'],
  username: ['Username', 'ഉപയോക്തൃനാമം'],
  count: ['Members', 'അംഗങ്ങൾ'],
  member: ['Full name', 'മുഴുവൻ പേര്'],
  age: ['Age', 'വയസ്സ്'],
  gender: ['Gender', 'ലിംഗം'],
  relation: ['Relation to family head', 'കുടുംബനാഥനുമായുള്ള ബന്ധം'],
  mobile: ['Phone number', 'ഫോൺ നമ്പർ'],
  blood: ['Blood group', 'രക്തഗ്രൂപ്പ്'],
  marital: ['Marital status', 'വൈവാഹിക നില'],
  islamicEducation:['Islamic education','ഇസ്‌ലാമിക വിദ്യാഭ്യാസം'], education: ['School education', 'സ്കൂൾ വിദ്യാഭ്യാസം'],
  occupation: ['Occupation', 'തൊഴിൽ'],
  text: ['Text', 'ടെക്സ്റ്റ്'],
  select: ['Dropdown', 'ഡ്രോപ്ഡൗൺ'],
  checkbox: ['Checkbox', 'ചെക്ക്ബോക്സ്'],
}

const choices = {
  gender: [['Male', 'പുരുഷൻ'], ['Female', 'സ്ത്രീ'], ['Other', 'മറ്റുള്ളവ']],
  marital: [['Single', 'അവിവാഹിതർ'], ['Married', 'വിവാഹിതർ'], ['Divorced', 'വിവാഹമോചിതർ'], ['Widowed', 'വിവാഹപങ്കാളി മരിച്ചവർ']],
  blood: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(value => [value, value]),
}

const homeKeys = ['number', 'name', 'ward', 'phone', 'address', 'financial', 'zakat']
const memberKeys = ['member', 'age', 'gender', 'relation', 'mobile', 'blood', 'marital', 'education', 'islamicEducation', 'occupation']
const label = (key, t) => t(...names[key])
const valueFor = (row, key, t) => {
  const raw = row[{ member: 'name', mobile: 'phone' }[key] || key]
  const option = choices[key]?.find(([value]) => raw === value)
  if (option) return t(...option)
  return raw ?? ''
}
const extraValue = (row, field, t) => {
  const value = row.extra?.[field.id]
  if (field.type === 'checkbox') return value ? t('Yes', 'അതെ') : t('No', 'ഇല്ല')
  return value || ''
}

function makePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  return Array.from(crypto.getRandomValues(new Uint16Array(12)), x => chars[x % chars.length]).join('')
}

function PasswordControl({ password, update, editing }) {
  const { t, toast } = useApp()
  const [visible, setVisible] = useState(false)
  const showLabel = visible ? t('Hide password', 'പാസ്‌വേഡ് മറയ്ക്കുക') : t('Show password', 'പാസ്‌വേഡ് കാണുക')
  async function copy() {
    try {
      await navigator.clipboard.writeText(password)
      toast(t('Password copied', 'പാസ്‌വേഡ് പകർത്തി'))
    } catch {
      setVisible(true)
      toast(t('Select and copy the password manually.', 'പാസ്‌വേഡ് തിരഞ്ഞെടുത്ത് പകർത്തുക.'), 'error')
    }
  }
  return <div className="full dir-password">
    <label htmlFor="dir-password">
      {editing ? t('Reset password (optional)', 'പുതിയ പാസ്‌വേഡ് (നിർബന്ധമല്ല)') : t('Login password *', 'ലോഗിൻ പാസ്‌വേഡ് *')}
    </label>
    <div className="dir-password-control">
      <input id="dir-password" type={visible ? 'text' : 'password'} value={password}
        onChange={e => update(e.target.value)} autoComplete="new-password"
        minLength={4} maxLength={128} required={!editing}
        placeholder={editing ? t('Leave blank to keep current password', 'മാറ്റമില്ലെങ്കിൽ ഒഴിച്ചിടുക') : t('At least 4 characters', 'കുറഞ്ഞത് 4 അക്ഷരങ്ങൾ')} />
      <button type="button" className="icon-btn" aria-label={showLabel} title={showLabel} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff size={17}/> : <Eye size={17}/>}
      </button>
    </div>
    <div className="toolbar">
      <button type="button" className="btn sm" onClick={() => { update(makePassword()); setVisible(true) }}>
        <KeyRound size={15}/>{t('Generate password', 'പാസ്‌വേഡ് സൃഷ്ടിക്കുക')}
      </button>
      {password && <button type="button" className="btn sm" onClick={copy}>
        <Copy size={15}/>{t('Copy', 'പകർത്തുക')}
      </button>}
    </div>
    {!editing && <p className="muted small">{t('The home number is the first username. Save the password before creating the home.', 'ആദ്യ ഉപയോക്തൃനാമം വീട്ടുനമ്പറാണ്. വീട് ചേർക്കുന്നതിന് മുമ്പ് പാസ്‌വേഡ് കുറിച്ചുവയ്ക്കുക.')}</p>}
  </div>
}

function ExtraInput({ field, value, update }) {
  const {admin}=useApp()
  const { t } = useApp()
  if (field.type === 'checkbox') {
    return <label className="dir-checkbox">
      <input type="checkbox" disabled={!admin&&field.adminOnly} checked={!!value} onChange={e => update(e.target.checked)} />
      {field.label}
    </label>
  }
  const control = { disabled:!admin&&field.adminOnly, value: value ?? '', onChange: e => update(e.target.value) }
  return <label>{field.label}
    {field.type === 'select'
      ? <select {...control}><option value="">{t('Select', 'തിരഞ്ഞെടുക്കുക')}</option>
          {field.options.map(option => <option key={option}>{option}</option>)}
        </select>
      : <input {...control} maxLength={1000}/>}
  </label>
}

function FormFooter({ onClose, busy, form }) {
  const { t } = useApp()
  return <div className="actions">
    <button className="btn" type="button" onClick={onClose} disabled={busy}>{t('Cancel', 'റദ്ദാക്കുക')}</button>
    <button className="btn primary" type="submit" form={form} disabled={busy}>
      {busy ? t('Saving…', 'സേവ് ചെയ്യുന്നു…') : t('Save', 'സേവ് ചെയ്യുക')}
    </button>
  </div>
}

import {ageOn,indiaToday} from '../shared/age.js'

function RecordForm({ target, record, homeId, onClose, onSaved }) {
  const { data, admin, t, mutate, toast } = useApp()
  const home = target === 'home'
  const editing = !!record
  const fields = data.fields.filter(field => field.target === target)
  const [draft, setDraft] = useState(() => ({ homeId: homeId || '', ...record, password: '' }))
  const [busy, setBusy] = useState(false)
  const set = (key, value) => setDraft(prev => ({ ...prev, [key]: value }))
  const input = key => ({ 'data-field':key,disabled:!admin&&['financial','zakat'].includes(key), value: draft[key] ?? '', onChange: e => set(key, e.target.value) })
  const title = home
    ? editing ? t('Edit home', 'വീടിന്റെ വിവരം തിരുത്തുക') : t('Add home', 'വീട് ചേർക്കുക')
    : editing ? t('Edit member', 'അംഗത്തിന്റെ വിവരം തിരുത്തുക') : t('Add member', 'അംഗത്തെ ചേർക്കുക')

  async function save(event) {
    event.preventDefault()
    if (busy) return
    if ((visible(data,target,'name')&&!draft.name?.trim()) || (home && draft.number?.trim().length < 2))
      return toast(t('Enter valid details in the required fields.', 'നിർബന്ധമായ വിവരങ്ങൾ ശരിയായി നൽകുക.'), 'error')
    const phone = draft.phone?.trim()
    if (phone && (!/^\+?[0-9 ().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))))
      return toast(t('Enter a phone number with 7 to 15 digits.', 'ഫോൺ നമ്പറിൽ 7 മുതൽ 15 വരെ അക്കങ്ങൾ നൽകുക.'), 'error')
    const extra = Object.fromEntries(fields.map(field => [field.id,
      field.type === 'checkbox' ? Boolean(draft.extra?.[field.id]) : draft.extra?.[field.id] || ''
    ]))
    const payload = { ...draft, extra }
    if (home) {
      delete payload.homeId
      delete payload.username
      if (!admin || !draft.password) delete payload.password
    } else {
      delete payload.password
      payload.homeId = Number(draft.homeId)
      payload.age = draft.age === '' || draft.age == null ? '' : Number(draft.age)
    }
    const endpoint = (home ? '/homes' : '/members') + (editing ? '/' + record.id : '')
    const success = home
      ? editing ? t('Home updated', 'വീടിന്റെ വിവരം പുതുക്കി') : t('Home added', 'വീട് ചേർത്തു')
      : editing ? t('Member updated', 'അംഗത്തിന്റെ വിവരം പുതുക്കി') : t('Member added', 'അംഗത്തെ ചേർത്തു')
    setBusy(true)
    const result = await mutate(endpoint, editing ? 'PUT' : 'POST', payload, success)
    setBusy(false)
    if (result) onSaved(result.id || record?.id)
  }

  const phoneField = <label>{label(home ? 'phone' : 'mobile', t)}
    <input type="tel" maxLength={40} autoComplete="off" {...input('phone')}/>
  </label>
  function select(key) {
    return <label>{label(key, t)}
      <select {...input(key)}>
        <option value="">{t('Select', 'തിരഞ്ഞെടുക്കുക')}</option>
        {choices[key].map(pair => <option value={pair[0]} key={pair[0]}>{t(...pair)}</option>)}
        {draft[key] && !choices[key].some(([value]) => draft[key] === value) &&
          <option value={draft[key]}>{draft[key]}</option>}
      </select>
    </label>
  }

  return <Sheet title={title} wide onClose={() => !busy && onClose()} footer={<FormFooter form="dir-form" busy={busy} onClose={onClose}/>}>
    <style>{standard[target].filter(k=>!visible(data,target,k)).map(k=>'#dir-form label:has([data-field="'+k+'"]){display:none}').join('')}</style>
    <form className="form-grid dir-form" id="dir-form" onSubmit={save} autoComplete="off">
      {home ? <>
        <label>{label('number', t)} *
          <input required minLength={2} maxLength={50} placeholder="H-101" readOnly={!admin} {...input('number')}/>
        </label>
        <label>{label('name', t)} *<input required={visible(data,target,'name')} maxLength={160} {...input('name')}/></label>
        <label>{label('ward', t)}<input maxLength={250} {...input('ward')}/></label>
        {phoneField}
        <label className="full">{label('address', t)}<textarea rows={2} maxLength={1000} {...input('address')}/></label>
        <label>{label('financial', t)}<input maxLength={250} {...input('financial')}/></label>
        <label>{label('zakat', t)}<input maxLength={250} {...input('zakat')}/></label>
      </> : <>
        {admin && !homeId && <label className="full">{t('Household', 'കുടുംബം')} *
          <select required {...input('homeId')}>
            <option value="">{t('Select home', 'വീട് തിരഞ്ഞെടുക്കുക')}</option>
            {data.homes.map(h => <option key={h.id} value={h.id}>{h.number} · {h.name}</option>)}
          </select>
        </label>}
        {editing && admin && Number(draft.homeId) !== record.homeId && <p className="full small">
          {t('Saving will move this member to the selected household.', 'സേവ് ചെയ്യുമ്പോൾ അംഗത്തെ തിരഞ്ഞെടുത്ത വീട്ടിലേക്ക് മാറ്റും.')}
        </p>}
        <label className="full">{label('member', t)} *<input required={visible(data,target,'name')} maxLength={160} {...input('name')}/></label>
        {visible(data,target,'age') && <label>{t('Date of birth','ജനനത്തീയതി')}<input type="date" max={indiaToday()} {...input('dob')}/></label>}
        <label>{label('age', t)}<input type="number" min={0} max={130} step={1} {...input('age')} readOnly={!!draft.dob} value={draft.dob ? ageOn(draft.dob) : draft.age ?? ''}/></label>
        {select('gender')}
        <label>{label('relation', t)}<input maxLength={250} {...input('relation')}/></label>
        {phoneField}
        {select('blood')}
        {select('marital')}
        <label>{label('education', t)}<input maxLength={250} {...input('education')}/></label>
        <label>{label('islamicEducation',t)}<input maxLength={250} {...input('islamicEducation')}/></label><label>{label('occupation', t)}<input maxLength={250} {...input('occupation')}/></label>
      </>}
      {fields.length > 0 && <>
        <h3 className="full dir-section">{t('Extra fields', 'അധിക വിവരങ്ങൾ')}</h3>
        {fields.map(field => <ExtraInput key={field.id} field={field} value={draft.extra?.[field.id]}
          update={value => set('extra', { ...draft.extra, [field.id]: value })} />)}
      </>}
      {home && admin && <>
        <h3 className="full dir-section">{t('Portal access', 'പോർട്ടൽ പ്രവേശനം')}</h3>
        {editing && <div className="full">
          <p>{label('username', t)} · <strong>{record.username}</strong></p>
          <p className="muted small">{record.username?.toLowerCase() === record.number.toLowerCase()
            ? t('Changing the home number will also change the username.', 'വീട്ടുനമ്പർ മാറ്റുമ്പോൾ ഉപയോക്തൃനാമവും മാറും.')
            : t('This family uses a separate username. Changing the home number will keep that username.', 'ഈ കുടുംബം വേറെ ഉപയോക്തൃനാമം ഉപയോഗിക്കുന്നു. വീട്ടുനമ്പർ മാറ്റിയാലും അത് മാറില്ല.')}</p>
        </div>}
        <PasswordControl editing={editing} password={draft.password} update={value => set('password', value)}/>
      </>}
    </form>
  </Sheet>
}

function FieldForm({ record, onClose }) {
  const { t, mutate, toast } = useApp()
  const [target, setTarget] = useState(record?.target || 'home')
  const [type, setType] = useState(record?.type || 'text')
  const [name, setName] = useState(record?.label || '')
  const [lines, setLines] = useState(record?.options.join('\n') || '')
  const [busy, setBusy] = useState(false)
  async function save(event) {
    event.preventDefault()
    if (busy) return
    const options = type === 'select' ? lines.split('\n').map(s => s.trim()).filter(Boolean) : []
    if (!name.trim()) return toast(t('Enter a field name.', 'ഫീൽഡിന് പേര് നൽകുക.'), 'error')
    if (type === 'select' && (!options.length || options.length > 100 || options.some(s => s.length > 100) || new Set(options).size !== options.length))
      return toast(t('Enter 1–100 unique choices of up to 100 characters each.', '1 മുതൽ 100 വരെ വ്യത്യസ്ത ഓപ്ഷനുകൾ നൽകുക. ഓരോന്നിലും പരമാവധി 100 അക്ഷരങ്ങൾ.'), 'error')
    setBusy(true)
    const result = await mutate(record ? '/fields/' + record.id : '/fields', record ? 'PUT' : 'POST',
      { target, type, label: name.trim(), options }, t('Field saved', 'ഫീൽഡ് സേവ് ചെയ്തു'))
    setBusy(false)
    if (result) onClose()
  }
  return <Sheet title={record ? t('Edit field', 'ഫീൽഡ് തിരുത്തുക') : t('Add field', 'ഫീൽഡ് ചേർക്കുക')}
    onClose={() => !busy && onClose()} footer={<FormFooter form="dir-field" busy={busy} onClose={onClose}/>}>
    <form className="stack dir-form" id="dir-field" onSubmit={save}>
      <label>{t('Field name', 'ഫീൽഡിന്റെ പേര്')} *
        <input value={name} onChange={e => setName(e.target.value)} maxLength={150} required
          placeholder={t('e.g. Pension status', 'ഉദാ. പെൻഷൻ നില')}/>
      </label>
      <label>{t('Add to', 'ചേർക്കേണ്ടത്')}
        <select value={target} onChange={e => setTarget(e.target.value)} disabled={!!record}>
          <option value="home">{t('All homes', 'എല്ലാ വീടുകളും')}</option>
          <option value="member">{t('All members', 'എല്ലാ അംഗങ്ങളും')}</option>
        </select>
      </label>
      <label>{t('Field type', 'ഫീൽഡിന്റെ തരം')}
        <select value={type} onChange={e => setType(e.target.value)} disabled={!!record}>
          {['text', 'select', 'checkbox'].map(key => <option key={key} value={key}>{label(key, t)}</option>)}
        </select>
      </label>
      {type === 'select' && <label>{t('Choices (one per line)', 'ഓപ്ഷനുകൾ (ഓരോ വരിയിലും ഒന്ന്)')} *
        <textarea rows={6} required value={lines} onChange={e => setLines(e.target.value)}/>
      </label>}
      <p className="muted small">{t('Families can view and update this field in their profile.', 'കുടുംബങ്ങൾക്ക് അവരുടെ പ്രൊഫൈലിൽ ഈ വിവരം കാണാനും മാറ്റാനും കഴിയും.')}</p>
    </form>
  </Sheet>
}

function EditButtons({ edit, remove, name }) {
  const { t } = useApp()
  return <div className="dir-ops">
    <button type="button" className="icon-btn" onClick={edit} title={t('Edit', 'തിരുത്തുക')}
      aria-label={t('Edit ', 'തിരുത്തുക ') + name}><Pencil size={16}/></button>
    <button type="button" className="icon-btn dir-trash" onClick={remove} title={t('Delete', 'നീക്കം ചെയ്യുക')}
      aria-label={t('Delete ', 'നീക്കം ചെയ്യുക ') + name}><Trash2 size={16}/></button>
  </div>
}

function FieldList({ edit, remove }) {
  const { t, data, mutate } = useApp()
  const all=[...data.fields,...data.hiddenFields]
  const add = <button className="btn primary" onClick={() => edit('field')}><Plus size={17}/>{t('Add field', 'ഫീൽഡ് ചേർക്കുക')}</button>
  if (!all.length) return <Empty icon={Settings2} title={t('Customise your directory', 'ഡയറക്ടറി ക്രമീകരിക്കുക')}
    description={t('Add text, checkboxes or dropdowns to all homes or members.', 'വീടുകൾക്കോ അംഗങ്ങൾക്കോ അധികമായി ടെക്സ്റ്റ്, ചെക്ക്ബോക്സ്, ഡ്രോപ്ഡൗൺ എന്നിവ ചേർക്കാം.')} action={add}/>
  return <>
    <div className="toolbar">
      <p className="muted">{t('Families can edit these fields in their profile.', 'കുടുംബങ്ങൾക്ക് അവരുടെ പ്രൊഫൈലിൽ ഈ വിവരങ്ങൾ മാറ്റാം.')}</p>
      {add}
    </div>
    <div>
      {all.map(field => <div className="dir-item" key={field.id}>
        <div className="dir-item-text">
          <strong>{field.label}</strong>
          <span className="muted small">{field.target === 'home' ? t('All homes', 'എല്ലാ വീടുകളും') : t('All members', 'എല്ലാ അംഗങ്ങളും')} · {label(field.type, t)}</span>
          {field.type === 'select' && <span className="small">{field.options.join(' · ')}</span>}
        </div>
        <button className="btn sm" onClick={()=>mutate('/fields/'+field.id+'/visibility','PUT',{hidden:!field.hidden},t('Visibility updated','ദൃശ്യത പുതുക്കി'))}>{field.hidden?t('Show field','കാണിക്കുക'):t('Hide field','മറയ്ക്കുക')}</button>
        <EditButtons edit={() => edit('field', field)} remove={() => remove('field', field)} name={field.label}/>
      </div>)}
    </div>
  </>
}

function Details({ row, keys, target }) {
  const { t, data } = useApp()
  const details = [
    ...keys.filter(key=>visible(data,target,({member:"name",mobile:"phone"})[key]||key)).map(key => [label(key, t), valueFor(row, key, t)]),
    ...data.fields.filter(field => field.target === target).map(field => [field.label, extraValue(row, field, t)])
  ]
  return <dl className="dir-details">
    {details.map(([title, value], index) => <div key={index}>
      <dt className="small muted">{title}</dt>
      <dd>{value === '' ? '—' : value}</dd>
    </div>)}
  </dl>
}

function Family({ home, back, edit, remove, view }) {
  const { t, data, admin } = useApp()
  const members = data.members.filter(m => m.homeId === home.id)
  const fields = data.fields.filter(f => f.target === 'member')
  const add = <button className="btn primary" onClick={() => edit('member', null, home.id)}>
    <Plus size={17}/>{t('Add member', 'അംഗത്തെ ചേർക്കുക')}
  </button>
  return <div className="stack">
    {admin && <div><button className="btn white" onClick={back}><ArrowLeft size={16}/>{t('Back to directory', 'ഡയറക്ടറിയിലേക്ക് മടങ്ങുക')}</button></div>}
    <div className="card stack">
      <div className="toolbar">
        <div className="row dir-heading">
          <span className="dir-avatar"><House size={23}/></span>
          <div><span className="muted small">{home.number}</span><h2>{home.name}</h2></div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => edit('home', home)}><Pencil size={16}/>{t('Edit home', 'വിവരങ്ങൾ തിരുത്തുക')}</button>
          {admin && <button className="icon-btn dir-trash" onClick={() => remove('home', home)} aria-label={t('Delete home', 'വീട് നീക്കം ചെയ്യുക')}><Trash2 size={16}/></button>}
        </div>
      </div>
      <Details target="home" row={home} keys={['ward','phone','address','financial','zakat','username']}/>
    </div>
    <div className="card stack">
      <div className="toolbar">
        <h2 className="row">{t('Family members', 'കുടുംബാംഗങ്ങൾ')}<span className="badge green">{members.length}</span></h2>
        {members.length > 0 && <div className="actions">
          {admin && <ExportButtons title={home.number + ' · ' + home.name}
            headers={columns(data,'member',t).map(c=>c.title)}
            rows={members.map(m=>columns(data,'member',t).map(c=>c.read(m)))}/>}
          {add}
        </div>}
      </div>
      {members.length > 0 ? <div className="directory-cards">
        {members.map(m => <div className="house-box" key={m.id}>
          <button className="dir-member" onClick={() => view(m.id)}>
            <span className="dir-avatar"><UserRound size={18}/></span>
            <span className="dir-item-text">
              <strong>{m.name||t('Member','അംഗം')+' #'+m.id}</strong>
              <span className="small muted">{[m.relation, m.age !== '' && m.age != null ? t('Age ', 'വയസ്സ് ') + m.age : '', valueFor(m, 'gender', t), m.phone].filter(Boolean).join(' · ')}</span>
            </span>
          </button>
          <Details target="member" row={m} keys={memberKeys.slice(1)}/><EditButtons edit={() => edit('member', m)} remove={() => remove('member', m)} name={m.name||'#'+m.id}/>
        </div>)}
      </div> : <Empty icon={UsersRound} title={t('No family members yet', 'കുടുംബാംഗങ്ങളെ ചേർത്തിട്ടില്ല')}
          description={t('Register the people who live in this home.', 'ഈ വീട്ടിൽ താമസിക്കുന്നവരെ ചേർക്കുക.')} action={add}/>}
    </div>
  </div>
}

const pageSize = 15
const emptyFilters = { search: '', key: 'ward', match: '', page: 0 }

function Registry({ tab, filters, setFilters, edit, remove, view, open }) {
  const { t, data } = useApp()
  const model=directoryModel(data,t)
  const {selected,values,results}=model.filter(filters)
  const [report,setReport]=useState(0)
  const current=model.reports(results)[report]
  const change=patch=>setFilters({...filters,...patch})
  return <div className="stack">
    <div className="toolbar"><input type="search" aria-label={t('Search homes and members','വീടുകളും അംഗങ്ങളും തിരയുക')} placeholder={t('Search homes and members','വീടുകളും അംഗങ്ങളും തിരയുക')} value={filters.search} onChange={e=>change({search:e.target.value})}/><button className="btn primary" onClick={()=>edit('home')}>{t('Add home','വീട് ചേർക്കുക')}</button></div>
    <div className="form-grid"><select aria-label={t('Filter field','ഫിൽറ്റർ')} value={selected.id} onChange={e=>change({key:e.target.value,match:''})}>{model.filterOptions.map(c=><option key={c.id+c.target} value={c.id}>{c.target==='home'?t('Home','വീട്'):t('Member','അംഗം')} · {c.title}</option>)}</select>
    <select aria-label={t('Filter value','മൂല്യം')} value={filters.match} onChange={e=>change({match:e.target.value,key:selected.id})}><option value="">{t('All','എല്ലാം')}</option>{Array.from(values,([k,v])=><option value={k} key={k}>{v}</option>)}</select></div>
    <div className="directory-cards">{results.map(({home,people,matchingMembers})=><button className="house-box" onClick={()=>open(home.id)} key={home.id}><House/><strong>{home.number}</strong><h3>{visible(data,'home','name')&&home.name}</h3><small>{people.length} {t('members','അംഗങ്ങൾ')} · {t('Aged 5+','പ്രായം 5+')} · {home.eligibleMembers} {visible(data,'home','ward')&&home.ward}</small>{filters.search&&<p>{matchingMembers.map(m=>m.name).join(', ')}</p>}</button>)}</div>
    {!results.length&&<p>{t('No matching homes','വീടുകൾ കണ്ടെത്തിയില്ല')}</p>}
    <div className="toolbar"><select style={{width:'auto'}} aria-label={t('Report','റിപ്പോർട്ട്')} value={report} onChange={e=>setReport(Number(e.target.value))}><option value="0">{t('Households','വീടുകൾ')}</option><option value="1">{t('Family members','കുടുംബാംഗങ്ങൾ')}</option></select><button className="btn" onClick={()=>downloadCSV(current.name+' template',current.template,[])}>{t('Download CSV template','CSV മാതൃക ഡൗൺലോഡ്')}</button><ExportButtons {...current}/></div></div>
}
function Builtins(){
 const {data,t,mutate}=useApp()
 return <details className="card"><summary>{t('Standard fields','നിലവിലുള്ള ഫീൽഡുകൾ')}</summary>{Object.entries(standard).map(([target,keys])=><section key={target}><h3>{target==='home'?t('Home','വീട്'):t('Members','അംഗങ്ങൾ')}</h3>{keys.filter(k=>k!=='number').map(key=><div key={key} className="toolbar"><span>{standardLabel(key,t,target)}</span><button className="btn sm" onClick={()=>mutate('/fields/builtin','PUT',{target,key,removed:visible(data,target,key)},t('Fields updated','ഫീൽഡുകൾ പുതുക്കി'))}>{visible(data,target,key)?t('Remove','നീക്കുക'):t('Restore','തിരികെ ചേർക്കുക')}</button></div>)}</section>)}</details>
}
function DeleteRecord({ target, record, onClose, done }) {
  const { t, mutate } = useApp()
  const title = target === 'home' ? t('Delete home?', 'വീട് നീക്കം ചെയ്യണോ?')
    : target === 'field' ? t('Delete field?', 'ഫീൽഡ് നീക്കം ചെയ്യണോ?') : t('Delete member?', 'അംഗത്തെ നീക്കം ചെയ്യണോ?')
  const message = target === 'home'
    ? record.number + ' · ' + record.name + ' — ' + t(
      'This permanently deletes the family login, members, food tokens, dues and payment history. This cannot be undone.',
      'കുടുംബത്തിന്റെ ലോഗിൻ, അംഗങ്ങൾ, ഭക്ഷണ ടോക്കണുകൾ, കുടിശ്ശിക, പണമടച്ച വിവരങ്ങൾ എന്നിവയെല്ലാം ശാശ്വതമായി നീക്കം ചെയ്യും. തിരികെ ലഭിക്കില്ല.')
    : target === 'field' ? record.label + ' — ' + t('All saved values for this field will also be deleted permanently.', 'ഈ ഫീൽഡിലെ എല്ലാ വിവരങ്ങളും ശാശ്വതമായി നീക്കം ചെയ്യും.')
    : record.name + ' — ' + t('This member will be permanently removed from the family.', 'ഈ അംഗത്തെ കുടുംബത്തിൽ നിന്ന് ശാശ്വതമായി നീക്കം ചെയ്യും.')
  async function confirm() {
    const result = await mutate('/' + target + 's/' + record.id, 'DELETE', {}, t('Deleted', 'നീക്കം ചെയ്തു'))
    if (result) done()
  }
  return <Confirm title={title} message={message} onClose={onClose} onConfirm={confirm} label={t('Delete', 'നീക്കം ചെയ്യുക')}/>
}

export default function Directory() {
  const { t, data, admin, action, clearAction } = useApp()
  const [tab, setTab] = useState('home')
  const [filters, setFilters] = useState(emptyFilters)
  const [homeId, setHomeId] = useState(null)
  const [dialog, setDialog] = useState(null)
  const home = admin ? data.homes.find(h => h.id === homeId) : data.homes[0]
  const person = dialog?.mode === 'view' ? data.members.find(m => m.id === dialog.id) : null
  const close = () => setDialog(null)
  const edit = (target, record, id) => setDialog({ mode: 'edit', target, record, homeId: id })
  const remove = (target, record) => setDialog({ mode: 'remove', target, record })
  const view = id => setDialog({ mode: 'view', id })
  const changeTab = key => { setTab(key); setFilters(emptyFilters) }
  const open = id => {
    setHomeId(id)
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    if (!action) return
    setFilters(emptyFilters)
    setHomeId(null)
    setDialog(null)
    setTab('home')
    if (action.type === 'addHome' && admin) setDialog({ mode: 'edit', target: 'home' })
    if (action.type === 'addMember') {
      if (!data.homes.length && admin) setDialog({ mode: 'edit', target: 'home' })
      else setDialog({ mode: 'edit', target: 'member', homeId: admin ? action.id : data.homes[0]?.id })
    }
    if (action.type === 'home') setHomeId(action.id)
    if (action.type === 'fields') setTab('field')
    if (action.type === 'members') setTab('home')
    clearAction()
  }, [action, clearAction, admin, data.homes])

  function saved(id) {
    if (dialog.target === 'home' && !dialog.record) {
      changeTab('home')
      open(id)
    }
    close()
  }

  return <div className="dir-root">
    {home ? <Family home={home} back={() => open(null)} edit={edit} remove={remove} view={view}/>
      : admin && <div className="card stack">
        <div className="tabs dir-tabs">
          {[
            ['home', t('Homes', 'വീടുകൾ'), data.homes.length],
            
            ['field', t('Extra fields', 'ഫീൽഡുകൾ'), data.fields.length+data.hiddenFields.length],
          ].map(([key, title, size]) => <button key={key} aria-pressed={tab === key}
            className={tab === key ? 'active' : ''} onClick={() => changeTab(key)}>{title} <span>{size}</span></button>)}
        </div>
        {tab === 'field' ? <><Builtins/><FieldList edit={edit} remove={remove}/></>
          : <Registry {...{ tab, filters, setFilters, edit, remove, view, open }}/> }
      </div>}
    {person && <Sheet title={t('Member details', 'അംഗത്തിന്റെ വിവരങ്ങൾ')} onClose={close}
      footer={<div className="toolbar">
        <button className="btn danger" onClick={() => remove('member', person)}><Trash2 size={16}/>{t('Delete', 'നീക്കം ചെയ്യുക')}</button>
        <button className="btn primary" onClick={() => edit('member', person)}><Pencil size={16}/>{t('Edit', 'തിരുത്തുക')}</button>
      </div>}>
      <div className="stack dir-profile">
        <div className="row dir-heading"><span className="dir-avatar"><UserRound size={22}/></span><h2>{person.name}</h2></div>
        <Details target="member" row={person} keys={memberKeys.slice(1)}/>
      </div>
    </Sheet>}
    {dialog?.mode === 'edit' && (dialog.target === 'field' ? <FieldForm record={dialog.record} onClose={close}/>
      : <RecordForm target={dialog.target} record={dialog.record} homeId={dialog.homeId} onClose={close} onSaved={saved}/>)}
    {dialog?.mode === 'remove' && <DeleteRecord target={dialog.target} record={dialog.record} onClose={close} done={() => {
      if (dialog.target === 'home') setHomeId(null)
      close()
    }}/>}
  </div>
}
