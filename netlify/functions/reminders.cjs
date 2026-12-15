// Keep runtime dependencies available to the unbundled Express server and its database worker.
require('express')
require('pg')
require('sharp')
require('web-push')
require('fflate')
require('pdf-lib')
require('qrcode')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
exports.handler = async () => {
  if (!process.env.DATABASE_URL) throw Error('Configure DATABASE_URL in Netlify')
  const {createApp} = await import(pathToFileURL(resolve('server/app.js')).href)
  const runtime = await createApp(undefined, undefined, process.env.DATABASE_URL, true)
  try {await runtime.sendReminders(); return {statusCode:204}}
  finally {runtime.close()}
}
