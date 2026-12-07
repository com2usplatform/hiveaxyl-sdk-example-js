# Use the screens

Copy `common/` and the screen folders you need while keeping their relative paths. Load `common/common.css` and the stylesheet from each copied screen folder. Serve the files over HTTP for local development and HTTPS in production.

| Folder             | Module export        | Template               |
| ------------------ | -------------------- | ---------------------- |
| `login/`           | `openLogin`          | `login.html`           |
| `username-login/`  | `openUsernameLogin`  | `username-login.html`  |
| `password-change/` | `openPasswordChange` | `password-change.html` |
| `account/`         | `openAccount`        | `account.html`         |

Paste a screen's `<template>` into your page and give it an ID. Pass the template element and options to its module export. The options accept `strings`, a dictionary of text by key, and optional `lang`, `dir`, `theme` (`light` or `dark`), `motion` (`false` turns every motion off, as described under "Change the look") and `onClose`. Copy keys from the template and module or start with the sample dictionary in the sandbox. The keys match the reference UI kit for Unity, so one translation table can serve both kits. The visible field labels and the account delete confirmation are web additions with keys of their own. Missing strings display their keys, and the console warns once for each missing key. Provider names on the account screen are the exception, as described below. Keep placeholders short, such as "Current password": a long one is cut off in a narrow field, and the label above the field already says what it is for.

```js
import { openLogin } from './ui-kit/login/login.js'

const options = {
  providers: [{ id: 'google' }],
  strings: {
    'common.close': 'Close',
    'auth.login': 'Choose an account to sign in',
    'auth.loginError': 'Sign-in failed. Please try again.',
    'auth.provider.google': 'Sign in with Google',
  },
}

document.querySelector('#open-login').addEventListener('click', () => {
  const screen = openLogin(document.querySelector('#login-template'), options)
  screen.element.addEventListener('axyl:login-provider', ({ detail }) => {
    // Start the game's sign-in flow here while the click is active.
    console.info(detail.providerId)
  })
})
```

The returned handle has `element`, `close()` and `toast(message)`. Call `toast(message)` to show a short message on the open screen for 4 seconds, or 5 seconds when it wraps to two lines, for example when a link, sign-out or account deletion request fails. Opening another screen closes the current one. The `onClose` callback runs when the player dismisses the screen, or when the browser closes it on its own. It does not run for `close()` or when another screen replaces it. While a modal screen is open, it stops pointer, mouse, touch, keyboard and wheel events from bubbling past it, so handlers on `window` and `document` in the bubble phase do not see them. Handlers in the capture phase still run first: pause those while a modal is open. A press that began before the screen opened, such as the one that opened it, still ends for the game: its `pointerup` bubbles as usual, and so does its `mouseup` when the game also saw its `mousedown`. The `keyup` of a key held since before the screen opened bubbles too. If the game opens a screen on `pointerdown`, the click of that tap can land on a control of the new screen in some browsers, so in its first second the screen ignores a pointer `mousedown` or click whose press it did not see. Open screens on `click` where you can. When a modal closes while keys pressed in it are still held, such as the key that closed it, their repeats and releases are held back for up to a second, so the game does not see a lone `keyup` or a press without a release. A release after that second, or a new press of the key, reaches the game. When a tap on the dim closes a screen, the mouse events and the click that follow the tap are held back the same way. Login also supports `inline: true` and `showFailure()`. The login screen is a card, like every other screen. Pass `card: false` to drop the card when your game fills the window: the title and buttons then sit on a darker dim (60%), the close button sits at the top corner of the window, and a press on the space around the buttons also closes the screen. To blur the game behind it as well, add `.axyl-login[data-cardless]::backdrop { backdrop-filter: blur(4px); }` to your CSS. Provider entries may supply an `icon` URL with approved artwork. The kit ships no provider logos, so a provider without an `icon` shows a lettered chip: the first letter of the provider ID, such as `S` for Steam, or `GP` for Google Play Games. Pass `chipText`, for example `'G'`, to choose the letters, or `''` for a blank chip. Guest is the exception: without an `icon`, it shows the kit's own guest mark.

| Event                   | Detail                             |
| ----------------------- | ---------------------------------- |
| `axyl:login-provider`   | `{ providerId }`                   |
| `axyl:login-cancel`     | `{}`                               |
| `axyl:username-login`   | `{ username, password }`           |
| `axyl:create-account`   | `{}`                               |
| `axyl:password-change`  | `{ currentPassword, newPassword }` |
| `axyl:account-provider` | `{ providerId, connected }`        |
| `axyl:account-delete`   | `{}`                               |
| `axyl:account-logout`   | `{}`                               |
| `axyl:notice-choice`    | `{ choice }`                       |

Username login accepts an optional `validateUsername(value)` function. In username login and password change, the submit button stays disabled until every value is valid. Pressing Enter in a field before that shows the error under each field that needs one and moves focus to the first of those fields. Call `setResult('invalid-credentials')` or `setResult('temporary-error')` to release the pending state. After `setResult('success')` the screen stays pending until the game closes it, so it fades out as it is instead of turning back to its button label. Route account creation in the game's event listener.

Password change accepts `canSubmit` and has a `setCanSubmit(value)` method. Call `setResult('invalid-current')`, `setResult('temporary-error')` or `setResult('network-error')` to display the result and release the pending state. `setResult('success')` keeps the screen pending, because a changed password ends the session and the game moves on to sign-in. The screen shows no success message, since it closes right away.

While a request is pending, the submit button stays focused and is marked `aria-disabled`, the form is marked `aria-busy`, and the fields are read-only. Username login also disables account creation. A new request clears the previous form error.

Account accepts `account: { nickname, server, csCode }` and provider entries with `connected` and `disabled` flags. It reads each provider name from the `account.provider.[id]` string, for example `account.provider.google`. A provider without that string displays its ID. Call `setProviders(providers)` when link status changes. Confirming sign-out emits `axyl:account-logout` and keeps the confirm button pending, with Cancel and Close locked, until the game closes the screen. If sign-out fails, call `setIdle()` to go back to the account panel, and `toast(message)` to say why. The copy button uses the browser clipboard and shows the result.

## Finishing a request

A quick answer should not flash a spinner. Username login, password change, login with `setPending(true)`, the account sign-out and a notice with `waitOnPrimary` share two methods for the moment a request succeeds:

1. `pendingLeft()` returns the milliseconds left before the pending state has shown for its least time (`--axyl-motion-pending-min`, 400ms). Wait that long.
2. `showDone()` turns the spinner into a check and returns how long it shows (`--axyl-motion-done`, 350ms), or 0 when there is no check. Wait that long, then close the screen or open the next one.

After a password change, open the sign-in screen and say there that the password was changed, so the player can read it: call `toast(message)` on its handle with your `auth.passwordChange.success` string, or pass the message as `signedOutReason` to keep it on the screen.

On the login screen, Cancel ignores presses for 0.4 seconds after the pending state starts, and ignores the second click of a double click, so the press that started a sign-in does not cancel it.

## Optional browser states

- Open `common/notice.html` with `openNotice(template, options)` from `common/notice.js`. Pass `title`, `message`, `primaryLabel`, and an optional `secondaryLabel` for a confirmation. The selected button emits `axyl:notice-choice` with `{ choice: 'primary' }` or `{ choice: 'secondary' }` before the notice closes. With `waitOnPrimary: true`, the primary button instead stays pending until the game closes or replaces the notice, or calls `setIdle()` after a failed request. Escape and the close button use `onClose`.
- Open the same template with `openExternalBrowserNotice(template, options)`. Pass `reason: 'inApp'`, `'iframe'`, or `'popupBlocked'` and optionally `gameUrl`. The URL is selectable and the copy button reports the clipboard result.
- Pass `guestWarning: true` to login for a warning below Guest, or to account for an unlinked guest who needs to link a sign-in method before signing out.
- Pass `signedOutReason: 'otherTab'`, `'reload'`, or a custom message to login.
- Login emits `axyl:login-provider` for every press and does not lock itself. Call `setPending(true)` on the login handle inside that listener, before any `await`, so a second press does not start a second sign-in. It locks the provider buttons and shows a cancel button. The provider the player pressed keeps its text color, takes a Primary border and shows a spinner, the other providers look disabled, and a card below the list holds the status and the cancel button. If no provider was pressed, no row is marked and the spinner sits by the status. Listen for `axyl:login-cancel` to cancel the game's request. Call `setPending(false)` when the request ends.

Override the provisional copy with `strings`. The browser state keys are `web.notice.title`, `web.notice.ok`, `web.browser.title`, `web.browser.inApp`, `web.browser.iframe`, `web.browser.popupBlocked`, `web.browser.copy`, `web.browser.copied`, `web.browser.copyError`, `web.guest.warning`, `web.guest.link`, `web.signedOut.otherTab`, `web.signedOut.reload`, `web.login.pending`, and `web.login.cancel`.

## Change the look

Colors, sizes and radii are CSS custom properties at the top of `common/common.css`, declared on `.axyl-dialog`. Override them on the same selector in a stylesheet loaded after `common.css`. Setting them on `:root` has no effect, because the dialog declares its own values. The dark theme sets its values on `.axyl-dialog[data-theme='dark']`.

Primary (`--axyl-primary`), Muted (`--axyl-muted`), the field border (`--axyl-input-border`) and the sign-in method row border (`--axyl-row-border`) are dark enough to meet the WCAG 2.2 AA contrast minimums. If you change a color, keep text at 4.5:1 or more against its background and field and row borders at 3:1 or more. The toast sits 20px above the bottom of the window. Set `--axyl-toast-bottom`, or `--axyl-toast-top` with `--axyl-toast-bottom: auto`, to move it.

```css
.axyl-dialog {
  --axyl-primary: #0b5fff;
  --axyl-radius-popup: 16px;
}
```

The dim behind a modal is not a custom property, because older browsers do not pass custom properties to `::backdrop`. Override `.axyl-dialog::backdrop` instead, and `.axyl-backdrop`, the dim the kit draws in browsers without a modal `<dialog>`.

Motion times are custom properties on `.axyl-dialog` too: `--axyl-motion-fade`, `--axyl-motion-resize`, `--axyl-motion-open`, `--axyl-motion-icon`, `--axyl-motion-done` (the check shown before the next screen) and `--axyl-motion-pending-min` (the least time a pending state shows). Set one to `0ms` to turn that motion off. The dim and toast fades are fixed at 200ms and are not among them. To turn every motion off at once, pass `motion: false` to any open function, including `openNotice` and `openExternalBrowserNotice`: the screen and its dim then appear and change at once, with no check and no wait before the next screen, whatever your CSS sets. Spinners still turn, because they show that a request is running. When the player asks for reduced motion, the kit drops fades and resizing on its own.

The kit needs Chrome or Edge 93, Firefox 92, or Safari or iOS Safari 15.4, or a later version. Of these oldest versions, only Chrome 93 is tested. Safari on macOS is not tested yet. Firefox 92 to 97 has no modal `<dialog>` element, so there the kit draws its own dim, keeps focus inside the screen, even after a click on its text or the dim, and hides the page from assistive technology. That screen does not show over an element in fullscreen: put the whole document in fullscreen instead. Safari does not focus a button that is clicked or tapped, so when a screen opened that way closes, focus goes to the start of the page. The kit asks for Noto Sans and falls back to the system UI font. It ships no font files. The dark theme colors are provisional.
