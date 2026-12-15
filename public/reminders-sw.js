self.addEventListener('push',event=>{
 if(!event.data)return
 const {title,body,tag}=event.data.json()
 event.waitUntil(self.registration.showNotification(title,{body,tag,icon:'/logo.jpg'}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil(clients.openWindow('/'))
})

self.addEventListener('fetch',event=>{
 if(event.request.mode!=='navigate')return
 event.respondWith(fetch(event.request).catch(()=>new Response('<meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PARAL JUMA MASJID</title><h1>PARAL JUMA MASJID</h1><p>Reconnect to open your portal.</p><p>തുടരാൻ ഇന്റർനെറ്റ് ബന്ധം പരിശോധിക്കുക.</p><a href="/">Retry · വീണ്ടും ശ്രമിക്കുക</a>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})))
})
