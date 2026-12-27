import { generateUuid, isValidUuidV4 } from './uuid.util';

describe('uuid.util', () => {
  it('generates valid RFC 4122 UUIDv4 strings', () => {
    const first = generateUuid();
    const second = generateUuid();

    expect(first).toHaveLength(36);
    expect(isValidUuidV4(first)).toBe(true);
    expect(isValidUuidV4(second)).toBe(true);
    expect(first).not.toBe(second);
  });

  it('rejects invalid UUID strings', () => {
    expect(isValidUuidV4('not-a-uuid')).toBe(false);
    expect(isValidUuidV4('')).toBe(false);
  });
});
