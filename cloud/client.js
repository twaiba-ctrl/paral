import pg from 'pg'

export function postgresClient(url) {
  if (!url) throw Error('DATABASE_URL is required.')
  const parsed=new URL(url)
  const local=['localhost','127.0.0.1','[::1]'].includes(parsed.hostname)
  // Configure TLS explicitly so URL options cannot turn off certificate validation.
  for(const key of ['sslmode','ssl','sslcert','sslkey','sslrootcert'])parsed.searchParams.delete(key)
  return new pg.Client({connectionString:parsed.href,connectionTimeoutMillis:10000,
    ssl:local?undefined:{rejectUnauthorized:true,...(process.env.DATABASE_CA?{ca:process.env.DATABASE_CA}:{})}})
}
