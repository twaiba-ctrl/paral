import {PDFDocument} from 'pdf-lib'
import {DatabaseSync} from 'node:sqlite'
import {execFileSync} from 'node:child_process'
import sharp from 'sharp'
// Run after npm run build. Uses a disposable database and separate browser sessions.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createApp } from '../server/app.js'

const root = await mkdtemp(join(tmpdir(), 'pjm-events-'))
const { app, close } = await createApp(root)
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const baseURL = 'http://127.0.0.1:' + server.address().port
const errors = []
let browser
const button = (container, name) => container.getByRole('button', { name, exact:true })
const click = (container, name) => button(container, name).click()
const sheet = page => page.getByRole('dialog')
const nav = (page, name) => page.locator('button[aria-label="' + name + '"]:visible').first().click()
const noOverflow = async page => {
  assert.deepEqual(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('.dialog,.sheet-content,.card')]
    .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)), [])
}
async function login(admin) {
  const page = await browser.newPage({ baseURL, viewport:{width:1350, height:860} })
  page.setDefaultTimeout(9000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 400 && !response.url().endsWith('/api/state')) {
      errors.push(response.status() + ' ' + response.url())
    }
  })
  await page.goto('/')
  await page.fill('#username', admin ? 'paral' : 'H-101')
  await page.fill('#password', admin ? '4776' : 'family1')
  await click(page, 'Sign in')
  await page.locator('#username').waitFor({state:'hidden'})
  return page
}

async function seedHome(page) {
  const post = async (route, data) => {
    const response = await page.request.post('/api/' + route, {data})
    assert.ok(response.ok(), await response.text())
    return response.json()
  }
  const { id:homeId } = await post('homes', { number:'H-101', name:'Lake House', password:'family1' })
  await post('members', { homeId, name:'Family member', age:6 })
  await post('members', { homeId, name:'Younger child', age:4 })
}

async function publish(page) {
  await nav(page, 'Events & notices')
  await click(page, 'New notice')
  await sheet(page).getByLabel('Title').fill('Collection reminder')
  await sheet(page).getByLabel('Message').fill('Please collect your receipt.')
  await click(sheet(page), 'Publish to all homes')
  await page.getByText('Collection reminder', {exact:true}).first().waitFor()
  await click(page, 'Edit Collection reminder')
  await sheet(page).getByLabel('Message').fill('Please collect your receipt at the office.')
  await click(sheet(page), 'Save changes')
  await page.getByText('Please collect your receipt at the office.', {exact:true}).waitFor()
  await click(page, 'New event')
  const form = sheet(page)
  const year = new Date().getFullYear() + 1
  await form.getByLabel('Title').fill('Community dinner')
  await form.locator('[type=date]').fill(year + '-03-15')
  await form.locator('[type=time]').fill('19:00')
  await form.getByLabel('Venue').fill('Community hall')
  await form.getByLabel('Description').fill('A meal together.')
  await form.locator('[type=file]').setInputFiles('public/logo.jpg')
  await form.locator('.ev-preview img').waitFor()
  await form.getByRole('switch').check()
  await form.getByLabel('Token limit').fill('3')
  await form.getByLabel('Limit applies').selectOption('member')
  await form.locator('[type=datetime-local]').last().fill(year + '-03-14T17:00')
  await form.getByLabel('Food type or notes').fill('Vegetarian')
  await click(form, 'Publish to all homes')
  await page.getByText('Community dinner', {exact:true}).first().waitFor()
  await nav(page, 'Food tokens')
  await page.getByText('No requests yet', {exact:true}).waitFor()
}

async function apply(page) {
  await nav(page, 'Events & notices')
  await page.setViewportSize({width:360,height:766})
  await page.getByText('Please collect your receipt at the office.', {exact:true}).waitFor()
  await noOverflow(page)
  await click(page.locator('.ev-card').filter({hasText:'Community dinner'}), 'Details')
  const form = sheet(page)
  const download = page.waitForEvent('download')
  await form.getByRole('link', {name:'Download poster'}).click()
  const poster = await download
  assert.match(poster.suggestedFilename(), /\.webp$/)
  assert.equal((await readFile(await poster.path())).toString('ascii',8,12),'WEBP')
  await click(form, 'Apply for food token')
  const count = page.locator('#token-count')
  await count.waitFor()
  await form.getByText('Members aged 5+ · 1').waitFor()
  assert.equal(await count.getAttribute('max'), '3')
  await count.fill('4')
  await click(form, 'Submit request')
  await page.locator('.toast.error').waitFor()
  await count.fill('2')
  await click(form, 'Submit request')
  await page.locator('.ev-pass').waitFor()
  assert.deepEqual(await page.locator('.ev-pass-count strong').allTextContents(), ['H-101','2'])
  await click(form, 'Switch to Malayalam')
  await form.getByText('സ്ഥിരീകരിച്ചു', {exact:true}).waitFor()
  await noOverflow(page)
  await click(form, 'Switch to English')
  await page.evaluate(() => { window.print = () => { window.printedText = document.querySelector('#printable').textContent } })
  await click(form, 'Print pass')
  assert.match(await page.evaluate(() => window.printedText), /H-101/)
  assert.match(await page.evaluate(() => window.printedText), /Members aged 5+ · 1/)
}

async function redeem(page, family) {
  const row = page.locator('.ev-table tbody tr')
  await row.getByText('H-101').waitFor({timeout:15000})
  assert.deepEqual(await page.locator('.ev-metrics strong').allTextContents(), ['2', '1', '0'])
  await page.getByLabel('Sort by').selectOption('home')
  await page.getByRole('searchbox').fill('Lake')
  const download = page.waitForEvent('download')
  await click(page, 'Export CSV')
  const csv = await readFile(await (await download).path(), 'utf8')
  assert.match(csv, /"H-101","Lake House","2"/)
  assert.match(csv, /"Total"/)
  await page.setViewportSize({width:360,height:766})
  await noOverflow(page)
  await click(page, 'Switch to Malayalam')
  await page.locator('.ev-metrics').getByText('ആകെ ടോക്കണുകൾ').waitFor()
  await noOverflow(page)
  await click(page, 'Switch to English')
  const snapshot=await (await family.request.get('/api/state')).json()
  assert.equal('qrCode' in snapshot.tokens[0],false)
  assert.equal(await family.getByRole('button',{name:/Download QR/}).count(),0)
  const testDb=new DatabaseSync(join(root,'mahallu.sqlite'))
  const eventId=snapshot.tokens[0].eventId
  for(let n=2;n<=11;n++){
    const h=testDb.prepare(`INSERT INTO homes(number,numberKey,name,address,ward,phone,financial,zakat,extra,username,usernameKey,passwordHash)
      SELECT ?,?,?,'','','','','','{}',?,?,passwordHash FROM homes WHERE id=1`).run('T-'+n,'t-'+n,'PDF test '+n,'T-'+n,'t-'+n).lastInsertRowid
    testDb.prepare("INSERT INTO food_tokens(eventId,homeId,count,createdAt,number,qrCode) VALUES(?,?,1,?,?, 'PJM1:'||lower(hex(randomblob(24))))").run(eventId,h,new Date().toISOString(),n)
  }
  testDb.close()
  await page.locator('.ev-metrics strong').nth(1).getByText('11',{exact:true}).waitFor({timeout:15000})
  const bulk=page.waitForEvent('download',{timeout:90000})
  await click(page,'Download all passes · A4 PDF')
  const pdfPath=join(root,'passes.pdf')
  await (await bulk).saveAs(pdfPath)
  const pdf=await PDFDocument.load(await readFile(pdfPath))
  assert.equal(pdf.getPageCount(),2)
  for(const p of pdf.getPages()){
    assert.ok(Math.abs(p.getWidth()-595.28)<0.1 && Math.abs(p.getHeight()-841.89)<0.1)
  }
  execFileSync('pdftoppm',['-f','1','-l','1','-singlefile','-scale-to','1684','-png',pdfPath,join(root,'page')])
  const png=await sharp(join(root,'page.png')).extract({left:32,top:32,width:560,height:325}).png().toBuffer()
  const cleanupDb=new DatabaseSync(join(root,'mahallu.sqlite'))
  cleanupDb.exec('DELETE FROM food_tokens WHERE number>1')
  cleanupDb.close()
  // Feed the exported QR image through the same video element and frame decoder used on a phone.
  await page.evaluate(async base64=>{
    const image=new Image();image.src='data:image/png;base64,'+base64;await image.decode()
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0)
    navigator.mediaDevices.getUserMedia=async()=>{const stream=canvas.captureStream(12);setTimeout(()=>ctx.drawImage(image,0,0),180);return stream}
  },png.toString('base64'))
  await click(page,'Scan QR')
  await sheet(page).getByRole('status').getByText(/Redeemed/).waitFor()
  await click(sheet(page),'Close')

  await row.getByText('Redeemed', {exact:true}).waitFor()
  await family.locator('.ev-pass').getByText('Redeemed', {exact:true}).waitFor({timeout:15000})
  await click(row, 'Undo')
  await row.getByText('Pending', {exact:true}).waitFor()
  await click(row, 'Delete pass #00001')
  await click(sheet(page), 'Delete')
  await page.getByText('No requests yet', {exact:true}).waitFor()
  await click(page, 'Edit event')
  await sheet(page).getByRole('switch').uncheck()
  await click(sheet(page), 'Save changes')
  await page.getByText('Applications closed', {exact:true}).waitFor()
  await page.setViewportSize({width:1350,height:860})
  await nav(page, 'Events & notices')
  await click(page, 'Delete Community dinner')
  await click(sheet(page), 'Delete')
  await page.locator('.ev-card').filter({hasText:'Community dinner'}).waitFor({state:'detached'})
}

try {
  browser = await chromium.launch({channel:'chrome', headless:true})
  const admin = await login(true)
  await seedHome(admin)
  await publish(admin)
  const family = await login(false)
  await apply(family)
  await redeem(admin, family)
  assert.deepEqual(errors, [])
  console.log('Passed event, notice, poster, bilingual mobile pass, tracking, CSV and redemption checks')
} catch (error) {
  for (const page of browser?.contexts().flatMap(context => context.pages()) ?? []) {
    console.error((await page.locator('body').innerText()).slice(-1200))
  }
  console.error(errors)
  throw error
} finally {
  await browser?.close()
  await new Promise(resolve => server.close(resolve))
  close()
  await rm(root, {recursive:true, force:true})
}
