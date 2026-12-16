// Keep runtime dependencies available to the unbundled Express server and its database worker.
const adapt = require('serverless-http')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')

exports.handler = async (event, context) => {
  await Promise.all([import("express"), import("pg"), import("sharp"), import("web-push"), import("fflate"), import("pdf-lib"), import("qrcode")])
  if (!process.env.DATABASE_URL) throw Error('Configure DATABASE_URL in Netlify')
  process.env.COOKIE_SECURE = 'true'
  const {createApp} = await import(pathToFileURL(resolve('server/app.js')).href)
  const runtime = await createApp(undefined, undefined, process.env.DATABASE_URL, true)
  try {
    const requestPath = event.path.replace(/^\/\.netlify\/functions\/api(?=\/|$)/, '/api')
    if (!requestPath.startsWith('/api/')) return {statusCode:404, body:''}
    return await adapt(runtime.app, {binary:['application/pdf','image/*','application/octet-stream']})({...event,path:requestPath},context)
  } finally {runtime.close()}
}
