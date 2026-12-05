/**
 * Anonymous snippet sharing (BUILD_LIST task 5.3): the code rides in the URL
 * as base64url, so a first-time visitor can send a playground link without an
 * account or any server record.
 */
export function encodeShareCode(code: string): string {
  const bytes = new TextEncoder().encode(code);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function decodeShareCode(param: string | null): string | null {
  if (!param) return null;
  try {
    const base64 = param.replaceAll("-", "+").replaceAll("_", "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
