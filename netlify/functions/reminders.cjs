// Keep runtime dependencies available to the unbundled Express server and its database worker.
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
exports.handler = async () => {
  await Promise.all([import("express"), import("pg"), import("sharp"), import("web-push"), import("fflate"), import("pdf-lib"), import("qrcode")])
  if (!process.env.DATABASE_URL) throw Error('Configure DATABASE_URL in Netlify')
  const {createApp} = await import(pathToFileURL(resolve('server/app.js')).href)
  const runtime = await createApp(undefined, undefined, process.env.DATABASE_URL, true)
  try {await runtime.sendReminders(); return {statusCode:204}}
  finally {runtime.close()}
}
