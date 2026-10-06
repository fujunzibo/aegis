/**
 * Solana signing helpers for the extension service worker.
 * Uses WebCrypto Ed25519 (Chrome 113+). The secret key never leaves the extension.
 */

const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ED25519_PKCS8_PREFIX = new Uint8Array([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20
]);

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function hexToBytes(hex) {
  const h = hex.length % 2 ? `0${hex}` : hex;
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function encodeBase58(bytes) {
  const src = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let zeros = 0;
  while (zeros < src.length && src[zeros] === 0) zeros++;
  const digits = [0];
  for (let i = zeros; i < src.length; i++) {
    let carry = src[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let str = '1'.repeat(zeros);
  for (let i = digits.length - 1; i >= 0; i--) str += B58_ALPHABET[digits[i]];
  return str;
}

export function decodeBase58(str) {
  const map = Object.create(null);
  for (let i = 0; i < B58_ALPHABET.length; i++) map[B58_ALPHABET[i]] = i;
  const bytes = [0];
  for (const char of str) {
    const value = map[char];
    if (value === undefined) throw new Error('无效的 base58 字符');
    let carry = value;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  let leading = 0;
  while (leading < str.length && str[leading] === '1') leading++;
  const out = new Uint8Array(leading + bytes.length);
  for (let i = 0; i < bytes.length; i++) out[out.length - 1 - i] = bytes[i];
  return out;
}

function readCompactU16(bytes, offset) {
  let value = 0;
  let shift = 0;
  let cursor = offset;
  for (;;) {
    if (cursor >= bytes.length) throw new Error('交易数据不完整');
    const b = bytes[cursor++];
    value |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { value, offset: cursor };
    shift += 7;
    if (shift > 14) throw new Error('交易长度编码无效');
  }
}

function bytesEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function seedFromSecretHex(secretKeyHex) {
  const raw = hexToBytes(String(secretKeyHex || '').replace(/^0x/i, ''));
  if (raw.length !== 32 && raw.length !== 64) {
    throw new Error('Solana 私钥长度无效');
  }
  return raw.slice(0, 32);
}

async function importEd25519(seed32) {
  const pkcs8 = new Uint8Array(ED25519_PKCS8_PREFIX.length + seed32.length);
  pkcs8.set(ED25519_PKCS8_PREFIX, 0);
  pkcs8.set(seed32, ED25519_PKCS8_PREFIX.length);
  return crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, true, ['sign']);
}

function base64UrlToBytes(s) {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return base64ToBytes(b64);
}

export async function publicKeyFromSecretHex(secretKeyHex) {
  const seed = seedFromSecretHex(secretKeyHex);
  const key = await importEd25519(seed);
  const jwk = await crypto.subtle.exportKey('jwk', key);
  if (!jwk?.x) throw new Error('无法从私钥导出 Solana 公钥');
  const pub = base64UrlToBytes(jwk.x);
  if (pub.length !== 32) throw new Error('Solana 公钥长度无效');
  return pub;
}

export async function assertSecretMatchesAddress(address, secretKeyHex) {
  const derived = await publicKeyFromSecretHex(secretKeyHex);
  const expected = decodeBase58(address);
  if (expected.length !== 32 || !bytesEqual(derived, expected)) {
    throw new Error('Solana 私钥与地址不匹配');
  }
  return derived;
}

async function signBytes(seed32, message) {
  const key = await importEd25519(seed32);
  const sig = await crypto.subtle.sign({ name: 'Ed25519' }, key, message);
  return new Uint8Array(sig);
}

export async function signSolanaMessage(secretKeyHex, message) {
  const msg = message instanceof Uint8Array ? message : new Uint8Array(message);
  const seed = seedFromSecretHex(secretKeyHex);
  const signature = await signBytes(seed, msg);
  return { signedMessage: msg, signature };
}

/**
 * Partially sign a serialized legacy or versioned (v0) transaction.
 * Returns the full signed transaction and the first signature (transaction id bytes).
 */
export async function signSolanaTransaction(secretKeyHex, txBytes) {
  const tx = txBytes instanceof Uint8Array ? txBytes : new Uint8Array(txBytes);
  const pub = await publicKeyFromSecretHex(secretKeyHex);
  const { value: sigCount, offset: afterCount } = readCompactU16(tx, 0);
  if (sigCount < 1) throw new Error('交易没有签名槽位');
  const messageOffset = afterCount + sigCount * 64;
  if (messageOffset > tx.length) throw new Error('交易长度无效');
  const message = tx.subarray(messageOffset);

  let cursor = 0;
  if ((message[0] & 0x80) !== 0) cursor = 1;
  const numRequired = message[cursor];
  cursor += 3;
  const accounts = readCompactU16(message, cursor);
  cursor = accounts.offset;

  let signerIndex = -1;
  for (let i = 0; i < numRequired && i < accounts.value; i++) {
    const key = message.subarray(cursor + i * 32, cursor + (i + 1) * 32);
    if (bytesEqual(key, pub)) {
      signerIndex = i;
      break;
    }
  }
  if (signerIndex < 0) throw new Error('这笔交易不需要当前 Solana 账户签名');
  if (signerIndex >= sigCount) throw new Error('交易签名槽位不足');

  const signature = await signBytes(seedFromSecretHex(secretKeyHex), message);
  const signed = new Uint8Array(tx);
  signed.set(signature, afterCount + signerIndex * 64);
  return {
    signedTransaction: signed,
    signature: signed.slice(afterCount, afterCount + 64)
  };
}
