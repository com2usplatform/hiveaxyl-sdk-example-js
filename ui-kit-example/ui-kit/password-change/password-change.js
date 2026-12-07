import { drawIcon, iconIn, motionTime, openScreen, formField } from '../common/common.js'

export function openPasswordChange(template, options = {}) {
  return openScreen(template, options, (context) => {
    const { find, copy, emit, toast } = context
    const form = find('form')
    const submit = find('[type="submit"]')
    const fields = [...form.querySelectorAll('[data-field]')].map((root) =>
      formField(root, context),
    )
    const [current, replacement, confirmation] = fields
    const edited = new Set()
    const touched = new Set()
    let pending = false
    const minBusy = () => motionTime(context.dialog, '--axyl-motion-pending-min', 0)
    let busySince = 0
    let resultTimer
    let allowed = options.canSubmit ?? true
    let wrongPassword = false
    // The checks: every field is required, the new password follows the
    // length rule, and the confirmation matches it. The current password is the app's to judge.
    function errorFor(field) {
      const value = field.input.value
      if (!value) return 'required'
      if (field === replacement && (value.length < 8 || value.length > 20)) return 'invalid'
      if (field === confirmation && value !== replacement.input.value) return 'mismatch'
      return ''
    }
    // While a request runs, the button is aria-disabled rather than disabled, so it keeps focus.
    // The fields are read-only rather than disabled for the same reason.
    function update() {
      const focused = document.activeElement === submit
      submit.disabled = !pending && (!allowed || fields.some(errorFor))
      // A disabled button drops focus to the page. The screen keeps it instead.
      if (focused && submit.disabled) context.dialog.focus()
      submit.setAttribute('aria-disabled', String(pending))
      form.setAttribute('aria-busy', String(pending))
      for (const field of fields) {
        field.input.readOnly = pending
        const error = field === current && wrongPassword ? 'authFailed' : errorFor(field)
        const key = 'auth.passwordChange.' + field.input.name + '.' + error
        field.error(error && (touched.has(field) || error === 'authFailed') ? copy(key) : '')
      }
    }
    for (const field of fields) {
      field.input.addEventListener('input', () => {
        edited.add(field)
        if (field === current) wrongPassword = false
        update()
      })
      field.input.addEventListener('blur', () => {
        if (edited.has(field)) touched.add(field)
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
      for (const field of fields) touched.add(field)
      const first = fields.find((field) => errorFor(field) || (field === current && wrongPassword))
      first?.quiet()
      update()
      first?.input.focus()
    })
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      update()
      if (pending || submit.disabled) return
      pending = true
      busySince = performance.now()
      wrongPassword = false
      update()
      emit('password-change', {
        currentPassword: current.input.value,
        newPassword: replacement.input.value,
      })
      // Focus waits on the submit button, after Enter in a field too. Safari does not focus a
      // button on click. After the event, so the values are sent before any focus change.
      if (submit.isConnected) submit.focus()
    })
    return {
      setCanSubmit(value) {
        allowed = value
        update()
      },
      setResult(result) {
        clearTimeout(resultTimer)
        // The spinner stays at least this long, so a quick answer does not flash it.
        const wait = minBusy() - (performance.now() - busySince)
        if (result !== 'success' && wait > 0)
          resultTimer = setTimeout(() => applyResult(result), wait)
        else applyResult(result)
      },
      // Time left before the spinner has shown for its least time.
      pendingLeft: () => (pending ? Math.max(0, minBusy() - (performance.now() - busySince)) : 0),
      // The submit spinner turns into a check for `--axyl-motion-done`. Returns that time, which
      // the app waits before it opens the next screen. 0: no check.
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
    function applyResult(result) {
      // After a change the session ends and the app opens the sign-in screen, maybe after the
      // done check. Stay busy, so the screen keeps its spinner or check until it closes. The app
      // shows `auth.passwordChange.success` on the sign-in screen, which stays open to read it.
      if (result === 'success') return
      pending = false
      // A done check shown before a failure goes, so the next attempt shows its spinner.
      form.removeAttribute('data-done')
      submit.querySelector('.axyl-submit-done')?.remove()
      wrongPassword = result === 'invalid-current'
      if (result === 'temporary-error') toast(copy('auth.passwordChange.error'))
      if (result === 'network-error') toast(copy('auth.passwordChange.networkError'))
      update()
    }
  })
}
