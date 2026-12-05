/**
 * Does `file` match an `accept` list such as `image/*,.pdf`, the way a native file input reads it? An empty list
 * accepts everything. A check for the merchant's sake only: the server must check type and size again.
 */
export function acceptsFile(file: File, accept: string) {
  if (!accept.trim()) return true;
  const name = file.name.toLowerCase(), type = file.type.toLowerCase();
  return accept.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean).some((a) =>
    a.startsWith('.') ? name.endsWith(a) : a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : type === a);
}
