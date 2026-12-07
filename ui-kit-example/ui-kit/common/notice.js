import { busyButton, openScreen } from './common.js'

const defaults = {
  'common.close': 'Close',
  'web.notice.title': 'Notice',
  'web.notice.ok': 'OK',
  'web.browser.title': 'Open in a browser',
  'web.browser.inApp': 'Open this game in your browser to sign in.',
  'web.browser.iframe': 'Open the game address in a browser tab to sign in.',
  'web.browser.popupBlocked':
    'Allow pop-ups for this game or open the game address in a browser tab.',
  'web.browser.copy': 'Copy game address',
  'web.browser.copied': 'Game address copied.',
  'web.browser.copyError': 'Copy failed. Select the game address and copy it manually.',
}

export function openNotice(template, options = {}) {
  return openScreen(
    template,
    { ...options, strings: { ...defaults, ...options.strings } },
    ({ dialog, find, copy, emit, toast, close, id }) => {
      find('[data-title]').textContent = options.title ?? copy('web.notice.title')
      const message = find('[data-message]')
      message.textContent = options.message ?? ''
      message.id = id + '-message'
      if (message.textContent) dialog.setAttribute('aria-describedby', message.id)

      const primary = find('[data-primary]')
      const secondary = find('[data-secondary]')
      primary.textContent = options.primaryLabel ?? copy('web.notice.ok')
      secondary.hidden = !options.secondaryLabel
      secondary.textContent = options.secondaryLabel ?? ''
      const initialFocus = secondary.hidden ? primary : secondary
      initialFocus.setAttribute('autofocus', '')
      // With `waitOnPrimary`, the primary button waits for the app's request: a spinner, then
      // a check. The app replaces or closes the notice when the request ends.
      const waiting = busyButton(primary)
      for (const [button, choice] of [
        [primary, 'primary'],
        [secondary, 'secondary'],
      ]) {
        button.addEventListener('click', () => {
          if (waiting.busy) return
          if (choice === 'primary' && options.waitOnPrimary) {
            // Wait before the event, so a listener that fails at once can call `setIdle()`.
            // Safari does not focus a clicked button: keep focus off the controls that lock.
            primary.focus()
            waiting.start()
            secondary.disabled = true
            find('[data-close]').disabled = true
            emit('notice-choice', { choice })
            return
          }
          emit('notice-choice', { choice })
          close()
        })
      }

      if (options.gameUrl) {
        find('[data-address]').hidden = false
        find('[data-url]').textContent = options.gameUrl
        const copyButton = find('[data-copy]')
        copyButton.textContent = copy('web.browser.copy')
        copyButton.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(options.gameUrl)
            toast(copy('web.browser.copied'))
          } catch {
            toast(copy('web.browser.copyError'))
          }
        })
      }
      const content = find('.axyl-content')
      const observer = new ResizeObserver(() => {
        if (content.scrollHeight > content.clientHeight) content.tabIndex = 0
        else content.removeAttribute('tabindex')
      })
      observer.observe(content)
      return {
        dispose: () => observer.disconnect(),
        preventDismiss: () => waiting.busy,
        pendingLeft: waiting.pendingLeft,
        showDone: waiting.showDone,
        /** Ends the wait without a check, for example after a failed request. */
        setIdle() {
          waiting.stop()
          secondary.disabled = false
          find('[data-close]').disabled = false
        },
      }
    },
  )
}

export function openExternalBrowserNotice(template, options = {}) {
  const reason = ['iframe', 'popupBlocked'].includes(options.reason) ? options.reason : 'inApp'
  const message = 'web.browser.' + reason
  return openNotice(template, {
    ...options,
    title: options.title ?? options.strings?.['web.browser.title'] ?? defaults['web.browser.title'],
    message: options.message ?? options.strings?.[message] ?? defaults[message],
  })
}
