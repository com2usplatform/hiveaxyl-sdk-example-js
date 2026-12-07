// Example game page: the UI kit screens connected to the login recipe with `connect.ts`.
// Build the TypeScript files into `js/` first. See "Connect the UI kit" in README.md.
// `APP:` comments mark where your game must supply code, UI or a decision.
import { createLogin, preloadAppleJs } from './js/recipes/login.js'
import { connectUiKit } from './js/ui-kit-example/connect.js'
import { openAccount } from './ui-kit/account/account.js'
import { openExternalBrowserNotice, openNotice } from './ui-kit/common/notice.js'
import { openLogin } from './ui-kit/login/login.js'
import { openPasswordChange } from './ui-kit/password-change/password-change.js'
import { openUsernameLogin } from './ui-kit/username-login/username-login.js'
import { strings } from './strings.js'
import { useMockServerIfAsked } from './mock.js'

// APP: your App ID and Client ID from the Hive Axyl console.
const APP_ID = 'com.example.game'
const CLIENT_ID = 'YOUR_CLIENT_ID'

// APP: the providers your game offers, as in `recipe-examples/provider-login.ts`.
// Google and X need both addresses registered, and Apple needs the callback page. Steam needs neither.
// "Prepare the console" in INTEGRATION.md lists what each provider needs.
// Use each address character for character. Do not build them from `location.href`,
// which carries the query and the hash.
const CALLBACK = `${location.origin}/callback/callback.html`
const GAME_PAGE = `${location.origin}/ui-kit-example/index.html`
const providers = {
  steam: { provider: 'STEAM', redirectUri: CALLBACK, fallbackRedirectUri: GAME_PAGE },
}

// Comparison only: `?check=0` turns off the check that the kit shows when a sign-in is done.
// In your game, set `--axyl-motion-done: 0ms` on `.axyl-dialog` in your CSS instead.
if (new URLSearchParams(location.search).get('check') === '0') {
  const style = document.createElement('style')
  style.textContent = '.axyl-dialog { --axyl-motion-done: 0ms; }'
  document.head.append(style)
}

// Comparison only: `?card=0` shows the login screen without its card, on a darker dim, as a
// game whose canvas fills the window may choose. In your game, pass `card: false` to `openLogin`.
const loginCard = new URLSearchParams(location.search).get('card') !== '0'

// Comparison only: `?motion=0` opens every screen without motion: no fades, no resizing and no
// check before the next screen. Spinners still turn. In your game, pass `motion: false` to the
// kit's open functions, as `screenOptions` does here.
const motion = new URLSearchParams(location.search).get('motion') !== '0'

const status = document.querySelector('#status')
const loginButton = document.querySelector('#open-login')
const accountButton = document.querySelector('#open-account')
const passwordButton = document.querySelector('#open-password-change')

/**
 * Loads a screen's `<template>` from the kit folder.
 * APP: you can paste the templates into your page instead, as the kit README describes.
 */
async function loadTemplate(path) {
  const response = await fetch(new URL(path, import.meta.url))
  if (!response.ok) throw new Error(`Cannot load ${path} (${response.status})`)
  const holder = document.createElement('div')
  holder.innerHTML = await response.text()
  const template = holder.querySelector('template')
  if (!template) throw new Error(`No <template> in ${path}`)
  document.body.append(template)
  return template
}

/**
 * Keeps the guest credential in `sessionStorage` for this tab, so "Play as guest" after a reload
 * signs the same guest back in. See `createGuestHolder()` in `recipe-examples/guest-login.ts`.
 * APP: use a key with your game's own prefix.
 */
function sessionGuest(key) {
  const filled = (value) => typeof value === 'string' && value !== ''
  let current = null
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (filled(saved?.guestPlayerId) && filled(saved?.guestToken)) {
      current = { guestPlayerId: saved.guestPlayerId, guestToken: saved.guestToken }
    }
  } catch {
    // Blocked storage or a damaged value. Start without a guest.
  }
  return {
    get current() {
      return current
    },
    set current(value) {
      current = value && { guestPlayerId: value.guestPlayerId, guestToken: value.guestToken }
      try {
        if (current) sessionStorage.setItem(key, JSON.stringify(current))
        else sessionStorage.removeItem(key)
      } catch {
        // Storage is blocked. The credential lives in memory until a reload.
      }
    },
  }
}

function showSignedOut() {
  status.textContent = 'Signed out.'
  loginButton.hidden = false
  accountButton.hidden = true
  passwordButton.hidden = true
}

async function main() {
  // Example only: `?mock=1` answers the server calls in the browser. See `mock.js`.
  const mocked = useMockServerIfAsked()
  const { createAxyl, auth, token } = globalThis.HiveAxylSDK
  const created = createAxyl({
    appId: APP_ID,
    clientId: CLIENT_ID,
    modules: { auth: auth(), token: token() },
  })
  if (created.kind === 'failure') {
    // The page is not served over HTTPS or localhost, or Web Crypto is missing.
    status.textContent = `The SDK cannot run here (${created.error.code}).`
    return
  }
  const axyl = created.client
  axyl.session.on('change', ({ state }) => {
    if (state === 'signedOut') showSignedOut()
  })

  const [login, usernameLogin, passwordChange, account, notice] = await Promise.all([
    loadTemplate('./ui-kit/login/login.html'),
    loadTemplate('./ui-kit/username-login/username-login.html'),
    loadTemplate('./ui-kit/password-change/password-change.html'),
    loadTemplate('./ui-kit/account/account.html'),
    loadTemplate('./ui-kit/common/notice.html'),
  ])

  const ui = connectUiKit({
    axyl,
    login: createLogin(axyl, { clientId: CLIENT_ID }),
    preloadAppleJs,
    // A mock guest is not a real one, so it gets its own key.
    guest: sessionGuest(mocked ? 'mygame:guest:mock' : 'mygame:guest'),
    kit: {
      openLogin,
      openUsernameLogin,
      openPasswordChange,
      openAccount,
      openNotice,
      openExternalBrowserNotice,
    },
    templates: { login, usernameLogin, passwordChange, account, notice },
    strings,
    providers,
    // Only the login screen reads `card`. Every screen reads `motion`.
    screenOptions: { ...(loginCard ? {} : { card: false }), ...(motion ? {} : { motion: false }) },
    game: {
      onSignedIn({ playerId, isBlock }) {
        // APP: stop before gameplay when `isBlock` is true. Call `auth.getBlockStatus()` for the reason.
        status.textContent = isBlock
          ? `Player ${playerId} is restricted.`
          : `Signed in as player ${playerId}.`
        loginButton.hidden = true
        accountButton.hidden = false
        passwordButton.hidden = !ui.canChangePassword()
      },
      // Only a username account has a password to change. Linking and unlinking can change that.
      onAccountChanged() {
        passwordButton.hidden = !ui.canChangePassword()
      },
      // APP: values from your game server.
      accountInfo: () => ({ nickname: 'Player', server: 'Server 1', csCode: 'CS-0000' }),
    },
  })
  // The player can close the sign-in screen. This button opens it again.
  loginButton.addEventListener('click', () => ui.openLogin())
  accountButton.addEventListener('click', () => ui.openAccount())
  passwordButton.addEventListener('click', () => ui.openPasswordChange())
  showSignedOut()
  await ui.start()
}

main().catch((error) => {
  status.textContent = `The example cannot start: ${error.message}`
})
