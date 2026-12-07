// Connects the reference UI kit screens to the login recipe and the SDK.
// The kit only draws screens and emits events. This file answers those events.
// Copy it next to your copy of `ui-kit/` and `recipes/login.ts`. It imports only types.
// Adjust the import path of `recipes/login` to your copy.
// `APP:` comments mark where your game must supply code, UI or a decision.
import type { AxylClient, AxylResult } from '@com2usplatform/hiveaxyl'
import type { AuthModule } from '@com2usplatform/hiveaxyl/auth'
import type { TokenModule } from '@com2usplatform/hiveaxyl/token'
import type {
  createLogin,
  GuestCredential,
  LoginResult,
  ProviderSignIn,
  SignedIn,
} from '../recipes/login'

/** Provider IDs that the kit uses. */
export type KitProviderId =
  'google' | 'apple' | 'googlePlayGames' | 'steam' | 'x' | 'username' | 'custom' | 'guest'

const SDK_TO_KIT: Readonly<Record<string, KitProviderId>> = {
  GOOGLE: 'google',
  SIGNIN_APPLE: 'apple',
  GOOGLE_PLAY_GAMES: 'googlePlayGames',
  STEAM: 'steam',
  X: 'x',
  USERNAME: 'username',
  CUSTOM_PROVIDER: 'custom',
}
const KIT_TO_SDK: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(SDK_TO_KIT).map(([sdk, kit]) => [kit, sdk]),
)

/** Converts an SDK provider ID, such as `SIGNIN_APPLE`, to the kit's ID, such as `apple`. */
export function toKitProviderId(sdkId: string): KitProviderId | undefined {
  return Object.hasOwn(SDK_TO_KIT, sdkId) ? SDK_TO_KIT[sdkId] : undefined
}

/** Converts a kit provider ID to the SDK's ID. Guest has no SDK provider ID. */
export function toSdkProviderId(kitId: string): string | undefined {
  return Object.hasOwn(KIT_TO_SDK, kitId) ? KIT_TO_SDK[kitId] : undefined
}

/** A screen handle that the kit returns. Each screen adds its own methods. */
interface Screen {
  readonly element: HTMLElement
  close(): void
  toast(message: string): void
}
interface LoginScreen extends Screen {
  setPending(value: boolean): void
  showFailure(): void
  /** Milliseconds before the pending state has shown for its least time. */
  pendingLeft?(): number
  /** Shows the done check on the chosen row. Returns how long it shows, 0 for none. */
  showDone?(): number
}
interface FormScreen extends Screen {
  setResult(result: string): void
  /** Milliseconds before the spinner has shown for its least time. */
  pendingLeft?(): number
  /** Shows the done check on the submit button. Returns how long it shows, 0 for none. */
  showDone?(): number
}
interface AccountScreen extends Screen {
  setProviders(providers: readonly KitProvider[]): void
  /** Ends a sign-out wait without a check. */
  setIdle?(): void
}
/** A screen that can show a done check after a request. */
interface DoneScreen {
  pendingLeft?(): number
  showDone?(): number
}
interface NoticeScreen extends Screen, DoneScreen {
  setIdle?(): void
}
interface KitProvider {
  readonly id: string
  readonly connected?: boolean
  readonly disabled?: boolean
}
type Open<S extends Screen> = (template: HTMLTemplateElement, options: object) => S

/** The kit's module exports. Import them from your copy of `ui-kit/` and pass them in. */
export interface UiKit {
  readonly openLogin: Open<LoginScreen>
  readonly openUsernameLogin: Open<FormScreen>
  readonly openPasswordChange: Open<FormScreen>
  readonly openAccount: Open<AccountScreen>
  readonly openNotice: Open<Screen>
  readonly openExternalBrowserNotice: Open<Screen>
}

/** The `<template>` element of each screen, pasted into your page. */
export interface UiKitTemplates {
  readonly login: HTMLTemplateElement
  readonly usernameLogin: HTMLTemplateElement
  readonly passwordChange: HTMLTemplateElement
  readonly account: HTMLTemplateElement
  readonly notice: HTMLTemplateElement
}

/** What your game supplies. Only `onSignedIn` is required. */
export interface GameHooks {
  /**
   * Called after every sign-in.
   * APP: check `isBlock` before gameplay starts, as `enterGameUnlessBlocked()` in `recipe-examples/initialization.ts` does.
   */
  onSignedIn(signedIn: SignedIn): void
  /** APP: the nickname, server and CS code from your game server. The SDK has none of them. */
  accountInfo?(): { readonly nickname: string; readonly server: string; readonly csCode: string }
  /**
   * APP: the SDK provider IDs linked to the player, from your game server.
   * This file calls it each time the account screen draws its rows, also right after a link or an unlink,
   * so return the current list. Leave it out to use what this page saw: the sign-in provider and the links and unlinks made here.
   */
  linkedProviders?(): readonly string[] | undefined
  /**
   * Called after a link or an unlink on the account screen, and when the player closes that screen.
   * APP: redraw what depends on the links, such as your password change button (`canChangePassword()`).
   */
  onAccountChanged?(): void
  /** APP: your own account creation flow. Leave it out to explain that a username sign-in creates the account. */
  onCreateAccount?(): void
  /** APP: a fresh one-time grant key from your game server. Leave it out to hide Custom on the sign-in screen. */
  customGrantKey?(): Promise<string | null>
}

export interface UiKitConnectionOptions {
  readonly axyl: Pick<AxylClient<{ auth: AuthModule; token: TokenModule }>, 'auth' | 'session'>
  readonly login: ReturnType<typeof createLogin>
  /** `preloadAppleJs` from `recipes/login.ts`. */
  readonly preloadAppleJs: () => void
  readonly kit: UiKit
  readonly templates: UiKitTemplates
  /**
   * Text by key for the kit and for this file. A missing kit key shows the key.
   * This file's own keys start with `example.` and default to `EXAMPLE_STRINGS`.
   */
  readonly strings: Readonly<Record<string, string>>
  /** Provider settings by kit ID. Only Google, X, Steam and Apple sign in through a provider window. */
  readonly providers: Partial<Record<'google' | 'x' | 'steam' | 'apple', ProviderSignIn>>
  /**
   * Order of the sign-in buttons. Defaults to the configured providers, then Username, Custom
   * when `customGrantKey` is set, and Guest. Google Play Games has no web sign-in, so it is never shown.
   */
  readonly loginProviders?: readonly KitProviderId[]
  /** Rows of the account screen. Defaults to Google, Apple, Steam, X, Username and Custom. */
  readonly accountProviders?: readonly KitProviderId[]
  /**
   * Holds the guest credential. Defaults to memory.
   * APP: keep it in `sessionStorage` as `createGuestHolder()` in `recipe-examples/guest-login.ts` does.
   */
  readonly guest?: { current: GuestCredential | null }
  /**
   * Passed to every screen as is: `lang`, `dir`, `theme` and `motion` (`false`: no motion).
   * Screen options such as the login screen's `card` pass through too.
   */
  readonly screenOptions?: Readonly<Record<string, unknown>>
  readonly game: GameHooks
}

const WINDOW_PROVIDERS = ['google', 'apple', 'steam', 'x'] as const
type WindowProvider = (typeof WINDOW_PROVIDERS)[number]
const isWindowProvider = (id: string): id is WindowProvider =>
  (WINDOW_PROVIDERS as readonly string[]).includes(id)

/**
 * English text for this file's own messages. The kit has no text for them.
 * Override any key in `strings`, for example with your translations.
 */
export const EXAMPLE_STRINGS: Readonly<Record<string, string>> = {
  'example.unavailable': 'This sign-in method is not available in this game.',
  'example.createAccount':
    'Enter a new username and password, then sign in. A username that does not exist yet gets a new account.',
  'example.newAccount': 'A new account was created with this username.',
  'example.passwordChanged': 'Your password was changed. Sign in with the new password.',
  'example.linkError': 'Linking failed. Please try again.',
  'example.unlinkPrompt': 'Unlink this sign-in method from your account?',
  'example.unlink': 'Unlink',
  'example.unlinkError': 'Unlinking failed. Please try again.',
  'example.deleteError': 'Account deletion failed. Please try again.',
  'example.logoutError': 'Sign-out failed. Please try again.',
}

/** The result when the game gave no grant key. Nothing was sent. */
const NO_GRANT_KEY = {
  kind: 'businessOutcome',
  code: 'grant_key_unavailable',
  step: 'validate',
} as const satisfies LoginResult

/** The result when the player pressed Cancel before the grant key came. Nothing was sent. */
const CANCELLED = {
  kind: 'failure',
  error: { code: 'Cancelled', message: 'The sign-in was cancelled.' },
  step: 'validate',
} as const satisfies LoginResult

/** Error codes that mean the network or the server did not answer in time. */
const NETWORK_ERRORS = new Set(['Unavailable', 'DeadlineExceeded'])

/**
 * Connects the four kit screens to the login recipe.
 * Call `start()` once when the game page loads. Open the account and password change screens
 * from your own buttons with `openAccount()` and `openPasswordChange()`.
 */
export function connectUiKit(o: UiKitConnectionOptions) {
  const { axyl, login, kit, templates, game } = o
  const guest = o.guest ?? { current: null }
  const strings = { ...EXAMPLE_STRINGS, ...o.strings }
  const copy = (key: string) => strings[key] ?? key
  /** SDK IDs of the providers linked to the signed-in player, as this page saw them. */
  const linked = new Set<string>()
  let current: Screen | null = null
  let disposed = false
  /** Screens that act on the signed-in player: account, password change and the notices they open. */
  const playerScreens = new WeakSet<Screen>()

  function show<S extends Screen>(open: Open<S>, template: HTMLTemplateElement, options: object) {
    const screen = open(template, { strings, ...o.screenOptions, ...options })
    current = screen
    return screen
  }
  const on = (screen: Screen, name: string, listener: (detail: Record<string, unknown>) => void) =>
    screen.element.addEventListener('axyl:' + name, (event) =>
      listener((event as CustomEvent<Record<string, unknown>>).detail),
    )

  /** Logs only the fields that are safe to log. Never log a whole result. */
  function report(r: LoginResult | AxylResult<unknown, string>) {
    const step = 'step' in r ? r.step : ''
    if (r.kind === 'failure') console.warn(r.kind, step, r.error.code, r.error.externalCode)
    else if (r.kind !== 'success') console.warn(r.kind, step, r.code)
  }

  function signedIn(r: SignedIn, providerId?: string) {
    linked.clear()
    if (providerId) linked.add(providerId)
    current?.close()
    current = null
    // Pass only these fields. A `guest()` result also carries the guest credential.
    game.onSignedIn({ playerId: r.playerId, isBlock: r.isBlock })
  }

  function loginProviders(): KitProviderId[] {
    const list =
      o.loginProviders ??
      ([
        ...WINDOW_PROVIDERS.filter((id) => o.providers[id]),
        'username',
        ...(game.customGrantKey ? (['custom'] as const) : []),
        'guest',
      ] satisfies KitProviderId[])
    // A provider window needs its settings, so a window provider without them gets no button.
    return list.filter(
      (id) => id !== 'googlePlayGames' && (!isWindowProvider(id) || o.providers[id] !== undefined),
    )
  }

  // The sign-in screen.
  function openLogin(signedOutReason?: string) {
    const ids = loginProviders()
    // Apple JS must be loaded before the player presses "Sign in with Apple".
    if (ids.includes('apple') && o.providers.apple) o.preloadAppleJs()
    const screen = show(kit.openLogin, templates.login, {
      providers: ids.map((id) => ({ id })),
      ...(signedOutReason ? { signedOutReason } : {}),
    })
    let running: AbortController | null = null
    // `dispose()` stops the sign-in that is running on this screen.
    stopRunning = () => running?.abort()

    /** `step` 0: hold for the least pending time. 1: show the optional done check. 2: finish. */
    function finish(
      r: LoginResult<SignedIn> | { kind: 'redirecting' },
      providerId?: string,
      step = 0,
    ) {
      if (disposed) return
      // A quick sign-in keeps the pending state for its least time, then shows the optional
      // done check, so every sign-in looks the same however fast the server answers.
      if (r.kind === 'success' && step < 2) {
        const wait = step === 0 ? (screen.pendingLeft?.() ?? 0) : (screen.showDone?.() ?? 0)
        if (wait > 0) {
          setTimeout(() => {
            if (!disposed && current === screen) finish(r, providerId, step + 1)
          }, wait)
          return
        }
        if (step === 0) {
          finish(r, providerId, 1)
          return
        }
      }
      running = null
      screen.setPending(false)
      if (r.kind === 'redirecting') return
      if (r.kind === 'success') {
        signedIn(r, 'provider' in r && typeof r.provider === 'string' ? r.provider : providerId)
        return
      }
      showLoginFailure(screen, r)
    }

    /** A recipe rejects only when the game code must change. Free the screen and keep the error. */
    function fail(error: unknown) {
      running = null
      if (!disposed) screen.setPending(false)
      console.error(error)
    }

    on(screen, 'login-cancel', () => running?.abort())
    on(screen, 'login-provider', ({ providerId }) => {
      if (running || typeof providerId !== 'string') return
      if (providerId === 'username') {
        openUsernameLogin()
        return
      }
      const ctrl = new AbortController()
      const { signal } = ctrl
      if (isWindowProvider(providerId)) {
        const p = o.providers[providerId]
        if (!p) return
        // Call the recipe before any `await`. Browsers open the sign-in window only during the click.
        const call = login.provider(p, { signal })
        running = ctrl
        screen.setPending(true)
        call.then((r) => finish(r), fail)
        return
      }
      if (providerId === 'guest') {
        running = ctrl
        screen.setPending(true)
        signInAsGuest(signal).then((r) => finish(r), fail)
        return
      }
      if (providerId === 'custom') {
        const fetchKey = game.customGrantKey
        if (!fetchKey) {
          noticeThen(() => openLogin(), { message: copy('example.unavailable') })
          return
        }
        running = ctrl
        screen.setPending(true)
        // Cancel must not wait for the game server, so stop waiting for the key on abort.
        const aborted = new Promise<null>((resolve) =>
          signal.addEventListener('abort', () => resolve(null), { once: true }),
        )
        void Promise.race([getGrantKey(fetchKey), aborted])
          .then((key) =>
            // After `dispose()` the key stays unused, so it is not spent on a sign-in nobody waits for.
            signal.aborted || disposed
              ? CANCELLED
              : key === null
                ? NO_GRANT_KEY
                : login.custom(key, { signal }),
          )
          .then((r) => finish(r, 'CUSTOM_PROVIDER'), fail)
      }
    })
    return screen
  }

  /** Returns `null` when the game has no key, logging the reason. A thrown error does not leave the screen pending. */
  async function getGrantKey(fetchKey: () => Promise<string | null>): Promise<string | null> {
    try {
      return await fetchKey()
    } catch (error) {
      console.warn('customGrantKey', error instanceof Error ? error.name : typeof error)
      return null
    }
  }

  async function signInAsGuest(signal: AbortSignal): Promise<LoginResult<SignedIn>> {
    const saved = guest.current
    if (saved) {
      const r = await login.restoreGuest(saved, { signal })
      // The credential stopped working, for example after the guest's first link.
      if (r.kind === 'businessOutcome' && r.code === 'invalid_guest_token') guest.current = null
      return r
    }
    // APP: pass `{ grantKey }` from your game server when the console requires keys for new guests.
    const r = await login.guest({ signal })
    // The credential comes back even when a later step failed. Keep it: the guest exists.
    if (r.guest) guest.current = r.guest
    return r
  }

  function showLoginFailure(screen: LoginScreen, r: Exclude<LoginResult, { kind: 'success' }>) {
    // The player closed the provider window or pressed Cancel. Show nothing.
    if (r.kind === 'businessOutcome' && r.code === 'user_canceled') return
    if (r.kind === 'failure' && r.error.code === 'Cancelled') return
    report(r)
    if (r.kind === 'failure' && r.error.externalCode === 'WebAuthPopupBlocked') {
      noticeThen(
        () => openLogin(),
        { reason: 'popupBlocked', gameUrl: location.href },
        kit.openExternalBrowserNotice,
      )
      return
    }
    // The kit has one sign-in failure message. Codes stay in the log.
    screen.showFailure()
  }

  /** Shows a notice. When the player closes it or picks a button, opens `back`. */
  function noticeThen(back: () => void, options: object, open: Open<Screen> = kit.openNotice) {
    const notice = show(open, templates.notice, { ...options, onClose: back })
    // The notice closes after this event. Open `back` once it has.
    on(notice, 'notice-choice', () => later(back))
    return notice
  }

  // The username sign-in screen.
  function openUsernameLogin() {
    // Closing the screen stops the running sign-in, so its late result does not sign the player in.
    let running: AbortController | null = null
    // Set once the sign-in succeeded, while the screen still shows its pending time and check.
    let signedInLater: (() => void) | null = null
    let closed = false
    stopRunning = () => running?.abort()
    const screen = show(kit.openUsernameLogin, templates.usernameLogin, {
      onClose: () => {
        running?.abort()
        closed = true
        // The SDK has already signed the player in. Finish now instead of going back to sign-in.
        if (signedInLater) signedInLater()
        else openLogin()
      },
    })
    on(screen, 'create-account', () => {
      if (game.onCreateAccount) {
        game.onCreateAccount()
        return
      }
      // `username()` creates the account when the username is new, so the same form serves both.
      noticeThen(() => openUsernameLogin(), { message: copy('example.createAccount') })
    })
    on(screen, 'username-login', ({ username, password }) => {
      if (typeof username !== 'string' || typeof password !== 'string') return
      const ctrl = new AbortController()
      running = ctrl
      // APP: pass `{ grantKey }` from your game server when the console requires keys for new accounts.
      login.username(username, password, { signal: ctrl.signal }).then((r) => {
        if (running === ctrl) running = null
        if (disposed || ctrl.signal.aborted) return
        if (r.kind === 'success') {
          const finishSignIn = () => {
            if (disposed || current !== screen || signedInLater !== finishSignIn) return
            signedInLater = null
            if (!closed) screen.setResult('success')
            signedIn(r, 'USERNAME')
            // A mistyped username also creates a new account, so tell the player.
            if (r.isNewAccount)
              show(kit.openNotice, templates.notice, { message: copy('example.newAccount') })
          }
          // A quick sign-in keeps the spinner for its least time, then shows the optional check.
          const showDone = () => {
            if (disposed || current !== screen) return
            const done = screen.showDone?.() ?? 0
            if (done > 0) setTimeout(finishSignIn, done)
            else finishSignIn()
          }
          signedInLater = finishSignIn
          const wait = screen.pendingLeft?.() ?? 0
          if (wait > 0) setTimeout(showDone, wait)
          else showDone()
          return
        }
        report(r)
        // The recipe creates an account for an unknown username, so this code means a wrong password.
        const invalid = r.kind === 'businessOutcome' && r.code === 'username_verify_failed'
        screen.setResult(invalid ? 'invalid-credentials' : 'temporary-error')
      }, (error: unknown) => {
        // The recipe rejects only when the game code must change. Free the form and keep the error.
        if (running === ctrl) running = null
        if (!disposed && !ctrl.signal.aborted) screen.setResult('temporary-error')
        console.error(error)
      })
    })
    return screen
  }

  // The password change screen. No recipe changes a password, so this calls the SDK.
  function openPasswordChange() {
    const screen = show(kit.openPasswordChange, templates.passwordChange, {})
    playerScreens.add(screen)
    on(screen, 'password-change', ({ currentPassword, newPassword }) => {
      if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') return
      if (current !== screen) return
      doneOnSignOut = { screen, reason: 'passwordChanged' }
      void axyl.auth
        .changeUsernamePassword({ body: { currentPassword, newPassword } })
        .then((r) => {
          // On success the SDK ends the session, and the `change` listener opens the sign-in screen.
          if (r.kind === 'success') {
            screen.setResult('success')
            return
          }
          if (doneOnSignOut?.screen === screen) doneOnSignOut = null
          report(r)
          if (r.kind === 'outcome' && r.code === 'username_verify_failed')
            screen.setResult('invalid-current')
          else if (r.kind === 'failure' && NETWORK_ERRORS.has(r.error.code))
            screen.setResult('network-error')
          else screen.setResult('temporary-error')
        })
    })
    return screen
  }

  // The account screen.
  /** SDK IDs of the linked providers: the game's list, or what this page saw. */
  const links = () => new Set(game.linkedProviders?.() ?? linked)

  function accountProviders(): KitProvider[] {
    const linkedNow = links()
    const ids = o.accountProviders ?? ['google', 'apple', 'steam', 'x', 'username', 'custom']
    return ids
      .filter((id) => id !== 'googlePlayGames' && id !== 'guest')
      .map((id) => {
        const connected = linkedNow.has(toSdkProviderId(id) ?? '')
        // No recipe links Username or Custom. They need a form or a grant key of the game's own.
        const disabled = !connected && !(isWindowProvider(id) && o.providers[id])
        return { id, connected, disabled }
      })
  }

  function openAccount() {
    const providers = accountProviders()
    // Apple JS must be loaded before the player presses Apple to link it.
    if (o.providers.apple && providers.some((p) => p.id === 'apple' && !p.connected)) {
      o.preloadAppleJs()
    }
    const screen = show(kit.openAccount, templates.account, {
      account: game.accountInfo?.() ?? { nickname: '', server: '', csCode: '' },
      providers,
      onClose: () => game.onAccountChanged?.(),
    })
    playerScreens.add(screen)
    on(screen, 'account-provider', ({ providerId, connected }) => {
      if (typeof providerId !== 'string' || current !== screen) return
      if (connected) {
        confirmUnlink(providerId)
        return
      }
      const p = isWindowProvider(providerId) ? o.providers[providerId] : undefined
      if (!p) return
      // Read the player before the call. A synchronous read keeps the click's permission to open the window.
      const linking = axyl.session.playerId()
      const started = sessionCount
      // Call the recipe before any `await`. Browsers open the sign-in window only during the click.
      void login.linkProvider(p).then((r) => {
        // The first link stops the player's guest credential from working, and so do these two codes.
        // Drop it even after `dispose()`.
        if (r.kind === 'success' && guest.current?.guestPlayerId === r.playerId)
          guest.current = null
        if (
          r.kind === 'businessOutcome' &&
          (r.code === 'provider_already_connected' || r.code === 'provider_type_already_exists') &&
          linking !== null &&
          guest.current?.guestPlayerId === linking
        ) {
          guest.current = null
        }
        // A sign-out or a sign-in meanwhile already changed the screen and the list.
        if (disposed || sessionCount !== started) return
        // Tell the game first: `linkedProviders()` may return a list that the game refreshes there.
        if (r.kind === 'success') {
          linked.add(r.providerId)
          game.onAccountChanged?.()
          screen.setProviders(accountProviders())
          return
        }
        if (r.kind === 'businessOutcome' && r.code === 'user_canceled') return
        if (r.kind === 'businessOutcome' && r.code === 'provider_already_connected') {
          linked.add(p.provider)
          game.onAccountChanged?.()
          screen.setProviders(accountProviders())
          return
        }
        report(r)
        // The window could not open. Ask the player to allow pop-ups or to open the game in a browser tab.
        if (r.kind === 'failure' && r.error.externalCode === 'WebAuthPopupBlocked') {
          playerScreens.add(
            noticeThen(
              () => openAccount(),
              { reason: 'popupBlocked', gameUrl: location.href },
              kit.openExternalBrowserNotice,
            ),
          )
          return
        }
        // APP: `provider_owned_by_other` and `provider_type_already_exists` need the player's decision.
        // Explain the choice. Never switch accounts or unlink a provider automatically.
        screen.toast(copy('example.linkError'))
      })
    })
    on(screen, 'account-delete', () => {
      if (current !== screen) return
      // No recipe deletes an account, so this calls the SDK. On success the SDK ends the session,
      // and the `change` listener opens the sign-in screen.
      const playerId = axyl.session.playerId()
      void axyl.auth.withdrawPlayer().then((r) => {
        if (r.kind === 'success') {
          if (guest.current?.guestPlayerId === playerId) guest.current = null
          return
        }
        report(r)
        screen.toast(copy('example.deleteError'))
      })
    })
    on(screen, 'account-logout', () => {
      if (current !== screen) return
      doneOnSignOut = { screen, reason: 'logout' }
      void login.logout().then((r) => {
        // Read `sessionCleared`, not `kind`. The `change` listener shows the check and opens the
        // sign-in screen.
        if (r.sessionCleared) return
        if (doneOnSignOut?.screen === screen) doneOnSignOut = null
        screen.setIdle?.()
        // `success` here means another sign-in had already replaced the session. That session stays.
        if (r.kind === 'success') return
        report(r)
        if (axyl.session.isSignedIn()) screen.toast(copy('example.logoutError'))
      })
    })
    return screen
  }

  // Unlink after the player confirms. No recipe unlinks a provider, so this calls the SDK.
  function confirmUnlink(kitId: string) {
    const providerId = toSdkProviderId(kitId)
    if (!providerId) return
    // The notice stays while the request runs: Unlink shows a spinner, then a check.
    const notice = show(kit.openNotice as Open<NoticeScreen>, templates.notice, {
      message: copy('example.unlinkPrompt'),
      primaryLabel: copy('example.unlink'),
      secondaryLabel: copy('common.cancel'),
      waitOnPrimary: true,
      onClose: () => openAccount(),
    })
    playerScreens.add(notice)
    on(notice, 'notice-choice', ({ choice }) => {
      // The notice closes after this event. Open the account screen once it has.
      if (choice !== 'primary') {
        later(() => openAccount())
        return
      }
      if (current !== notice) return
      const started = sessionCount
      void axyl.auth.unlinkProvider({ body: { providerId: providerId as never } }).then((r) => {
        // A sign-out or a sign-in meanwhile, even by the same player, already changed the screen and the list.
        if (disposed || sessionCount !== started) return
        if (r.kind !== 'success') {
          report(r)
          notice.setIdle?.()
          openAccount().toast(copy('example.unlinkError'))
          return
        }
        linked.delete(providerId)
        afterDone(notice, () => {
          if (sessionCount !== started) return
          game.onAccountChanged?.()
          openAccount()
        })
      })
    })
  }

  /**
   * After a request that succeeded on `screen`: keeps its spinner for the least time, shows its
   * done check, then runs `next`. Stops if the screen changed or the connection was disposed.
   */
  function afterDone(screen: Screen & DoneScreen, next: () => void) {
    const still = () => !disposed && current === screen
    const check = () => {
      if (!still()) return
      const done = screen.showDone?.() ?? 0
      if (done > 0) setTimeout(() => still() && next(), done)
      else next()
    }
    const wait = screen.pendingLeft?.() ?? 0
    if (wait > 0) setTimeout(check, wait)
    else check()
  }

  /** The screen whose request ends the session on success, and the reason that success gives. */
  let doneOnSignOut: { screen: Screen; reason: 'passwordChanged' | 'logout' } | null = null

  /** Runs `open` after the notice that called it has closed, unless the connection was disposed. */
  function later(open: () => void) {
    queueMicrotask(() => {
      if (!disposed) open()
    })
  }

  /** Stops the sign-in that runs on the open sign-in or username sign-in screen. */
  let stopRunning: () => void = () => {}

  /** Counts session changes, so a late answer can tell that the session it started in has ended. */
  let sessionCount = 0
  const stopListening = axyl.session.on('change', ({ state, reason }) => {
    sessionCount++
    if (disposed) return
    linked.clear()
    if (state === 'signedIn') {
      // A sign-in on this page also lands here, before its result. Its own screens finish it.
      // Any other sign-in, such as one your game started elsewhere, replaced the player, so close
      // a screen that acts on the old player. Its delete, unlink or password change must not run
      // for the new one.
      const old = current
      if (old && playerScreens.has(old)) {
        // Forget the screen first. Closing it moves focus, and your code may open a screen there.
        current = null
        doneOnSignOut = null
        old.close()
      }
      return
    }
    if (state !== 'signedOut') return
    // APP: also clear the player's cached data, such as mail and balances.
    const reasonText = reason === 'passwordChanged' ? copy('example.passwordChanged') : undefined
    const waiting = doneOnSignOut
    doneOnSignOut = null
    // A password change or sign-out on this page shows its check before the sign-in screen.
    // Another reason, such as an expired session, means that request did not succeed.
    if (waiting && waiting.reason === reason && current === waiting.screen) {
      const started = sessionCount
      afterDone(waiting.screen as Screen & DoneScreen, () => {
        if (sessionCount === started) openLogin(reasonText)
      })
      return
    }
    openLogin(reasonText)
  })

  return {
    /**
     * Finishes a provider sign-in that moved the page, then shows the sign-in screen if the player is signed out.
     * Call it once when the game page loads, before your router changes the address.
     */
    async start(): Promise<void> {
      const back = await login.completeProviderRedirect()
      if (disposed) return
      if (back === null) {
        if (!axyl.session.isSignedIn()) openLogin()
        return
      }
      if (back.kind === 'success') {
        signedIn(back, back.provider)
        return
      }
      if (axyl.session.isSignedIn()) {
        report(back)
        return
      }
      showLoginFailure(openLogin(), back)
    },
    openLogin: () => void openLogin(),
    openAccount: () => void openAccount(),
    openPasswordChange: () => void openPasswordChange(),
    /**
     * Whether the signed-in player has a username account. Only that account has a password to change,
     * so show your password change button only when this is true.
     */
    canChangePassword: (): boolean => links().has('USERNAME'),
    /** Stops answering session changes and closes the open screen. */
    dispose(): void {
      disposed = true
      stopRunning()
      stopListening()
      current?.close()
      current = null
    },
  }
}
