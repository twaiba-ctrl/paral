import { spawn } from 'node:child_process'
import { closeSync, existsSync, openSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const root = fileURLToPath(new URL('..', import.meta.url))
const url = 'http://127.0.0.1:3176/'
process.chdir(root)

async function running() {
  let page
  try {
    page = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(1800) })
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return false
    throw new Error('The server on port 3176 is not responding. Please try again.')
  }
  if (!page.ok || !(await page.text()).includes('<title>PARAL JUMA MASJID</title>')) {
    throw new Error('Another application is using port 3176. Close it and try again.')
  }
  const api = await fetch(url + 'api/state', { redirect: 'manual', signal: AbortSignal.timeout(3000) })
  if (api.status !== 401 || !(await api.json()).error) {
    throw new Error('The sign-in service is unavailable.')
  }
  return true
}

async function openApp() {
  if (await running()) return
  if (!existsSync('node_modules/express') || !existsSync('dist/index.html')) {
    throw new Error('Run npm ci and npm run build in this folder first. See README.md.')
  }
  const log = openSync('server-start.log', 'a')
  // The launcher can exit without taking the server down with the console.
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: root, env: { ...process.env, HOST: '127.0.0.1', PORT: '3176' },
    detached: true, windowsHide: true, stdio: ['ignore', log, log]
  })
  closeSync(log)
  let failure
  child.on('error', err => { failure = err })
  child.unref()
  for (let attempt = 0; attempt < 60; attempt++) {
    await delay(250)
    if (failure) throw failure
    if (await running()) return
    if (child.exitCode !== null) break
  }
  throw new Error('Server startup failed. Check server-start.log in the application folder.')
}

openApp().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
