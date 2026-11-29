import { createHash, createPrivateKey, randomUUID, sign } from 'crypto';

const EMPTY_BODY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function signOnramperWidgetUrl(privateKeyPem, fields) {
  const timestamp = new Date().toISOString();
  const nonce = randomUUID();
  const expiry = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const canonicalParams = new URLSearchParams(fields);
  canonicalParams.sort();
  const canonicalQuery = canonicalParams.toString();
  const contentToSign = [
    'ONRAMPER-SIG-V2',
    timestamp,
    nonce,
    'GET',
    '/',
    canonicalQuery,
    '',
    EMPTY_BODY_SHA256
  ].join('\n');
  const privateKey = createPrivateKey(privateKeyPem.replace(/\\n/g, '\n'));
  const signature = sign(null, Buffer.from(contentToSign), privateKey);
  const apiKey = String(fields.apiKey || '');
  const url = new URL(apiKey.startsWith('pk_test_') ? 'https://buy.onramper.dev' : 'https://buy.onramper.com');
  for (const [key, value] of Object.entries(fields)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set('sigV2', `v2:${signature.toString('base64')}`);
  url.searchParams.set('sigV2Timestamp', timestamp);
  url.searchParams.set('sigV2Nonce', nonce);
  url.searchParams.set('sigV2Expiry', expiry);
  url.searchParams.set('sigV2Fields', Object.keys(fields).sort().join(','));
  return url.toString();
}

export function hashClientIp(ip) {
  return sha256(String(ip || '').trim());
}
