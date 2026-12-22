import { useCallback, useEffect, useRef, useState } from 'react'

// A real station's own stream, live: one <audio> for the whole visit. There is nothing to rewind
// and nothing to keep. A pause lets go of the stream, and playing again rejoins the broadcast
// where it is now, not where it was left.

// No sound after this long: the stream isn't coming (a station off the air, or one that only
// plays in its own country).
const SLOW = 15_000
// A stream that was playing and broke off (a dead zone on the road, a hiccup at the station) is
// asked for again after these waits, in ms, before the station is called silent: two minutes or
// so in all. The network coming back cuts the wait short.
const RETRIES = [500, 2000, 5000, 10_000, 15_000, 15_000, 15_000]

// Stops an element and drops its connection to the stream.
function letGo(a) {
  a.pause()
  a.removeAttribute('src')
  a.load()
}

export function useStream(volume) {
  const audio = useRef(null)
  const url = useRef(null)
  // Whether sound is wanted right now: what comes back from the element is ignored otherwise.
  const wanted = useRef(false)
  // Whether the stream asked for has given sound yet.
  const heard = useRef(false)
  const timer = useRef(null)
  // Tries made since the stream broke off, and what makes the next one.
  const tries = useRef(0)
  const again = useRef(null)
  // idle | buffering | playing | paused | error
  const [status, setStatus] = useState('idle')

  useEffect(() => {
    const a = new Audio()
    a.preload = 'none'
    audio.current = a
    const sounding = () => {
      if (!wanted.current) return
      heard.current = true
      tries.current = 0
      clearTimeout(timer.current)
      setStatus('playing')
    }
    // The stream broke off, or never came.
    const lost = () => again.current?.()
    // Out of sound: it usually comes back by itself, but not always.
    const starving = () => {
      if (!wanted.current) return
      setStatus('buffering')
      if (!heard.current) return
      clearTimeout(timer.current)
      timer.current = setTimeout(lost, SLOW)
    }
    // Stopped from outside (a call, another app taking the sound): it shows as paused.
    // (A stream the station cuts also says "paused", just before "ended": that one is lost.)
    const hushed = () => {
      if (!wanted.current || a.ended) return
      wanted.current = false
      clearTimeout(timer.current)
      setStatus('paused')
    }
    a.addEventListener('playing', sounding)
    a.addEventListener('waiting', starving)
    a.addEventListener('error', lost)
    a.addEventListener('ended', lost)
    a.addEventListener('pause', hushed)
    return () => {
      wanted.current = false
      clearTimeout(timer.current)
      letGo(a)
    }
  }, [])

  useEffect(() => {
    if (audio.current) audio.current.volume = Math.min(1, Math.max(0, volume / 100))
  }, [volume])

  // Asks for the stream, and waits for its sound only so long.
  const ask = useCallback(() => {
    const a = audio.current
    setStatus('buffering')
    a.src = url.current
    a.play().catch((e) => {
      // (A play() cut short by the next station isn't a failure; a stream that doesn't come is
      // also said by the element's own "error".)
      if (!wanted.current || e.name !== 'NotAllowedError') return
      wanted.current = false
      clearTimeout(timer.current)
      setStatus('error')
    })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => again.current(), SLOW)
  }, [])

  // The stream asked for isn't there: another try if it had been playing, or it is given up.
  const retry = useCallback(() => {
    if (!wanted.current) return
    clearTimeout(timer.current)
    if (heard.current && tries.current < RETRIES.length) {
      setStatus('buffering')
      timer.current = setTimeout(ask, RETRIES[tries.current++])
      return
    }
    wanted.current = false
    letGo(audio.current)
    setStatus('error')
  }, [ask])
  useEffect(() => {
    again.current = retry
    // Back on the network in the middle of the tries: no need to wait for the next one.
    const online = () => wanted.current && tries.current > 0 && ask()
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [ask, retry])

  const start = useCallback(() => {
    if (!audio.current || !url.current) return
    wanted.current = true
    heard.current = false
    tries.current = 0
    ask()
  }, [ask])

  // Lets go of the stream; `as` is how it then shows.
  const release = useCallback((as) => {
    const a = audio.current
    wanted.current = false
    clearTimeout(timer.current)
    if (a) letGo(a)
    setStatus(as)
  }, [])

  const play = useCallback(
    (address) => {
      url.current = address
      start()
    },
    [start],
  )
  // Quiet, whatever it was doing. The address is kept: toggle() plays it again.
  const stop = useCallback(() => release(url.current ? 'paused' : 'idle'), [release])
  const toggle = useCallback(() => (wanted.current ? release('paused') : start()), [release, start])

  return { status, play, stop, toggle }
}
