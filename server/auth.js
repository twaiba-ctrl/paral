import { randomBytes } from 'node:crypto'
import { ApiError, access, check, key, loginName, oneOf, password } from './validation.js'
import { digest, hashPassword, matchesPassword } from './passwords.js'
import { transaction } from './database.js'

const cookie = 'paral_session'
const ttl = 7 * 24 * 60 * 60 * 1000
const cookies = req => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: req.secure || process.env.COOKIE_SECURE === 'true',
  path: '/',
})

const expired = () => new ApiError(401, 'Sign in to continue.', 'തുടരാൻ ലോഗിൻ ചെയ്യുക.')

function tokenHash(req) {
  return digest(req.headers.cookie?.match(/(?:^|;\s*)paral_session=([a-f0-9]{64})(?:;|$)/)?.[1] ?? '')
}

function issue(db, req, res, role, userId) {
  const raw = randomBytes(32).toString('hex')
  db.prepare('DELETE FROM sessions WHERE expires<=? OR digest=?').run(Date.now(), tokenHash(req))
  db.prepare('INSERT INTO sessions(digest,adminId,homeId,expires) VALUES(?,?,?,?)')
    .run(digest(raw), role === 'admin' ? userId : null, role === 'home' ? userId : null, Date.now() + ttl)
  res.cookie(cookie, raw, { ...cookies(req), maxAge: ttl })
}

export function authenticated(db, req) {
  const user = db.prepare(`
    SELECT CASE WHEN s.homeId IS NULL THEN 'admin' ELSE 'home' END AS role,
      coalesce(s.homeId,s.adminId) AS id, coalesce(h.username,a.username) AS username
    FROM sessions s
    LEFT JOIN homes h ON s.homeId=h.id
    LEFT JOIN admins a ON s.adminId=a.id
    WHERE s.digest=? AND s.expires>?`).get(tokenHash(req), Date.now())
  if (!user) throw expired()
  return user
}

export function admin(req, res, next) {
  access(req.user.role === 'admin')
  next()
}

// A home number also reserves the initial username, even after a profile rename.
export function freeName(db, name, except = 0) {
  check(!db.prepare('SELECT 1 FROM admins WHERE usernameKey=?').get(key(name)) && !db.prepare('SELECT 1 FROM homes WHERE id<>? AND (usernameKey=? OR numberKey=?)')
    .get(except, key(name), key(name)),
  'That home number or username is already in use.', 'ഈ വീട്ടുനമ്പറോ ഉപയോക്തൃനാമമോ നിലവിലുണ്ട്.', 409)
}

export function authRoutes(app, db, serverless=false) {
  const attempts = new Map()
  function limitAttempts(req, res, next) {
    const now = Date.now()
    if(serverless){
      const ip=req.headers['x-nf-client-connection-ip'] || 'unknown'
      db.prepare('DELETE FROM login_limits WHERE expires<=?').run(now)
      const row=db.prepare('INSERT INTO login_limits(ip,attempts,expires) VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET attempts=login_limits.attempts+1 RETURNING attempts').get(ip,now+900000)
      check(row.attempts<=20,'Too many attempts. Try again in 15 minutes.','15 മിനിറ്റിനു ശേഷം വീണ്ടും ശ്രമിക്കുക.',429)
      res.once('finish',()=>{if(res.statusCode<400)db.prepare('UPDATE login_limits SET attempts=greatest(0,attempts-1) WHERE ip=?').run(ip)})
      return next()
    }
    for (const [ip, entry] of attempts) {
      if (entry.expires <= now) attempts.delete(ip)
    }
    const entry = attempts.get(req.ip) ?? { expires: now + 15 * 60 * 1000, count: 0 }
    check(entry.count < 20, 'Too many attempts. Try again in 15 minutes.', 'വളരെയധികം ശ്രമങ്ങൾ. 15 മിനിറ്റിനുശേഷം വീണ്ടും ശ്രമിക്കുക.', 429)
    entry.count++
    attempts.set(req.ip, entry)
    res.on('finish', () => {
      if (res.statusCode < 400) entry.count--
    })
    next()
  }

  app.post('/api/login', limitAttempts, async (req, res) => {
    const { username, password: supplied } = req.body
    check(typeof supplied === 'string' && supplied.length <= 128)
    const login = key(loginName(username))
    const lookup = db.prepare(`SELECT id,passwordHash,'admin' AS role FROM admins WHERE usernameKey=?
      UNION ALL SELECT id,passwordHash,'home' AS role FROM homes WHERE usernameKey=?`)
    const accounts = lookup.all(login,login)
    const valid=[]
    for(const account of accounts.length ? accounts : [null]){
      if(await matchesPassword(supplied,account?.passwordHash))valid.push(account)
    }
    // Legacy accounts with identical credentials must never elevate a family to admin.
    const account=valid.find(row=>row.role==='home') || valid[0]
    transaction(db, () => {
      check(account && lookup.all(login,login).some(row=>row.id===account.id && row.role===account.role && row.passwordHash===account.passwordHash),
        'Incorrect username or password.', 'ഉപയോക്തൃനാമമോ പാസ്‌വേഡോ തെറ്റാണ്.',401)
      const role=account.role
      issue(db, req, res, role, account.id)
    })
    res.json({ ok: true })
  })

  app.post('/api/logout', (req, res) => {
    db.prepare('DELETE FROM sessions WHERE digest=?').run(tokenHash(req))
    res.clearCookie(cookie, cookies(req))
    res.json({ ok: true })
  })

  app.use('/api', (req, res, next) => {
    req.user = authenticated(db, req)
    next()
  })

  app.put('/api/profile', limitAttempts, async (req, res) => {
    const { role, id } = req.user
    const table = role === 'admin' ? 'admins' : 'homes'
    const username = loginName(req.body.username ?? req.user.username)
    access(role==="admin" || username===req.user.username)
    const { currentPassword, password: nextPassword = '' } = req.body
    const { passwordHash } = db.prepare(`SELECT passwordHash FROM ${table} WHERE id=?`).get(id)
    check(typeof currentPassword === 'string' && currentPassword.length <= 128 && await matchesPassword(currentPassword, passwordHash),
      'The current password is incorrect.', 'നിലവിലെ പാസ്‌വേഡ് തെറ്റാണ്.', 400)
    const hash = nextPassword === '' ? passwordHash : await hashPassword(password(nextPassword))
    transaction(db, () => {
      authenticated(db, req)
      if(key(username)!==key(req.user.username))check(!db.prepare('SELECT 1 FROM homes WHERE usernameKey=? OR numberKey=?').get(key(username),key(username)), 'Username already in use.', 'ഈ പേര് ഉപയോഗത്തിലാണ്.',409)
      db.prepare(`UPDATE ${table} SET username=?, usernameKey=?, passwordHash=? WHERE id=?`).run(username, key(username), hash, id)
      db.prepare(`DELETE FROM sessions WHERE ${role}Id=?`).run(id)
      issue(db, req, res, role, id)
    })
    res.json({ ok: true })
  })
}
