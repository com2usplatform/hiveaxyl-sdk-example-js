import { drawIcon, iconIn, motionTime, openScreen, providerButton } from '../common/common.js'

// After the pending state starts, Cancel ignores presses for this long (ms).
const cancelGuard = 400

const defaults = {
  'web.guest.warning': 'Closing this tab can cause you to lose your guest account and purchases.',
  'web.signedOut.otherTab': 'You were signed out because this account signed in on another tab.',
  'web.signedOut.reload': 'Sign in again to continue after reloading the page.',
  'web.login.pending': 'Waiting for sign-in to finish…',
  'web.login.cancel': 'Cancel sign-in',
}

export function openLogin(template, options = {}) {
  return openScreen(
    template,
    {
      ...options,
      strings: { ...defaults, ...options.strings },
      dismissOnBackdrop: !options.inline,
      // The login overlay is a card, as every popup. `card: false` drops the card, so the title
      // and buttons sit on a darker dim over the game. An inline login always has its card.
      cardless: options.card === false && !options.inline,
    },
    ({ find, copy, emit, toast, dialog, id, morph, fade }) => {
      const list = find('[data-providers]')
      const providers = options.providers ?? []
      const pending = document.createElement('div')
      pending.className = 'axyl-login-pending'
      pending.hidden = true
      const status = document.createElement('p')
      status.id = id + '-pending'
      const cancel = document.createElement('button')
      cancel.type = 'button'
      cancel.textContent = copy('web.login.cancel')
      cancel.setAttribute('aria-describedby', status.id)
      // The press that starts a sign-in can land again on Cancel, which takes focus and appears
      // under the pointer: the second click of a double click or tap, or a second Enter or Space.
      // Ignore that press, so a sign-in is not cancelled before the player sees the button.
      cancel.addEventListener('click', (event) => {
        if (event.detail > 1 || performance.now() - shownAt < cancelGuard || leaving) return
        emit('login-cancel')
      })
      pending.append(status, cancel)
      list.after(pending)

      const reason = options.signedOutReason
      if (reason) {
        const notice = document.createElement('p')
        notice.dataset.webNotice = ''
        notice.className = 'axyl-signed-out'
        notice.id = id + '-signed-out'
        notice.textContent = ['otherTab', 'reload'].includes(reason)
          ? copy('web.signedOut.' + reason)
          : reason
        list.before(notice)
        dialog.setAttribute('aria-describedby', notice.id)
      }
      // Apply the column count in the next frame. A change inside the callback resizes the observed
      // area again in the same frame, which WebKit reports as a ResizeObserver loop error.
      let layoutFrame
      const observer = new ResizeObserver(([entry]) => {
        const twoColumns = String(providers.length >= 5 && entry.contentRect.width >= 528)
        cancelAnimationFrame(layoutFrame)
        layoutFrame = requestAnimationFrame(() => {
          list.dataset.twoColumns = twoColumns
        })
      })
      observer.observe(find('.axyl-content'))
      const buttons = []
      let selectedProviderButton
      // A selection the app did not act on stops counting once the player focuses another control.
      // Focus that returns to the dialog itself, as when the window regains focus, keeps it.
      dialog.addEventListener('focusin', (event) => {
        if (event.target !== selectedProviderButton && event.target !== dialog)
          selectedProviderButton = undefined
      })
      for (const provider of providers) {
        const button = providerButton(provider, copy('auth.provider.' + provider.id))
        if (!buttons.length) button.setAttribute('autofocus', '')
        buttons.push(button)
        button.addEventListener('click', () => {
          selectedProviderButton = button
          emit('login-provider', { providerId: provider.id })
        })
        list.append(button)
        if (options.guestWarning && provider.id === 'guest') {
          const warning = document.createElement('p')
          warning.dataset.webNotice = ''
          warning.className = 'axyl-guest-warning'
          warning.id = id + '-guest-' + buttons.length
          warning.textContent = copy('web.guest.warning')
          button.setAttribute('aria-describedby', warning.id)
          list.append(warning)
        }
      }
      let previousFocus
      // The provider the pending request is for. It keeps its look and shows a spinner.
      let chosen
      const spinner = document.createElement('span')
      spinner.className = 'axyl-row-spinner'
      spinner.setAttribute('aria-hidden', 'true')
      // The pending card stays at least `--axyl-motion-pending-min`, so a quick answer does not
      // flash it. Read when it shows, so a game can change it.
      const minPending = () => motionTime(dialog, '--axyl-motion-pending-min', 0)
      let shownAt = 0
      let hideTimer
      let cardFade
      // The card fades out after the request ends. Its Cancel no longer counts or takes focus.
      let leaving = false
      function setPending(value) {
        clearTimeout(hideTimer)
        if (!dialog.hasAttribute('open')) return
        if (hideTimer !== undefined) {
          hideTimer = undefined
          // A new request while the card waited to go: it stays as it is.
          if (value) return
        } else if (!pending.hidden) {
          // The card shows while a request waits, and while it fades out after one (`leaving`). A
          // new request while one waits changes nothing, nor does an end while the card fades out.
          if (Boolean(value) !== leaving) return
          // The card is fading out after the last request. Drop it at once and start again.
          if (value) {
            cardFade?.cancel()
            pending.hidden = true
          }
        }
        if (!value && !pending.hidden) {
          // Always after this task: when the app closes the screen right after a sign-in, the
          // screen fades out as it was, still pending.
          const wait = Math.max(0, minPending() - (performance.now() - shownAt))
          hideTimer = setTimeout(() => {
            hideTimer = undefined
            applyPending(false)
          }, wait)
          return
        }
        applyPending(value)
      }
      function applyPending(value) {
        if (pending.hidden === !value || !dialog.hasAttribute('open')) return
        // A modal screen holds focus. An inline login moves focus only while the player is in it,
        // so focus elsewhere on the page stays where it is. Focus on another part of the page also
        // means the player has moved on from a selection the app did not act on.
        const focused = document.activeElement
        if (
          options.inline &&
          focused &&
          focused !== document.body &&
          focused !== document.documentElement &&
          !dialog.contains(focused)
        )
          selectedProviderButton = undefined
        const moveFocus =
          !options.inline || dialog.contains(focused) || Boolean(selectedProviderButton)
        if (value) {
          // Some browsers activate buttons with a click or tap without moving focus to them.
          // Only a provider the player pressed counts as chosen, not one that merely has focus.
          chosen = selectedProviderButton
          previousFocus = selectedProviderButton ?? document.activeElement
          selectedProviderButton = undefined
          chosen?.setAttribute('data-pending', '')
          chosen?.append(spinner)
        } else {
          chosen?.removeAttribute('data-pending')
          spinner.remove()
          chosen?.querySelector('.axyl-row-done')?.remove()
          chosen = undefined
        }
        leaving = !value
        cancel.tabIndex = value ? 0 : -1
        // Without a chosen provider, the spinner sits by the status text instead.
        pending.toggleAttribute('data-chosen', Boolean(chosen))
        cardFade?.cancel()
        if (value) {
          shownAt = performance.now()
          // The screen grows to fit the card, and the card fades in.
          morph(() => {
            pending.hidden = false
          })
          cardFade = fade(pending, 0, 1)
        } else {
          // The card fades out first, then the screen shrinks.
          cardFade = fade(pending, 1, 0)
          // The text goes with the card, so the fading card keeps it.
          const hide = () =>
            morph(() => {
              pending.hidden = true
              status.textContent = ''
            })
          if (cardFade) cardFade.onfinish = hide
          else hide()
        }
        for (const button of buttons) button.disabled = Boolean(value)
        const dismiss = find('[data-close]')
        dismiss.disabled = Boolean(value)
        if (value) {
          // Focus on Cancel reads the text as its description. A live status as well would say
          // it twice, so the text is live only when focus stays where it was.
          if (!moveFocus) status.setAttribute('role', 'status')
          status.textContent = copy('web.login.pending')
          if (moveFocus) cancel.focus()
        } else {
          status.removeAttribute('role')
          if (!moveFocus) return
          // The buttons were enabled just now. Focus them after the next frame, so a screen reader
          // learns they are enabled before focus lands and does not call them unavailable.
          const from = document.activeElement
          requestAnimationFrame(() =>
            setTimeout(() => {
              // Not when a new request started meanwhile, or the player moved focus to another
              // element. Without a fade, Cancel hides at once and the browser may drop its focus
              // to the page or the screen itself: that focus still comes back.
              if (!leaving || !dialog.hasAttribute('open')) return
              const now = document.activeElement
              const dropped =
                !now || now === document.body || now === document.documentElement || now === dialog
              if (now !== from && !dropped) return
              if (previousFocus !== dialog && dialog.contains(previousFocus)) previousFocus.focus()
              else (buttons[0] ?? dismiss).focus()
            }),
          )
        }
      }
      // Time left before the pending state has shown for its least time. The app waits this
      // long before it closes the screen on a quick sign-in.
      function pendingLeft() {
        if (pending.hidden || hideTimer !== undefined) return 0
        return Math.max(0, minPending() - (performance.now() - shownAt))
      }
      // The chosen row's spinner turns into a check for `--axyl-motion-done`. Returns that time,
      // which the app waits before it closes the screen. 0: no check (the default).
      function showDone() {
        const time = motionTime(dialog, '--axyl-motion-done', 0)
        if (!time || !chosen || !spinner.isConnected) return 0
        const check = drawIcon('check')
        check.setAttribute('class', 'axyl-row-done')
        spinner.replaceWith(check)
        iconIn(check)
        return time
      }
      return {
        setPending,
        pendingLeft,
        showDone,
        preventDismiss: () => !pending.hidden,
        showFailure: () => toast(copy('auth.loginError')),
        dispose: () => {
          observer.disconnect()
          cancelAnimationFrame(layoutFrame)
          clearTimeout(hideTimer)
        },
      }
    },
  )
}
