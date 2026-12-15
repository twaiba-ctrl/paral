import * as webpush from 'web-push'
import {access,check} from './validation.js'
const day=()=>new Date(Date.now()+19800000).toISOString().slice(0,10)
export function reminderRoutes(app,db,serverless=false){
 if(!db.postgres)db.exec(`CREATE TABLE IF NOT EXISTS push_keys(id INTEGER PRIMARY KEY,publicKey TEXT,privateKey TEXT);
 CREATE TABLE IF NOT EXISTS push_devices(id INTEGER PRIMARY KEY,homeId INTEGER REFERENCES homes ON DELETE CASCADE,endpoint TEXT UNIQUE,subscription TEXT,lang TEXT);
 CREATE TABLE IF NOT EXISTS push_sent(device INTEGER REFERENCES push_devices ON DELETE CASCADE,event INTEGER REFERENCES events_posts ON DELETE CASCADE,date TEXT,PRIMARY KEY(device,event,date));`)
 let keys=db.prepare('SELECT publicKey,privateKey FROM push_keys WHERE id=1').get()
 if(!keys){const generated=webpush.generateVAPIDKeys();db.prepare('INSERT INTO push_keys VALUES(1,?,?) ON CONFLICT(id) DO NOTHING').run(generated.publicKey,generated.privateKey);keys=db.prepare('SELECT publicKey,privateKey FROM push_keys WHERE id=1').get()}
 app.get('/api/reminders/key',(req,res)=>res.json({key:keys.publicKey}))
 app.post('/api/reminders/device',(req,res)=>{
  access(req.user.role==='home')
  const {subscription,lang}=req.body
  const pattern=/^https:\/\/(?:fcm\.googleapis\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com|(?:[\w-]+\.)*notify\.windows\.com)\//
  check(pattern.test(subscription?.endpoint)&&typeof subscription.keys?.auth==='string'&&typeof subscription.keys?.p256dh==='string')
  db.prepare('INSERT INTO push_devices(homeId,endpoint,subscription,lang) VALUES(?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET homeId=excluded.homeId,subscription=excluded.subscription,lang=excluded.lang').run(req.user.id,subscription.endpoint,JSON.stringify(subscription),lang==='ml'?'ml':'en')
  res.json({ok:true})
 })
 let busy=false,closed=false
 async function send(){if(busy||closed)return;busy=true
 try{const today=day()
 for(const r of db.prepare(`SELECT d.id,d.subscription,d.lang,e.id AS event,e.title,e.time,e.venue FROM push_devices d JOIN events_posts e ON e.kind='event' AND e.date=? AND e.endAt>strftime('%Y-%m-%dT%H:%M','now','+330 minutes') WHERE NOT EXISTS(SELECT 1 FROM push_sent s WHERE s.device=d.id AND s.event=e.id AND s.date=?)`).all(today,today)){
 if(closed)break
 try{await webpush.sendNotification(JSON.parse(r.subscription),JSON.stringify({title:r.lang==='ml'?'ഇന്നത്തെ പരിപാടി':'Programme today',body:[r.title,r.time+' IST',r.venue].filter(Boolean).join(' · '),tag:'programme-'+r.event+'-'+today}),{TTL:3600,timeout:10000,vapidDetails:{subject:'https://example.org/mahallu',...keys}})
 if(!closed)db.prepare('INSERT OR IGNORE INTO push_sent VALUES(?,?,?)').run(r.id,r.event,today)
 }catch(e){if(!closed&&[404,410].includes(e.statusCode))db.prepare('DELETE FROM push_devices WHERE id=?').run(r.id)}
 }}finally{busy=false}}
 const timer=serverless ? null : setInterval(()=>send().catch(console.error),60000);timer?.unref()
 return {send, stop:()=>{closed=true;clearInterval(timer)}}
}
