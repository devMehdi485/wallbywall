// Visit reports are signed by the engineer (ECDSA P-256, SHA-256) on their own computer.
// The buyer's site knows the public key in advance, so nobody else can write a report,
// not even someone who controls the engineer's website or the connection.
const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" };
const DIGEST = { name: "ECDSA", hash: "SHA-256" };

/** The same report always gives the same bytes: keys sorted at every level. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

const toBase64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
const bytes = (report) => new TextEncoder().encode(canonical(report));

export async function signReport(report, privateJwk) {
  const key = await crypto.subtle.importKey("jwk", privateJwk, ALGORITHM, false, ["sign"]);
  return toBase64(await crypto.subtle.sign(DIGEST, key, bytes(report)));
}

/** True only when this exact report was signed with the matching private key. */
export async function verifyReport(report, signature, publicJwk) {
  try {
    const key = await crypto.subtle.importKey("jwk", publicJwk, ALGORITHM, false, ["verify"]);
    return await crypto.subtle.verify(DIGEST, key, fromBase64(signature), bytes(report));
  } catch {
    return false;
  }
}
