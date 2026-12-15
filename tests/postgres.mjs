import EmbeddedPostgres from 'embedded-postgres'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,resolve} from 'node:path'
import {rm} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {once} from 'node:events'

const probe=createServer().listen(0,'127.0.0.1')
await once(probe,'listening')
const port=probe.address().port
await new Promise(resolve=>probe.close(resolve))
const password=randomBytes(20).toString('hex')
const databaseDir=mkdtempSync(join(tmpdir(),'paral-pg-'))
const cluster=new EmbeddedPostgres({databaseDir,port,password,user:'postgres',persistent:true,initdbFlags:['--no-locale','--encoding=UTF8']})
await cluster.initialise()
await cluster.start()
try{
  const child=spawn(process.execPath,['--test','server/api.test.js'],{stdio:'inherit',env:{...process.env,
    PARAL_TEST_CLUSTER:'postgres://postgres:'+password+'@127.0.0.1:'+port+'/postgres'}})
  process.exitCode=(await once(child,'exit'))[0]??1
}finally{
  await cluster.stop()
  if(dirname(resolve(databaseDir))===resolve(tmpdir()))await rm(databaseDir,{recursive:true,force:true,maxRetries:12,retryDelay:300})
}
