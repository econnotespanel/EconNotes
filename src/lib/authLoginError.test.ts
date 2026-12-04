import { describe, expect, it } from 'vitest';
import { isAuthServiceLimitError } from './authLoginError';

describe('isAuthServiceLimitError', () => {
  it('recognizes payment-required responses even without a message', () => {
    expect(isAuthServiceLimitError({ status: 402 })).toBe(true);
  });

  it('recognizes provider credit and quota messages', () => {
    expect(isAuthServiceLimitError({ message: 'Lovable credits exhausted' })).toBe(true);
    expect(isAuthServiceLimitError({ message: 'Quota exceeded' })).toBe(true);
    expect(isAuthServiceLimitError({ message: 'insufficient_quota', status: 429 })).toBe(true);
  });

  it('does not classify invalid credentials as a service limit', () => {
    expect(isAuthServiceLimitError({ message: 'Invalid login credentials', status: 400 })).toBe(
      false,
    );
  });
});
