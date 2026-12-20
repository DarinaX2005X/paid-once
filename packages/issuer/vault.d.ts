import type Database from 'better-sqlite3-multiple-ciphers'
import type { Buffer } from 'node:buffer'

/** Server-only SQLite store, encrypted on disk. Use a separate file for your own license table. */
export function openVault(path: string, options?: {readOnly?: boolean; dbKey?: Buffer}): Database.Database
/** For local services without a dedicated secret manager. Never send this value to clients. */
export function localKey(path: string, purpose: 'finish' | 'database'): Buffer
/** Detect only the legacy SQLite signature. This is not a check of key validity. */
export function isPlain(path: string): boolean
