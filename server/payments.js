import { access, check, date, found, id, oneOf, text } from './validation.js'
import { transaction } from './database.js'
import { admin } from './auth.js'

function paymentValues(user, body) {
  const kind = oneOf(body.kind, ['due', 'donation'])
  const isAdmin = user.role === 'admin'
  const status = body.status ?? (kind === 'due' ? 'pending' : isAdmin ? 'paid' : 'review')
  if (isAdmin) oneOf(status, kind === 'due' ? ['pending', 'paid'] : ['paid'])
  else access(kind === 'donation' && status === 'review')
  const { amount } = body
  check(typeof amount === 'number' && amount >= 0.01 && amount <= 99999999.99 && /^\d+(?:\.\d{1,2})?$/.test(String(amount)),
    'Enter an amount from ₹0.01 to ₹99,999,999.99 with up to two decimal places.',
    '₹0.01 മുതൽ ₹99,999,999.99 വരെ തുക നൽകുക. രണ്ട് ദശാംശ സ്ഥാനങ്ങൾ വരെ അനുവദനീയമാണ്.')
  const now = new Date().toISOString()
  return {
    kind, status, title: text(body.title, 160, 1), paise: Math.round(amount * 100),
    dueDate: kind === 'due' && body.dueDate ? date(body.dueDate) : '',
    reference: text(body.reference, 250, status === 'review' ? 1 : 0),
    createdAt: now, paidAt: status === 'paid' ? now : '',
  }
}

export function paymentRoutes(app, db) {
  app.post('/api/payments', (req, res) => {
    const values = paymentValues(req.user, req.body)
    const all = req.body.homeId === 'all'
    let homeId
    if (all) access(req.user.role === 'admin' && values.kind === 'due' && values.status === 'pending')
    else if (req.user.role === 'home') {
      homeId = req.user.id
      access(req.body.homeId == null || id(req.body.homeId) === homeId)
    } else homeId = id(req.body.homeId)

    const result = transaction(db, () => {
      if (!all) found(db.prepare('SELECT 1 FROM homes WHERE id=?').get(homeId))
      const homes = all ? db.prepare('SELECT id FROM homes ORDER BY id').all() : [{ id: homeId }]
      check(homes.length, 'Add at least one home first.', 'ആദ്യം ഒരു വീടെങ്കിലും ചേർക്കുക.')
      const insert = db.prepare(`INSERT INTO payments
        (homeId,kind,title,paise,dueDate,reference,status,createdAt,paidAt)
        VALUES ($homeId,$kind,$title,$paise,$dueDate,$reference,$status,$createdAt,$paidAt)`)
      let firstId
      for (const home of homes) {
        const created = insert.run({ ...values, homeId: home.id })
        firstId ??= created.lastInsertRowid
      }
      return { id: firstId, count: homes.length }
    })
    res.status(201).json(result)
  })

  app.put('/api/payments/:id', (req, res) => {
    transaction(db, () => {
      const payment = found(db.prepare('SELECT * FROM payments WHERE id=?').get(id(req.params.id)))
      const { status } = req.body
      if (req.user.role === 'home') {
        access(req.user.id === payment.homeId && payment.kind === 'due' && status === 'review')
        check(payment.status === 'pending', 'This due is no longer pending.', 'ഈ തുക ഇനി കുടിശ്ശികയല്ല.', 409)
      } else {
        oneOf(status, payment.kind === 'due' ? ['paid', 'pending'] : ['paid', 'rejected'])
      }
      let reference = text(req.body.reference ?? payment.reference, 250, status === 'review' ? 1 : 0)
      if (status === 'pending') reference = ''
      const paidAt = status === 'paid' ? payment.paidAt || new Date().toISOString() : ''
      db.prepare('UPDATE payments SET status=?,reference=?,paidAt=? WHERE id=?').run(status, reference, paidAt, payment.id)
    })
    res.json({ ok: true })
  })

  app.delete('/api/payments/:id', admin, (req, res) => {
    found(db.prepare('DELETE FROM payments WHERE id=?').run(id(req.params.id)).changes)
    res.json({ ok: true })
  })

  app.put('/api/settings', admin, (req, res) => {
    const old = db.prepare('SELECT * FROM settings WHERE id=1').get()
    const upiId = text(req.body.upiId ?? old.upiId, 255)
    const note = text(req.body.donationNote ?? old.donationNote, 1000)
    check(!upiId || /^[\w.-]+@[A-Za-z0-9.-]+$/.test(upiId),
      'Enter a valid UPI ID.', 'ശരിയായ UPI ഐഡി നൽകുക.')
    db.prepare('UPDATE settings SET upiId=?, donationNote=? WHERE id=1').run(upiId, note)
    res.json({ ok: true })
  })
}
