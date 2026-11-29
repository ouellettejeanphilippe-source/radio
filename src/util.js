// Small helpers with no home of their own.

// How far the skip keys go, in seconds.
export const HOP = 30

export function fmt(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00'
  const s = Math.floor(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

// Lower case and no accents, so "electro" finds "Électro".
export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function shuffle(list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// The item `dir` steps away from `item` in `list`, going round at either end.
export const cycle = (list, item, dir) => list[(list.indexOf(item) + dir + list.length) % list.length]
