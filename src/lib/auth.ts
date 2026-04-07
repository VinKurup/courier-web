const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

/** Helper to make authenticated API calls using Clerk's session token */
export async function authFetch(path: string, token: string, init?: RequestInit) {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`API error ${res.status}: ${text}`)
  }
  return res
}

/** Make an authenticated JSON request */
export async function authJson<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(path, token, init)
  return res.json()
}
