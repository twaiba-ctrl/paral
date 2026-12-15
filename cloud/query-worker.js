import {workerData} from 'node:worker_threads'
import {postgresClient} from './client.js'

const {port,signal,url}=workerData
const db=postgresClient(url)
const casing=new Map('usernameKey passwordHash numberKey homeId adminId createdAt endAt lastNumber eventId qrCode eligibleMembers initialCount initialEligible dueDate paidAt removedFields adminOnly islamicEducation upiId donationNote masjidName registrationNumber officeAddress officePhone officeEmail latestId publicKey privateKey'.split(' ').map(k=>[k.toLowerCase(),k]))
port.on('message', async ({sql,values,operation})=>{
  try {
    let result
    if(operation==='open'){await db.connect();await db.query("SET search_path TO masjid,pg_catalog; SET statement_timeout='30s'");await db.query('SELECT id FROM masjid.settings WHERE id=1')}
    else if(operation==='close')await db.end()
    else {
      const response=await db.query(sql,values)
      const last=Array.isArray(response)?response.at(-1):response
      const rows=last.rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[casing.get(key)||key,value])))
      result={rows,changes:last.rowCount,lastInsertRowid:rows[0]?.id}
    }
    port.postMessage({result})
  } catch(error){port.postMessage({failure:error.code || 'POSTGRES_ERROR'})}
  finally {Atomics.store(signal,0,1);Atomics.notify(signal,0)}
})
