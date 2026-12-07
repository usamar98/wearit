import { createHash, createPublicKey, verify } from "node:crypto";
import { z } from "zod";

const keySet = z.object({
  keys: z.array(z.object({ x: z.string().regex(/^[\w-]{43}=?$/) })),
});

export async function verifyFalWebhook(
  headers: Headers,
  body: Buffer,
  fetcher: typeof fetch = fetch,
) {
  const requestId = headers.get("x-fal-webhook-request-id");
  const userId = headers.get("x-fal-webhook-user-id");
  const timestamp = headers.get("x-fal-webhook-timestamp");
  const signature = headers.get("x-fal-webhook-signature");
  if (
    !requestId ||
    !userId ||
    !timestamp ||
    !signature ||
    !/^\d+$/.test(timestamp) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
    !/^[a-f0-9]{128}$/i.test(signature)
  )
    return false;

  const response = await fetcher("https://rest.fal.ai/.well-known/jwks.json", {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    next: { revalidate: 300 },
  });
  if (!response.ok) throw new Error("fal webhook keys unavailable");
  const { keys } = keySet.parse(await response.json());
  const digest = createHash("sha256").update(body).digest("hex");
  const message = Buffer.from([requestId, userId, timestamp, digest].join("\n"));
  const signed = Buffer.from(signature, "hex");
  return keys.some(({ x }) => {
    const publicKey = createPublicKey({
      format: "jwk",
      key: { kty: "OKP", crv: "Ed25519", x },
    });
    return verify(null, message, publicKey, signed);
  });
}
