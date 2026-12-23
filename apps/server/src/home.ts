import { isIP } from 'node:net';

// Addresses that only exist on this computer, a home network or a private VPN.
// A server on Unraid or a NAS is usually opened this way over plain HTTP. Names
// that could resolve on the public internet still need HTTPS.
export function homeAddress(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (isIP(host) === 4) {
    const [a, b] = host.split('.').map(Number);
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  if (isIP(host) === 6) return host === '::1' || /^(f[cd]|fe[89ab])/.test(host);
  return /^[a-z0-9_-]+$/.test(host) || /\.(localhost|local|lan|home|internal|home\.arpa)$/.test(host);
}
