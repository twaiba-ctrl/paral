import {access,found,id,text} from './validation.js'

export function conversationList(db,user){
 const scope=user.role==='home'?'WHERE homeId=?':''
 return db.prepare(`WITH summaries AS (
   SELECT homeId,max(id) AS latestId,sum(CASE WHEN sender<>? AND seen=0 THEN 1 ELSE 0 END) AS unread
   FROM messages ${scope} GROUP BY homeId)
   SELECT s.*,m.body AS preview,m.createdAt FROM summaries s JOIN messages m ON m.id=s.latestId ORDER BY s.latestId DESC`)
   .all(user.role,...(user.role==='home'?[user.id]:[]))
}

export function messageRoutes(app,db){
 app.use('/api/chats/:homeId',(req,res,next)=>{
   req.chatHome=id(req.params.homeId)
   access(req.user.role==='admin'||req.user.id===req.chatHome)
   found(db.prepare('SELECT id FROM homes WHERE id=?').get(req.chatHome))
   next()
 })
 app.get('/api/chats/:homeId',(req,res)=>{
   const before=req.query.before?id(req.query.before):Number.MAX_SAFE_INTEGER
   const rows=db.prepare('SELECT id,sender,body,createdAt FROM messages WHERE homeId=? AND id<? ORDER BY id DESC LIMIT 51').all(req.chatHome,before)
   res.json({more:rows.length>50,messages:rows.slice(0,50).reverse()})
 })
 app.post('/api/chats/:homeId',(req,res)=>{
   const body=text(req.body.body,4000,1)
   const result=db.prepare('INSERT INTO messages(homeId,sender,body,createdAt) VALUES(?,?,?,?)').run(req.chatHome,req.user.role,body,new Date().toISOString())
   res.status(201).json({id:result.lastInsertRowid})
 })
 app.put('/api/chats/:homeId/read',(req,res)=>{
   db.prepare('UPDATE messages SET seen=1 WHERE homeId=? AND id<=? AND sender<>? AND seen=0').run(req.chatHome,id(req.body.through),req.user.role)
   res.json({ok:true})
 })
}
