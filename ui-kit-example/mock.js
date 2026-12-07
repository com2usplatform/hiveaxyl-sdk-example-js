// Example only: `?mock=1` answers the Hive Axyl server calls inside the browser, so you can try
// the screens without an App ID. Nothing is sent to the server. Never ship this in a game.
// Provider sign-in still leaves the page: Steam opens the real Steam sign-in and fails on return.
// Username sign-in always signs in the same account, so it never shows the new account notice.

const DELAY = 300
const login = (playerId, code, providerList = []) => ({
  data: {
    playerId,
    createdAt: '2026-12-01T00:00:00Z',
    authorizationCode: code,
    providerList,
    isBlock: false,
  },
})
const answers = {
  'POST /auth/v1/guest': {
    data: {
      playerId: 10000000001,
      createdAt: '2026-12-01T00:00:00Z',
      authorizationCode: 'mock-code-guest',
      guestToken: 'mock-guest-token',
    },
  },
  'POST /auth/v1/guest/login': login(10000000001, 'mock-code-guest-2'),
  'POST /auth/v1/username/login': login(10000000002, 'mock-code-user', [
    { providerUserId: '700000', providerId: 'USERNAME', providerIndex: 100 },
  ]),
  'POST /token/v1/issue': {
    data: { accessToken: 'mock-access', refreshToken: 'mock-refresh', expiresIn: 3600 },
  },
  'PATCH /auth/v1/username/password': { data: null },
  'DELETE /auth/v1/player': { data: null },
  'POST /auth/v1/provider/unlink': { data: null },
  'POST /auth/v1/session/logout': { data: null },
}

/** Turns on mock answers when the page address has `?mock=1`. Call it before `createAxyl()`. */
export function useMockServerIfAsked() {
  if (new URLSearchParams(location.search).get('mock') !== '1') return false
  const realFetch = globalThis.fetch.bind(globalThis)
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    if (!/^[a-z-]+\.hiveaxyl\.com$/.test(url.hostname)) return realFetch(input, init)
    // Like a real request, a cancelled one rejects with the signal's reason.
    await new Promise((resolve, reject) => {
      const { signal } = request
      if (signal.aborted) return reject(signal.reason)
      const timer = setTimeout(resolve, DELAY)
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer)
          reject(signal.reason)
        },
        { once: true },
      )
    })
    const body = answers[`${request.method} ${url.pathname}`]
    return new Response(JSON.stringify(body ?? { code: 'not_found' }), {
      status: body ? 200 : 404,
      headers: { 'content-type': 'application/json' },
    })
  }
  const badge = document.createElement('p')
  badge.textContent = 'Mock server: nothing is sent to Hive Axyl.'
  badge.style.cssText =
    'position:fixed;inset-inline-start:8px;inset-block-end:8px;margin:0;padding:4px 8px;' +
    'border-radius:4px;background:#fff3cd;color:#664d03;font:12px/1.4 system-ui,sans-serif;z-index:1'
  document.body.append(badge)
  return true
}
