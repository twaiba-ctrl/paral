import {ageOn,indiaToday} from '../shared/age.js'
import { access, check, found, id, key, loginName, object, oneOf, password, text } from './validation.js'
import { admin, authenticated, freeName } from './auth.js'
import { hashPassword } from './passwords.js'
import { transaction } from './database.js'

function phone(value) {
  const s = text(value, 40)
  check(!s || (/^\+?[\d ().-]+$/.test(s) && /^\d{7,15}$/.test(s.replace(/\D/g, ''))),
    'Enter a phone number with 7–15 digits.', '7 മുതൽ 15 വരെ അക്കങ്ങളുള്ള ഫോൺ നമ്പർ നൽകുക.')
  return s
}

function extras(db, target, value = {}) {
  const fields = db.prepare('SELECT id,type,options,hidden FROM custom_fields WHERE target=?').all(target)
  const defs = new Map(fields.map(field => [String(field.id), field]))
  const result = {}
  for (const [fieldId, answer] of Object.entries(object(value))) {
    const field = defs.get(fieldId)
    check(field, 'The extra fields changed. Refresh and try again.', 'അധിക വിവരങ്ങൾ മാറിയിട്ടുണ്ട്. പേജ് പുതുക്കി വീണ്ടും ശ്രമിക്കുക.')
    if (field.type === 'checkbox') {
      check(typeof answer === 'boolean')
      result[fieldId] = answer
    } else {
      result[fieldId] = text(answer, 1000)
      if (field.type === 'select' && result[fieldId]) oneOf(result[fieldId], JSON.parse(field.options))
    }
  }
  return JSON.stringify(result)
}

function homeValues(db, body) {
  return {
    name: text(body.name,160,JSON.parse(db.prepare('SELECT removedFields FROM settings').get().removedFields).includes('home'+'.name')?0:1),
    address: text(body.address, 1000),
    ward: text(body.ward),
    phone: phone(body.phone),
    financial: text(body.financial),
    zakat: text(body.zakat),
    extra: extras(db, 'home', body.extra),
  }
}

function memberValues(db, body) {
  const dob=text(body.dob,10)
  if(dob) {
    const date=new Date(dob+'T00:00:00Z')
    check(Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===dob && dob<=indiaToday() && ageOn(dob)<=130,
      'Enter a valid date of birth.', 'ശരിയായ ജനനത്തീയതി നൽകുക.')
  }
  let age = dob ? ageOn(dob) : body.age
  if (age == null || age === '') age = null
  if (typeof age === 'string' && /^\d{1,3}$/.test(age)) age = Number(age)
  check(age === null || (Number.isInteger(age) && age >= 0 && age <= 130),
    'Age must be between 0 and 130.', 'പ്രായം 0 മുതൽ 130 വരെ ആയിരിക്കണം.')
  return {
    homeId: id(body.homeId),
    name: text(body.name,160,JSON.parse(db.prepare('SELECT removedFields FROM settings').get().removedFields).includes('member'+'.name')?0:1),
    age,dob,
    gender: text(body.gender),
    relation: text(body.relation),
    phone: phone(body.phone),
    blood: text(body.blood),
    islamicEducation:text(body.islamicEducation),
    education: text(body.education),
    occupation: text(body.occupation),
    marital: text(body.marital),
    extra: extras(db, 'member', body.extra),
  }
}

function homeAccess(db, user, homeId) {
  access(user.role === 'admin' || user.id === homeId)
  found(db.prepare('SELECT 1 FROM homes WHERE id=?').get(homeId))
}

function fields(db, body, old) {
  const target = oneOf(body.target, ['home', 'member'])
  const type = oneOf(body.type, ['text', 'select', 'checkbox'])
  if (old) check(target === old.target && type === old.type,
    'The field type and target cannot change.', 'ഫീൽഡിന്റെ തരവും വിഭാഗവും മാറ്റാനാകില്ല.')
  const label = text(body.label, 150, 1)
  check(!db.prepare('SELECT 1 FROM custom_fields WHERE target=? AND label=? COLLATE NOCASE AND id<>?').get(target, label, old?.id ?? 0),
    'A field with this name already exists.', 'ഈ പേരിലുള്ള ഒരു ഫീൽഡ് നിലവിലുണ്ട്.', 409)
  let options = []
  if (type === 'select') {
    check(Array.isArray(body.options) && body.options.length >= 1 && body.options.length <= 100,
      'Provide 1–100 options.', '1 മുതൽ 100 വരെ ഓപ്ഷനുകൾ നൽകുക.')
    options = body.options.map(option => text(option, 100, 1))
    check(new Set(options.map(key)).size === options.length, 'Each option must be unique.', 'ഓരോ ഓപ്ഷനും വ്യത്യസ്തമായിരിക്കണം.')
    if (old) {
      const table = target === 'home' ? 'homes' : 'members'
      const used = db.prepare(`SELECT DISTINCT json_extract(extra,?) AS value FROM ${table}`).all(`$."${old.id}"`)
      check(used.every(row => !row.value || options.includes(row.value)),
        'An option in use cannot be removed or renamed.', 'ഉപയോഗത്തിലുള്ള ഓപ്ഷൻ നീക്കാനോ പേര് മാറ്റാനോ കഴിയില്ല.', 409)
    }
  }
  return { target, type, label, options: JSON.stringify(options) }
}

export const paymentField = f => !!f.adminOnly || /\bpaid\b|payment status|പണമടവ്|അടച്ചത്|അടച്ച തുക/i.test(f.label)
function protectFields(db,req,target,old){
  if(req.user.role!=='home'||!req.body.extra)return
  for(const f of db.prepare('SELECT * FROM custom_fields WHERE target=? AND hidden=0').all(target).filter(paymentField)){
    const before=JSON.parse(old?.extra||'{}')[f.id] ?? (f.type==='checkbox'?false:'')
    const after=req.body.extra[f.id] ?? (f.type==='checkbox'?false:'')
    access(before===after)
  }
}
function preserveHidden(db,target,body,old) {
  const previous=JSON.parse(old?.extra||'{}')
  if(body.extra!==undefined)object(body.extra)
  if(body.extra)for(const f of db.prepare('SELECT id FROM custom_fields WHERE target=? AND hidden=1').all(target)){
    if(Object.hasOwn(previous,f.id))body.extra[f.id]=previous[f.id]
    else delete body.extra[f.id]
  }
  for(const field of JSON.parse(db.prepare('SELECT removedFields FROM settings').get().removedFields)){
    const [scope,key]=field.split('.')
    if(scope===target && old){body[key]=old[key];if(target==='member'&&key==='age')body.dob=old.dob}
  }
  return body
}
export function directoryRoutes(app, db) {
  app.post('/api/homes', admin, async (req, res) => {
    const number = loginName(req.body.number)
    const username = loginName(req.body.username || number)
    const passwordHash = await hashPassword(password(req.body.password))
    const newId = transaction(db, () => {
      authenticated(db, req)
      freeName(db, number)
      freeName(db, username)
      const data = homeValues(db, preserveHidden(db,'home',req.body))
      return db.prepare(`INSERT INTO homes
        (number,numberKey,name,address,ward,phone,financial,zakat,extra,username,usernameKey,passwordHash)
        VALUES ($number,$numberKey,$name,$address,$ward,$phone,$financial,$zakat,$extra,$username,$usernameKey,$passwordHash)`)
        .run({ ...data, number, numberKey: key(number), username, usernameKey: key(username), passwordHash }).lastInsertRowid
    })
    res.status(201).json({ id: newId })
  })

  app.put('/api/homes/:id', async (req, res) => {
    const homeId = id(req.params.id)
    const isAdmin = req.user.role === 'admin'
    access(isAdmin || (req.user.id === homeId && !req.body.password))
    const hash = req.body.password ? await hashPassword(password(req.body.password)) : null
    transaction(db, () => {
      authenticated(db, req)
      const old = found(db.prepare('SELECT * FROM homes WHERE id=?').get(homeId))
      protectFields(db,req,"home",old)
      const body = { ...old, extra: JSON.parse(old.extra), ...req.body }
      preserveHidden(db,"home",body,old)
      if(!isAdmin){access(body.financial===old.financial && body.zakat===old.zakat && body.username===old.username)}
      const number = loginName(body.number)
      access(isAdmin || number === old.number)
      const renumbered = old.number !== number && old.usernameKey === old.numberKey
      const username = renumbered ? number : old.username
      freeName(db, number, homeId)
      db.prepare(`UPDATE homes SET number=$number,numberKey=$numberKey,name=$name,address=$address,ward=$ward,
        phone=$phone,financial=$financial,zakat=$zakat,extra=$extra,username=$username,usernameKey=$usernameKey,
        passwordHash=coalesce($hash,passwordHash) WHERE id=$homeId`)
        .run({ ...homeValues(db, body), number, numberKey: key(number), username, usernameKey: key(username), hash, homeId })
      if (hash || username !== old.username) db.prepare('DELETE FROM sessions WHERE homeId=?').run(homeId)
    })
    res.json({ ok: true })
  })

  app.delete('/api/homes/:id', admin, (req, res) => {
    found(db.prepare('DELETE FROM homes WHERE id=?').run(id(req.params.id)).changes)
    res.json({ ok: true })
  })

  app.post('/api/members', (req, res) => {
    protectFields(db,req,"member",null)
    const data = memberValues(db, preserveHidden(db,'member',req.body))
    homeAccess(db, req.user, data.homeId)
    const result = db.prepare(`INSERT INTO members
      (homeId,name,age,dob,gender,relation,phone,blood,islamicEducation,education,occupation,marital,extra)
      VALUES ($homeId,$name,$age,$dob,$gender,$relation,$phone,$blood,$islamicEducation,$education,$occupation,$marital,$extra)`).run(data)
    res.status(201).json({ id: result.lastInsertRowid })
  })

  app.put('/api/members/:id', (req, res) => {
    const memberId = id(req.params.id)
    const old = found(db.prepare('SELECT * FROM members WHERE id=?').get(memberId))
    homeAccess(db, req.user, old.homeId)
    protectFields(db,req,"member",old)
    const data = memberValues(db, preserveHidden(db,'member',{ ...old, extra: JSON.parse(old.extra), ...req.body },old))
    homeAccess(db, req.user, data.homeId)
    db.prepare(`UPDATE members SET homeId=$homeId,name=$name,age=$age,dob=$dob,gender=$gender,relation=$relation,phone=$phone,
      blood=$blood,islamicEducation=$islamicEducation,education=$education,occupation=$occupation,marital=$marital,extra=$extra WHERE id=$memberId`)
      .run({ ...data, memberId })
    res.json({ ok: true })
  })

  app.delete('/api/members/:id', (req, res) => {
    const memberId = id(req.params.id)
    const old = found(db.prepare('SELECT homeId FROM members WHERE id=?').get(memberId))
    homeAccess(db, req.user, old.homeId)
    db.prepare('DELETE FROM members WHERE id=?').run(memberId)
    res.json({ ok: true })
  })

  app.post('/api/fields', admin, (req, res) => {
    const result = db.prepare('INSERT INTO custom_fields(target,type,label,options) VALUES ($target,$type,$label,$options)')
      .run(fields(db, req.body))
    res.status(201).json({ id: result.lastInsertRowid })
  })

  app.put('/api/fields/builtin',admin,(req,res)=>{
    const {target,key,removed}=req.body
    const keys={home:['name','ward','address','phone','financial','zakat'],member:['name','age','gender','phone','marital','blood','occupation','relation','education','islamicEducation']}
    check(keys[target]?.includes(key) && typeof removed==='boolean')
    const hidden=new Set(JSON.parse(db.prepare('SELECT removedFields FROM settings WHERE id=1').get().removedFields))
    if(removed)hidden.add(target+'.'+key)
    else hidden.delete(target+'.'+key)
    db.prepare('UPDATE settings SET removedFields=? WHERE id=1').run(JSON.stringify([...hidden]))
    res.json({ok:true})
  })
  app.put('/api/fields/:id/visibility',admin,(req,res)=>{
    check(typeof req.body.hidden==='boolean')
    found(db.prepare('UPDATE custom_fields SET hidden=? WHERE id=?').run(Number(req.body.hidden),id(req.params.id)).changes)
    res.json({ok:true})
  })
  app.put('/api/fields/:id', admin, (req, res) => {
    const fieldId = id(req.params.id)
    const old = found(db.prepare('SELECT * FROM custom_fields WHERE id=?').get(fieldId))
    const { label, options } = fields(db, { ...old, options: JSON.parse(old.options), ...req.body }, old)
    db.prepare('UPDATE custom_fields SET label=$label,options=$options WHERE id=$fieldId')
      .run({ label, options, fieldId })
    res.json({ ok: true })
  })

  app.delete('/api/fields/:id', admin, (req, res) => {
    const fieldId = id(req.params.id)
    transaction(db, () => {
      const field = found(db.prepare('DELETE FROM custom_fields WHERE id=? RETURNING target').get(fieldId))
      const table = field.target === 'home' ? 'homes' : 'members'
      db.prepare(`UPDATE ${table} SET extra=json_remove(extra,?)`).run(`$."${fieldId}"`)
    })
    res.json({ ok: true })
  })
}
