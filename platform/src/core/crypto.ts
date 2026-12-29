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

/** 纯 JS 标准 FIPS 180-4 SHA-256 兜底实现（确保非 HTTPS 环境下密码校验同样可用） */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256FallbackHex(input: string): string {
  const msg = new TextEncoder().encode(input);
  const bitLen = msg.length * 8;
  const paddedLen = Math.ceil((msg.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(msg);
  buf[msg.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle !== 'undefined') {
    const data = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', toArrayBuffer(data));
    return bytesToHex(new Uint8Array(digest));
  }
  return sha256FallbackHex(input);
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
  iterations = DEFAULT_KDF_ITERATIONS,
  kdfInput: 'password' | 'sha256-hex' = 'password'
) {
  const dekBytes = existingDekB64 ? base64ToBytes(existingDekB64) : randomBytes(32);
  const salt = randomBytes(16);
  const kdfSecret = kdfInput === 'sha256-hex' ? await sha256Hex(password) : password;
  const kek = await deriveKekFromPassword(kdfSecret, salt, iterations);
  const wrapped = await aesGcmEncrypt(kek, dekBytes);
  return {
    slotId,
    dekB64: bytesToBase64(dekBytes),
    saltB64: bytesToBase64(salt),
    wrappedDekIvB64: bytesToBase64(wrapped.iv),
    wrappedDekB64: bytesToBase64(wrapped.ciphertext),
    kdfInput,
    updatedAt: new Date().toISOString(),
  };
}

/** 过渡迁移辅助：仅用于从旧版明文 latest.json 的 SHA-256 哈希一次性封装为兼容分片，管理员后续重设口令后自动升级为独立口令模式 */
export async function createVaultEnrollmentFromSha256Hash(
  slotId: string,
  sha256HashHex: string,
  existingDekB64?: string,
  iterations = DEFAULT_KDF_ITERATIONS
) {
  const dekBytes = existingDekB64 ? base64ToBytes(existingDekB64) : randomBytes(32);
  const salt = randomBytes(16);
  const kek = await deriveKekFromPassword(sha256HashHex, salt, iterations);
  const wrapped = await aesGcmEncrypt(kek, dekBytes);
  return {
    slotId,
    dekB64: bytesToBase64(dekBytes),
    saltB64: bytesToBase64(salt),
    wrappedDekIvB64: bytesToBase64(wrapped.iv),
    wrappedDekB64: bytesToBase64(wrapped.ciphertext),
    kdfInput: 'sha256-hex' as const,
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
  kdfInput?: 'password' | 'sha256-hex';
}): Promise<{ dekB64: string; payload: T }> {
  const salt = base64ToBytes(params.saltB64);
  const kdfSecret =
    params.kdfInput === 'sha256-hex' ? await sha256Hex(params.password) : params.password;
  const kek = await deriveKekFromPassword(
    kdfSecret,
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
