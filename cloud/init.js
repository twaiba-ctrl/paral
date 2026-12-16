import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {postgresClient} from './client.js'
import {hashPassword} from '../server/passwords.js'

// Schema creation, all imported rows and sequence positions commit together.
// CREATE SCHEMA deliberately refuses a second import over an existing installation.
export async function initialize(url,{source,password}={}) {
  const pg=postgresClient(url)
  let sqlite
  try {
    if(source){
      sqlite=new DatabaseSync(source,{readOnly:true})
      sqlite.exec('BEGIN')
      if(sqlite.prepare('PRAGMA user_version').get().user_version!==7)throw Error('Open the source with the current local app first (schema version 7 required).')
    } else if(!password || password.length<12)throw Error('Set MASJID_ADMIN_PASSWORD to at least 12 characters.')
    await pg.connect()
    await pg.query('BEGIN')
    await pg.query(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
    if(sqlite){
      for(const table of ['admins','homes','members','custom_fields','events_posts','posters','food_tokens','payments','settings','messages','push_keys','push_devices','push_sent']){
        const columns=sqlite.prepare('PRAGMA table_info('+table+')').all().map(r=>r.name)
        const sql='INSERT INTO '+table+' ('+columns.map(c=>'"'+c.toLowerCase()+'"').join(',')+') VALUES ('+columns.map((_,i)=>'$'+(i+1)).join(',')+')'
        for(const row of sqlite.prepare('SELECT * FROM '+table).iterate())await pg.query(sql,columns.map(c=>row[c] instanceof Uint8Array?Buffer.from(row[c]):row[c]))
        const expected=sqlite.prepare('SELECT count(*) AS n FROM '+table).get().n
        const actual=await pg.query('SELECT count(*)::int AS n FROM '+table)
        if(actual.rows[0].n!==expected)throw Error('Row count mismatch in '+table)
        if(columns.includes('id')){
          const last=sqlite.prepare('SELECT seq FROM sqlite_sequence WHERE name=?').get(table)?.seq??0
          await pg.query("SELECT setval(pg_get_serial_sequence($1,'id'),greatest($2::bigint,max(id),1),count(*)>0 OR $2>0) FROM "+table,[table,last])
        }
      }
    } else {
      await pg.query("INSERT INTO admins(username,usernameKey,passwordHash) VALUES('paral','paral',$1)",[await hashPassword(password)])
      await pg.query('INSERT INTO settings(id) VALUES(1)')
    }
    await pg.query('COMMIT')
  } catch(error){await pg.query('ROLLBACK').catch(()=>{});throw error}
  finally{sqlite?.close();await pg.end().catch(()=>{})}
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  initialize(process.env.DATABASE_URL,{source:process.argv[2],password:process.env.MASJID_ADMIN_PASSWORD})
    .then(()=>console.log('Masjid database initialized.')).catch(e=>{console.error('Initialization failed:',e.code||e.message);process.exitCode=1})
}
