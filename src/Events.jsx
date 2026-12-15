import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, CalendarDays, Check, CheckCircle2, Clock, Download, ImagePlus,
  MapPin, Megaphone, Minus, Pencil, Plus, Printer, Search, Ticket, Trash2,
  Undo2, Utensils, X
} from 'lucide-react'
import { useApp, Sheet, Confirm, Empty, ExportButtons, Logo, formatDate, formatTime } from './ui'
import { BulkDownload, passId } from './PassQR'
import { ScanButton } from './Scanner'
import './events.css'

export { passId }

// Wall-clock dates supplied by the committee are always in Indian Standard Time.
const india = localDateTime => Date.parse(localDateTime + ':00+05:30')
const starts = event => india(event.date + 'T' + event.time)
const nextMidnight = date => india(date + 'T00:00') + 86_400_000
export function isEnded(event) {
  return event.kind === 'event' && (event.endAt ? india(event.endAt) : nextMidnight(event.date)) <= Date.now()
}
export function isOpen(event) {
  const now = Date.now()
  return event.kind === 'event' && event.food && !isEnded(event) && starts(event) > now && india(event.deadline) > now
}

const stamp = (date, lang) => formatDate(date, lang) + ' · ' + formatTime(date, lang)

const sortProgrammes = (a, b) => {
  const now = Date.now()
  const first = starts(a), second = starts(b)
  if ((first > now) !== (second > now)) return first > now ? -1 : 1
  return first > now ? first - second : second - first
}

function posterData(file, t) {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) {
      reject(new Error(t('Use a JPG, PNG or WebP image up to 4 MB.', '4 MB വരെയുള്ള JPG, PNG അല്ലെങ്കിൽ WebP ചിത്രം തിരഞ്ഞെടുക്കുക.')))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error(t('Unable to read this file.', 'ഫയൽ വായിക്കാൻ സാധിച്ചില്ല.')))
    reader.onload = () => resolve(reader.result)
    reader.readAsDataURL(file)
  })
}

function SearchBox({ placeholder, value, onChange }) {
  return <label className="ev-search">
    <Search size={17} aria-hidden />
    <input type="search" aria-label={placeholder} placeholder={placeholder} value={value}
      onChange={e => onChange(e.target.value)} />
  </label>
}

const fresh = {
  title: '', date: '', time: '', endAt: '', venue: '', description: '', poster: '',
  food: false, limit: 1, per: 'home', deadline: '', notes: ''
}

function EventEditor({ event, kind, release, onClose, onSaved }) {
  const { t, toast, mutate, data } = useApp()
  const [form, setForm] = useState(() => ({
    ...fresh, kind, ...event,
    food: Boolean(release || event?.food), limit: event?.limit || 1,
    per: event?.per || 'home'
  }))
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const notice = form.kind === 'notice'
  const issued = event && data.tokens.some(token => token.eventId === event.id)
  function set(key, value) {
    setForm(prev => {
      const updated = { ...prev, [key]: value }
      if (key === 'date' && prev.endAt && india(prev.endAt) === nextMidnight(prev.date)) updated.endAt = ''
      return updated
    })
  }
  const bind = key => ({ value: form[key] ?? '', onChange: e => set(key, e.target.value) })
  const heading = event
    ? (notice ? t('Edit notice', 'അറിയിപ്പ് തിരുത്തുക') : t('Edit event', 'പരിപാടി തിരുത്തുക'))
    : (notice ? t('New notice', 'പുതിയ അറിയിപ്പ്') : t('New event', 'പുതിയ പരിപാടി'))

  async function readPoster(e) {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    setLoading(true)
    try {
      set('poster', await posterData(file, t))
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function save(e) {
    e.preventDefault()
    if (busy || loading) return
    if (!form.title.trim()) return toast(t('Enter a title.', 'തലക്കെട്ട് നൽകുക.'), 'error')
    if (!notice && form.endAt && india(form.endAt) <= starts(form)) {
      return toast(t('End time must be after the start.', 'പരിപാടി അവസാനിക്കുന്ന സമയം ആരംഭ സമയത്തിന് ശേഷമായിരിക്കണം.'), 'error')
    }
    if (form.food && form.deadline > form.date + 'T' + form.time) {
      return toast(t('The deadline must be at or before the event starts.', 'അപേക്ഷാ സമയം പരിപാടി തുടങ്ങുന്നതിന് ശേഷമാകരുത്.'), 'error')
    }
    setBusy(true)
    const result = await mutate(event ? '/events/' + event.id : '/events', event ? 'PUT' : 'POST',
      { ...form, title: form.title.trim(), limit: Number(form.limit) || 1 },
      event ? t('Changes saved.', 'മാറ്റങ്ങൾ സംരക്ഷിച്ചു.') : t('Published to all homes.', 'എല്ലാ വീടുകൾക്കും പ്രസിദ്ധീകരിച്ചു.'))
    setBusy(false)
    if (result) onSaved(event?.id ?? result.id)
  }

  return <Sheet title={heading} onClose={onClose} footer={
    <div className="actions">
      <button type="button" className="btn" onClick={onClose}>{t('Cancel', 'റദ്ദാക്കുക')}</button>
      <button type="submit" form="event-form" className="btn primary" disabled={busy || loading}>
        <Check size={16} />{event ? t('Save changes', 'സംരക്ഷിക്കുക') : t('Publish to all homes', 'എല്ലാ വീടുകൾക്കും പ്രസിദ്ധീകരിക്കുക')}
      </button>
    </div>
  }>
    <form id="event-form" onSubmit={save} className="form-grid ev-form">
      <label className="full">{t('Title', 'തലക്കെട്ട്')} *
        <input {...bind('title')} maxLength={160} required />
      </label>
      {!notice && <>
        <label>{t('Date', 'തീയതി')} *
          <input type="date" {...bind('date')} required min="1000-01-01" max="9999-12-31" />
        </label>
        <label>{t('Time (IST)', 'സമയം (IST)')} *
          <input type="time" {...bind('time')} required />
        </label>
        <label className="full">{t('Event ends (IST)', 'പരിപാടി അവസാനിക്കുന്ന സമയം (IST)')}
          <input type="datetime-local" {...bind('endAt')}
            min={form.date && form.time ? form.date + 'T' + form.time : '1000-01-01T00:00'} max="9999-12-31T23:59" />
          <span className="small muted ev-hint">
            {t('Passes expire at the end of the programme. Leave blank for midnight after the event date.',
              'പരിപാടി അവസാനിക്കുമ്പോൾ പാസുകളുടെ കാലാവധി തീരും. സമയം നൽകിയില്ലെങ്കിൽ അന്ന് അർധരാത്രി അവസാനിക്കും.')}
          </span>
        </label>
        <label className="full">{t('Venue', 'സ്ഥലം')}
          <input {...bind('venue')} maxLength={250} />
        </label>
      </>}
      <label className="full">{notice ? t('Message', 'സന്ദേശം') : t('Description', 'വിവരണം')}
        <textarea rows={4} {...bind('description')} maxLength={10000} />
      </label>
      <div className="full ev-upload">
        {form.poster && <div className="ev-preview">
          <img src={form.poster} alt={t('Poster preview', 'പോസ്റ്റർ പ്രിവ്യൂ')} />
          <button type="button" className="icon-btn" disabled={loading} onClick={() => set('poster', '')}
            aria-label={t('Remove poster', 'പോസ്റ്റർ നീക്കുക')}><X size={17} /></button>
        </div>}
        <label className="ev-upload-label">
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={readPoster} disabled={loading || busy} />
          <ImagePlus size={19} />
          <span>{form.poster ? t('Replace poster', 'പോസ്റ്റർ മാറ്റുക') : t('Upload poster', 'പോസ്റ്റർ ചേർക്കുക')}</span>
          <span className="muted small">JPG, PNG, WebP · 4 MB</span>
        </label>
      </div>
      {!notice && <section className="ev-food-config full">
        <label className="ev-toggle">
          <Utensils size={18} />
          {t('Release food tokens', 'ഭക്ഷണ ടോക്കണുകൾ അനുവദിക്കുക')}
          <input type="checkbox" role="switch" checked={form.food} onChange={e => set('food', e.target.checked)} />
        </label>
        {issued && <p className="small muted">{t('Issued passes stay valid until the event ends.', 'നൽകിയ പാസുകൾ പരിപാടി അവസാനിക്കുന്നതുവരെ സാധുവായിരിക്കും.')}</p>}
        {form.food && <div className="form-grid">
          <label>{t('Token limit', 'ടോക്കൺ പരിധി')} *
            <input {...bind('limit')} type="number" inputMode="numeric" min="1" max="1000" required />
          </label>
          <label>{t('Limit applies', 'പരിധി ബാധകം')}
            <select {...bind('per')}>
              <option value="home">{t('Per home', 'ഓരോ വീടിനും')}</option>
              <option value="member">{t('Per member', 'ഓരോ അംഗത്തിനും')}</option>
            </select>
          </label>
          <label className="full">{t('Application deadline (IST)', 'അപേക്ഷിക്കാനുള്ള അവസാന സമയം (IST)')} *
            <input type="datetime-local" {...bind('deadline')} required min="1000-01-01T00:00"
              max={form.date && form.time ? form.date + 'T' + form.time : '9999-12-31T23:59'} />
          </label>
          {form.deadline && india(form.deadline) <= Date.now() &&
            <p className="full small muted">{t('This deadline has passed. Applications will be closed.', 'ഈ സമയപരിധി കഴിഞ്ഞു. അപേക്ഷകൾ സ്വീകരിക്കില്ല.')}</p>}
          <label className="full">{t('Food type or notes', 'ഭക്ഷണ ഇനം അല്ലെങ്കിൽ കുറിപ്പ്')}
            <textarea {...bind('notes')} rows={2} maxLength={1000} />
          </label>
        </div>}
      </section>}
    </form>
  </Sheet>
}

function EventMeta({ event }) {
  const { t, lang } = useApp()
  if (event.kind === 'notice') return <div className="ev-meta">
    <span><Megaphone size={16} />{t('Posted', 'പ്രസിദ്ധീകരിച്ചത്')} {stamp(event.createdAt, lang)}</span>
  </div>
  return <div className="ev-meta">
    <span><CalendarDays size={16} />{formatDate(event.date, lang)} · {formatTime(event.time, lang)}</span>
    {event.endAt && <span><Clock size={16} />{t('Ends', 'അവസാനം')} {event.endAt.startsWith(event.date)
      ? formatTime(event.endAt, lang) : stamp(event.endAt, lang)}</span>}
    {event.venue && <span><MapPin size={16} />{event.venue}</span>}
  </div>
}

function FoodInfo({ event }) {
  const { t, lang } = useApp()
  return <div className="ev-info">
    <span><Ticket size={17} />{event.limit} {event.per === 'home' ? t('per home', 'ഓരോ വീടിനും') : t('per member', 'ഓരോ അംഗത്തിനും')}</span>
    {event.deadline && <span><Clock size={17} />{t('Deadline', 'അവസാന സമയം')} {stamp(event.deadline, lang)}</span>}
    {event.notes && <span><Utensils size={17} />{event.notes}</span>}
  </div>
}

function EventCard({ event, onOpen, onEdit, onDelete, expanded = false, hasTokens }) {
  const { t, admin, go } = useApp()
  const notice = event.kind === 'notice'
  const open = isOpen(event)
  const past = isEnded(event)
  const tokenLink = !notice && !past && (open || hasTokens || (admin && event.food))
  return <article className={expanded ? 'ev-detail' : 'card ev-card'}>
    {event.poster && !expanded && <button className="ev-thumbnail" onClick={onOpen}>
      <img loading="lazy" src={event.poster} alt={event.title} />
    </button>}
    <div className="toolbar">
      <span className={notice ? 'badge gold' : past ? 'badge' : 'badge green'}>
        {notice ? t('Notice', 'അറിയിപ്പ്') : past ? t('Past event', 'കഴിഞ്ഞ പരിപാടി')
          : starts(event) <= Date.now() ? t('In progress', 'നടന്നുകൊണ്ടിരിക്കുന്നു') : t('Upcoming', 'വരാനിരിക്കുന്നത്')}
      </span>
      {admin && <div className="row">
        <button className="icon-btn" aria-label={t('Edit', 'തിരുത്തുക') + ' ' + event.title} onClick={onEdit}><Pencil size={16} /></button>
        <button className="icon-btn ev-danger" aria-label={t('Delete', 'നീക്കുക') + ' ' + event.title} onClick={onDelete}><Trash2 size={16} /></button>
      </div>}
    </div>
    <h2>{expanded ? event.title : <button onClick={onOpen}>{event.title}</button>}</h2>
    <EventMeta event={event} />
    {event.description && <p className="ev-description">{event.description}</p>}
    {expanded && event.poster && <>
      <img src={event.poster} alt={event.title} className="ev-poster" />
      <a className="btn" href={event.poster} download={event.title + '.webp'}><Download size={16} />{t('Download poster', 'പോസ്റ്റർ ഡൗൺലോഡ് ചെയ്യുക')}</a>
    </>}
    {expanded && !past && (event.food || hasTokens) && <FoodInfo event={event} />}
    {!past && event.food && !open && !hasTokens && <div className="muted small">{t('Token applications closed', 'ടോക്കൺ അപേക്ഷാ സമയം കഴിഞ്ഞു')}</div>}
    {(!expanded || tokenLink) && <div className="ev-bottom">
      {!expanded && <button className="btn sm" onClick={onOpen}>{t('Details', 'വിവരങ്ങൾ')} <ArrowRight size={15} /></button>}
      {tokenLink && <button className="btn primary sm" onClick={() => go('tokens', { type: 'token', id: event.id })}>
        <Ticket size={16} />
        {admin ? t('Track tokens', 'ടോക്കണുകൾ കാണുക') : hasTokens ? t('View pass', 'പാസ് കാണുക') : t('Apply for food token', 'ഭക്ഷണ ടോക്കണിന് അപേക്ഷിക്കുക')}
      </button>}
    </div>}
  </article>
}

export function Events() {
  const { t, data, admin, mutate, action, clearAction, go } = useApp()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const selected = data.events.find(e => e.id === dialog?.id)
  const removed = data.events.find(e => e.id === deleting)
  const issued = new Set(data.tokens.map(token => token.eventId))
  useEffect(() => {
    if (!action) return
    if (action.type === 'event') setDialog({ mode: 'read', id: action.id })
    if (admin && action.type === 'addEvent') setDialog({ mode: 'edit', kind: 'event' })
    if (admin && action.type === 'addNotice') setDialog({ mode: 'edit', kind: 'notice' })
    if (admin && action.type === 'editEvent') setDialog({ mode: 'edit', id: action.id, track: action.track })
    if (admin && action.type === 'release') setDialog({ mode: 'edit', kind: 'event', id: action.id, release: true })
    clearAction()
  }, [action, admin, clearAction])
  const tabs = [
    ['all', t('All', 'എല്ലാം')], ['upcoming', t('Upcoming', 'വരാനിരിക്കുന്നത്')],
    ['notice', t('Notices', 'അറിയിപ്പുകൾ')], ['past', t('Past events', 'കഴിഞ്ഞ പരിപാടികൾ')]
  ]
  const records = data.events.filter(event => {
    const matches = event.kind === 'notice' ? 'notice' : isEnded(event) ? 'past' : 'upcoming'
    return (filter === 'all' || matches === filter) &&
      [event.title, event.venue, event.description].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  }).sort((a, b) => filter === 'all' || filter === 'notice'
    ? Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id
    : sortProgrammes(a, b))
  function card(event, expanded = false) {
    return <EventCard key={event.id} event={event} expanded={expanded} hasTokens={issued.has(event.id)}
      onOpen={() => setDialog({mode:'read', id:event.id})}
      onEdit={() => setDialog({mode:'edit', id:event.id})}
      onDelete={() => setDeleting(event.id)} />
  }

  return <div className="stack">
    <div className="toolbar ev-tools">
      <SearchBox value={query} onChange={setQuery} placeholder={t('Search events and notices', 'പരിപാടികളും അറിയിപ്പുകളും തിരയുക')} />
      {admin && <div className="ev-buttons">
        <button className="btn white" onClick={() => setDialog({ mode:'edit', kind:'notice' })}>
          <Megaphone size={17} />{t('New notice', 'പുതിയ അറിയിപ്പ്')}
        </button>
        <button className="btn primary" onClick={() => setDialog({ mode:'edit', kind:'event' })}>
          <Plus size={17} />{t('New event', 'പുതിയ പരിപാടി')}
        </button>
      </div>}
    </div>
    <div className="tabs ev-tabs">
      {tabs.map(([id, name]) => <button key={id} aria-pressed={filter === id}
        className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>{name}</button>)}
    </div>
    {records.length ? <div className="ev-grid">{records.map(event => card(event))}</div>
      : <div className="card"><Empty icon={CalendarDays}
        title={data.events.length ? t('No matching posts', 'ചേരുന്ന പോസ്റ്റുകളില്ല') : t('No events or notices yet', 'പരിപാടികളോ അറിയിപ്പുകളോ ഇതുവരെ ഇല്ല')}
        description={data.events.length ? t('Try another search or category.', 'മറ്റൊരു വാക്കോ വിഭാഗമോ പരീക്ഷിക്കുക.') : admin
          ? t('Publish an event or a notice to reach all homes.', 'എല്ലാ വീടുകളിലേക്കും പരിപാടിയോ അറിയിപ്പോ പ്രസിദ്ധീകരിക്കുക.')
          : t('New posts from the committee will appear here.', 'കമ്മിറ്റിയുടെ പുതിയ അറിയിപ്പുകൾ ഇവിടെ കാണാം.')}
      /></div>}
    {dialog?.mode === 'read' && selected &&
      <Sheet title={selected.kind === 'notice' ? t('Notice', 'അറിയിപ്പ്') : t('Event details', 'പരിപാടിയുടെ വിവരങ്ങൾ')}
        onClose={() => setDialog(null)}>{card(selected, true)}</Sheet>}
    {admin && dialog?.mode === 'edit' && (!dialog.id || selected) &&
      <EventEditor event={selected} kind={dialog.kind} release={dialog.release} onClose={() => setDialog(null)} onSaved={id => {
        setDialog(null)
        setFilter('all')
        setQuery('')
        if (dialog.track || dialog.release) go('tokens', { type:'token', id })
      }} />}
    {admin && removed && <Confirm title={t('Delete post?', 'പോസ്റ്റ് നീക്കണോ?')}
      message={'“' + removed.title + '” ' + (removed.kind === 'notice'
        ? t('will be removed from all homes.', 'എല്ലാ വീടുകളിൽ നിന്നും നീക്കും.')
        : t('and all associated food passes will be permanently deleted.', 'കൂടാതെ ബന്ധപ്പെട്ട എല്ലാ ഭക്ഷണ പാസുകളും സ്ഥിരമായി നീക്കും.'))}
      onClose={() => setDeleting(null)} onConfirm={async () => {
        if (await mutate('/events/' + removed.id, 'DELETE', {}, t('Post deleted.', 'പോസ്റ്റ് നീക്കി.'))) {
          setDeleting(null)
          setDialog(null)
        }
      }} />}
  </div>
}

const total = tokens => tokens.reduce((sum, token) => sum + token.count, 0)
const eligibleLabel = t => t('Members aged 5+', 'അഞ്ച് വയസ്സും അതിൽ കൂടുതലുമുള്ള അംഗങ്ങൾ')

function TrackingTable({ event }) {
  const { data, t, lang, mutate } = useApp()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('number')
  const [status, setStatus] = useState('all')
  const [busy, setBusy] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const homes = new Map(data.homes.map(h => [h.id, h]))
  const records = data.tokens.filter(token => token.eventId === event.id)
  const removed = records.find(token => token.id === deleting)
  const rows = records.map(token => ({ ...token, home: homes.get(token.homeId) })).filter(token => {
    const q = query.trim().toLowerCase()
    const matches = /^#\d+$/.test(q) ? token.number === Number(q.slice(1))
      : [token.home.number, token.home.name, passId(token)].join(' ').toLowerCase().includes(q)
    return (status === 'all' || token.redeemed === (status === 'redeemed')) && matches
  }).sort((a, b) => {
    if (sort === 'number') return a.number - b.number
    if (sort === 'home') return a.home.number.localeCompare(b.home.number, 'en', { numeric:true })
    return Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id
  })
  const headers = [
    t('Token no.', 'ടോക്കൺ നമ്പർ'), t('Home no.', 'വീട്ടുനമ്പർ'), t('House name', 'വീട്ടുപേര്'),
    t('Tokens', 'ടോക്കണുകൾ'), t('Submitted (IST)', 'അപേക്ഷിച്ച സമയം (IST)'), t('Status', 'സ്ഥിതി'), eligibleLabel(t)
  ]
  const pending = t('Pending', 'വിതരണം ചെയ്തിട്ടില്ല')
  const redeemed = t('Redeemed', 'വിതരണം ചെയ്തു')
  const exportRows = rows.map(token => [passId(token), token.home.number, token.home.name,
    token.count, stamp(token.createdAt, lang), token.redeemed ? redeemed : pending, token.eligibleMembers ?? '—'])
  if (rows.length) exportRows.push([t('Total', 'ആകെ'), '', '', total(rows), '', '', ''])

  async function toggle(token) {
    if (busy) return
    setBusy(token.id)
    await mutate('/tokens/' + token.id, 'PUT', { redeemed: !token.redeemed },
      token.redeemed ? t('Redemption reversed.', 'വിതരണ രേഖ പിൻവലിച്ചു.') : t('Pass redeemed.', 'വിതരണം രേഖപ്പെടുത്തി.'))
    setBusy(null)
  }

  return <>
    <div className="ev-metrics">
      <div><span>{t('Total tokens', 'ആകെ ടോക്കണുകൾ')}</span><strong>{total(records)}</strong></div>
      <div><span>{t('Homes', 'വീടുകൾ')}</span><strong>{records.length}</strong></div>
      <div><span>{t('Tokens redeemed', 'വിതരണം ചെയ്തവ')}</span><strong>{total(records.filter(token => token.redeemed))}</strong></div>
    </div>
    <section className="card stack">
      <div className="toolbar">
        <h2>{t('Token requests', 'ടോക്കൺ അപേക്ഷകൾ')}</h2>
        <div className="ev-buttons">
          <BulkDownload event={event} records={records} homes={homes} />
          <ExportButtons title={[t('Food tokens', 'ഭക്ഷണ ടോക്കണുകൾ'), event.title, event.date].join(' · ')}
            headers={headers} rows={exportRows} />
        </div>
      </div>
      <div className="ev-filters">
        <SearchBox value={query} onChange={setQuery} placeholder={t('Search by home or token #', 'വീടോ ടോക്കൺ നമ്പറോ തിരയുക')} />
        <select value={sort} aria-label={t('Sort by', 'ക്രമീകരണം')} onChange={e => setSort(e.target.value)}>
          <option value="number">{t('Token number', 'ടോക്കൺ നമ്പർ')}</option>
          <option value="new">{t('Latest submission', 'ഏറ്റവും പുതിയവ')}</option>
          <option value="home">{t('Home number', 'വീട്ടുനമ്പർ')}</option>
        </select>
        <select value={status} aria-label={headers[5]} onChange={e => setStatus(e.target.value)}>
          <option value="all">{t('All statuses', 'എല്ലാ നിലകളും')}</option>
          <option value="pending">{pending}</option>
          <option value="redeemed">{redeemed}</option>
        </select>
      </div>
      {rows.length > 0 ? <>
        <div className="table-wrap ev-table">
          <table>
            <thead><tr>{headers.map(header => <th key={header}>{header}</th>)}<th>{t('Actions', 'നടപടികൾ')}</th></tr></thead>
            <tbody>{rows.map(token => <tr key={token.id}>
              <td><strong className="ev-pass-id">{passId(token)}</strong></td>
              <td><strong>{token.home.number}</strong></td>
              <td>{token.home.name}</td>
              <td data-label={headers[3]}><strong>{token.count}</strong></td>
              <td>{stamp(token.createdAt, lang)}</td>
              <td><span className={token.redeemed ? 'badge green' : 'badge gold'}>{token.redeemed ? redeemed : pending}</span></td>
              <td data-label={headers[6]}>{token.eligibleMembers ?? '—'}</td>
              <td><div className="row">
                <button className={'btn sm' + (token.redeemed ? '' : ' primary')} disabled={!!busy}
                  onClick={() => toggle(token)}>
                  {token.redeemed ? <><Undo2 size={15} />{t('Undo', 'തിരിച്ചെടുക്കുക')}</>
                    : <><Check size={15} />{t('Redeem', 'വിതരണം ചെയ്യുക')}</>}
                </button>
                <button className="icon-btn ev-danger" disabled={!!busy} onClick={() => setDeleting(token.id)}
                  aria-label={t('Delete pass', 'പാസ് നീക്കുക') + ' ' + passId(token)}><Trash2 size={16} /></button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        {rows.length < records.length && <p className="muted small">
          {t('Filtered tokens', 'തിരഞ്ഞെടുത്ത ടോക്കണുകൾ')} · {total(rows)}
        </p>}
      </> : <Empty icon={Ticket}
        title={records.length ? t('No matching passes', 'ചേരുന്ന പാസുകളില്ല') : t('No requests yet', 'അപേക്ഷകളൊന്നും ഇതുവരെ ലഭിച്ചിട്ടില്ല')}
        description={records.length ? t('Try another home number or status.', 'മറ്റൊരു വീട്ടുനമ്പറോ നിലയോ തിരഞ്ഞെടുക്കുക.')
          : t('New applications from families will appear here.', 'കുടുംബങ്ങളുടെ പുതിയ അപേക്ഷകൾ ഇവിടെ കാണാം.')} />}
      {removed && <Confirm title={t('Delete food pass?', 'ഭക്ഷണ പാസ് നീക്കണോ?')}
        message={homes.get(removed.homeId).number + ' · ' + passId(removed) + ' · ' +
          t('This cancels the entire request for this home.', 'ഈ വീട്ടിലെ മുഴുവൻ അപേക്ഷയും റദ്ദാകും.')}
        onClose={() => setDeleting(null)} onConfirm={async () => {
          if (await mutate('/tokens/' + removed.id, 'DELETE', {}, t('Pass removed.', 'പാസ് നീക്കി.'))) setDeleting(null)
        }} />}
    </section>
  </>
}

function TokenAdmin({ selected, setSelected }) {
  const { data, t, lang, go } = useApp()
  const [release, setRelease] = useState(false)
  const programmes = data.events.filter(e => e.kind === 'event' && !isEnded(e)).sort(sortProgrammes)
  const issued = new Set(data.tokens.map(token => token.eventId))
  const tracked = programmes.filter(e => e.food || e.deadline || issued.has(e.id))
  const event = tracked.find(e => e.id === selected) || tracked.find(isOpen) || tracked[0]
  const newEvent = <button className="btn primary" onClick={() => go('events', {type:'release'})}>
    <Plus size={16} />{t('New event', 'പുതിയ പരിപാടി')}
  </button>
  const releaseButton = <button className="btn primary" onClick={() => setRelease(true)}>
    <Ticket size={17} />{t('Release tokens', 'ടോക്കണുകൾ അനുവദിക്കുക')}
  </button>

  return <div className="stack">
    {event ? <>
      <div className="toolbar ev-picker">
        <select aria-label={t('Select event', 'പരിപാടി തിരഞ്ഞെടുക്കുക')} value={event.id} onChange={e => setSelected(Number(e.target.value))}>
          {tracked.map(item => <option value={item.id} key={item.id}>{item.title} · {formatDate(item.date, lang)}</option>)}
        </select>
        <div className="ev-buttons">
          {releaseButton}
          <ScanButton key={event.id} event={event} />
        </div>
      </div>
      <section className="card stack">
        <div className="toolbar">
          <span className={isOpen(event) ? 'badge green' : 'badge'}>
            {isOpen(event) ? t('Applications open', 'അപേക്ഷ സ്വീകരിക്കുന്നു') : t('Applications closed', 'അപേക്ഷകൾ അവസാനിച്ചു')}
          </span>
          <button className="btn sm" onClick={() => go('events', {type:'editEvent', id:event.id, track:true})}>
            <Pencil size={15} />{t('Edit event', 'പരിപാടി തിരുത്തുക')}
          </button>
        </div>
        <h2>{event.title}</h2>
        <EventMeta event={event} />
        <FoodInfo event={event} />
      </section>
      <TrackingTable key={event.id} event={event} />
    </> : <div className="card"><Empty icon={Ticket}
      title={t('No food tokens released', 'ഭക്ഷണ ടോക്കണുകൾ അനുവദിച്ചിട്ടില്ല')}
      description={t('Enable food tokens for an event to collect requests from families.', 'കുടുംബങ്ങളുടെ അപേക്ഷകൾ സ്വീകരിക്കാൻ പരിപാടിയിൽ ഭക്ഷണ ടോക്കണുകൾ അനുവദിക്കുക.')}
      action={programmes.length ? releaseButton : newEvent} /></div>}
    {release && <Sheet title={t('Release food tokens', 'ഭക്ഷണ ടോക്കണുകൾ അനുവദിക്കുക')} onClose={() => setRelease(false)} footer={newEvent}>
      <div className="stack">
        <p className="muted">{t('Choose an event to set limits and a deadline.', 'പരിധിയും അവസാന സമയവും നിശ്ചയിക്കാൻ പരിപാടി തിരഞ്ഞെടുക്കുക.')}</p>
        {programmes.map(item => <button key={item.id} className="ev-release-row"
          onClick={() => go('events', {type:'release', id:item.id})}>
          <span><strong>{item.title}</strong><br />{formatDate(item.date, lang)} · {formatTime(item.time, lang)}</span>
          {isOpen(item) && <span className="badge green">{t('Open', 'ലഭ്യമാണ്')}</span>}
          <ArrowRight size={18} />
        </button>)}
      </div>
    </Sheet>}
  </div>
}

function Pass({ event, token }) {
  const { data, t, lang } = useApp()
  const home = data.homes[0]
  const pass = useRef(null)
  function printPass() {
    const article = document.createElement('article')
    article.id = 'printable'
    article.appendChild(pass.current.cloneNode(true))
    document.body.appendChild(article)
    try { window.print() } finally { article.remove() }
  }
  return <div className="stack">
    <div className="ev-pass" ref={pass}>
      <div className="row"><Logo /><strong>PARAL JUMA MASJID</strong></div>
      <div className="toolbar">
        <span className="badge green"><CheckCircle2 size={15} />{token.redeemed
          ? t('Redeemed', 'വിതരണം ചെയ്തു') : t('Confirmed', 'സ്ഥിരീകരിച്ചു')}</span>
        <strong className="ev-pass-id">{t('Token', 'ടോക്കൺ')} {passId(token)}</strong>
      </div>
      <div>
        <p className="muted">{t('Food token pass', 'ഭക്ഷണ ടോക്കൺ പാസ്')}</p>
        <h2>{event.title}</h2>
      </div>
      <EventMeta event={event} />
      <div className="ev-pass-count">
        <div>{t('Home number', 'വീട്ടുനമ്പർ')}<strong>{home.number}</strong>{home.name}</div>
        <div>{t('Tokens', 'ടോക്കണുകൾ')}<strong>{token.count}</strong></div>
      </div>
      <span className="muted small">{t('Submitted', 'അപേക്ഷിച്ചത്')} · {stamp(token.createdAt, lang)}</span>
      <p>{eligibleLabel(t)} · <strong>{token.eligibleMembers ?? t('Not recorded','രേഖപ്പെടുത്തിയിട്ടില്ല')}</strong></p>
    </div>
    <div className="ev-buttons ev-pass-actions">
      <button className="btn" onClick={printPass}><Printer size={17} />{t('Print pass', 'പാസ് പ്രിന്റ് ചെയ്യുക')}</button>
    </div>
  </div>
}

function Apply({ event }) {
  const { t, data, mutate, go } = useApp()
  const eligible = data.homes[0].eligibleMembers
  const limit = event.per === 'member' ? event.limit * eligible : Math.min(event.limit, eligible)
  const [count, setCount] = useState(Math.min(eligible, limit) || 1)
  const [busy, setBusy] = useState(false)
  async function request(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    await mutate('/tokens', 'POST', { eventId:event.id, count:Number(count) },
      t('Food token request confirmed.', 'ഭക്ഷണ ടോക്കൺ അപേക്ഷ സ്ഥിരീകരിച്ചു.'))
    setBusy(false)
  }
  return <div className="stack">
    <h2>{event.title}</h2>
    <EventMeta event={event} />
    <FoodInfo event={event} />
    <p>{eligibleLabel(t)} · <strong>{eligible}</strong></p>
    {!isOpen(event) ? <p>{t('Applications are closed.', 'അപേക്ഷാ സമയം അവസാനിച്ചു.')}</p>
      : !limit ? <>
        <p>{t('Your family needs a member with a recorded age of 5 or older to apply.', 'അപേക്ഷിക്കാൻ അഞ്ചോ അതിലധികമോ വയസ്സ് രേഖപ്പെടുത്തിയ ഒരു കുടുംബാംഗം വേണം.')}</p>
        <button className="btn primary" onClick={() => go('directory')}>
          {t('View family details', 'കുടുംബ വിവരങ്ങൾ കാണുക')}
        </button>
      </> : <form onSubmit={request} className="stack">
        <label htmlFor="token-count">{t('Number of tokens', 'ടോക്കണുകളുടെ എണ്ണം')} · {t('Maximum', 'പരമാവധി')} {limit}</label>
        <div className="ev-counter">
          <button type="button" aria-label={t('Decrease', 'കുറയ്ക്കുക')} className="icon-btn"
            disabled={Number(count) <= 1} onClick={() => setCount(Number(count) - 1)}><Minus size={18} /></button>
          <input id="token-count" type="number" inputMode="numeric" value={count} min={1} max={limit}
            required onChange={e => setCount(e.target.value)} />
          <button type="button" aria-label={t('Increase', 'കൂട്ടുക')} className="icon-btn"
            disabled={Number(count) >= limit} onClick={() => setCount(Number(count) + 1)}><Plus size={18} /></button>
        </div>
        <p className="muted small">
          {t('Submit once for your entire household. Contact the committee for changes.', 'വീട്ടിലുള്ള എല്ലാവർക്കുമായി ഒറ്റ അപേക്ഷ നൽകുക. മാറ്റങ്ങൾക്ക് കമ്മിറ്റിയെ ബന്ധപ്പെടുക.')}
        </p>
        <button type="submit" className="btn primary" disabled={busy}>
          <Ticket size={17} />{t('Submit request', 'അപേക്ഷ സമർപ്പിക്കുക')}
        </button>
      </form>}
  </div>
}

function TokenFamily({ selected, setSelected }) {
  const { t, data, go } = useApp()
  const passes = new Map(data.tokens.map(token => [token.eventId, token]))
  const events = data.events.filter(event => !isEnded(event) && (isOpen(event) || passes.has(event.id))).sort(sortProgrammes)
  const current = data.events.find(event => event.id === selected && !isEnded(event))
  const applyLabel = t('Apply for food token', 'ഭക്ഷണ ടോക്കണിന് അപേക്ഷിക്കുക')
  const passLabel = t('Food token pass', 'ഭക്ഷണ ടോക്കൺ പാസ്')
  return <>
    {events.length ? <div className="ev-grid">
      {events.map(event => {
        const pass = passes.get(event.id)
        return <article key={event.id} className="ev-card card">
          <div><span className={'badge ' + (pass ? 'gold' : 'green')}>
            <Ticket size={15} />{pass ? passId(pass) + ' · ' + pass.count + ' ' + t('tokens', 'ടോക്കണുകൾ')
              : t('Applications open', 'അപേക്ഷ സ്വീകരിക്കുന്നു')}
          </span></div>
          <h2>{event.title}</h2>
          <EventMeta event={event} />
          {pass ? <p className="muted">{pass.redeemed ? t('Redeemed', 'വിതരണം ചെയ്തു')
            : t('Show your pass at the food counter.', 'ഭക്ഷണ കൗണ്ടറിൽ പാസ് കാണിക്കുക.')}</p> : <FoodInfo event={event} />}
          <div className="ev-bottom">
            <button className="btn sm" onClick={() => go('events', {type:'event', id:event.id})}>
              {t('Details', 'വിവരങ്ങൾ')} <ArrowRight size={15} />
            </button>
            <button className="btn primary sm" onClick={() => setSelected(event.id)}>
              <Ticket size={16} />{pass ? t('View pass', 'പാസ് കാണുക') : applyLabel}
            </button>
          </div>
        </article>
      })}
    </div> : <div className="card"><Empty icon={Ticket}
      title={t('No active food tokens', 'നിലവിൽ ഭക്ഷണ ടോക്കണുകളില്ല')}
      description={t('Available applications and your passes will appear here.', 'ലഭ്യമായ അപേക്ഷകളും നിങ്ങളുടെ പാസുകളും ഇവിടെ കാണാം.')}
      action={<button className="btn" onClick={() => go('events')}>{t('View events', 'പരിപാടികൾ കാണുക')} <ArrowRight size={16} /></button>}
    /></div>}
    {current && <Sheet title={passes.has(selected) ? passLabel : applyLabel} onClose={() => setSelected(null)}>
      {passes.has(selected) ? <Pass event={current} token={passes.get(selected)} /> : <Apply key={selected} event={current} />}
    </Sheet>}
  </>
}

export function Tokens() {
  const { admin, action, clearAction } = useApp()
  const [selected, setSelected] = useState(null)
  useEffect(() => {
    if (!action) return
    if (action.type === 'token') setSelected(action.id)
    clearAction()
  }, [action, clearAction])
  const Panel = admin ? TokenAdmin : TokenFamily
  return <Panel selected={selected} setSelected={setSelected} />
}
