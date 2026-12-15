import {refreshTokenCounts} from './token-counts.js'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'
import { authenticated, admin } from './auth.js'
import { transaction } from './database.js'
import { ApiError, access, check, date, found, id, oneOf, text, time } from './validation.js'

const india = local => Date.parse(`${local}:00+05:30`)
const starts = event => india(`${event.date}T${event.time}`)

function deadline(value) {
  check(typeof value === 'string' && value.length === 16 && value[10] === 'T',
    'Enter a valid application deadline.', 'അപേക്ഷിക്കാനുള്ള അവസാന തീയതിയും സമയവും നൽകുക.')
  date(value.slice(0, 10))
  time(value.slice(11))
  return value
}

function eventValues(body) {
  const kind = oneOf(body.kind, ['event', 'notice'])
  const notice = kind === 'notice'
  const food = !notice && oneOf(body.food ?? false, [true, false])
  const limit = body.limit || (!food && 1)
  check(Number.isSafeInteger(limit) && limit >= 1 && limit <= 1000,
    'Set a token limit from 1 to 1,000.', 'ടോക്കൺ പരിധി 1 മുതൽ 1,000 വരെ നൽകുക.')
  const data = {
    kind,
    title: text(body.title, 160, 1),
    date: notice && !body.date ? '' : date(body.date),
    time: notice && !body.time ? '' : time(body.time),
    description: text(body.description, 10000),
    venue: text(body.venue),
    food: Number(food),
    limit,
    per: oneOf(body.per ?? 'home', ['home', 'member']),
    deadline: notice || (!food && !body.deadline) ? '' : deadline(body.deadline),
    notes: text(body.notes, 1000),
  }
  check(!food || india(data.deadline) <= starts(data),
    'The deadline must be at or before the event start.', 'അവസാന സമയം പരിപാടി തുടങ്ങുന്ന സമയത്തിന് ശേഷമാകരുത്.')
  return data
}

async function decodePoster(url) {
  const header = url.match(/^data:image\/(png|jpeg|jpg|webp);base64,/i)
  const invalid = new ApiError(400, 'Use a valid JPG, PNG or WebP poster up to 4 MB and 30 megapixels.',
    '4 MB വരെയും 30 മെഗാപിക്സൽ വരെയുമുള്ള JPG, PNG അല്ലെങ്കിൽ WebP പോസ്റ്റർ നൽകുക.')
  if (!header) throw invalid
  const raw = Buffer.from(url.slice(header[0].length), 'base64')
  const raster = raw.toString('hex', 0, 3) === 'ffd8ff' || raw.toString('hex', 0, 8) === '89504e470d0a1a0a'
    || (raw.toString('ascii', 0, 4) === 'RIFF' && raw.toString('ascii', 8, 12) === 'WEBP')
  if (!raster || raw.length > 4 * 1024 * 1024) throw invalid
  try {
    // Decode and re-encode raster images. EXIF data and appended payloads are discarded.
    return await sharp(raw, { limitInputPixels: 30000000 }).rotate()
      .resize(3200, 3200, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 91 }).toBuffer()
  } catch {
    throw invalid
  }
}

async function saveEvent(db, req, res) {
  const eventId = req.params.id ? id(req.params.id) : null
  const incoming = req.body.poster
  check(incoming == null || typeof incoming === 'string')
  const image = incoming?.startsWith('data:') ? await decodePoster(incoming) : null
  const result = transaction(db, () => {
    authenticated(db, req)
    const old = eventId && found(db.prepare('SELECT * FROM events_posts WHERE id=?').get(eventId))
    const values = eventValues({ ...old, food: !!old?.food, ...req.body })
    if (eventId && values.kind === 'notice') {
      check(!db.prepare('SELECT 1 FROM food_tokens WHERE eventId=?').get(eventId),
        'An event with issued tokens cannot become a notice.', 'ടോക്കൺ നൽകിയ പരിപാടി അറിയിപ്പാക്കി മാറ്റാൻ കഴിയില്ല.', 409)
    }
    let poster = incoming ?? old?.poster ?? ''
    if (image) poster = `/api/posters/${randomBytes(16).toString('hex')}.webp`
    else check(!poster || poster === old?.poster,
      'The poster changed. Refresh and try again.', 'പോസ്റ്റർ മാറിയിട്ടുണ്ട്. പേജ് പുതുക്കി വീണ്ടും ശ്രമിക്കുക.')
    let saved = eventId
    if (eventId) {
      db.prepare(`UPDATE events_posts SET kind=$kind,title=$title,date=$date,time=$time,venue=$venue,
        description=$description,poster=$poster,food=$food,"limit"=$limit,per=$per,deadline=$deadline,notes=$notes
        WHERE id=$eventId`).run({ ...values, poster, eventId })
    } else {
      saved = db.prepare(`INSERT INTO events_posts
        (kind,title,date,time,venue,description,poster,food,"limit",per,deadline,notes,createdAt)
        VALUES ($kind,$title,$date,$time,$venue,$description,$poster,$food,$limit,$per,$deadline,$notes,$createdAt)`)
        .run({ ...values, poster, createdAt: new Date().toISOString() }).lastInsertRowid
    }
    if (values.kind==='event') {
      const endAt=req.body.endAt || (req.body.endAt===undefined && old?.endAt) || new Date(Date.parse(values.date)+86400000).toISOString().slice(0,10)+'T00:00'
      deadline(endAt)
      check(india(endAt)>starts(values),'End time must follow the start.','അവസാന സമയം പരിശോധിക്കുക.')
      db.prepare('UPDATE events_posts SET endAt=? WHERE id=?').run(endAt,saved)
    }
    if (image) db.prepare('INSERT OR REPLACE INTO posters(eventId,image) VALUES (?,?)').run(saved, image)
    else if (!poster && old?.poster) db.prepare('DELETE FROM posters WHERE eventId=?').run(saved)
    return saved
  })
  if (eventId) res.json({ ok: true })
  else res.status(201).json({ id: result })
}

export function eventRoutes(app, db) {
  app.post('/api/events', admin, (req, res) => saveEvent(db, req, res))
  app.put('/api/events/:id', admin, (req, res) => saveEvent(db, req, res))
  app.delete('/api/events/:id', admin, (req, res) => {
    found(db.prepare('DELETE FROM events_posts WHERE id=?').run(id(req.params.id)).changes)
    res.json({ ok: true })
  })
  app.get('/api/posters/:filename', (req, res) => {
    const poster = found(db.prepare(`SELECT p.image FROM posters p JOIN events_posts e ON e.id=p.eventId
      WHERE e.poster=?`).get(`/api/posters/${req.params.filename}`))
    res.type('image/webp').send(Buffer.from(poster.image))
  })

  app.post('/api/tokens', (req, res) => {
    access(req.user.role === 'home')
    const homeId = req.user.id
    const eventId = id(req.body.eventId)
    const count = req.body.count
    const created = transaction(db, () => {
      const event = found(db.prepare('SELECT * FROM events_posts WHERE id=?').get(eventId))
      const now = Date.now()
      check(event.kind === 'event' && event.food && india(event.deadline) > now && starts(event) > now,
        'Token applications are closed.', 'ടോക്കൺ അപേക്ഷകൾ അവസാനിച്ചു.', 409)
      check(!db.prepare('SELECT 1 FROM food_tokens WHERE homeId=? AND eventId=?').get(homeId, eventId),
        'Your home already has a pass for this event.', 'ഈ പരിപാടിക്കുള്ള പാസ് നിങ്ങളുടെ വീടിന് ലഭിച്ചിട്ടുണ്ട്.', 409)
      const eligible = db.prepare('SELECT count(*) AS n FROM members WHERE homeId=? AND member_age(dob,age)>=5').get(homeId).n
      const max = event.per === 'home' ? Math.min(event.limit,eligible) : event.limit * eligible
      check(max > 0, 'A member with a recorded age of five or older is required.', 'അഞ്ച് വയസ്സോ അതിലധികമോ പ്രായമുള്ള അംഗം വേണം.')
      check(Number.isSafeInteger(count) && count > 0 && count <= max,
        `Request 1 to ${max} tokens.`, `1 മുതൽ ${max} വരെ ടോക്കണുകൾക്ക് അപേക്ഷിക്കുക.`)
      const {lastNumber}=db.prepare('UPDATE events_posts SET lastNumber=lastNumber+1 WHERE id=? RETURNING lastNumber').get(eventId)
      return db.prepare('INSERT INTO food_tokens(eventId,homeId,count,eligibleMembers,initialCount,initialEligible,createdAt,number,qrCode) VALUES(?,?,?,?,?,?,?,?,?)')
        .run(eventId, homeId, count, eligible,count,eligible, new Date(now).toISOString(),lastNumber,"PJM1:"+randomBytes(24).toString("hex")).lastInsertRowid
    })
    res.status(201).json({ id: created })
  })
  app.post('/api/tokens/scan',admin,(req,res)=>{
    const eventId=id(req.body.eventId)
    const token=transaction(db,()=>{
      const event=found(db.prepare('SELECT endAt FROM events_posts WHERE id=?').get(eventId))
      check(india(event.endAt)>Date.now(),'This programme has ended.','പരിപാടി അവസാനിച്ചു.',409)
      refreshTokenCounts(db)
      const pass=db.prepare('SELECT * FROM food_tokens WHERE qrCode=? AND eventId=?').get(text(req.body.qrCode,100),eventId)
      check(pass,'Invalid pass for this programme.','ഈ പരിപാടിക്കുള്ള പാസ് അല്ല.',400)
      check(!pass.redeemed,'Already redeemed.','ഇതിനകം വിതരണം ചെയ്തു.',409)
      db.prepare('UPDATE food_tokens SET redeemed=1 WHERE id=?').run(pass.id)
      return {...pass,redeemed:true}
    })
    res.json({ok:true,token})
  })
  app.put('/api/tokens/:id', admin, (req, res) => {
    const event=found(db.prepare('SELECT e.endAt FROM events_posts e JOIN food_tokens t ON e.id=t.eventId WHERE t.id=?').get(id(req.params.id)))
    check(india(event.endAt)>Date.now(),'This programme has ended.','പരിപാടി അവസാനിച്ചു.',409)
    refreshTokenCounts(db)
    const redeemed = Number(oneOf(req.body.redeemed, [true, false]))
    found(db.prepare('UPDATE food_tokens SET redeemed=? WHERE id=?').run(redeemed, id(req.params.id)).changes)
    res.json({ ok: true })
  })
  app.delete('/api/tokens/:id', admin, (req, res) => {
    found(db.prepare('DELETE FROM food_tokens WHERE id=?').run(id(req.params.id)).changes)
    res.json({ ok: true })
  })
}
