import { drawIcon, iconIn, motionTime, openScreen, formField } from '../common/common.js'

const isValid = ({ field, valid }) => valid(field.input.value)

export function openUsernameLogin(template, options = {}) {
  return openScreen(template, options, (context) => {
    const { find, copy, emit, toast } = context
    const form = find('form')
    const submit = find('[type="submit"]')
    const formError = find('[data-form-error]')
    const create = find('[data-create]')
    const username = formField(find('[data-field="username"]'), context)
    const password = formField(find('[data-field="password"]'), context)
    let pending = false
    const minBusy = () => motionTime(context.dialog, '--axyl-motion-pending-min', 0)
    let busySince = 0
    const fields = [
      [
        username,
        'auth.username',
        (value) =>
          value.length >= 4 && value.length <= 20 && (options.validateUsername?.(value) ?? true),
      ],
      [password, 'auth.password', (value) => value.length >= 8 && value.length <= 20],
    ].map(([field, key, valid]) => ({ field, key, valid, edited: false, touched: false }))
    // While a request runs, the button is aria-disabled rather than disabled, so it keeps focus.
    // The fields are read-only rather than disabled for the same reason.
    const update = () => {
      submit.disabled = !pending && !fields.every(isValid)
      submit.setAttribute('aria-disabled', String(pending))
      form.setAttribute('aria-busy', String(pending))
      for (const { field } of fields) field.input.readOnly = pending
      create.disabled = pending
    }
    const validate = (entry) => entry.field.error(isValid(entry) ? '' : copy(entry.key + '.error'))
    for (const entry of fields) {
      entry.field.input.addEventListener('blur', () => {
        if (entry.edited) {
          entry.touched = true
          validate(entry)
        }
      })
      entry.field.input.addEventListener('input', () => {
        entry.edited = true
        if (formError.textContent) context.morph(() => (formError.textContent = ''))
        if (entry.touched) validate(entry)
        update()
      })
    }
    // Enter in a field submits the form. While the values cannot be sent, the attempt shows
    // every field error and focuses the first field with one.
    form.addEventListener('keydown', (event) => {
      // Safari reports the Enter that ends an IME composition with key code 229.
      if (event.key !== 'Enter' || event.repeat || event.isComposing || event.keyCode === 229)
        return
      if (event.defaultPrevented || !(event.target instanceof HTMLInputElement)) return
      // Control, Alt and Meta with Enter are the browser's or the system's shortcuts, not a submit.
      if (event.ctrlKey || event.altKey || event.metaKey) return
      update()
      if (pending || !submit.disabled) return
      event.preventDefault()
      const first = fields.find((entry) => !isValid(entry))
      first?.field.quiet()
      for (const entry of fields) {
        entry.touched = true
        validate(entry)
      }
      first?.field.input.focus()
    })
    create.addEventListener('click', () => emit('create-account'))
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      update()
      if (pending || submit.disabled) return
      pending = true
      busySince = performance.now()
      // Clear the last error, so the same error is announced again when it comes back.
      if (formError.textContent) context.morph(() => (formError.textContent = ''))
      update()
      emit('username-login', { username: username.input.value, password: password.input.value })
      // Focus waits on the submit button, after Enter in a field too. Safari does not focus a
      // button on click. After the event, so the values are sent before any focus change.
      if (submit.isConnected) submit.focus()
    })
    // The spinner stays at least this long, so a quick answer does not flash it.
    let resultTimer
    function applyResult(result) {
      // After a sign-in the app closes the screen. Keep the done check, or the spinner, so the
      // screen fades out as it looks now instead of turning back to the button label.
      if (result === 'success' && pending) return
      pending = false
      // A done check shown before a failure goes, so the next attempt shows its spinner.
      form.removeAttribute('data-done')
      submit.querySelector('.axyl-submit-done')?.remove()
      const message = result === 'invalid-credentials' ? copy('auth.login.error') : ''
      // The screen resizes when the error line comes or goes.
      if (Boolean(formError.textContent) !== Boolean(message))
        context.morph(() => (formError.textContent = message))
      else formError.textContent = message
      if (result === 'temporary-error') toast(copy('auth.network.error'))
      update()
    }
    return {
      setResult(result) {
        clearTimeout(resultTimer)
        const wait = minBusy() - (performance.now() - busySince)
        if (result === 'success' || wait <= 0) applyResult(result)
        else resultTimer = setTimeout(() => applyResult(result), wait)
      },
      // Time left before the spinner has shown for its least time. The app waits this long
      // before it closes the screen on a quick sign-in.
      pendingLeft: () => (pending ? Math.max(0, minBusy() - (performance.now() - busySince)) : 0),
      // The submit spinner turns into a check for `--axyl-motion-done`. Returns that time, which
      // the app waits before it closes the screen. 0: no check (the default).
      showDone() {
        const time = motionTime(context.dialog, '--axyl-motion-done', 0)
        if (!time || !pending || form.hasAttribute('data-done')) return 0
        form.setAttribute('data-done', '')
        const check = drawIcon('check')
        check.setAttribute('class', 'axyl-submit-done')
        submit.append(check)
        iconIn(check)
        return time
      },
      dispose: () => clearTimeout(resultTimer),
    }
  })
}
