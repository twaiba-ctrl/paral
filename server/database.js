import {ageOn} from '../shared/age.js'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { hashPassword } from './passwords.js'

const schema = `
  CREATE TABLE admins (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL,
    usernameKey TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL
  ) STRICT;
  CREATE TABLE homes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number TEXT NOT NULL,
    numberKey TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    ward TEXT NOT NULL,
    phone TEXT NOT NULL,
    financial TEXT NOT NULL,
    zakat TEXT NOT NULL,
    extra TEXT NOT NULL CHECK (json_valid(extra)),
    username TEXT NOT NULL,
    usernameKey TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL
  ) STRICT;
  CREATE TABLE sessions (
    digest TEXT PRIMARY KEY,
    adminId INTEGER REFERENCES admins ON DELETE CASCADE,
    homeId INTEGER REFERENCES homes ON DELETE CASCADE,
    expires INTEGER NOT NULL,
    CHECK ((adminId IS NULL) != (homeId IS NULL))
  ) STRICT;
  CREATE INDEX session_expiry ON sessions(expires);
  CREATE INDEX session_home ON sessions(homeId);
  CREATE TABLE members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    homeId INTEGER NOT NULL REFERENCES homes ON DELETE CASCADE,
    name TEXT NOT NULL,
    age INTEGER CHECK (age IS NULL OR age BETWEEN 0 AND 130),
    gender TEXT NOT NULL,
    relation TEXT NOT NULL,
    phone TEXT NOT NULL,
    blood TEXT NOT NULL,
    education TEXT NOT NULL,
    occupation TEXT NOT NULL,
    marital TEXT NOT NULL,
    extra TEXT NOT NULL CHECK (json_valid(extra))
  ) STRICT;
  CREATE INDEX members_home ON members(homeId);
  CREATE TABLE custom_fields (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target TEXT NOT NULL CHECK (target IN ('home','member')),
    label TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('text','select','checkbox')),
    options TEXT NOT NULL CHECK (json_valid(options)),
    UNIQUE(target,label COLLATE NOCASE)
  ) STRICT;
  CREATE TABLE events_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('event','notice')),
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    venue TEXT NOT NULL,
    description TEXT NOT NULL,
    poster TEXT NOT NULL,
    food INTEGER NOT NULL CHECK (food IN (0,1)),
    "limit" INTEGER NOT NULL CHECK ("limit" BETWEEN 1 AND 1000),
    per TEXT NOT NULL CHECK (per IN ('home','member')),
    deadline TEXT NOT NULL,
    notes TEXT NOT NULL,
    createdAt TEXT NOT NULL
  ) STRICT;
  CREATE TABLE posters (
    eventId INTEGER PRIMARY KEY REFERENCES events_posts ON DELETE CASCADE,
    image BLOB NOT NULL
  ) STRICT;
  CREATE TABLE food_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    eventId INTEGER NOT NULL REFERENCES events_posts ON DELETE CASCADE,
    homeId INTEGER NOT NULL REFERENCES homes ON DELETE CASCADE,
    count INTEGER NOT NULL CHECK (count > 0),
    redeemed INTEGER NOT NULL DEFAULT 0 CHECK (redeemed IN (0,1)),
    createdAt TEXT NOT NULL,
    UNIQUE(eventId, homeId)
  ) STRICT;
  CREATE INDEX tokens_home ON food_tokens(homeId);
  CREATE TABLE payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    homeId INTEGER NOT NULL REFERENCES homes ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('due', 'donation')),
    title TEXT NOT NULL,
    paise INTEGER NOT NULL CHECK (paise > 0),
    dueDate TEXT NOT NULL,
    reference TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending','review','paid','rejected')),
    createdAt TEXT NOT NULL,
    paidAt TEXT NOT NULL
  ) STRICT;
  CREATE INDEX payments_home ON payments(homeId);
  CREATE TABLE settings (
    id INTEGER PRIMARY KEY CHECK (id=1),
    upiId TEXT NOT NULL DEFAULT '',
    donationNote TEXT NOT NULL DEFAULT ''
  ) STRICT;
  INSERT INTO settings (id) VALUES (1);
  PRAGMA user_version = 1;
`

// Keep all related writes together. Callbacks must stay synchronous.
export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export async function openDatabase(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(resolve(directory, 'mahallu.sqlite'))
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;')
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    const hash = await hashPassword('4776')
    transaction(db, () => {
      if (db.prepare('PRAGMA user_version').get().user_version !== 0) return
      db.exec(schema)
      db.prepare("INSERT INTO admins (username,usernameKey,passwordHash) VALUES ('paral','paral',?)").run(hash)
    })
  }
  if (db.prepare('PRAGMA user_version').get().user_version === 1) transaction(db, () => {
    db.exec(`
      ALTER TABLE members ADD COLUMN islamicEducation TEXT NOT NULL DEFAULT '';
      ALTER TABLE settings ADD COLUMN removedFields TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE custom_fields ADD COLUMN adminOnly INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE events_posts ADD COLUMN endAt TEXT NOT NULL DEFAULT '';
      UPDATE events_posts SET endAt=date(date,'+1 day')||'T00:00' WHERE kind='event';
      ALTER TABLE food_tokens ADD COLUMN qrCode TEXT;
      ALTER TABLE food_tokens ADD COLUMN number INTEGER;
      UPDATE food_tokens SET qrCode='PJM1:'||lower(hex(randomblob(24))),
        number=(SELECT count(*) FROM food_tokens t WHERE t.eventId=food_tokens.eventId AND t.id<=food_tokens.id);
      CREATE UNIQUE INDEX token_qr ON food_tokens(qrCode);
      CREATE UNIQUE INDEX token_number ON food_tokens(eventId,number);
      ALTER TABLE events_posts ADD COLUMN lastNumber INTEGER NOT NULL DEFAULT 0;
      UPDATE events_posts SET lastNumber=coalesce((SELECT max(number) FROM food_tokens WHERE eventId=events_posts.id),0);
      PRAGMA user_version=2;
    `)
  })
  if(db.prepare('PRAGMA user_version').get().user_version===2)transaction(db,()=>{
    // Retire QR images distributed while household downloads were enabled.
    db.exec("UPDATE food_tokens SET qrCode='PJM1:'||lower(hex(randomblob(24))); PRAGMA user_version=3;")
  })
  if(db.prepare('PRAGMA user_version').get().user_version===3)transaction(db,()=>{
    db.exec(`ALTER TABLE custom_fields ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE messages(id INTEGER PRIMARY KEY AUTOINCREMENT,homeId INTEGER NOT NULL REFERENCES homes ON DELETE CASCADE,
      sender TEXT NOT NULL CHECK(sender IN ('admin','home')),body TEXT NOT NULL,createdAt TEXT NOT NULL,seen INTEGER NOT NULL DEFAULT 0) STRICT;
      CREATE INDEX messages_thread ON messages(homeId,id);
      PRAGMA user_version=4;`)
  })
  if(db.prepare('PRAGMA user_version').get().user_version===4)transaction(db,()=>{
    db.exec(`ALTER TABLE settings ADD COLUMN masjidName TEXT NOT NULL DEFAULT 'PARAL JUMA MASJID';
      ALTER TABLE settings ADD COLUMN registrationNumber TEXT NOT NULL DEFAULT '';
      ALTER TABLE settings ADD COLUMN officeAddress TEXT NOT NULL DEFAULT '';
      ALTER TABLE settings ADD COLUMN officePhone TEXT NOT NULL DEFAULT '';
      ALTER TABLE settings ADD COLUMN officeEmail TEXT NOT NULL DEFAULT '';
      PRAGMA user_version=5;`)
  })
  if(db.prepare('PRAGMA user_version').get().user_version===5)transaction(db,()=>{
    db.exec('ALTER TABLE food_tokens ADD COLUMN eligibleMembers INTEGER CHECK(eligibleMembers >= 0); PRAGMA user_version=6;')
  })
  if(db.prepare('PRAGMA user_version').get().user_version===6)transaction(db,()=>{
    db.exec("ALTER TABLE members ADD COLUMN dob TEXT NOT NULL DEFAULT ''; ALTER TABLE food_tokens ADD COLUMN initialCount INTEGER; ALTER TABLE food_tokens ADD COLUMN initialEligible INTEGER; UPDATE food_tokens SET initialCount=count,initialEligible=eligibleMembers; PRAGMA user_version=7;")
  })
  db.function('member_age',(dob,age)=>dob ? ageOn(dob) : age)
  return db
}
