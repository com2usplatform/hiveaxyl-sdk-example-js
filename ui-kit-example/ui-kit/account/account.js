import { busyButton, openScreen, providerButton } from '../common/common.js'

// What an account row draws besides its state. A change redraws the row.
const look = ({ icon, chipText }) => JSON.stringify([icon, chipText])

export function openAccount(template, options = {}) {
  return openScreen(template, options, ({ dialog, find, copy, emit, toast, id, morph }) => {
    const panel = find('[data-account]')
    const confirmation = find('[data-confirmation]')
    const message = find('[data-confirm-message]')
    const cancel = find('[data-cancel]')
    const confirm = find('[data-confirm]')
    message.id = id + '-confirmation'
    let action
    let trigger
    // Sign-out waits on the confirmation: a spinner, then a check, then the app's next screen.
    const signingOut = busyButton(confirm)
    // Restarts the fade-in of the view that just came in.
    function viewIn(view) {
      for (const node of [panel, confirmation]) node.removeAttribute('data-view-in')
      void view.offsetWidth
      view.setAttribute('data-view-in', '')
    }
    function cancelConfirmation() {
      if (!action) return false
      action = undefined
      // The popup resizes to the panel, and the panel fades in.
      morph(() => {
        confirmation.hidden = true
        panel.hidden = false
        delete dialog.dataset.view
      })
      viewIn(panel)
      dialog.setAttribute('aria-labelledby', id)
      // Sign-out may have been hidden while the player was asked. Focus the close button then.
      const target = trigger.hidden ? find('[data-close]') : trigger
      target.focus()
      return true
    }
    function ask(name, button) {
      action = name
      trigger = button
      // Sign-out and the delete confirmation have keys of their own.
      const keys =
        name === 'delete'
          ? ['account.deletePrompt', 'common.cancel', 'account.delete']
          : ['account.logout.confirm.title', 'account.logout.cancel', 'account.logout.confirm']
      message.textContent = copy(keys[0])
      cancel.textContent = copy(keys[1])
      confirm.textContent = copy(keys[2])
      confirm.className = name === 'delete' ? 'axyl-danger' : 'axyl-primary'
      // The confirmation is a compact card, narrower than the account popup. The popup resizes
      // to it, and the card fades in.
      morph(() => {
        panel.hidden = true
        confirmation.hidden = false
        dialog.dataset.view = 'confirmation'
      })
      viewIn(confirmation)
      dialog.setAttribute('aria-labelledby', message.id)
      cancel.focus()
    }
    for (const key of ['nickname', 'server', 'csCode']) {
      find('[data-value="' + key + '"]').textContent = options.account?.[key] ?? ''
    }
    find('[data-copy]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(options.account?.csCode ?? '')
        toast(copy('account.csCode.copied'))
      } catch {
        toast(copy('account.copyError'))
      }
    })
    const deleteButton = find('[data-delete]')
    const logoutButton = find('[data-logout]')
    const list = find('[data-providers]')
    let warning
    if (options.guestWarning) {
      warning = document.createElement('p')
      warning.className = 'axyl-account-warning'
      warning.textContent =
        options.strings?.['web.guest.link'] ??
        'Link a sign-in method to keep your guest account and purchases when you close this tab.'
      list.before(warning)
    }
    const label = (providerId) => options.strings?.['account.provider.' + providerId] ?? providerId
    function setProviders(providers) {
      if (warning) {
        const needsLink = !providers.some((provider) => provider.connected)
        warning.hidden = !needsLink
        if (needsLink && document.activeElement === logoutButton) find('[data-close]').focus()
        logoutButton.hidden = needsLink
      }
      const rows = [...list.children]
      // The same rows: update them in place, so a changed mark fades and focus stays.
      if (
        rows.length === providers.length &&
        rows.every(
          (row, index) =>
            row.dataset.provider === providers[index].id &&
            row.dataset.look === look(providers[index]),
        )
      ) {
        providers.forEach(({ id: providerId, connected, disabled }, index) => {
          const button = rows[index]
          const focused = document.activeElement === button
          button.dataset.connected = String(Boolean(connected))
          button.disabled = Boolean(disabled)
          button.setAttribute(
            'aria-label',
            label(providerId) +
              ', ' +
              copy(connected ? 'account.connected' : 'account.disconnected'),
          )
          if (focused && button.disabled) find('[data-close]').focus()
        })
        return
      }
      const focusedProvider = list.contains(document.activeElement)
        ? document.activeElement.dataset.provider
        : undefined
      list.replaceChildren()
      for (const provider of providers) {
        const { id: providerId, connected, disabled } = provider
        const name = label(providerId)
        const button = providerButton(provider, name, {
          connected,
          disabled,
          connectedLabel: copy(connected ? 'account.connected' : 'account.disconnected'),
        })
        button.dataset.look = look(provider)
        // Read the state at the click. An update in place changes it.
        button.addEventListener('click', () =>
          emit('account-provider', { providerId, connected: button.dataset.connected === 'true' }),
        )
        list.append(button)
        if (providerId === focusedProvider && !disabled) button.focus()
      }
      if (focusedProvider && !list.contains(document.activeElement)) find('[data-close]').focus()
    }
    setProviders(options.providers ?? [])
    deleteButton.addEventListener('click', () => ask('delete', deleteButton))
    logoutButton.addEventListener('click', () => ask('logout', logoutButton))
    cancel.addEventListener('click', cancelConfirmation)
    confirm.addEventListener('click', () => {
      if (signingOut.busy) return
      const name = action
      if (name === 'logout') {
        // Safari does not focus a clicked button. Cancel would lose focus as it locks.
        confirm.focus()
        signingOut.start()
        cancel.disabled = true
        find('[data-close]').disabled = true
        emit('account-logout')
        return
      }
      if (cancelConfirmation()) emit('account-' + name)
    })
    return {
      setProviders,
      cancelConfirmation: () => !signingOut.busy && cancelConfirmation(),
      preventDismiss: () => signingOut.busy,
      pendingLeft: signingOut.pendingLeft,
      showDone: signingOut.showDone,
      /** Ends a sign-out wait without a check and goes back to the account panel. */
      setIdle() {
        if (!signingOut.busy) return
        signingOut.stop()
        cancel.disabled = false
        find('[data-close]').disabled = false
        cancelConfirmation()
      },
    }
  })
}
