import { useRef } from 'react'
// Touches: swipes, flicks and the long press that opens the radio wheel.

const HOLD_MS = 400

// Some browsers still send a click after a long press, even with the touch's default prevented.
export function dropNextClick() {
  const drop = (e) => {
    e.stopPropagation()
    e.preventDefault()
  }
  window.addEventListener('click', drop, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', drop, { capture: true }), 350)
}
// Controls that keep their own long press: holding one of them doesn't open the wheel.
const NO_HOLD = '.ctrl, .hold-hint, .now-text, .sheet-dial'

// Tracks a touch and reports whether it became a horizontal or vertical drag. With `hold`, a finger
// that stays put for a moment starts a hold instead: its moves and its release go to hold.move and
// hold.end, and the tap that would follow is dropped.
export function useSwipe({ onMove, onEnd, hold }) {
  const ref = useRef(null)
  return {
    onTouchStart: (e) => {
      const before = ref.current
      clearTimeout(before?.timer)
      // A drag on the seek bar moves the playback and the list of songs scrolls: neither is a
      // swipe. A second finger calls everything off.
      if (e.touches.length > 1 || e.target.closest('input, .tracks')) {
        ref.current = null
        if (before?.held) hold.cancel()
        return
      }
      const t = e.touches[0]
      // On the row of stations, the browser does the sideways scrolling itself (`strip`).
      const s = { x: t.clientX, y: t.clientY, axis: null, dx: 0, dy: 0, held: false, strip: Boolean(e.target.closest('.stations')), trail: [[e.timeStamp, 0]] }
      if (hold && !e.target.closest(NO_HOLD)) {
        s.timer = setTimeout(() => {
          s.held = true
          hold.start(s.x + s.dx, s.y + s.dy)
        }, HOLD_MS)
      }
      ref.current = s
    },
    onTouchMove: (e) => {
      const s = ref.current
      if (!s) return
      const t = e.touches[0]
      if (s.held) return hold.move(t.clientX, t.clientY)
      s.dx = t.clientX - s.x
      s.dy = t.clientY - s.y
      // The last tenth of a second of the move, to tell a flick from a slow drag when it ends.
      s.trail.push([e.timeStamp, s.dx])
      while (s.trail.length > 1 && e.timeStamp - s.trail[0][0] > 100) s.trail.shift()
      if (!s.axis && Math.hypot(s.dx, s.dy) > 10) {
        s.axis = Math.abs(s.dx) > Math.abs(s.dy) ? 'x' : 'y'
        clearTimeout(s.timer)
      }
      if (s.axis) onMove?.(s)
    },
    onTouchEnd: (e) => {
      const s = ref.current
      ref.current = null
      if (!s) return
      clearTimeout(s.timer)
      // How fast the finger was going sideways when it left, in pixels per millisecond.
      s.vx = (s.dx - s.trail[0][1]) / Math.max(e.timeStamp - s.trail[0][0], 1)
      if (s.held) {
        // No tap after a hold: it would land on whatever is under the finger.
        if (e.cancelable) e.preventDefault()
        dropNextClick()
        hold.end()
      } else if (s.axis) onEnd(s)
    },
    onTouchCancel: () => {
      const s = ref.current
      ref.current = null
      clearTimeout(s?.timer)
      if (s?.held) hold.cancel()
      onMove?.({ axis: null, dx: 0, dy: 0 })
    },
    // A long press on a logo would otherwise bring up the browser's image menu.
    onContextMenu: (e) => ref.current && e.preventDefault(),
  }
}
