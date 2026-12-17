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

class SlidingCounter {
  private readonly events = new Map<string, number[]>();

  constructor(
    private readonly windowMs: number,
    private readonly limit: number,
    private readonly maxEntries: number,
    private readonly now: () => number,
  ) {}

  full(key: string): boolean {
    return this.live(key).length >= this.limit;
  }

  add(key: string): void {
    const events = [...this.live(key), this.now()].slice(-this.limit);
    this.events.delete(key);
    if (this.events.size >= this.maxEntries) {
      const oldest = this.events.keys().next();
      if (!oldest.done) this.events.delete(oldest.value);
    }
    this.events.set(key, events);
  }

  removeLast(key: string): void {
    const events = this.live(key).slice(0, -1);
    if (events.length === 0) this.events.delete(key);
    else this.events.set(key, events);
  }

  clear(key: string): void {
    this.events.delete(key);
  }

  keys(): string[] {
    return [...this.events.keys()];
  }

  private live(key: string): number[] {
    const since = this.now() - this.windowMs;
    return (this.events.get(key) ?? []).filter((at) => at > since);
  }
}

export class LoginGuard {
  private readonly key: Uint8Array;
  private readonly ipLimits: boolean;
  private readonly cpfFailures: SlidingCounter;
  private readonly ipFailures: SlidingCounter;
  private readonly ipAttempts: SlidingCounter;
  private readonly globalAttempts: SlidingCounter;

  constructor(options: LoginGuardOptions = {}) {
    const now = options.now ?? Date.now;
    const max = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.key = options.key ?? randomBytes(32);
    this.ipLimits = options.ipLimits ?? false;
    this.cpfFailures = new SlidingCounter(FIFTEEN_MINUTES, CPF_FAILURES, max, now);
    this.ipFailures = new SlidingCounter(FIFTEEN_MINUTES, IP_FAILURES, max, now);
    this.ipAttempts = new SlidingCounter(FIFTEEN_MINUTES, IP_ATTEMPTS, max, now);
    this.globalAttempts = new SlidingCounter(ONE_MINUTE, GLOBAL_ATTEMPTS, 1, now);
  }

  check(cpf: string, ip: string | null): GuardVerdict {
    if (this.cpfFailures.full(this.hash(this.cpfDigits(cpf)))) return 'cpf';
    const ipKey = this.ipKey(ip);
    if (ipKey && (this.ipFailures.full(ipKey) || this.ipAttempts.full(ipKey))) return 'ip';
    if (this.globalAttempts.full('all')) return 'global';
    return 'ok';
  }

  /** Counts the attempt as a failure up front, so logins running at the same time cannot all slip under the limit. */
  startLogin(cpf: string, ip: string | null): void {
    this.cpfFailures.add(this.hash(this.cpfDigits(cpf)));
    this.globalAttempts.add('all');
    const ipKey = this.ipKey(ip);
    if (ipKey) this.ipAttempts.add(ipKey);
  }

  failLogin(ip: string | null): void {
    const ipKey = this.ipKey(ip);
    if (ipKey) this.ipFailures.add(ipKey);
  }

  passLogin(cpf: string): void {
    this.cpfFailures.clear(this.hash(this.cpfDigits(cpf)));
  }

  /** The e-Campus never answered, so the attempt says nothing about the password. */
  abandonLogin(cpf: string): void {
    this.cpfFailures.removeLast(this.hash(this.cpfDigits(cpf)));
  }

  debugSnapshot(): unknown {
    return { cpf: this.cpfFailures.keys(), ip: [...this.ipFailures.keys(), ...this.ipAttempts.keys()] };
  }

  private cpfDigits(cpf: string): string {
    return normalizeCpf(cpf) ?? cpf.replace(/\D/g, '');
  }

  private ipKey(ip: string | null): string | null {
    return this.ipLimits && ip ? this.hash(`ip:${ip}`) : null;
  }

  // CPFs and IPs are kept only as an HMAC whose key never leaves this process.
  private hash(value: string): string {
    return createHmac('sha256', this.key).update(value).digest('base64url');
  }
}
