import { createHash } from 'crypto';

const TRACKING_PARAMETERS = new Set([
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
]);

export function canonicalizeResearchUrl(rawUrl: string): string {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('URL không hợp lệ.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Chỉ chấp nhận URL HTTP hoặc HTTPS.');
  }

  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^utm_/i.test(key) || TRACKING_PARAMETERS.has(key.toLowerCase())) {
      url.searchParams.delete(key);
    }
  }
  url.searchParams.sort();
  return url.toString();
}

export function researchUrlFingerprint(url: string): string {
  return createHash('sha256').update(canonicalizeResearchUrl(url)).digest('hex');
}
