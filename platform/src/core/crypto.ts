/**
 * 客户端零明文加密内核（Web Crypto API）
 * - KDF: PBKDF2-HMAC-SHA256 (210,000 次迭代)
 * - 对称加密: AES-256-GCM (随机 12 字节 IV)
 * - 信封架构: 每位用户独立 256-bit DEK，用户口令派生 KEK 仅包裹 DEK；
 *   管理员主库保存每位用户的 DEK 与 wrappedDek，从而无需保存或再次输入投资者明文密码即可随时更新数据并重新加密发布。
 */

export const DEFAULT_KDF_ITERATIONS = 210_000;

function getSubtle(): SubtleCrypto {
  if (typeof globalThis.crypto?.subtle === 'undefined') {
    throw new Error('当前环境不支持 Web Crypto API，请在 HTTPS 或 localhost 下访问。');
  }
  return globalThis.crypto.subtle;
}

export function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await getSubtle().digest('SHA-256', toArrayBuffer(data));
  return bytesToHex(new Uint8Array(digest));
}

/** 生成不暴露明文姓名的加盐检索指纹 */
export async function computeLookupHash(
  role: 'investor' | 'admin',
  identifier: string,
  manifestSalt: string
): Promise<string> {
  const normalized = identifier.trim().toLowerCase();
  return sha256Hex(`kh-vault-v2:${role}:${normalized}:${manifestSalt}`);
}

export async function deriveKekFromPassword(
  password: string,
  salt: Uint8Array,
  iterations = DEFAULT_KDF_ITERATIONS
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    toArrayBuffer(new TextEncoder().encode(password)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toArrayBuffer(salt),
      iterations,
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function importRawAesKey(rawBytes: Uint8Array): Promise<CryptoKey> {
  return getSubtle().importKey('raw', toArrayBuffer(rawBytes), { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function aesGcmEncrypt(
  key: CryptoKey,
  plaintext: Uint8Array
): Promise<{ iv: Uint8Array; ciphertext: Uint8Array }> {
  const iv = randomBytes(12);
  const encrypted = await getSubtle().encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plaintext)
  );
  return { iv, ciphertext: new Uint8Array(encrypted) };
}

export async function aesGcmDecrypt(
  key: CryptoKey,
  iv: Uint8Array,
  ciphertext: Uint8Array
): Promise<Uint8Array> {
  const decrypted = await getSubtle().decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ciphertext)
  );
  return new Uint8Array(decrypted);
}

/** 使用用户口令派生 KEK 并包裹 DEK（新建用户或重设密码时调用） */
export async function createOrRewrapVaultEnrollment(
  slotId: string,
  password: string,
  existingDekB64?: string,
  iterations = DEFAULT_KDF_ITERATIONS
) {
  const dekBytes = existingDekB64 ? base64ToBytes(existingDekB64) : randomBytes(32);
  const salt = randomBytes(16);
  const kek = await deriveKekFromPassword(password, salt, iterations);
  const wrapped = await aesGcmEncrypt(kek, dekBytes);
  return {
    slotId,
    dekB64: bytesToBase64(dekBytes),
    saltB64: bytesToBase64(salt),
    wrappedDekIvB64: bytesToBase64(wrapped.iv),
    wrappedDekB64: bytesToBase64(wrapped.ciphertext),
    updatedAt: new Date().toISOString(),
  };
}

/** 用 DEK 加密任意 JSON 载荷 */
export async function encryptJsonWithDek(
  dekB64: string,
  payload: unknown
): Promise<{ payloadIvB64: string; payloadB64: string }> {
  const dekKey = await importRawAesKey(base64ToBytes(dekB64));
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const { iv, ciphertext } = await aesGcmEncrypt(dekKey, plainBytes);
  return {
    payloadIvB64: bytesToBase64(iv),
    payloadB64: bytesToBase64(ciphertext),
  };
}

/** 用已有 DEK 直接解密 JSON 载荷（用于同标签页刷新后实时拉取并解密最新远端分片） */
export async function decryptJsonWithDek<T = unknown>(
  dekB64: string,
  payloadIvB64: string,
  payloadB64: string
): Promise<T> {
  const dekKey = await importRawAesKey(base64ToBytes(dekB64));
  const plainBytes = await aesGcmDecrypt(
    dekKey,
    base64ToBytes(payloadIvB64),
    base64ToBytes(payloadB64)
  );
  const text = new TextDecoder().decode(plainBytes);
  return JSON.parse(text) as T;
}

/** 通过用户口令解包 DEK 并解密 JSON 载荷 */
export async function decryptEnvelopeWithPassword<T = unknown>(params: {
  password: string;
  saltB64: string;
  wrappedDekIvB64: string;
  wrappedDekB64: string;
  payloadIvB64: string;
  payloadB64: string;
  iterations?: number;
}): Promise<{ dekB64: string; payload: T }> {
  const salt = base64ToBytes(params.saltB64);
  const kek = await deriveKekFromPassword(
    params.password,
    salt,
    params.iterations ?? DEFAULT_KDF_ITERATIONS
  );
  const dekBytes = await aesGcmDecrypt(
    kek,
    base64ToBytes(params.wrappedDekIvB64),
    base64ToBytes(params.wrappedDekB64)
  );
  const dekKey = await importRawAesKey(dekBytes);
  const plainBytes = await aesGcmDecrypt(
    dekKey,
    base64ToBytes(params.payloadIvB64),
    base64ToBytes(params.payloadB64)
  );
  const text = new TextDecoder().decode(plainBytes);
  return {
    dekB64: bytesToBase64(dekBytes),
    payload: JSON.parse(text) as T,
  };
}
