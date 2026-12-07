let active
let nextId = 0
// The screen that just closed, fading out. A screen that opens before the next frame takes its
// place without a second dim: the old content fades out over the new one.
let leaving
// Motion: short fades only. Nothing moves when the player asks for reduced motion.
// The times are CSS custom properties on `.axyl-dialog`, so a game can shorten them or set 0.
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
/** Reads a time such as `150ms` or `0.15s` from a custom property. `fallback` when it is unset. */
export function motionTime(node, name, fallback = 0) {
  // A screen opened with `motion: false` has no motion, whatever the game's CSS says.
  if (node.closest?.('[data-motion="off"]')) return 0
  const value = getComputedStyle(node).getPropertyValue(name).trim()
  if (!value) return fallback
  const number = parseFloat(value)
  if (!Number.isFinite(number) || number < 0) return fallback
  return value.endsWith('ms') ? number : value.endsWith('s') ? number * 1000 : number
}
const fadeTime = (node) => motionTime(node, '--axyl-motion-fade', 150)
const motionNames = ['fade', 'resize', 'open', 'icon', 'done', 'pending-min']
/**
 * `motion: false` turns every motion of a screen off: each motion time is 0 on the screen, ahead
 * of the game's CSS, and `[data-motion='off']` turns off the fixed times in the CSS (common.css).
 * Spinners still turn: they show a state.
 */
function stillScreen(dialog, dim) {
  dialog.dataset.motion = 'off'
  if (dim) dim.dataset.motion = 'off'
  for (const name of motionNames)
    dialog.style.setProperty('--axyl-motion-' + name, '0ms', 'important')
}

/**
 * A new state icon comes in: it fades in and grows from 0.9 to 1 for `--axyl-motion-icon`.
 * Only icons that show a changed state use it: the done check, the password eye, the link mark.
 */
export function iconIn(icon) {
  const duration = motionTime(icon, '--axyl-motion-icon', 150)
  if (reducedMotion() || !duration || typeof icon.animate !== 'function') return undefined
  return quiet(
    icon.animate(
      [
        { opacity: 0, transform: 'scale(0.9)' },
        { opacity: 1, transform: 'scale(1)' },
      ],
      { duration, easing: 'ease-out' },
    ),
  )
}

/**
 * Busy and done states for a button that sends a request: a spinner in place of the label while
 * it waits, then a check for `--axyl-motion-done`. The button keeps its size and focus.
 */
export function busyButton(button) {
  let since = 0
  const minPending = () => motionTime(button, '--axyl-motion-pending-min', 0)
  return {
    get busy() {
      return button.hasAttribute('data-busy')
    },
    start() {
      since = performance.now()
      button.setAttribute('data-busy', '')
      button.setAttribute('aria-disabled', 'true')
    },
    /** Time left before the spinner has shown for its least time. */
    pendingLeft: () =>
      button.hasAttribute('data-busy')
        ? Math.max(0, minPending() - (performance.now() - since))
        : 0,
    /** Shows the check. Returns how long it shows, 0 for none. */
    showDone() {
      const time = motionTime(button, '--axyl-motion-done', 0)
      if (!time || !button.hasAttribute('data-busy') || button.hasAttribute('data-done')) return 0
      button.setAttribute('data-done', '')
      const check = drawIcon('check')
      check.setAttribute('class', 'axyl-button-done')
      button.append(check)
      iconIn(check)
      return time
    },
    stop() {
      button.removeAttribute('data-busy')
      button.removeAttribute('data-done')
      button.removeAttribute('aria-disabled')
      button.querySelector('.axyl-button-done')?.remove()
    },
  }
}
function fade(node, from, to, duration = fadeTime(node)) {
  if (reducedMotion() || !duration || typeof node.animate !== 'function') return undefined
  return quiet(
    node.animate([{ opacity: from }, { opacity: to }], {
      duration,
      easing: to ? 'ease-out' : 'ease-in',
    }),
  )
}
// A canceled animation rejects its `finished` promise. Nothing waits on it, so drop the rejection.
function quiet(animation) {
  animation?.finished?.catch(() => {})
  return animation
}
const transparent = (style) =>
  style.backgroundColor === 'rgba(0, 0, 0, 0)' || style.backgroundColor === 'transparent'

// A copy of a closing screen that only paints: no ids, no focus, no pointer, no accessibility tree.
function ghostOf(dialog) {
  const rect = dialog.getBoundingClientRect()
  const ghost = document.createElement('div')
  for (const { name, value } of dialog.attributes)
    if (!['id', 'open', 'tabindex', 'role'].includes(name) && !name.startsWith('aria-'))
      ghost.setAttribute(name, value)
  ghost.classList.remove('axyl-fallback', 'axyl-swap')
  ghost.classList.add('axyl-ghost')
  ghost.append(...dialog.cloneNode(true).childNodes)
  // The copy keeps no typed value, such as a password.
  for (const node of ghost.querySelectorAll('input')) node.value = ''
  for (const node of ghost.querySelectorAll('[id]')) node.removeAttribute('id')
  // A popover moves focus to its autofocus control. The copy takes no focus.
  for (const node of ghost.querySelectorAll('[autofocus]')) node.removeAttribute('autofocus')
  // A copy would start its CSS fade-ins again from nothing. Show it as it was.
  for (const node of ghost.querySelectorAll('[data-view-in], .axyl-toast, .axyl-error')) {
    node.removeAttribute('data-view-in')
    node.style.animation = 'none'
  }
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  // Browsers before `inert` (Chrome 102, Safari 15.5, Firefox 112) still let Tab reach the copy.
  for (const node of ghost.querySelectorAll('button, input, a[href], [tabindex]'))
    node.tabIndex = -1
  Object.assign(ghost.style, {
    left: rect.left + 'px',
    top: rect.top + 'px',
    width: rect.width + 'px',
    height: rect.height + 'px',
  })
  return { ghost, rect, card: !transparent(getComputedStyle(dialog)), dimColor: dimColorOf(dialog) }
}

// The color of a screen's dim: its ::backdrop, or the kit's own dim without a modal <dialog>.
function dimColorOf(dialog) {
  const own = dialog.previousElementSibling?.classList.contains('axyl-backdrop')
    ? dialog.previousElementSibling
    : undefined
  return own
    ? getComputedStyle(own).backgroundColor
    : getComputedStyle(dialog, '::backdrop').backgroundColor
}

// Marks a dim under a screen without a card (login `card: false`), which is darker (login.css).
function markDim(dim, dialog) {
  if ('cardless' in dialog.dataset) dim.dataset.cardless = ''
}

function startLeaving(dialog, dimmed) {
  finishLeaving()
  const duration = fadeTime(dialog)
  if (reducedMotion() || !duration || !dialog.isConnected || typeof dialog.animate !== 'function')
    return
  const entry = ghostOf(dialog)
  entry.fresh = true
  if (dimmed) {
    const dim = document.createElement('div')
    dim.className = 'axyl-backdrop axyl-ghost-dim'
    dim.setAttribute('aria-hidden', 'true')
    markDim(dim, dialog)
    document.body.append(dim)
    entry.dim = dim
    fade(dim, 1, 0, duration).onfinish = () => dim.remove()
  }
  document.body.append(entry.ghost)
  entry.animation = fade(entry.ghost, 1, 0, duration)
  entry.animation.onfinish = () => finishLeaving(entry)
  leaving = entry
  requestAnimationFrame(() => {
    entry.fresh = false
  })
}

function finishLeaving(entry = leaving) {
  if (!entry) return
  entry.ghost.remove()
  entry.dim?.remove()
  if (leaving === entry) leaving = undefined
}

// The old screen fades out over the new one, which keeps the dim. Between two cards, the card
// resizes from the old size to the new one. A card that follows the cardless login fades in.
function swapFrom(entry, dialog) {
  entry.dim?.remove()
  entry.animation?.cancel()
  // Login and popups use different dims. Start from the old one, so the page does not jump.
  const newDim = dimColorOf(dialog)
  if (entry.dimColor && newDim !== entry.dimColor && !reducedMotion() && fadeTime(dialog)) {
    const own = dialog.previousElementSibling?.classList.contains('axyl-backdrop')
      ? dialog.previousElementSibling
      : undefined
    try {
      quiet(
        (own ?? dialog).animate(
          [{ backgroundColor: entry.dimColor }, { backgroundColor: newDim }],
          {
            duration: fadeTime(dialog),
            easing: 'ease-out',
            ...(own ? {} : { pseudoElement: '::backdrop' }),
          },
        ),
      )
    } catch {
      // A browser without animations on ::backdrop changes the dim at once.
    }
  }
  const style = getComputedStyle(dialog)
  const card = !transparent(style)
  // The copy must paint above the new modal screen, so it goes into the top layer as a popover.
  // Without popovers (Chrome before 114, Safari before 17), only the new content fades in.
  if (typeof entry.ghost.showPopover === 'function') {
    if (card) Object.assign(entry.ghost.style, { background: 'transparent', boxShadow: 'none' })
    entry.ghost.popover = 'manual'
    entry.ghost.showPopover()
    entry.animation = fade(entry.ghost, 1, 0)
  } else entry.animation = undefined
  if (entry.animation) entry.animation.onfinish = () => finishLeaving(entry)
  else finishLeaving(entry)
  for (const child of dialog.children)
    if (!child.classList.contains('axyl-toast')) fade(child, 0, 1)
  if (card && entry.card) resizeFrom(dialog, entry.rect, dialog.getBoundingClientRect())
  else if (card && !reducedMotion() && fadeTime(dialog))
    quiet(
      dialog.animate(
        [
          { backgroundColor: 'transparent', boxShadow: 'none' },
          { backgroundColor: style.backgroundColor, boxShadow: style.boxShadow },
        ],
        { duration: fadeTime(dialog), easing: 'ease-out' },
      ),
    )
}

// The latest resize of each screen. Only its end turns the scroll bars back on.
const latestResize = new WeakMap()

// FLIP for the screen size: start at the old size and settle on the new one. Width and height,
// not a transform, so the fixed close button and toast stay put.
function resizeFrom(dialog, from, to) {
  const duration = motionTime(dialog, '--axyl-motion-resize', 200)
  if (reducedMotion() || !duration) return undefined
  if (Math.abs(from.width - to.width) < 2 && Math.abs(from.height - to.height) < 2) return undefined
  const animation = quiet(
    dialog.animate(
      [
        { width: from.width + 'px', height: from.height + 'px' },
        { width: to.width + 'px', height: to.height + 'px' },
      ],
      { duration, easing: 'ease-out' },
    ),
  )
  // While the screen is smaller than its content, the content would show a scroll bar for a
  // moment. Hold the scroll bars off until the resize ends.
  dialog.dataset.resizing = ''
  latestResize.set(dialog, animation)
  const done = () => {
    if (latestResize.get(dialog) === animation) delete dialog.dataset.resizing
  }
  animation.addEventListener('finish', done)
  animation.addEventListener('cancel', done)
  return animation
}
const noop = () => {}
// Keys already reported missing. Each one is reported once per page.
const missing = new Set()

export function openScreen(template, options, setup) {
  const opener = active ? active.opener : document.activeElement
  // Presses held on the screen this one replaces are still the screen's, not the game's. The new
  // screen shares the record, so a release the old screen is still handling counts for both. An
  // inline screen lets presses through, so it takes none.
  const presses = (!options.inline && active?.presses) || new Set()
  // A modal that takes over the presses also stops the releases of keys held on the old screen.
  active?.close(false, !options.inline)
  const still = options.motion === false
  // A screen without motion does not fade in over the copy of the old one: the copy goes at once.
  const replacing = leaving?.fresh && !options.inline && !still ? leaving : undefined
  const dialog = document.importNode(template.content, true).firstElementChild
  const id = 'axyl-' + ++nextId
  // Firefox before 98 has no modal <dialog>. There the kit plays its part: a dim of its own,
  // the dialog role, the rest of the page hidden from assistive technology, focus kept inside.
  const native = typeof dialog.showModal === 'function'
  // Set before the dim is made: the dim of a screen without a card is darker.
  if (options.cardless) dialog.dataset.cardless = ''
  const dim = native || options.inline ? undefined : document.createElement('div')
  // Each page node the kit hid, with the `aria-hidden` value it had before.
  const hiddenNodes = new Map()
  const hideNode = (node) => {
    // A node added and then moved, into the screen for example, is no longer the page's.
    if (!(node instanceof Element) || node === dialog || node === dim) return
    if (node.parentNode !== document.body) return
    if (!hiddenNodes.has(node)) hiddenNodes.set(node, node.getAttribute('aria-hidden'))
    node.setAttribute('aria-hidden', 'true')
  }
  if (!native) {
    dialog.classList.add('axyl-fallback')
    dialog.setAttribute('role', 'dialog')
    if (dim) {
      dialog.setAttribute('aria-modal', 'true')
      dim.className = replacing ? 'axyl-backdrop axyl-swap' : 'axyl-backdrop'
      markDim(dim, dialog)
    }
  }
  if (still) stillScreen(dialog, dim)
  // A modal screen can hold focus itself. A click on its title, its text or the dim then leaves
  // focus with the screen, so Esc still works and keys do not reach the game.
  if (!options.inline) dialog.tabIndex = -1
  if (replacing) dialog.classList.add('axyl-swap')
  const title = dialog.querySelector('[data-title]')
  title.id = id
  dialog.setAttribute('aria-labelledby', id)
  // A missing string shows its key, and the console names the key once for the developer.
  const copy = (key) => {
    const text = options.strings?.[key]
    if (text != null) return text
    if (!missing.has(key)) {
      missing.add(key)
      console.warn('Missing string: ' + key)
    }
    return key
  }
  for (const node of dialog.querySelectorAll('[data-text]')) {
    node.textContent = copy(node.dataset.text)
  }
  for (const node of dialog.querySelectorAll('[data-placeholder]')) {
    node.placeholder = copy(node.dataset.placeholder)
  }
  if (options.dir) dialog.dir = options.dir
  if (options.lang) dialog.lang = options.lang
  if (options.theme) dialog.dataset.theme = options.theme
  const find = (selector) => dialog.querySelector(selector)
  const emit = (name, detail = {}) =>
    dialog.dispatchEvent(new CustomEvent('axyl:' + name, { detail, bubbles: true, composed: true }))
  let timer
  let frame
  // When the screen opened, and the last pointer release anywhere on the page. A click on the
  // backdrop with no press of its own is judged by them.
  const openedAt = performance.now()
  let lastRelease = -Infinity
  const noteRelease = (event) => {
    lastRelease = event.timeStamp
  }
  function toast(message) {
    if (active !== screen) return
    const status = find('.axyl-toast')
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    // A toast that is showing keeps its box while its text changes, so it does not blink.
    if (status.textContent && !('leaving' in status.dataset)) status.dataset.steady = ''
    status.textContent = ''
    delete status.dataset.leaving
    frame = requestAnimationFrame(() => {
      status.textContent = message
      // Four seconds for one line, five for two or more. The last 200ms is the fade-out.
      const range = document.createRange()
      range.selectNodeContents(status)
      const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size
      timer = setTimeout(
        () => {
          status.dataset.leaving = ''
          timer = setTimeout(() => {
            status.textContent = ''
            delete status.dataset.leaving
            delete status.dataset.steady
          }, 200)
        },
        (lines > 1 ? 5000 : 4000) - 200,
      )
    })
  }
  function resize() {
    const viewport = window.visualViewport
    if (!viewport) return
    dialog.style.setProperty('--axyl-viewport', viewport.height + 'px')
    dialog.style.setProperty('--axyl-viewport-top', viewport.offsetTop + 'px')
    // The space below the visible area: the on-screen keyboard, for example. `100%` is the
    // height of the area the screen is placed in, so the space does not depend on
    // `window.innerHeight`, which browsers report differently while the keyboard is up.
    dialog.style.setProperty(
      '--axyl-viewport-bottom',
      `max(0px, 100% - ${viewport.offsetTop}px - ${viewport.height}px)`,
    )
  }
  function close(restoreFocus = true, handedOn = false) {
    if (active !== screen) return
    active = undefined
    removalObserver.disconnect()
    // A copy fades out. The screen itself goes now, so focus and the page come back at once.
    if (!options.inline) startLeaving(dialog, true)
    // Detach before closing a native dialog so the browser does not focus the game
    // in the middle of a replacement.
    dialog.remove()
    if (native) dialog.close()
    else {
      dialog.removeAttribute('open')
      dim?.remove()
      for (const [node, value] of hiddenNodes)
        if (value === null) node.removeAttribute('aria-hidden')
        else node.setAttribute('aria-hidden', value)
      document.removeEventListener('focusin', keepFocus, true)
    }
    // The app may keep the handle. Do not leave typed passwords in the closed screen.
    for (const input of dialog.querySelectorAll('input')) input.value = ''
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    window.visualViewport?.removeEventListener('resize', resize)
    window.visualViewport?.removeEventListener('scroll', resize)
    if (options.dismissOnBackdrop) {
      document.removeEventListener('pointerdown', noop)
      document.removeEventListener('pointerup', noteRelease, true)
    }
    unlockScroll?.()
    handle.dispose?.()
    // Keys pressed in the modal and not yet released, the one that closed it among them. Their
    // releases land outside the screen, so they are kept from the game.
    if (!handedOn)
      for (const press of presses)
        if (press.length > 1 && press[0] === 'k') holdRelease(press.slice(1))
    if (restoreFocus) opener?.focus()
  }
  // Runs `change`, then resizes the screen from its old size to the new one.
  let resizing
  function morph(change) {
    if (!dialog.hasAttribute('open') || reducedMotion()) return change()
    resizing?.cancel()
    const from = dialog.getBoundingClientRect()
    const result = change()
    resizing = resizeFrom(dialog, from, dialog.getBoundingClientRect())
    return result
  }
  // An inline screen lets presses through and keeps no record of them to hand on.
  const screen = { opener, close, presses: options.inline ? undefined : presses }
  const handle = { close: () => close(), toast, element: dialog }
  Object.assign(
    handle,
    setup({ dialog, find, copy, emit, toast, close: handle.close, id, morph, fade }),
  )
  dialog.addEventListener('close', () => {
    // The kit's own close and a removed screen end here too. Neither is a dismissal.
    if (active !== screen) return
    if (!dialog.isConnected) return close()
    // The browser can close a modal <dialog> on its own: repeated Esc while focus is outside the
    // screen, for example. A screen that may not be dismissed opens again. Otherwise it is a
    // dismissal, and the app hears of it like any other.
    if (handle.preventDismiss?.()) {
      if (options.inline) dialog.show()
      else dialog.showModal()
      return
    }
    close()
    options.onClose?.()
  })
  const requestClose = () => {
    if (active !== screen || handle.preventDismiss?.()) return
    close()
    options.onClose?.()
  }
  const closeButton = find('[data-close]')
  closeButton.setAttribute('aria-label', copy('common.close'))
  closeButton.addEventListener('click', requestClose)
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    if (!handle.cancelConfirmation?.()) requestClose()
  })
  // A point on the dim is backdrop. On a native modal <dialog>, a press on its ::backdrop reports
  // the dialog itself, so a point outside the card counts. A screen without a card (login
  // `card: false`) has nothing behind its title and buttons, so every point outside its
  // controls and title is backdrop: the dim and the transparent space around the buttons alike.
  const outsideCard = (x, y) => {
    const box = dialog.getBoundingClientRect()
    return x < box.left || x >= box.right || y < box.top || y >= box.bottom
  }
  const onBackdrop = (node, x, y) => {
    if (node !== null && node === dim) return true
    if (!(node instanceof Element) || !dialog.contains(node)) return false
    if (options.cardless) return !node.closest('button, input, [data-title], [data-web-notice]')
    return node === dialog && outsideCard(x, y)
  }
  // The dialog and, without a modal <dialog>, the kit's own dim take the pointer.
  const surfaces = dim ? [dialog, dim] : [dialog]
  // A drag between a button and the backdrop reports its click on a shared parent, so a release
  // point counts only when the element there is backdrop too.
  const releasedOnBackdrop = (event) =>
    onBackdrop(event.target, event.clientX, event.clientY) &&
    onBackdrop(
      document.elementFromPoint(event.clientX, event.clientY),
      event.clientX,
      event.clientY,
    )
  // Close only when one pointer presses and releases on the backdrop. A second pointer, a
  // `pointercancel` (the browser took the touch for a scroll or a zoom) or a touch that moves
  // ends the press without closing. A mouse press closes on its click. A touch or pen press
  // closes on its release: iOS Safari can send the click of a tap on the backdrop at a point
  // moved into the screen, or send none.
  let press
  // How far a touch may move and still be a tap, in CSS pixels.
  const tapSlop = 10
  const endPress = (event) => {
    if (press && !press.released) press.backdrop = false
    if (press?.id === event.pointerId) press.released = event.timeStamp
  }
  // A game that opens the screen on a press: the mousedown and click of that tap can land on a
  // control of the new screen, such as Close, a provider or a field. In the first second, those
  // of a pointer whose press the screen did not see do nothing: the mousedown moves no focus and
  // the click presses nothing. The mousedown still counts as a press begun on the screen, so its
  // mouseup stays inside too. A click from the keyboard still counts. WebKit reports the click of
  // a tap as a mouse click, so any primary press on the screen vouches for them. A second finger
  // has no click of its own and vouches for nothing.
  let pressedHere = false
  const unvouched = (event) =>
    !pressedHere && event.detail !== 0 && event.timeStamp - openedAt < 1000
  for (const surface of surfaces) {
    surface.addEventListener(
      'mousedown',
      (event) => {
        if (unvouched(event)) event.preventDefault()
      },
      true,
    )
    surface.addEventListener(
      'click',
      (event) => {
        if (!unvouched(event)) return
        event.preventDefault()
        event.stopImmediatePropagation()
      },
      true,
    )
    surface.addEventListener('pointerdown', (event) => {
      if (event.isPrimary) pressedHere = true
      // A second pointer while the first is down: this is no tap. Each pointer type has its own
      // primary pointer, so a mouse pressed while a finger or pen is down counts as a second
      // pointer too. A primary pointer otherwise starts a new press, so a release the screen
      // never heard does not hold the old one. A mouse release is the one most often missed,
      // when the window loses focus mid-press.
      if (
        press &&
        !press.released &&
        (!event.isPrimary || (event.pointerType !== press.type && press.type !== 'mouse'))
      ) {
        press.backdrop = false
        return
      }
      press = {
        id: event.pointerId,
        type: event.pointerType,
        x: event.clientX,
        y: event.clientY,
        backdrop: event.isPrimary && onBackdrop(event.target, event.clientX, event.clientY),
      }
    })
    surface.addEventListener('pointermove', (event) => {
      if (
        press?.id === event.pointerId &&
        !press.released &&
        press.type !== 'mouse' &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > tapSlop
      )
        press.backdrop = false
    })
    surface.addEventListener('pointercancel', endPress)
    surface.addEventListener('pointerup', (event) => {
      if (press?.id !== event.pointerId || press.released) return endPress(event)
      press.released = event.timeStamp
      if (press.type === 'mouse') return
      if (
        options.dismissOnBackdrop &&
        press.backdrop &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) <= tapSlop &&
        releasedOnBackdrop(event)
      ) {
        requestClose()
        // The tap's click comes after the screen is gone. Keep it from the game.
        if (active !== screen) swallowClick()
      }
    })
    surface.addEventListener('click', (event) => {
      const last = press
      press = undefined
      if (!options.dismissOnBackdrop || !releasedOnBackdrop(event)) return
      // The click of a press seen here. A touch press has already decided on its release.
      if (last?.released && event.timeStamp - last.released <= 1000) {
        if (last.type === 'mouse' && last.backdrop) requestClose()
        return
      }
      // A click with no press of its own. A gesture that began before the screen opened ends in
      // one: a game that opens the screen on pointerdown or pointerup, for example. Ignore it in
      // the first second, or within a second of a release the screen did not see. Otherwise it
      // comes from a browser that sends no pointer events for a tap on the backdrop, and the
      // click alone decides.
      if (event.timeStamp - openedAt < 1000 || event.timeStamp - lastRelease < 1000) return
      requestClose()
    })
  }
  const controls = () =>
    [
      ...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex="0"]'),
    ].filter((control) => control.getClientRects().length)
  // Without a modal <dialog>, focus that lands outside the screen comes back to it.
  function keepFocus(event) {
    if (dialog.contains(event.target)) return
    const tabbable = controls()
    const initial =
      tabbable.find((control) => control.hasAttribute('autofocus')) ?? tabbable[0] ?? dialog
    initial.focus()
  }
  // A held Enter would press whatever takes focus next: a provider after the button that opened
  // the screen, or Cancel after a provider. Only the first press counts, inline as well.
  dialog.addEventListener('keydown', (event) => {
    if (event.repeat && event.key === 'Enter') event.preventDefault()
  })
  if (options.inline) {
    closeButton.hidden = true
    dialog.classList.add('axyl-inline')
  } else {
    // Keep player input inside the screen from reaching the game's bubble-phase handlers on
    // window and document. Touch events matter on phones: a game that cancels touchstart
    // would otherwise cancel the taps on the screen too. A press or a key that began before the
    // screen opened is the game's: a game that opens the screen on a press still hears its
    // release, so a button or key it holds while pressed does not stay held.
    for (const surface of surfaces) {
      surface.addEventListener('pointerdown', (event) => presses.add(pressKey(event)))
      surface.addEventListener('mousedown', (event) => presses.add(pressKey(event)))
    }
    const releases = ['pointerup', 'pointercancel', 'mouseup', 'keyup']
    for (const type of [
      'keyup',
      'keypress',
      'pointerdown',
      'pointerup',
      'pointermove',
      'pointercancel',
      'mousedown',
      'mouseup',
      'mousemove',
      'click',
      'dblclick',
      'auxclick',
      'contextmenu',
      'wheel',
      'touchstart',
      'touchmove',
      'touchend',
      'touchcancel',
    ]) {
      for (const surface of surfaces)
        surface.addEventListener(type, (event) => {
          // The release of a press begun before the screen opened goes on to the game.
          if (releases.includes(event.type) && !presses.delete(pressKey(event))) return
          event.stopPropagation()
        })
    }
    dialog.addEventListener('keydown', (event) => {
      event.stopPropagation()
      // A repeat comes from a key held since before the screen opened. Its release is the game's.
      if (!event.repeat) presses.add(pressKey(event))
      // Repeated native close requests can make cancel non-cancelable.
      if (event.key === 'Escape' && handle.preventDismiss?.()) {
        event.preventDefault()
        return
      }
      // A modal <dialog> turns Esc into `cancel`. Without one, the kit does the same.
      if (!native && event.key === 'Escape') {
        event.preventDefault()
        if (!handle.cancelConfirmation?.()) requestClose()
        return
      }
      if (event.key !== 'Tab') return
      const tabbable = controls()
      const first = tabbable[0]
      const last = tabbable.at(-1)
      const focused = document.activeElement
      // A scrolling content area, or the screen itself, can take focus. Tab lets the browser move
      // on from it: it starts from the point last clicked, as Safari does after a click on a
      // button. Shift+Tab from the screen itself could leave it, so it goes to the last control.
      if (
        !dialog.contains(focused) ||
        (event.shiftKey ? focused === first || focused === dialog : focused === last)
      ) {
        event.preventDefault()
        const next = (event.shiftKey ? last : first) ?? dialog
        next.focus()
        return
      }
      // Tab from the screen itself after a click on its last control, in Safari, would move past
      // it and out of the screen. Bring focus back to the first control.
      if (focused === dialog)
        setTimeout(() => {
          if (active === screen && !dialog.contains(document.activeElement))
            (first ?? dialog).focus()
        })
    })
  }
  if (dim) {
    for (const node of document.body.children) hideNode(node)
    // A press on the dim keeps focus with the screen rather than the page.
    dim.addEventListener('mousedown', (event) => {
      event.preventDefault()
      dialog.focus()
    })
    document.body.append(dim)
  }
  const body = document.body
  body.append(dialog)
  const unlockScroll = options.inline ? undefined : lockScroll()
  const removalObserver = new MutationObserver((records) => {
    if (!dialog.isConnected || (dim && !dim.isConnected)) return close()
    // Without a modal <dialog>, what the game adds to the page later is hidden too.
    if (dim)
      for (const record of records)
        if (record.target === body) for (const node of record.addedNodes) hideNode(node)
  })
  removalObserver.observe(body, { childList: true })
  removalObserver.observe(document.documentElement, { childList: true })
  active = screen
  resize()
  window.visualViewport?.addEventListener('resize', resize)
  window.visualViewport?.addEventListener('scroll', resize)
  // iOS Safari sends pointer events for a touch only where a page listens for them. Listeners
  // on the document cover the backdrop too, so a tap there reaches the screen as a press.
  if (options.dismissOnBackdrop) {
    document.addEventListener('pointerdown', noop, { passive: true })
    document.addEventListener('pointerup', noteRelease, { capture: true, passive: true })
  }
  if (!native) {
    dialog.setAttribute('open', '')
    if (dim) document.addEventListener('focusin', keepFocus, true)
  } else if (options.inline) dialog.show()
  else dialog.showModal()
  if (replacing) swapFrom(replacing, dialog)
  else if (!options.inline) finishLeaving()
  // Without a modal <dialog>, nothing moves focus in. A screen with no autofocus control, such as
  // a login with no providers, starts on its first control or on the screen itself.
  if (active === screen)
    (find('[autofocus]') ?? (dim ? (controls()[0] ?? dialog) : undefined))?.focus()
  return handle
}

// Names a press by its pointer, for mouse events by its button, or for keys by the key's code,
// so its release can be matched.
function pressKey(event) {
  if (event.type.startsWith('key')) return 'k' + event.code
  return event.type.startsWith('pointer') ? 'p' + event.pointerId : 'm' + event.button
}

function lockScroll() {
  const style = document.documentElement.style
  const properties = ['overflow-x', 'overflow-y']
  const previous = properties.map((name) => [
    name,
    style.getPropertyValue(name),
    style.getPropertyPriority(name),
  ])
  for (const name of properties) style.setProperty(name, 'hidden', 'important')
  return () => {
    for (const [name, value, priority] of previous) style.setProperty(name, value, priority)
  }
}

// Keep the next release of `code` from the game's handlers, once, and the repeats of the key
// until then, so the game does not see a press without a release. Other keys pass. The guard
// goes away on that release, on a new press of the key or after a second, whichever comes first.
// A new press is the game's, and so is its release: the screen missed the release of its own
// press, while the window was in the background for example.
function holdRelease(code) {
  let expiry
  const guard = (event) => {
    if (event.code !== code) return
    if (event.type === 'keydown' && !event.repeat) return release()
    event.stopImmediatePropagation()
    if (event.type === 'keyup') release()
  }
  const release = () => {
    clearTimeout(expiry)
    window.removeEventListener('keyup', guard, true)
    window.removeEventListener('keydown', guard, true)
  }
  window.addEventListener('keyup', guard, true)
  window.addEventListener('keydown', guard, true)
  expiry = setTimeout(release, 1000)
}

// Keep the mouse events and the click that follow a tap from the game's handlers, once. The tap
// closed the screen, so they land on the page under it. The guard goes away on that click, on
// the next press, on a click from the keyboard or after 800ms, whichever comes first. A browser
// that sends no click for the tap then does not lose the player's next input.
function swallowClick() {
  let expiry
  const types = ['pointerdown', 'mousedown', 'mouseup', 'click']
  const guard = (event) => {
    if (event.type === 'pointerdown' || (event.type === 'click' && event.detail === 0))
      return release()
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.type === 'click') release()
  }
  const release = () => {
    clearTimeout(expiry)
    for (const type of types) window.removeEventListener(type, guard, true)
  }
  for (const type of types) window.addEventListener(type, guard, true)
  expiry = setTimeout(release, 800)
}

// Icons drawn by the kit, on a 24 by 24 grid.
// Built node by node, so a page that enforces Trusted Types accepts them.
const icons = {
  guest: [
    ['circle', { cx: '12.3', cy: '7.8', r: '3.6' }],
    ['path', { d: 'M4.4 19.8C5.4 16 8.4 14.1 12.2 14.1s6.6 1.9 7.6 5.7' }],
  ],
  check: [['path', { d: 'M5.4 11.5l5 4.8 8.4-8.5', 'stroke-width': '2.4' }]],
  plus: [
    [
      'path',
      {
        class: 'axyl-fill',
        d: 'M10.5 6a1.5 1.5 0 0 1 3 0v4.5H18a1.5 1.5 0 0 1 0 3h-4.5V18a1.5 1.5 0 0 1-3 0v-4.5H6a1.5 1.5 0 0 1 0-3h4.5z',
      },
    ],
  ],
}
export function drawIcon(name) {
  const svg = 'http://www.w3.org/2000/svg'
  const icon = document.createElementNS(svg, 'svg')
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('aria-hidden', 'true')
  icon.dataset.icon = name
  for (const [tag, attributes] of icons[name]) {
    const shape = document.createElementNS(svg, tag)
    for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value)
    icon.append(shape)
  }
  return icon
}

export function providerButton(provider, label, state) {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.provider = provider.id
  if (provider.icon) {
    const icon = document.createElement('img')
    icon.src = provider.icon
    icon.alt = ''
    icon.width = 20
    icon.height = 20
    button.append(icon)
  } else if (provider.id === 'guest') {
    // The kit's own guest mark.
    const mark = drawIcon('guest')
    mark.setAttribute('class', 'axyl-guest-mark')
    button.append(mark)
  } else {
    // A lettered chip, not a brand mark. The kit ships no provider logos. The chip shows the
    // game's `chipText`, or else the first letter of the provider ID, as Unity does: Steam "S",
    // Username "U". Google Play Games is "GP", apart from Google. An empty `chipText` leaves the
    // chip blank.
    const chip = document.createElement('span')
    chip.className = 'axyl-provider-chip'
    chip.setAttribute('aria-hidden', 'true')
    const letters =
      provider.chipText != null
        ? String(provider.chipText)
        : provider.id === 'googlePlayGames'
          ? 'GP'
          : String(provider.id ?? '')
              .charAt(0)
              .toUpperCase()
    if (letters) {
      chip.textContent = letters
      if ([...letters].length > 1) chip.dataset.long = ''
    }
    button.append(chip)
  }
  const text = document.createElement('span')
  text.textContent = label
  button.append(text)
  if (state) {
    const mark = document.createElement('span')
    mark.className = 'axyl-provider-mark'
    mark.setAttribute('aria-hidden', 'true')
    // Both marks, stacked. The connected state shows one, so a change can fade between them.
    mark.append(drawIcon('check'), drawIcon('plus'))
    button.append(mark)
    button.disabled = Boolean(state.disabled)
    button.dataset.connected = String(Boolean(state.connected))
    if (state.connectedLabel) button.setAttribute('aria-label', label + ', ' + state.connectedLabel)
  }
  return button
}

export function formField(root, options) {
  const input = root.querySelector('input')
  const label = root.querySelector('label')
  const error = root.querySelector('[data-error]')
  const toggle = root.querySelector('[data-toggle]')
  input.id = options.id + '-' + input.name
  label.htmlFor = input.id
  error.id = input.id + '-error'
  input.setAttribute('aria-describedby', error.id)
  if (toggle) {
    toggle.setAttribute('aria-controls', input.id)
    // A password shown as text still gets no automatic capitals or corrections. HTML validators
    // reject these on a password field, so they are set here rather than in the template.
    input.setAttribute('autocapitalize', 'none')
    input.setAttribute('autocorrect', 'off')
    const describe = (showing) => {
      toggle.setAttribute(
        'aria-label',
        options.copy(showing ? 'auth.password.hide' : 'auth.password.show'),
      )
      toggle.dataset.showing = String(showing)
    }
    describe(false)
    toggle.addEventListener('click', () => {
      const { selectionStart, selectionEnd, selectionDirection } = input
      const showing = input.type === 'password'
      input.type = showing ? 'text' : 'password'
      input.setSelectionRange(selectionStart, selectionEnd, selectionDirection)
      describe(showing)
    })
  }
  return {
    input,
    // The next error change is not live. Use it for the field that is about to take focus: focus
    // reads the error as the field's description, and a live error as well would say it twice.
    quiet() {
      if (!error.hasAttribute('aria-live')) return
      const live = error.getAttribute('aria-live')
      error.removeAttribute('aria-live')
      setTimeout(() => error.setAttribute('aria-live', live))
    },
    error(message) {
      const change = () => {
        error.textContent = message
        input.setAttribute('aria-invalid', String(Boolean(message)))
      }
      if (Boolean(error.textContent) !== Boolean(message) && options.morph) options.morph(change)
      else change()
    },
  }
}
