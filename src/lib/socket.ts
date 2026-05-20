import { io, type Socket } from 'socket.io-client'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

type TokenGetter = () => Promise<string | null>

let socket: Socket | null = null

/**
 * Returns the singleton socket. Lazily constructs on first call. The auth
 * callback is invoked on every connect + reconnect, so we always hand over
 * a fresh Clerk session token (they expire ~60s).
 */
export function getSocket(getToken: TokenGetter): Socket {
  if (socket) return socket
  socket = io(API_URL, {
    autoConnect: false,
    transports: ['websocket'],
    auth: (cb: (data: Record<string, string>) => void) => {
      void getToken().then((token) => cb({ token: token ?? '' }))
    },
  })
  return socket
}

/**
 * Tear down the singleton — call on sign-out or app teardown. Returns the
 * socket to null so the next getSocket() call constructs a fresh instance.
 */
export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect()
    socket.removeAllListeners()
    socket = null
  }
}
