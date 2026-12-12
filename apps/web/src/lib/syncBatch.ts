// Leave room below the server's 8 MiB request limit, including JSON syntax.
export function batchLength(changes: readonly unknown[], budget = 7 * 1024 * 1024) {
  const encoder = new TextEncoder();
  let size = encoder.encode('{"changes":[]}').length;
  for (let i = 0; i < changes.length; i++) {
    size += encoder.encode(JSON.stringify(changes[i])).length + (i ? 1 : 0);
    if (size > budget) return i;
  }
  return changes.length;
}
