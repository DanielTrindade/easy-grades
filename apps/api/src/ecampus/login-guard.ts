import { createHmac, randomBytes } from 'node:crypto';
import { normalizeCpf } from '@easy-grades/core';

export type GuardVerdict = 'ok' | 'cpf' | 'ip' | 'global';

export interface LoginGuardOptions {
  now?: () => number;
  key?: Uint8Array;
  /** Off until the Cloud Run X-Forwarded-For format is confirmed: with the wrong key every user shares one bucket. */
  ipLimits?: boolean;
  maxEntries?: number;
}

const FIFTEEN_MINUTES = 15 * 60_000;
const ONE_MINUTE = 60_000;
// The e-Campus locks an account after 5 wrong passwords in a row and up to 2 instances count on their own,
// so each instance stops at 2: at worst 4 attempts reach the e-Campus.
const CPF_FAILURES = 2;
const IP_FAILURES = 10;
const IP_ATTEMPTS = 60;
const GLOBAL_ATTEMPTS = 30;
const DEFAULT_MAX_ENTRIES = 10_000;

interface Window {
  count: number;
  resetAt: number;
}

class WindowCounter {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly windowMs: number,
    private readonly maxEntries: number,
    private readonly now: () => number,
  ) {}

  count(key: string): number {
    return this.live(key)?.count ?? 0;
  }

  add(key: string): void {
    const window = this.live(key) ?? { count: 0, resetAt: this.now() + this.windowMs };
    this.windows.delete(key);
    if (this.windows.size >= this.maxEntries) {
      const oldest = this.windows.keys().next();
      if (!oldest.done) this.windows.delete(oldest.value);
    }
    this.windows.set(key, { count: window.count + 1, resetAt: window.resetAt });
  }

  clear(key: string): void {
    this.windows.delete(key);
  }

  keys(): string[] {
    return [...this.windows.keys()];
  }

  private live(key: string): Window | undefined {
    const window = this.windows.get(key);
    if (window && window.resetAt <= this.now()) {
      this.windows.delete(key);
      return undefined;
    }
    return window;
  }
}

/**
 * Keeps the e-Campus from being used to guess passwords or to lock a student out. Everything lives in this
 * instance's memory and the CPF is kept only as an HMAC with a key that never leaves the process.
 */
export class LoginGuard {
  private readonly now: () => number;
  private readonly key: Uint8Array;
  private readonly ipLimits: boolean;
  private readonly cpfFailures: WindowCounter;
  private readonly ipFailures: WindowCounter;
  private readonly ipAttempts: WindowCounter;
  private readonly globalAttempts: WindowCounter;

  constructor(options: LoginGuardOptions = {}) {
    this.now = options.now ?? Date.now;
    this.key = options.key ?? randomBytes(32);
    this.ipLimits = options.ipLimits ?? false;
    const max = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.cpfFailures = new WindowCounter(FIFTEEN_MINUTES, max, this.now);
    this.ipFailures = new WindowCounter(FIFTEEN_MINUTES, max, this.now);
    this.ipAttempts = new WindowCounter(FIFTEEN_MINUTES, max, this.now);
    this.globalAttempts = new WindowCounter(ONE_MINUTE, 1, this.now);
  }

  check(cpf: string, ip: string | null): GuardVerdict {
    if (this.cpfFailures.count(this.cpfKey(cpf)) >= CPF_FAILURES) return 'cpf';
    if (this.ipLimits && ip !== null) {
      if (this.ipFailures.count(ip) >= IP_FAILURES || this.ipAttempts.count(ip) >= IP_ATTEMPTS) return 'ip';
    }
    if (this.globalAttempts.count('all') >= GLOBAL_ATTEMPTS) return 'global';
    return 'ok';
  }

  recordAttempt(ip: string | null): void {
    this.globalAttempts.add('all');
    if (this.ipLimits && ip !== null) this.ipAttempts.add(ip);
  }

  recordFailure(cpf: string, ip: string | null): void {
    this.cpfFailures.add(this.cpfKey(cpf));
    if (this.ipLimits && ip !== null) this.ipFailures.add(ip);
  }

  recordSuccess(cpf: string): void {
    this.cpfFailures.clear(this.cpfKey(cpf));
  }

  /** Test-only view of what is kept. */
  debugSnapshot(): unknown {
    return { cpf: this.cpfFailures.keys(), ip: [...this.ipFailures.keys(), ...this.ipAttempts.keys()] };
  }

  private cpfKey(cpf: string): string {
    const digits = normalizeCpf(cpf) ?? cpf.replace(/\D/g, '');
    return createHmac('sha256', this.key).update(digits).digest('base64url');
  }
}
