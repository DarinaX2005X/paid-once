import { openVault } from './vault.mjs'

// One merchant and one network per database. A single synchronous transaction
// spans each decision. Remain inside a single process turn while holding a lock.
export function openStore(dbPath, origin, network, dbKey) {
  const db = openVault(dbPath,{dbKey})
  function tx(work) {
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
  try {
    db.exec(`PRAGMA busy_timeout=5000;
      PRAGMA foreign_keys=ON;
      PRAGMA trusted_schema=OFF;
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;`)
    tx(() => {
      const version = db.prepare('PRAGMA user_version').get().user_version
      if (version === 0) {
        if (db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").get())
          throw new Error('Refusing to initialize an unrelated database')
        db.exec(`
          CREATE TABLE owner(origin TEXT NOT NULL, network TEXT NOT NULL) STRICT;
          CREATE TABLE orders(
            id TEXT PRIMARY KEY, sku TEXT NOT NULL, title TEXT NOT NULL,
            amount TEXT NOT NULL, days INTEGER, publicKey TEXT NOT NULL UNIQUE,
            receiver TEXT NOT NULL UNIQUE, invoiceUntil INTEGER NOT NULL,
            state TEXT NOT NULL CHECK(state IN ('pending','active','refund','revoked','suspended')),
            activated INTEGER, ends INTEGER, output TEXT UNIQUE
          ) STRICT;
          CREATE TABLE receipts(
            output TEXT PRIMARY KEY, orderId TEXT NOT NULL REFERENCES orders(id),
            amount TEXT NOT NULL, blockHash TEXT NOT NULL, height INTEGER NOT NULL,
            firstSeen INTEGER NOT NULL, removed INTEGER NOT NULL,
            decision TEXT NOT NULL
          ) STRICT;
          CREATE TABLE requests(
            id TEXT PRIMARY KEY, body TEXT NOT NULL, flow TEXT,
            state TEXT NOT NULL, deadline INTEGER NOT NULL, purgeAt INTEGER NOT NULL
          ) STRICT;
          CREATE INDEX requests_flow ON requests(flow);
          CREATE INDEX requests_age ON requests(purgeAt);
          CREATE TABLE sessions(
            id TEXT PRIMARY KEY, orderId TEXT NOT NULL REFERENCES orders(id),
            requestId TEXT NOT NULL UNIQUE, token TEXT UNIQUE, ends INTEGER NOT NULL
          ) STRICT;
          CREATE INDEX sessions_order ON sessions(orderId);
          CREATE INDEX sessions_age ON sessions(ends);
          PRAGMA user_version=1;
        `)
        db.prepare('INSERT INTO owner VALUES (?,?)').run(origin, network)
      } else if (version !== 1) throw new Error('Unsupported issuer schema')
      const saved = db.prepare('SELECT origin,network FROM owner').get()
      if (saved?.origin !== origin || saved?.network !== network)
        throw new Error('An issuer database cannot change merchant or network')
    })
  } catch (error) {
    db.close()
    throw error
  }
  return {
    tx,
    get: (sql, ...args) => db.prepare(sql).get(...args),
    run: (sql, ...args) => db.prepare(sql).run(...args),
    close: () => db.close()
  }
}
