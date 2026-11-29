const ITERATIONS = 120000;

export type VaultSecrets = {
  mnemonic?: string;
  wallets?: any[];
};

export type SecretVault = {
  kdf: 'pbkdf2-sha256';
  iterations: number;
  salt: string;
  iv: string;
  data: string;
};

function copyBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: copyBuffer(salt), iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function sealSecrets(password: string, secrets: VaultSecrets): Promise<SecretVault> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: copyBuffer(iv) },
    key,
    new TextEncoder().encode(JSON.stringify(secrets))
  );
  return {
    kdf: 'pbkdf2-sha256',
    iterations: ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(encrypted))
  };
}

export async function openSecrets(vault: SecretVault | undefined, password: string): Promise<VaultSecrets | null> {
  if (!vault?.salt || !vault.iv || !vault.data) return null;
  try {
    const key = await deriveKey(password, base64ToBytes(vault.salt));
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: copyBuffer(base64ToBytes(vault.iv)) },
      key,
      copyBuffer(base64ToBytes(vault.data))
    );
    return JSON.parse(new TextDecoder().decode(plain)) as VaultSecrets;
  } catch {
    return null;
  }
}
