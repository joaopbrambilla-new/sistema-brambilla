import { createHmac } from 'crypto'

function getHmacKey(): Buffer {
  const secret = process.env.CREDENTIALS_SECRET
  if (!secret || secret.length !== 64) {
    throw new Error('CREDENTIALS_SECRET must be a 64-character hex string')
  }
  return Buffer.from(secret, 'hex')
}

export function signOAuthState(payload: { clientId: string; organizationId: string }): string {
  const data = JSON.stringify({ ...payload, ts: Date.now() })
  const hmac = createHmac('sha256', getHmacKey()).update(data).digest('hex').slice(0, 16)
  return Buffer.from(`${data}:${hmac}`).toString('base64url')
}

export function verifyOAuthState(state: string): { clientId: string; organizationId: string } {
  let raw: string
  try {
    raw = Buffer.from(state, 'base64url').toString()
  } catch {
    throw new Error('Invalid OAuth state')
  }
  const lastColon = raw.lastIndexOf(':')
  if (lastColon === -1) throw new Error('Invalid OAuth state format')
  const data = raw.slice(0, lastColon)
  const hmac = raw.slice(lastColon + 1)
  const expectedHmac = createHmac('sha256', getHmacKey()).update(data).digest('hex').slice(0, 16)
  if (hmac !== expectedHmac) throw new Error('OAuth state signature invalid')
  const parsed = JSON.parse(data) as { clientId: string; organizationId: string; ts: number }
  if (Date.now() - parsed.ts > 10 * 60 * 1000) throw new Error('OAuth state expired')
  return { clientId: parsed.clientId, organizationId: parsed.organizationId }
}
