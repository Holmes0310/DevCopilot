import { afterEach, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { createClientId } from './client-id';

afterEach(() => vi.unstubAllGlobals());

it('generates unique UUIDs on HTTP origins without randomUUID', () => {
  vi.stubGlobal('crypto', { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) });
  const ids = Array.from({ length: 100 }, () => createClientId());
  expect(new Set(ids).size).toBe(100);
  for (const id of ids) {
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }
});

it('uses the native UUID API when available', () => {
  const randomUUID = vi.fn(() => 'native-id');
  vi.stubGlobal('crypto', { randomUUID });
  expect(createClientId()).toBe('native-id');
  expect(randomUUID).toHaveBeenCalledOnce();
});
