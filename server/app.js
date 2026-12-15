import {refreshTokenCounts} from './token-counts.js'
import {ageOn} from '../shared/age.js'
import {reminderRoutes} from './reminders.js'
import {messageRoutes,conversationList} from './messages.js'
import express from 'express'
import { createHmac, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { openDatabase } from './database.js'
import { admin, authenticated, authRoutes } from './auth.js'
import { directoryRoutes,paymentField } from './directory.js'
import { eventRoutes } from './events.js'
import { paymentRoutes } from './payments.js'
import { ApiError, access, check, object, text } from './validation.js'

const root = fileURLToPath(new URL('..', import.meta.url))

function state(db, user) {
  refreshTokenCounts(db)
  const home = user.role === 'home'
  const scope = home ? [user.id] : []
  const homes = db.prepare(`SELECT id,number,name,address,ward,phone,financial,zakat,extra,username,
    (SELECT count(*) FROM members WHERE members.homeId=homes.id AND member_age(dob,age)>=5) AS eligibleMembers
    FROM homes ${home ? 'WHERE id=?' : ''} ORDER BY id DESC`).all(...scope)
  const withinHome = home ? 'WHERE homeId=?' : ''
  const members = db.prepare(`SELECT * FROM members ${withinHome} ORDER BY id`).all(...scope)
  const tokens = db.prepare(`SELECT id,homeId,eventId,count,eligibleMembers,number,createdAt,redeemed${home ? '' : ',qrCode'} FROM food_tokens WHERE eventId IN (SELECT id FROM events_posts WHERE endAt>strftime('%Y-%m-%dT%H:%M','now','+330 minutes')) ${home?'AND homeId=?':''} ORDER BY id DESC`).all(...scope)
  const payments = db.prepare(`SELECT id,homeId,kind,title,paise/100.0 AS amount,dueDate,reference,status,createdAt,paidAt
    FROM payments ${withinHome} ORDER BY id DESC`).all(...scope)
  const events = db.prepare('SELECT * FROM events_posts ORDER BY id DESC').all()
  const fields = db.prepare('SELECT * FROM custom_fields ORDER BY id').all()
  const settings = db.prepare('SELECT removedFields,upiId,donationNote FROM settings WHERE id=1').get()
  settings.removedFields=JSON.parse(settings.removedFields)
  if(!home) settings.masjid=db.prepare('SELECT masjidName,registrationNumber,officeAddress,officePhone,officeEmail FROM settings WHERE id=1').get()
  for (const entry of [...homes, ...members]) entry.extra = JSON.parse(entry.extra)
  for (const member of members) member.age = member.dob ? ageOn(member.dob) : member.age ?? ''
  for (const field of fields) {field.options=JSON.parse(field.options);field.adminOnly=paymentField(field)}
  for (const token of tokens) token.redeemed = !!token.redeemed
  for (const event of events) event.food = !!event.food
  for(const field of settings.removedFields){
    const [target,key]=field.split('.')
    for(const row of target==='home'?homes:members){row[key]='';if(target==='member'&&key==='age')row.dob=''}
  }
  const hidden=fields.filter(f=>f.hidden)
  for(const row of [...homes,...members])for(const f of hidden)delete row.extra[f.id]
  return { conversations:conversationList(db,user), hiddenFields:home?[]:hidden,user, homes, members, fields:fields.filter(f=>!f.hidden), events, tokens, payments, settings }
}

// Polling the directory should not read and serialize every row when nothing
// changed. SQLite tracks this connection's writes separately from other writers.
// A fresh key invalidates every tag on restart, even if row counts match.
function stateHandler(db) {
  const key = randomBytes(32)
  const local = db.prepare('SELECT total_changes() AS n')
  const external = db.prepare('PRAGMA data_version')
  return (req, res) => {
    const { role, id } = req.user
    const version = [Math.floor(Date.now()/60000), role, id, db.postgres ? 0 : local.get().n, external.get().data_version, req.headers.cookie]
    const hash = createHmac('sha256', key).update(JSON.stringify(version)).digest('base64url')
    const tag = `"${hash}"`
    res.set('ETag', tag).vary('Cookie')
    if (req.get('If-None-Match') === tag) return res.status(304).end()
    res.json(state(db, req.user))
  }
}

// A family write tells active administrators to re-fetch their scoped state.
// The stream carries no family data. Polling also works without a live stream.
function adminUpdates(app, db) {
  const clients = new Map()
  app.get('/api/updates', admin, (req, res) => {
    res.set({
      'Content-Type': 'text/event-stream',
      'X-Accel-Buffering': 'no',
      'Cache-Control': 'private, no-store, no-transform',
    })
    res.write('retry: 5000\n\n')
    const notify = () => {
      try {
        if (authenticated(db, req).role === 'admin') res.write('data: refresh\n\n')
        else res.end()
      } catch { res.end() }
    }
    clients.set(notify,res)
    const ping = setInterval(() => res.write(': keepalive\n\n'), 20000)
    res.on('close', () => { clearInterval(ping); clients.delete(notify) })
  })
  app.use('/api', (req, res, next) => {
    if (req.user.role === 'home' && ['POST','PUT','DELETE'].includes(req.method)) {
      res.once('finish', () => {
        if (res.statusCode < 300) for (const notify of clients.keys()) notify()
      })
    }
    next()
  })
  return () => {
    for(const res of clients.values())res.end()
    clients.clear()
  }
}

function sameOrigin(req, res, next) {
  res.set('Cache-Control', 'private, no-store')
  if (!['GET', 'HEAD'].includes(req.method)) {
    const origin = req.get('Origin')
    if (origin) {
      let url
      try { url = new URL(origin) } catch { access(false) }
      const host=process.env.REQUIRE_POSTGRES==='true' ? req.get('x-masjid-host') : req.get('Host')
      access(['http:', 'https:'].includes(url.protocol) && url.host === host)
    }
    access(!['same-site', 'cross-site'].includes(req.get('Sec-Fetch-Site')))
    check(req.method === 'DELETE' || req.is('application/json'))
  }
  next()
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)
  if (error instanceof ApiError) {
    return res.status(error.status).json({ error: error.message, ml: error.ml })
  }
  if (error.status === 413) {
    return res.status(413).json({ error: 'The upload is too large.', ml: 'ഫയലിന്റെ വലുപ്പം വളരെ കൂടുതലാണ്.' })
  }
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'Invalid request.', ml: 'അഭ്യർത്ഥന ശരിയല്ല.' })
  }
  console.error(error)
  res.status(500).json({ error: 'The server could not complete this request.', ml: 'സെർവറിന് ഈ അഭ്യർത്ഥന പൂർത്തിയാക്കാനായില്ല.' })
}

export async function createApp(directory = process.env.DATA_DIR || resolve(root, 'data'), distPath=resolve(root,'dist'), databaseUrl, serverless=false) {
  const db = databaseUrl ? (await import('../cloud/postgres.js')).openPostgres(databaseUrl) : await openDatabase(directory)
  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
    })
    next()
  })
  app.use('/api', sameOrigin, express.json({ limit: '6mb' }), (req, res, next) => {
    req.body = object(req.body ?? {})
    next()
  })
  authRoutes(app, db, serverless)
  const reminders=reminderRoutes(app,db,serverless)
  const clearStreams = serverless ? () => {} : adminUpdates(app, db)
  app.get('/api/state', stateHandler(db))
  app.put('/api/settings/masjid',admin,(req,res)=>{
    const name=text(req.body.masjidName,160,1)
    const registration=text(req.body.registrationNumber,100)
    const address=text(req.body.officeAddress,1000)
    const phone=text(req.body.officePhone,40)
    const email=text(req.body.officeEmail,254)
    check(!phone || (/^\+?[\d ().-]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g,''))),
      'Enter a phone number with 7–15 digits.','7 മുതൽ 15 വരെ അക്കങ്ങളുള്ള ഫോൺ നമ്പർ നൽകുക.')
    check(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid office email address.','ശരിയായ ഓഫീസ് ഇമെയിൽ വിലാസം നൽകുക.')
    db.prepare('UPDATE settings SET masjidName=?,registrationNumber=?,officeAddress=?,officePhone=?,officeEmail=? WHERE id=1')
      .run(name,registration,address,phone,email)
    res.json({ok:true})
  })
  messageRoutes(app,db)
  directoryRoutes(app, db)
  eventRoutes(app, db)
  paymentRoutes(app, db)
  app.use('/api', () => { throw new ApiError(404, 'Not found.', 'കണ്ടെത്തിയില്ല.') })
  const dist = distPath
  app.use(express.static(dist, { index: false }))
  app.get('/{*path}', (req, res) => res.sendFile(resolve(dist, 'index.html')))
  app.use(errorHandler)
  return { app, clearStreams, sendReminders: reminders.send, close: () => { reminders.stop(); clearStreams(); db.close() } }
}
