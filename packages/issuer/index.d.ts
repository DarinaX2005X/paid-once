import type { IncomingMessage, ServerResponse } from 'node:http'

export type Network = 'sandbox' | 'testnet'

export interface Offer {
  sku: string
  title: string
  /** Positive, unpadded decimal integer in zatoshis. */
  amountZat: string
  /** null grants access without a fixed entitlement deadline. */
  durationDays: number | null
}

export interface IssuerOptions {
  /** SQLite filename, or ':memory:' for disposable tests. */
  dbPath: string
  /** Optional 32-byte encryption key. Disk storage otherwise uses a managed key. */
  dbKey?: Buffer
  /** Exact canonical HTTPS origin. HTTP limited to loopback development. */
  origin: string
  network: Network
  offers: readonly Offer[]
  /** Must synchronously reserve a fresh, persisted, merchant-controlled receiver. */
  reserveReceiver: (order: { orderId: string, sku: string }) => string
  /** Exact browser test wallet origin. Ignored on testnet. */
  walletOrigin?: string
  /** The final browser confirmation is mandatory. */
  requireFinishCode?: true
  /** Private per-issuer 32-byte key. Defaults to a fresh key on each open. */
  finishKey?: Buffer
  /** Unix milliseconds, normally Date.now. */
  now?: () => number
}

export interface Session {
  sku: string
  title: string
  sessionEndsAt: number
  entitlementEndsAt: number | null
}

export interface Observation {
  orderId: string
  receiver: string
  network: Network
  pool: 'orchard' | 'ironwood'
  txid: string
  outputIndex: number
  amountZat: string
  blockHeight: number
  blockHash: string
  tipHeight: number
  synced: boolean
  removed?: boolean
}

export type ObservationResult =
  | { ok: true, status: 'pending' | 'confirmed' | 'duplicate' | 'suspended' }
  | { ok: false, code: 'invalidObservation' | 'unsynced' | 'unmatched' | 'receiptUsed' |
      'unknownBlock' | 'blockConflict' | 'wrongAmount' | 'latePayment' | 'alreadySettled' | 'invalidChange' }

export interface Issuer {
  /** Resolves true if the request has been handled. Mount before any body parser. */
  handle(req: IncomingMessage, res: ServerResponse): Promise<boolean>
  /** Call for every protected read, including individual byte ranges. */
  read(req: IncomingMessage, sku: string): Session | null
  /** Merchant-private fulfillment lookup. Keep the result off the wire and out of logs. */
  resolvePurchase(req: IncomingMessage, sku: string): { orderId: string, session: Session } | null
  /** Trusted observer only. Never accept these inputs from the browser or payer. */
  observe(event: Observation): ObservationResult
  /** Changes policy only. Does not move any funds. */
  setStatus(orderId: string, status: 'refund' | 'revoked'): { ok: true } | { ok: false, code: 'invalidChange' }
  close(): void
}

export function createIssuer(options: IssuerOptions): Issuer
