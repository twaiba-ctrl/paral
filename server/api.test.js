import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { createApp } from './app.js'

const manager = { role: 'admin', username: 'paRal', password: '4776' }
const family = { role: 'home', username: 'h-101', password: 'abcd' }
const house = { number: 'H-101', name: 'പരീക്ഷണം', password: family.password }

async function database(t, migrateLater=false) {
  const directory = mkdtempSync(join(tmpdir(), 'paral-test-'))
  let databaseUrl
  async function migrate(){
    const {postgresClient}=await import('../cloud/client.js')
    const {initialize}=await import('../cloud/init.js')
    const cluster=new URL(process.env.PARAL_TEST_CLUSTER)
    assert.equal(cluster.hostname,'127.0.0.1')
    const db=postgresClient(cluster.href)
    await db.connect()
    const name='test_'+crypto.randomUUID().replaceAll('-','')
    try{await db.query('CREATE DATABASE '+name)}finally{await db.end()}
    cluster.pathname='/'+name
    databaseUrl=cluster.href
    await initialize(databaseUrl,{source:join(directory,'mahallu.sqlite')})
  }
  if(process.env.PARAL_TEST_CLUSTER && !migrateLater){
    const seed=await createApp(directory)
    seed.close()
    await migrate()
  }
  let service, server, url
  async function start() {
    service = await createApp(directory,undefined,databaseUrl)
    server = service.app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = `http://127.0.0.1:${server.address().port}`
  }
  async function stop() {
    await new Promise(resolve => server.close(resolve))
    service.close()
  }
  await start()
  t.after(async () => {
    await stop()
    rmSync(directory, { recursive: true, force: true })
  })

  function client() {
    let cookie = ''
    async function request(method, path, body, expected, extra = {}) {
      const response = await fetch(url + '/api' + path, {
        method, body: body == null ? undefined : JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Cookie: cookie, ...extra },
      })
      const updated = response.headers.get('set-cookie')
      if (updated) {
        assert.match(updated, /HttpOnly/)
        assert.match(updated, /SameSite=Lax/)
        cookie = updated.split(';')[0]
      }
      if (response.headers.get('Content-Type') === 'image/webp') {
        assert.equal(response.status, expected)
        return Buffer.from(await response.arrayBuffer())
      }
      const data = await response.json()
      assert.ok([expected].flat().includes(response.status), `${method} ${path}: ${response.status} ${JSON.stringify(data)}`)
      if (expected >= 400) {
        assert.ok(data.error)
        assert.match(data.ml, /[\u0d00-\u0d7f]/)
      }
      return data
    }
    return {
      request,
      async poll(tag, expected = 200) {
        const response = await fetch(url + '/api/state', {
          headers: { Cookie: cookie, 'If-None-Match': tag, 'Cache-Control': 'no-cache' },
        })
        assert.equal(response.status, expected)
        if (expected === 304) assert.equal(await response.text(), '')
        else await response.json()
        return response.headers.get('etag')
      },
      login: (body, status = 200) => request('POST', '/login', body, status),
      state: (status = 200) => request('GET', '/state', null, status),
      add: (path, body, status = 201) => request('POST', '/' + path, body, status),
      set: (path, body, status = 200) => request('PUT', '/' + path, body, status),
      delete: (path, status = 200) => request('DELETE', '/' + path, {}, status),
    }
  }
  const admin = client()
  await admin.login(manager)
  return { admin, home: client(), client, migrate:async()=>{await stop();await migrate();await start()}, restart: async () => { await stop(); await start() } }
}

test('masjid details persist independently of payment settings and require an administrator',async t=>{
  const {admin,home,restart}=await database(t)
  await admin.add('homes',house)
  await home.login(family)
  const details={masjidName:'പരൾ മസ്ജിദ്',registrationNumber:'REG/001',officeAddress:'Paral',officePhone:'+91 9876543210',officeEmail:'office@example.org'}
  await home.set('settings/masjid',details,403)
  await admin.set('settings/masjid',details)
  await admin.set('settings/masjid',{...details,masjidName:' '},400)
  await admin.set('settings/masjid',{...details,officePhone:'unknown'},400)
  await admin.set('settings/masjid',{...details,officeEmail:'invalid'},400)
  await admin.set('settings',{upiId:'test@bank',donationNote:'Office'})
  await restart()
  assert.deepEqual((await admin.state()).settings.masjid,details)
  assert.equal((await home.state()).settings.masjid,undefined)
})

test('personal conversations are private, persistent and mark incoming messages read', async t => {
  const {admin,home,client,restart}=await database(t)
  const {id}=await admin.add('homes',house)
  const other=client()
  await admin.add('homes',{...house,number:'H-102'})
  await home.login(family)
  await other.login({...family,username:'H-102'})
  const thread='chats/'+id
  const {id:first}=await home.add(thread,{body:'Hello office'})
  assert.equal((await admin.state()).conversations[0].unread,1)
  await other.request('GET','/'+thread,null,403)
  await other.add(thread,{body:'Hello'},403)
  await other.set(thread+'/read',{through:first},403)
  assert.deepEqual((await other.state()).conversations,[])
  await admin.set(thread+'/read',{through:first})
  await admin.add(thread,{body:'Hello family'})
  await restart()
  const page=await home.request('GET','/'+thread,null,200)
  assert.deepEqual(page.messages.map(m=>m.body),['Hello office','Hello family'])
  assert.equal((await home.state()).conversations[0].unread,1)
  assert.equal((await admin.state()).conversations[0].unread,0)
})

test('hiding and editing a field preserves its answers through household edits', async t=>{
  const {admin,home}=await database(t)
  const {id:field}=await admin.add('fields',{target:'home',type:'text',label:'Committee'})
  const {id}=await admin.add('homes',{...house,extra:{[field]:'Treasurer'}})
  await home.login(family)
  const path='fields/'+field
  await home.set(path+'/visibility',{hidden:true},403)
  await admin.set(path+'/visibility',{hidden:true})
  await admin.set(path,{label:'Committee role'})
  const state=await home.state()
  assert.deepEqual(state.fields,[])
  assert.deepEqual(state.homes[0].extra,{})
  assert.equal((await admin.state()).hiddenFields[0].label,'Committee role')
  await home.set('homes/'+id,{ward:'2',extra:{[field]:'Changed'}})
  await admin.set(path+'/visibility',{hidden:false})
  assert.equal((await home.state()).homes[0].extra[field],'Treasurer')
})

test('polling skips unchanged data and revalidates identity, writes, logout and restart', async t => {
  const { admin, home, client, restart } = await database(t)
  const homeId = (await admin.add('homes', house)).id
  await home.login(family)
  const adminTag = await admin.poll('')
  assert.ok(adminTag)
  assert.equal(await admin.poll(adminTag, 304), adminTag)
  await client().poll(adminTag, 401)
  const homeTag = await home.poll(adminTag)
  assert.notEqual(adminTag, homeTag)
  assert.equal(await home.poll(homeTag, 304), homeTag)
  await home.set(`homes/${homeId}`, { name: 'Resubmitted' })
  const updated = await admin.poll(adminTag)
  assert.notEqual(updated, adminTag)
  assert.notEqual(await home.poll(homeTag), homeTag)
  await restart()
  const restarted = await admin.poll(updated)
  assert.notEqual(updated, restarted)
  await admin.request('POST', '/logout', {}, 200)
  await admin.poll(restarted, 401)
})

test('sign-in, origin checks, session revocation and persistence across restarts', async t => {
  const { admin, home, client, restart } = await database(t)
  await home.state(401)
  await home.login({ ...manager, password: 'wrong' }, 401)
  await home.login({username:manager.username,password:manager.password})
  assert.equal((await home.state()).user.role,'admin')
  await admin.request('POST', '/logout', {}, 403, { Origin: 'https://other.invalid' })
  const state = await admin.state()
  assert.deepEqual(state.user, { id: 1, username: 'paral', role: 'admin' })
  assert.equal(state.homes.length, 0)
  const another = client()
  await another.login(manager)
  await admin.set('profile', { username: 'office', currentPassword: 'wrong' }, 400)
  await admin.set('profile', { username: 'office', currentPassword: manager.password, password: 'newpassword' })
  await another.state(401)
  await restart()
  assert.equal((await admin.state()).user.username, 'office')
  await admin.request('POST', '/logout', {}, 200)
  await admin.state(401)
  await admin.login(manager, 401)
  await admin.login({ ...manager, username: 'OFFICE', password: 'newpassword' })
})

test('household & member isolation, validation, profile changes and password reset', async t => {
  const { admin, home } = await database(t)
  await admin.add('homes', { ...house, password: '123' }, 400)
  const a = (await admin.add('homes', house)).id
  await admin.add('homes', { ...house, number: 'h-101' }, 409)
  const b = (await admin.add('homes', { ...house, number: 'H-102', name: 'South' })).id
  await home.login(family)
  const original = await home.state()
  assert.equal(original.homes.length, 1)
  assert.equal(original.homes[0].name, house.name)
  assert.doesNotMatch(JSON.stringify(original), /password|usernameKey|numberKey/i)
  await home.add('homes', house, 403)
  await home.set(`homes/${a}`, { number: 'H-333' }, 403)
  await home.set(`homes/${a}`, { password: 'abcd' }, 403)
  await home.set(`homes/${b}`, { name: 'Other' }, 403)
  await home.delete(`homes/${a}`, 403)
  await home.set(`homes/${a}`, { phone: '123' }, 400)
  await home.set(`homes/${a}`, { phone: '+91 (12345) 67890', financial: 'Zakat' },403)
  await admin.set(`homes/${a}`, {financial:'Zakat'})
  await home.add('members', { homeId: b, name: 'Other' }, 403)
  await home.add('members', { homeId: a, name: 'Baby', age: -1 }, 400)
  const newborn = (await home.add('members', { homeId: a, name: 'Baby', age: 0 })).id
  const other = (await admin.add('members', { homeId: b, name: 'Parent' })).id
  await home.set(`members/${newborn}`, { homeId: b }, 403)
  await home.set(`members/${other}`, { homeId: a }, 403)
  await home.delete(`members/${other}`, 403)
  await home.set(`members/${newborn}`, { relation: 'Child' })
  assert.equal((await home.state()).members.length, 1)
  const master = await admin.state()
  assert.equal(master.members[0].age, 0)
  assert.equal(master.members[0].relation, 'Child')
  assert.equal(master.members[1].age, '')
  assert.equal(master.homes.find(item => item.id === a).financial, 'Zakat')
  await home.set('profile', { username: 'h-102', currentPassword: family.password }, 403)
  await home.set('profile', { username: 'H-101', currentPassword: family.password })
  await home.set(`homes/${a}`, { ward: 'East' })
  assert.equal((await home.state()).user.username, 'H-101')
  await admin.set(`homes/${a}`, { number: 'H-222' })
  await home.state(401)
  await home.login({ ...family, username: 'H-222' })
  await home.set('profile', { username: 'H-222', currentPassword: family.password, password: 'newfamily' })
  await home.login(family, 401)
  await home.login({ ...family, username: 'H-222', password: 'newfamily' })
  await admin.set(`homes/${a}`, { number: 'H-999', password: 'reset' })
  await home.state(401)
  await home.login({ ...family, username: 'H-999', password: 'reset' })
  assert.equal((await home.state()).homes[0].number, 'H-999')
  await admin.delete(`homes/${a}`)
  await home.state(401)
  assert.deepEqual((await admin.state()).members.map(item => item.id), [other])
})

test('typed extra fields round-trip and prevent invalid schema changes', async t => {
  const { admin, home } = await database(t)
  const homeId = (await admin.add('homes', house)).id
  await home.login(family)
  const select = { target: 'member', label: 'Role', type: 'select', options: ['Secretary', 'Other'] }
  await home.add('fields', select, 403)
  const role = (await admin.add('fields', select)).id
  await admin.add('fields', select, 409)
  const pension = (await admin.add('fields', { target: 'home', label: 'Pension', type: 'checkbox' })).id
  const info = (await admin.add('fields', { target: 'home', label: 'Details', type: 'text' })).id
  await home.set(`homes/${homeId}`, { extra: { [role]: 'Other' } }, 400)
  await home.set(`homes/${homeId}`, { extra: { [pension]: 'yes' } }, 400)
  await home.set(`homes/${homeId}`, { extra: { [pension]: true, [info]: 'Notes' } })
  await home.add('members', { name: 'A', homeId, extra: { [role]: 'Unknown' } }, 400)
  await home.add('members', { name: 'A', homeId, extra: { [role]: 'Secretary' } })
  await admin.set(`fields/${role}`, { options: ['No'] }, 409)
  await admin.set(`fields/${role}`, { options: ['Secretary', 'Other', 'Treasurer'] })
  assert.equal((await home.state()).fields[0].options.length, 3)
  await admin.delete(`fields/${role}`)
  await admin.delete(`fields/${pension}`)
  const state = await admin.state()
  assert.deepEqual(state.members[0].extra, {})
  assert.deepEqual(state.homes[0].extra, { [info]: 'Notes' })
})

test('programme and notice publication, poster validation and access control', async t => {
  const { admin, home, client } = await database(t)
  await admin.add('homes', house)
  await home.login(family)
  const notice = { kind: 'notice', title: 'Community day', description: 'Details' }
  await home.add('events', notice, 403)
  await admin.add('events', { ...notice, poster: 'data:image/png;base64,AAA=' }, 400)
  const png = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#16ba99' } }).png().toBuffer()
  const eventId = (await admin.add('events', { ...notice, poster: 'data:image/png;base64,' + png.toString('base64') })).id
  const published = (await home.state()).events[0]
  assert.equal(published.title, notice.title)
  assert.match(published.poster, /^\/api\/posters\//)
  const path = published.poster.slice(4)
  await client().request('GET', path, null, 401)
  const data = await home.request('GET', path, null, 200)
  assert.equal((await sharp(data).metadata()).format, 'webp')
  await admin.set(`events/${eventId}`, { ...published, title: 'Updated' })
  assert.equal((await home.state()).events[0].poster, published.poster)
  await admin.set(`events/${eventId}`, { poster: '' })
  await home.request('GET', path, null, 404)
})

test('food token limits, duplicate submissions, deadline, redemption and cascades', async t => {
  const { admin, home, client } = await database(t)
  const homeId = (await admin.add('homes', house)).id
  await home.login(family)
  const other = client()
  await admin.add('homes', { ...house, number: 'H-103' })
  await other.login({ ...family, username: 'H-103' })
  const event = { kind: 'event', title: 'Dinner', date: '2099-01-01', time: '18:30',
    food: true, deadline: '2099-01-01T12:00', per: 'member', limit: 2 }
  await admin.add('events', { ...event, date: '2099-02-29' }, 400)
  await admin.add('events', { ...event, deadline: '2099-01-01T18:31' }, 400)
  const eventId = (await admin.add('events', event)).id
  await home.add('tokens', { eventId, count: 1 }, 400)
  await home.add('members', { homeId, name: 'Four', age: 4 })
  await home.add('members', { homeId, name: 'Unknown' })
  await home.add('tokens', { eventId, count: 1 }, 400)
  const adult=await home.add('members', { homeId, name: 'One', age: 37 })
  await home.add('members', { homeId, name: 'Two', age: 5 })
  await home.add('tokens', { eventId, count: 5 }, 400)
  await admin.add('tokens', { eventId, count: 1 }, 403)
  const pass = (await home.add('tokens', { eventId, count: 4 })).id
  await home.set('members/'+adult.id,{age:4})
  assert.equal((await home.state()).tokens[0].eligibleMembers,1)
  assert.equal((await home.state()).homes[0].eligibleMembers,1)
  await home.add('tokens', { eventId, count: 1 }, 409)
  await home.add('members',{homeId,name:'New adult',dob:'1990-01-01'})
  await home.add('members',{homeId,name:'New child',age:5})
  assert.equal((await home.state()).tokens[0].eligibleMembers,3)
  assert.equal((await home.state()).tokens[0].count,6)
  await home.set(`tokens/${pass}`, { redeemed: true }, 403)
  await admin.set(`tokens/${pass}`, { redeemed: true })
  assert.equal((await home.state()).tokens[0].redeemed, true)
  assert.equal((await other.state()).tokens.length, 0)
  await admin.set(`events/${eventId}`, { food: false })
  assert.equal((await home.state()).tokens[0].count, 6)
  await other.add('tokens', { eventId, count: 1 }, 409)
  await admin.set(`events/${eventId}`, { food: true, per: 'home', deadline: '2000-01-01T00:00' })
  await other.add('tokens', { eventId, count: 1 }, 409)
  await admin.set(`events/${eventId}`, { deadline: event.deadline })
  await other.add('tokens', { eventId, count: 3 }, 400)
  const second=(await other.state()).homes[0].id
  await other.add('members',{homeId:second,name:'Parent',age:28})
  await other.add('tokens', { eventId, count: 2 },400)
  await other.add('tokens', { eventId, count: 1 })
  assert.equal((await admin.state()).tokens.length, 2)
  await admin.delete(`events/${eventId}`)
  assert.equal((await admin.state()).tokens.length, 0)
})

test('dues, review, donation history and payment settings', async t => {
  const { admin, home } = await database(t)
  const homeId = (await admin.add('homes', house)).id
  await home.login(family)
  const other = (await admin.add('homes', { ...house, number: 'H-102' })).id
  await home.set('settings', { upiId: 'abc@upi' }, 403)
  await admin.set('settings', { upiId: 'malformed' }, 400)
  await admin.set('settings', { upiId: 'abc@upi' })
  const due = { homeId: 'all', kind: 'due', title: 'Annual', amount: 1000.27, dueDate: '2027-01-01' }
  await home.add('payments', due, 403)
  await admin.add('payments', { ...due, amount: 1.001 }, 400)
  assert.equal((await admin.add('payments', due)).count, 2)
  const state = await home.state()
  assert.equal(state.settings.upiId, 'abc@upi')
  assert.equal(state.payments.length, 1)
  assert.equal(state.payments[0].amount, due.amount)
  const payment = `payments/${state.payments[0].id}`
  const review = { status: 'review', reference: 'TX123' }
  await home.set(payment, { status: 'paid' }, 403)
  await home.set(payment, { status: 'review' }, 400)
  await home.set(payment, review)
  await home.set(payment, review, 409)
  await admin.set(payment, { status: 'pending' })
  await home.set(payment, review)
  await admin.set(payment, { status: 'paid' })
  const paid = (await home.state()).payments[0]
  assert.equal(paid.reference, review.reference)
  assert.ok(paid.paidAt)
  const donation = { homeId, title: 'Fund', amount: 75, kind: 'donation', ...review }
  await home.add('payments', { ...donation, reference: '' }, 400)
  await home.add('payments', { ...donation, homeId: other }, 403)
  await home.add('payments', { ...donation, status: 'paid' }, 403)
  const donated = (await home.add('payments', donation)).id
  await admin.set(`payments/${donated}`, { status: 'rejected' })
  assert.equal((await home.state()).payments[0].status, 'rejected')
  await admin.delete(`homes/${homeId}`)
  assert.deepEqual((await admin.state()).payments.map(value => value.homeId), [other])
})


test('private import preserves two households, original logins, dues and pass IDs', {skip:!process.env.PARAL_TEST_CLUSTER}, async t=>{
  const {admin,home,client,migrate}=await database(t,true)
  const a=(await admin.add('homes',house)).id
  const b=(await admin.add('homes',{...house,number:'H-202',password:'other-secret'})).id
  await home.login(family)
  const retired=(await admin.add('homes',{...house,number:'H-999'})).id
  await admin.delete('homes/'+retired)
  await home.add('members',{homeId:a,name:'Sample adult',age:32})
  const event=(await admin.add('events',{kind:'event',title:'Import test',date:'2099-01-01',time:'18:30',food:true,limit:1,per:'home',deadline:'2099-01-01T12:00'})).id
  await admin.add('payments',{homeId:a,kind:'due',title:'Test due',amount:25,dueDate:'2099-01-01'})
  await home.add('tokens',{eventId:event,count:1})
  const before=await admin.state()
  await migrate()
  await home.state(401)
  await admin.login(manager)
  await home.login(family)
  const other=client()
  await other.login({username:'H-202',password:'other-secret'})
  const after=await admin.state()
  for(const key of ['homes','members','payments','tokens','events'])assert.deepEqual(after[key],before[key])
  assert.deepEqual((await home.state()).homes.map(h=>h.id),[a])
  const isolated=await other.state()
  assert.deepEqual(isolated.homes.map(h=>h.id),[b])
  assert.deepEqual(isolated.payments,[])
  assert.deepEqual(isolated.tokens,[])
  await other.set('homes/'+a,{name:'Wrong house'},403)
  const scan={eventId:event,qrCode:after.tokens[0].qrCode}
  const attempts=await Promise.all([1,2].map(()=>admin.add('tokens/scan',scan,[200,409])))
  assert.equal(attempts.filter(response=>response.ok).length,1)
  assert.equal(attempts.filter(response=>response.error).length,1)
  assert.ok((await admin.add('homes',{...house,number:'H-303'})).id>retired)
})
