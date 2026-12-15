import { Worker, MessageChannel, receiveMessageOnPort } from 'node:worker_threads'

// Existing routes keep each synchronous transaction on one PostgreSQL session.
export function openPostgres(url) {
  const {port1,port2}=new MessageChannel()
  const signal=new Int32Array(new SharedArrayBuffer(4))
  const worker=new Worker(new URL('./query-worker.js',import.meta.url),{workerData:{url,signal,port:port2},transferList:[port2],execArgv:[]})
  function call(message){
    Atomics.store(signal,0,0)
    port1.postMessage(message)
    if(Atomics.wait(signal,0,0,45000)==='timed-out'){
      worker.terminate();throw Error('PostgreSQL connection timed out. Restart the service.')
    }
    const reply=receiveMessageOnPort(port1).message
    if(reply.failure)throw Error('Database request failed ('+reply.failure+')')
    return reply.result
  }
  try{call({operation:'open'})}catch(error){worker.terminate();throw error}
  function prepare(statement){
    const sql=dialect(statement)
    function execute(args){
      const values=[]
      const bound=sql.replace(/\$(\w+)|\?/g,(_,name)=>{
        values.push(name?args[0][name]:args[values.length])
        return '$'+values.length
      })
      return call({sql:bound,values})
    }
    return {run:(...args)=>execute(args),get:(...args)=>execute(args).rows[0],all:(...args)=>execute(args).rows}
  }
  return {postgres:true,prepare,exec(sql){return prepare(sql).run()},close(){try{call({operation:'close'})}finally{port1.close();worker.terminate()}}}
}

function dialect(sql){
  if(sql==='BEGIN IMMEDIATE')return 'BEGIN; SELECT pg_advisory_xact_lock(68201341)'
  if(sql==='PRAGMA data_version')return 'SELECT value AS data_version FROM revision WHERE id=1'
  if(sql==='SELECT total_changes() AS n')return 'SELECT 0 AS n'
  if(sql.startsWith('INSERT OR REPLACE INTO posters'))return 'INSERT INTO posters(eventId,image) VALUES(?,?) ON CONFLICT(eventId) DO UPDATE SET image=excluded.image'
  if(sql.startsWith('INSERT OR IGNORE INTO push_sent'))return 'INSERT INTO push_sent VALUES(?,?,?) ON CONFLICT DO NOTHING'
  if(/^INSERT INTO (homes|members|custom_fields|events_posts|food_tokens|messages|payments)\b/i.test(sql.trim()))sql+=' RETURNING id'
  return sql.replaceAll("strftime('%Y-%m-%dT%H:%M','now','+330 minutes')", "to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD\"T\"HH24:MI')")
    .replace('AND id<?','AND id<?::bigint')
    .replace('label=? COLLATE NOCASE','lower(label)=lower(?)')
    .replace('json_extract(extra,?)',"(extra::jsonb ->> trim(both '\"' from substr(?::text,3)))")
    .replace('json_remove(extra,?)',"(extra::jsonb - trim(both '\"' from substr(?::text,3)))::text")
    .replace('min(max(0,','least(greatest(0,').replace('THEN max(0,','THEN greatest(0,')
    .replace('eligibleMembers IS NOT u.eligible','eligibleMembers IS DISTINCT FROM u.eligible')
    .replaceAll('count(*)','count(*)::integer').replaceAll('COUNT(*)','count(*)::integer')
    .replace('END) AS unread','END)::integer AS unread')
    .replace('paise/100.0 AS amount','paise/100.0::double precision AS amount')
}
