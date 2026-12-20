export type Mode = 'sandbox' | 'testnet'
export type Operation = 'checkout' | 'restore' | 'resume' | 'signOut' | 'cancel'
export interface Session {
  readonly sku: string
  readonly title: string
  readonly sessionEndsAt: number
  readonly entitlementEndsAt: number | null
}
export interface Challenge {
  readonly requestId: string
  readonly matchCode: string
  readonly origin: string
  readonly sku: string
  readonly purpose: 'enroll' | 'restore'
  readonly network: Mode
  readonly expiresAt: number
  readonly title: string
  readonly amountZat: string
  readonly durationDays: number | null
  readonly locator: string
}
export type Snapshot = Readonly<
  { phase: 'idle' } |
  { phase: 'loading', operation: Operation } |
  { phase: 'challenge', operation: 'checkout' | 'restore', challenge: Challenge, afterPayment?: boolean } |
  { phase: 'pending', operation: 'checkout', mode: Mode } |
  { phase: 'finishRequired', operation: 'restore', origin: string, expiresAt: number, code?: 'invalidFormat' | 'invalidCode' } |
  { phase: 'granted', session: Session } |
  { phase: 'error', operation: Operation, code: 'expired' | 'denied' | 'declined' | 'replay' | 'locked' | 'badRequest' | 'offline' | 'mismatch' | 'attemptsExceeded' | 'invalidCode', resumable: boolean }
>
export interface ClientOptions {
  sku: string
  mode?: Mode
  signal?: AbortSignal
  watchSession?: boolean
  onChange?: (state: Snapshot) => void
  onGranted?: (session: Session) => void
}
export interface MountOptions extends ClientOptions {
  /** Operator-configured sandbox loopback origin, independent of the order. */
  walletOrigin?: string
  title?: string
  description?: string
  checkoutLabel?: string
  restoreLabel?: string
  qr?: { toCanvas(canvas: HTMLCanvasElement, value: string, options: {
    width: number, margin: number, errorCorrectionLevel: 'M'
  }): void | Promise<unknown> }
}
export interface Client {
  checkout(): Promise<Snapshot>
  restore(): Promise<Snapshot>
  simulate(): Promise<Snapshot>
  finish(code: string): Promise<Snapshot>
  cancel(): Promise<Snapshot>
  resume(): Promise<Snapshot>
  signOut(): Promise<Snapshot>
  snapshot(): Snapshot
  destroy(): void
}
export function createPaidOnce(options: ClientOptions): Client
export function mountPaidOnce(root: HTMLElement, options: MountOptions): Client
