import { useEffect, useState } from 'react'

// What the app needs to know of the device it runs on, and the screen it keeps lit.

export function useViewport() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

// Keeps the screen on while `on` holds (taken again when the page comes back).
export function useWakeLock(on) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock
    let done = false
    const request = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then(
        (l) => (done ? l.release() : (lock = l)),
        () => {},
      )
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', request)
      lock?.release()
    }
  }, [on])
}

// Whether the device is charging, where the browser says: on a car's mount, it usually is.
export function usePlugged() {
  const [plugged, setPlugged] = useState(false)
  useEffect(() => {
    let battery
    const read = () => setPlugged(Boolean(battery?.charging))
    navigator.getBattery?.().then(
      (b) => {
        battery = b
        read()
        b.addEventListener('chargingchange', read)
      },
      () => {},
    )
    return () => battery?.removeEventListener('chargingchange', read)
  }, [])
  return plugged
}
