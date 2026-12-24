// Notificações push de vendas (Web Push) — implementação própria, sem
// biblioteca nova: VAPID (RFC 8292, JWT ES256) + payload cifrado
// aes128gcm (RFC 8291), usando só o node:crypto.
//
// As chaves VAPID nascem no servidor e ficam guardadas no banco
// (tabela push_config): só a chave PÚBLICA sai para o navegador do
// Admin, para ele criar a inscrição. A privada nunca sai do servidor.

import {
  createCipheriv,
  createECDH,
  createHmac,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign as cryptoSign,
} from "node:crypto";

export type PushSubscriptionData = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type EcJwk = {
  kty: string;
  crv?: string;
  x?: string;
  y?: string;
  d?: string;
};

export type VapidKeys = {
  publicKey: string; // base64url, ponto EC sem compressão (65 bytes)
  privateJwk: EcJwk;
};

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag: string;
  /** Som curto no aplicativo aberto (caixa registradora sintetizada). */
  sound?: "cash-register";
};

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function fromB64url(s: string): Buffer {
  return Buffer.from(s, "base64url");
}

function publicKeyRaw(jwk: EcJwk): Buffer {
  const x = fromB64url(jwk.x ?? "");
  const y = fromB64url(jwk.y ?? "");
  return Buffer.concat([Buffer.from([0x04]), x, y]);
}

export function generateVapidKeys(): VapidKeys {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const pubJwk = publicKey.export({ format: "jwk" }) as EcJwk;
  const privJwk = privateKey.export({ format: "jwk" }) as EcJwk;
  return { publicKey: b64url(publicKeyRaw(pubJwk)), privateJwk: privJwk };
}

function vapidJwt(endpoint: string, keys: VapidKeys, subject: string): string {
  const aud = new URL(endpoint).origin;
  const header = b64url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64url(
    Buffer.from(
      JSON.stringify({
        aud,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: subject,
      }),
    ),
  );
  const unsigned = `${header}.${payload}`;
  const key = createPrivateKey({ key: keys.privateJwk as never, format: "jwk" });
  const signature = cryptoSign("sha256", Buffer.from(unsigned), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  return `${unsigned}.${b64url(signature)}`;
}

// HKDF-SHA256 (RFC 5869) com as peças do RFC 8291.
function hkdfExtract(salt: Buffer, ikm: Buffer): Buffer {
  return createHmac("sha256", salt).update(ikm).digest();
}
function hkdfExpand(prk: Buffer, info: Buffer, length: number): Buffer {
  const out: Buffer[] = [];
  let prev = Buffer.alloc(0);
  for (let i = 1; Buffer.concat(out).length < length; i++) {
    prev = createHmac("sha256", prk)
      .update(Buffer.concat([prev, info, Buffer.from([i])]))
      .digest();
    out.push(prev);
  }
  return Buffer.concat(out).subarray(0, length);
}

/** Cifra o payload para uma inscrição (aes128gcm, RFC 8291). */
export function encryptPushPayload(
  subscription: PushSubscriptionData,
  payload: string,
): Buffer {
  const uaPublic = fromB64url(subscription.p256dh);
  const authSecret = fromB64url(subscription.auth);
  const ecdh = createECDH("prime256v1");
  const asPublic = ecdh.generateKeys();
  const shared = ecdh.computeSecret(uaPublic);

  const prkKey = hkdfExtract(authSecret, shared);
  const keyInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    uaPublic,
    asPublic,
  ]);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);
  const salt = randomBytes(16);
  const prk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16);
  const nonce = hkdfExpand(prk, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12);

  // Texto + delimitador final 0x02 (último registro, sem padding extra).
  const plaintext = Buffer.concat([Buffer.from(payload, "utf8"), Buffer.from([0x02])]);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  const header = Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic]);
  return Buffer.concat([header, ciphertext, tag]);
}

export type PushSendResult = { ok: boolean; status: number; gone: boolean };

/** Envia um push para uma inscrição. Nunca lança: falha vira resultado. */
export async function sendWebPush(
  subscription: PushSubscriptionData,
  payload: PushPayload,
  keys: VapidKeys,
  subject = "mailto:vfshop0998@gmail.com",
): Promise<PushSendResult> {
  try {
    const body = encryptPushPayload(subscription, JSON.stringify(payload));
    const jwt = vapidJwt(subscription.endpoint, keys, subject);
    const res = await fetch(subscription.endpoint, {
      method: "POST",
      headers: {
        Authorization: `vapid t=${jwt}, k=${keys.publicKey}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
        Urgency: "high",
      },
      body: new Uint8Array(body),
    });
    return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch (e) {
    console.error("[push] falha ao enviar:", e instanceof Error ? e.message : e);
    return { ok: false, status: 0, gone: false };
  }
}

/** Chave pública que combina com a privada guardada. */
export function vapidPublicFromPrivate(privateJwk: EcJwk): string {
  const pub = createPublicKey({ key: privateJwk as never, format: "jwk" });
  const jwk = pub.export({ format: "jwk" }) as EcJwk;
  return b64url(publicKeyRaw(jwk));
}

/** Confere se a chave pública guardada combina com a privada (sanidade). */
export function vapidPublicMatches(keys: VapidKeys): boolean {
  try {
    const pub = createPublicKey({ key: keys.privateJwk as never, format: "jwk" });
    const jwk = pub.export({ format: "jwk" }) as EcJwk;
    return b64url(publicKeyRaw(jwk)) === keys.publicKey;
  } catch {
    return false;
  }
}
