import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const config = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt, 64, config)
  return `scrypt-v1:${salt}:${key.toString('hex')}`
}

// Run the same derivation even when a username is missing.
export async function matchesPassword(password, stored) {
  const [, salt, hash] = stored?.split(':') ?? []
  const key = await derive(password, salt ?? '0'.repeat(32), 64, config)
  return timingSafeEqual(key, hash ? Buffer.from(hash, 'hex') : Buffer.alloc(64)) && Boolean(hash)
}

export function digest(value) {
  return createHash('sha256').update(value).digest('hex')
}
