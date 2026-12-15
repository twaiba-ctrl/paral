import {Container,getContainer} from '@cloudflare/containers'

export class Masjid extends Container {
  defaultPort=3176
  sleepAfter='10m'
  enableInternet=true
  constructor(ctx,env){
    super(ctx,env)
    if(!env.DATABASE_URL)throw Error('Configure DATABASE_URL before starting the container.')
    this.envVars={DATABASE_URL:env.DATABASE_URL,HOST:'0.0.0.0',PORT:'3176',COOKIE_SECURE:'true',
      ...(env.DATABASE_CA?{DATABASE_CA:env.DATABASE_CA}:{})}
  }
}
export default {
  fetch(request,env){
    const forwarded=new Request(request)
    forwarded.headers.delete('cf-container-target-port')
    forwarded.headers.set('x-masjid-host',new URL(request.url).host)
    return getContainer(env.MASJID,'office').fetch(forwarded)
  },
  async scheduled(controller,env){
    // Keep the programme reminder timer running even with no open dashboards.
    const response=await getContainer(env.MASJID,'office').fetch(new Request('https://masjid.internal/'))
    await response.body?.cancel()
    if(!response.ok)throw Error('Reminder service unavailable')
  }
}
