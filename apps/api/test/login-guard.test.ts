import { describe, expect, it } from 'vitest';
import { LoginGuard } from '../src/ecampus/login-guard';

const CPF = '123.456.789-09';
const CPF_DIGITS = '12345678909';
const OTHER = '111.444.777-35';
const MINUTE = 60_000;

function clock(start = 0) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe('LoginGuard', () => {
  it('blocks a CPF after two failures for fifteen minutes', () => {
    const time = clock();
    const guard = new LoginGuard({ now: time.now });
    guard.recordFailure(CPF, '10.0.0.1');
    expect(guard.check(CPF, '10.0.0.1')).toBe('ok');
    guard.recordFailure(CPF, '10.0.0.2');
    expect(guard.check(CPF, '10.0.0.3')).toBe('cpf');
    expect(guard.check(OTHER, '10.0.0.3')).toBe('ok');
    time.advance(15 * MINUTE);
    expect(guard.check(CPF, '10.0.0.3')).toBe('ok');
  });

  it('clears the CPF counter after a successful login', () => {
    const guard = new LoginGuard();
    guard.recordFailure(CPF, null);
    guard.recordSuccess(CPF);
    guard.recordFailure(CPF, null);
    expect(guard.check(CPF, null)).toBe('ok');
  });

  it('counts the same CPF with and without the mask together [RF-4]', () => {
    const guard = new LoginGuard();
    guard.recordFailure(CPF, null);
    guard.recordFailure(CPF_DIGITS, null);
    expect(guard.check(` ${CPF_DIGITS} `, null)).toBe('cpf');
  });

  it('limits failures and attempts per IP only when IP limits are on', () => {
    const on = new LoginGuard({ ipLimits: true });
    const off = new LoginGuard({ ipLimits: false });
    for (let i = 0; i < 10; i++) {
      const cpf = String(10_000_000_000 + i);
      on.recordFailure(cpf, '10.0.0.9');
      off.recordFailure(cpf, '10.0.0.9');
    }
    expect(on.check(OTHER, '10.0.0.9')).toBe('ip');
    expect(on.check(OTHER, '10.0.0.10')).toBe('ok');
    expect(off.check(OTHER, '10.0.0.9')).toBe('ok');

    const busy = new LoginGuard({ ipLimits: true, now: clock().now });
    for (let i = 0; i < 60; i++) busy.recordAttempt('10.0.0.20');
    expect(busy.check(OTHER, '10.0.0.20')).toBe('ip');
  });

  it('caps logins per minute across everyone', () => {
    const time = clock();
    const guard = new LoginGuard({ now: time.now });
    for (let i = 0; i < 30; i++) guard.recordAttempt(`10.0.1.${i}`);
    expect(guard.check(OTHER, '10.0.2.1')).toBe('global');
    time.advance(MINUTE);
    expect(guard.check(OTHER, '10.0.2.1')).toBe('ok');
  });

  it('forgets the oldest keys beyond its size cap', () => {
    const guard = new LoginGuard({ maxEntries: 3 });
    for (const cpf of ['10000000001', '10000000002', '10000000003', '10000000004']) {
      guard.recordFailure(cpf, null);
      guard.recordFailure(cpf, null);
    }
    expect(guard.check('10000000001', null)).toBe('ok');
    expect(guard.check('10000000004', null)).toBe('cpf');
    expect((guard.debugSnapshot() as { cpf: unknown[] }).cpf).toHaveLength(3);
  });

  it('never keeps a CPF in clear', () => {
    const guard = new LoginGuard({ ipLimits: true });
    guard.recordFailure(CPF, '10.0.0.1');
    expect(JSON.stringify(guard.debugSnapshot())).not.toContain(CPF_DIGITS);
  });
});
