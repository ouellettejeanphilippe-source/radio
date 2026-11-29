import { useImperativeHandle, useRef, useState } from 'react'
import { Cover } from './Cover.jsx'
import { useViewport } from './device.js'
import { dropNextClick, useSwipe } from './gestures.js'
import { Icon, LEFT, RIGHT } from './icons.jsx'
import { aimAt, wheelLayout } from './wheel.js'

// How much a wheel turns as it rolls across the screen: 1 would be a wheel rolling on the ground
// without slipping; less keeps the logos readable on the way.
const ROLL = 0.6

// GTA-style radio wheel: a game's logos around a ring, the station's name in the middle.
// `pages` are the wheel before, the one shown and the one after: { id, title, stations }.
// Tapped open, a press on a logo aims at it and the release tunes in (see startPress); a finger
// that swipes from anywhere else takes the wheel along: it rolls aside with the finger while the
// next game's wheel rolls in, and lets go past a fifth of the screen (or on a flick) finishes the
// move; short of that, it rolls back. Held open (a finger
// kept on the player, or the Q key), the parent feeds it the pointer through aim() and tunes to
// aimed() on release; there is only the one wheel then.
export default function RadioWheel({ ref, pages, currentId, hold, onPick, onGame, onClose }) {
  const [pointed, setPointed] = useState(null)
  const aimed = useRef(null)
  const track = useRef(null)
  const box = useRef(null)
  // The game the wheel is rolling to, until it gets there: 1, -1, or 0 when it is at rest. And
  // one more turn asked for meanwhile by a key, to make once it has arrived.
  const rolling = useRef(0)
  const queued = useRef(0)
  // A press that began on a logo, while it lasts: where it began, and whether it has moved since.
  const press = useRef(null)
  const [pressing, setPressing] = useState(false)
  const { w, h } = useViewport()
  const stations = pages[1].stations
  const layout = wheelLayout(stations.length, w, h)

  // Puts the wheels where a sideways move of dx pixels takes them, straight in the page: a finger
  // moves many times a second, and three wheels of logos are a lot to draw through React each time.
  const place = (dx, glide) => {
    track.current.classList.toggle('gliding', glide)
    for (const el of track.current.querySelectorAll('.wheel')) {
      const x = Number(el.dataset.k) * w + dx
      el.style.transform = `translateX(${x}px)`
      el.style.opacity = 1 - Math.min(1, Math.abs(x) / w) * 0.7
      el.firstElementChild.style.transform = `rotate(${(x / Number(el.dataset.r)) * ROLL}rad)`
    }
  }
  // Rolls to the next (1) or previous (-1) game, then tells the parent, which hands back the new
  // three wheels: the one that has just arrived in the middle is already drawn there. A second
  // press of a key while it rolls isn't lost (`wait`): it goes once the wheel is there.
  const turn = (dir, wait) => {
    if (rolling.current) {
      if (wait) queued.current = dir
      return
    }
    if (hold) return onGame(dir)
    rolling.current = dir
    place(-dir * w, true)
    setTimeout(() => {
      rolling.current = 0
      track.current?.classList.remove('gliding')
      onGame(dir)
      const next = queued.current
      queued.current = 0
      // Once the new wheels are drawn.
      if (next) setTimeout(() => track.current && turn(next, true), 40)
    }, 250)
  }
  const swipe = useSwipe({
    onMove: (s) => s.axis === 'x' && !rolling.current && place(s.dx, false),
    onEnd: (s) => {
      if (s.axis !== 'x' || rolling.current) return
      // Far enough, or let go on the move in that direction.
      const flick = Math.abs(s.dx) > 24 && s.vx * s.dx > 0 && Math.abs(s.vx) > 0.3
      if (Math.abs(s.dx) > w / 5 || flick) turn(s.dx < 0 ? 1 : -1)
      else place(0, true)
    },
  })
  // A mouse wheel or a trackpad turns it too: a notch is a game.
  const onRoll = (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
    if (Math.abs(d) >= 8) turn(d > 0 ? 1 : -1)
  }

  // Aims at the logo nearest to a point of the screen, or at none over the middle of the wheel.
  const aim = (x, y) => {
    const r = box.current.getBoundingClientRect()
    const id = stations[aimAt(layout, x - r.left - r.width / 2, y - r.top - r.height / 2)]?.id ?? null
    if (id === aimed.current) return
    aimed.current = id
    setPointed(id)
    // One tick per logo passed, like a detent.
    if (id) navigator.vibrate?.(4)
  }
  const forget = () => {
    aimed.current = null
    setPointed(null)
  }

  // Pressing a logo doesn't tune yet: it lights up, the light follows the finger (or the mouse)
  // from logo to logo, and the station it is on when the press lets go is the one that starts.
  // Let go over the middle of the wheel, the press chooses nothing.
  const startPress = (id, x, y) => {
    press.current = { x, y, moved: false }
    aimed.current = id
    setPointed(id)
    setPressing(true)
    navigator.vibrate?.(4)
  }
  const movePress = (x, y) => {
    const p = press.current
    // A finger that only trembles stays on the logo it pressed.
    if (!p.moved && Math.hypot(x - p.x, y - p.y) < 8) return
    p.moved = true
    aim(x, y)
  }
  const endPress = (tune) => {
    press.current = null
    setPressing(false)
    const st = tune && stations.find((s) => s.id === aimed.current)
    forget()
    if (st) onPick(st)
  }
  // A touch that starts on a logo of the middle wheel is a press; anywhere else, it rolls the wheels.
  const touch = {
    ...swipe,
    onTouchStart: (e) => {
      const logo = e.touches.length === 1 && !rolling.current && e.target.closest('.wheel[data-k="0"] .wheel-item')
      if (logo) return startPress(logo.dataset.id, e.touches[0].clientX, e.touches[0].clientY)
      // A second finger calls the press off.
      if (press.current) endPress(false)
      swipe.onTouchStart(e)
    },
    onTouchMove: (e) => (press.current ? movePress(e.touches[0].clientX, e.touches[0].clientY) : swipe.onTouchMove(e)),
    onTouchEnd: (e) => {
      if (!press.current) return swipe.onTouchEnd(e)
      // No tap after the press: it would tune a second time.
      if (e.cancelable) e.preventDefault()
      dropNextClick()
      endPress(true)
    },
    onTouchCancel: () => (press.current ? endPress(false) : swipe.onTouchCancel()),
    onContextMenu: (e) => (press.current ? e.preventDefault() : swipe.onContextMenu(e)),
  }
  // The mouse presses the same way. The logo keeps the pointer until the button is let go, so the
  // press goes on even off the wheel.
  const mouse = (st) => ({
    onPointerDown: (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || hold || rolling.current) return
      e.currentTarget.setPointerCapture(e.pointerId)
      startPress(st.id, e.clientX, e.clientY)
    },
    onPointerMove: (e) => e.pointerType === 'mouse' && press.current && movePress(e.clientX, e.clientY),
    onPointerUp: (e) => {
      if (e.pointerType !== 'mouse' || !press.current) return
      // The click that follows would tune a second time.
      dropNextClick()
      endPress(true)
    },
    onLostPointerCapture: (e) => e.pointerType === 'mouse' && press.current && endPress(false),
    // Passing over a logo names it in the middle; not during a press, which names its own.
    onPointerEnter: () => !hold && !press.current && setPointed(st.id),
    onPointerLeave: () => !hold && !press.current && setPointed(null),
  })

  useImperativeHandle(ref, () => ({
    aim,
    aimed: () => stations.find((st) => st.id === aimed.current) ?? null,
    forget,
    turn: (dir) => turn(dir, true),
  }))

  // While a finger holds the wheel open, that finger aims: no swipe then, and no wheels waiting on
  // either side.
  const shown = hold ? [{ ...pages[1], k: 0 }] : pages.map((pg, i) => ({ ...pg, k: i - 1 }))
  return (
    <div ref={track} className="wheel-backdrop" onClick={onClose} onWheel={onRoll} role="dialog" aria-modal="true" aria-label="Roue des radios" {...(hold ? {} : touch)}>
      {shown.map((pg) => {
        const here = pg.k === 0
        const at = here ? layout : wheelLayout(pg.stations.length, w, h)
        // A logo pointed at in another game's wheel doesn't count in this one.
        const named = (here && pg.stations.find((st) => st.id === pointed)) || pg.stations.find((st) => st.id === currentId)
        return (
          <div
            key={pg.id}
            ref={here ? box : undefined}
            className={`wheel ${here && pressing ? 'pressing' : ''}`}
            data-k={pg.k}
            data-r={at.r}
            inert={!here}
            onClick={(e) => e.stopPropagation()}
            style={{ width: 2 * at.r + at.item, height: 2 * at.r + at.item, '--item': `${at.item}px`, transform: `translateX(${pg.k * w}px)`, opacity: here ? 1 : 0.3 }}
          >
            <div className="wheel-ring" style={{ transform: `rotate(${((pg.k * w) / at.r) * ROLL}rad)` }}>
              {pg.stations.map((st, i) => (
                <button
                  key={st.id}
                  className={`wheel-item ${st.id === currentId ? 'active' : ''} ${here && st.id === pointed ? 'aimed' : ''}`}
                  style={{ left: `calc(50% + ${at.pts[i].x.toFixed(1)}px)`, top: `calc(50% + ${at.pts[i].y.toFixed(1)}px)` }}
                  data-id={st.id}
                  onClick={() => onPick(st)}
                  {...mouse(st)}
                  aria-label={st.name}
                >
                  <Cover station={st} />
                </button>
              ))}
            </div>
            <div className="wheel-center" style={{ width: at.r * 1.24 }}>
              <div className="wheel-game">
                <button className="ctrl" onClick={() => turn(-1, true)} aria-label="Jeu précédent">
                  <Icon d={LEFT} size={26} />
                </button>
                <span className="wheel-title">{pg.title}</span>
                <button className="ctrl" onClick={() => turn(1, true)} aria-label="Jeu suivant">
                  <Icon d={RIGHT} size={26} />
                </button>
              </div>
              <div className="wheel-name">{named?.name ?? 'Choisis un poste'}</div>
              {named && <div className="wheel-dj">{named.dj || named.genre}</div>}
              {(hold || (here && pressing)) && <div className="wheel-hint">{pointed ? 'Relâche pour syntoniser' : 'Glisse vers un logo'}</div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
