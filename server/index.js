import { createApp } from './app.js'

if(process.env.REQUIRE_POSTGRES==='true' && !process.env.DATABASE_URL)throw Error('DATABASE_URL is required in cloud mode.')
const { app, close, clearStreams } = await createApp(undefined,undefined,process.env.DATABASE_URL)
const port = Number(process.env.PORT || 3176)
const host = process.env.HOST || '127.0.0.1'
const server = app.listen(port, host, () => {
  console.log(`PARAL JUMA MASJID listening on http://${host}:${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(close)
    clearStreams()
  })
}
