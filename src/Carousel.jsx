import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Cover } from './Cover.jsx'

// The row of stations across the home screen: the one that is on sits in the middle, full size,
// and its neighbours wait at the edges, small and dim. It scrolls like any list, one station per
// swipe, and tunes to the one it comes to rest on. `held` tells when the wheel is held open: the
// finger that aims on the wheel must not scroll the row underneath.
export default function Carousel({ list, currentId, held, onChoose, onOpen, onStep }) {
  const strip = useRef(null)
  // The logo nearest the middle while the row moves: it grows before the station changes.
  const [near, setNear] = useState(currentId)
  const placed = useRef(false)
  const ids = list.map((st) => st.id).join(' ')
  const middle = () => {
    const el = strip.current
    const at = el.scrollLeft + el.clientWidth / 2
    let best = null
    for (const item of el.children) {
      const d = Math.abs(item.offsetLeft + item.offsetWidth / 2 - at)
      if (!best || d < best.d) best = { d, id: item.dataset.id }
    }
    return best?.id
  }

  // The station changed from elsewhere (the wheel, a key, the list): bring it to the middle.
  useLayoutEffect(() => {
    const el = strip.current
    const item = [...el.children].find((x) => x.dataset.id === currentId)
    if (!item) return
    setNear(currentId)
    const left = item.offsetLeft + item.offsetWidth / 2 - el.clientWidth / 2
    const calm = !placed.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    placed.current = true
    if (Math.abs(el.scrollLeft - left) > 2) el.scrollTo({ left, behavior: calm ? 'auto' : 'smooth' })
  }, [currentId, ids])

  const state = useRef({})
  useEffect(() => {
    state.current = { currentId, list, held, onChoose, onStep }
  })
  useEffect(() => {
    const el = strip.current
    let frame = 0
    let rest = 0
    const settle = () => {
      const { currentId, list, held, onChoose } = state.current
      const id = middle()
      if (held || !id || id === currentId) return
      const st = list.find((x) => x.id === id)
      if (st) onChoose(st)
    }
    const onScroll = () => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0
          setNear(middle())
        })
      }
      clearTimeout(rest)
      rest = setTimeout(settle, 140)
    }
    // A finger that holds the wheel open aims with it: the row stays put.
    const onTouchMove = (e) => state.current.held && e.cancelable && e.preventDefault()
    // A mouse wheel has no sideways: a notch is a station.
    let turned = 0
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      e.preventDefault()
      if (Date.now() - turned < 260 || Math.abs(e.deltaY) < 8) return
      turned = Date.now()
      state.current.onStep(e.deltaY > 0 ? 1 : -1)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(frame)
      clearTimeout(rest)
    }
  }, [])

  return (
    <div ref={strip} className="stations" role="group" aria-label="Postes">
      {list.map((st) => (
        <button
          key={st.id}
          data-id={st.id}
          className={`station ${st.id === near ? 'is-near' : ''}`}
          // The one in the middle opens the wheel; a neighbour comes to the middle.
          onClick={() => (st.id === currentId ? onOpen() : onChoose(st))}
          aria-label={st.id === currentId ? `${st.name} : ouvrir la roue des radios` : st.name}
          aria-current={st.id === currentId ? 'true' : undefined}
        >
          <Cover station={st} big near={st.id === near} />
        </button>
      ))}
    </div>
  )
}
