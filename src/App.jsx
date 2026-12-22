import { useEffect, useRef, useState } from 'react'
import { BACKDROPS } from './stations.js'
import { elsewhere, eraLabel, GAME_IDS, gameLabel, outside, playable, RECORDINGS, renamed, STATIONS_PLAYABLE, thumbs } from './catalog.js'
import { useYouTubePlayer } from './youtube.js'
import { useStream } from './stream.js'
import { startStatic } from './static.js'
import { countScrobblable, finishLastfmLogin, parseSong, scrobblingOn, trackIndex, useScrobbler, useScrobbleSettings } from './scrobble.js'
import { APP_ICON, holdSession, mediaKey, sessionByDefault, showOutside, tile } from './session.js'
import { newerBuild, reloadFor } from './update.js'
import { startSync, useSync } from './sync.js'
import { readJson, useStored } from './storage.js'
import { usePlugged, useWakeLock } from './device.js'
import { useSwipe } from './gestures.js'
import { cycle, HOP, shuffle } from './util.js'
import { Backdrop, Cover } from './Cover.jsx'
import Carousel from './Carousel.jsx'
import Dial from './Dial.jsx'
import Directory from './Directory.jsx'
import GamePicker from './GamePicker.jsx'
import RadioWheel from './RadioWheel.jsx'
import Settings from './Settings.jsx'
import Tracklist, { TalkBadge } from './Tracklist.jsx'
import { CALENDAR, CHEVRON, GAMEPAD, GEAR, HEART, HEART_OUTLINE, Icon, MUTE, NEXT, OUTSIDE, PAUSE, PLAY, PREV, SEARCH, SHUFFLE, VOL, WHEEL } from './icons.jsx'

const CURRENT_KEY = 'radio:current'
const MODE_KEY = 'radio:mode'
const FAVS_KEY = 'radio:favs'
const RECENT_KEY = 'radio:recent'
// Whether the screen stays on while a station plays: 'plugged' (while the phone charges, as in a
// car), 'always' or 'never'.
const AWAKE_KEY = 'radio:awake'
const LIVE_KEY = 'radio:live'
const KNOWS_WHEEL_KEY = 'radio:knows-wheel'
// On this device: whether the app takes the phone's media controls, and whether their previous /
// next keys go from song to song instead of from station to station.
const CONTROLS_KEY = 'radio:controls'
// What the previous and next keys do: 'station', 'song' or 'hop'.
const KEYS_KEY = 'radio:keys'
// The installed app once had a shortcut to a car screen, which opened with ?auto. There is no car
// screen any more: the shortcut, where a phone still has it, opens the app like any other way in.
const OLD_SHORTCUT = new URLSearchParams(window.location.search).has('auto')

const MODES = [
  { id: 'game', label: 'Même jeu', icon: GAMEPAD },
  { id: 'era', label: 'Même époque', icon: CALENDAR },
  { id: 'random', label: 'Aléatoire', icon: SHUFFLE },
]
// Equalizer bars next to the station's name: moving while it plays.
const Bars = () => (
  <span className="bars" aria-hidden="true">
    <i />
    <i />
    <i />
    <i />
  </span>
)

const failure = () => (navigator.onLine === false ? 'Pas de connexion' : 'Ne joue pas en ce moment')

// The wheels that aren't a game's.
const EXTRAS = { favs: 'Favoris', recent: 'Récemment écoutés' }

export default function App() {
  // The list of every station, which is also the search.
  const [searching, setSearching] = useState(false)
  // The sheet where a game is chosen.
  const [picking, setPicking] = useState(false)
  // « Aléatoire » follows one shuffled order per visit, so that going back is going back.
  const [shuffled] = useState(() => shuffle(RECORDINGS))
  const [currentId, setCurrentId] = useStored(CURRENT_KEY, null, (stored) => {
    // Remembered from before, but no longer among the stations (the list changes): the last one
    // listened to that still is.
    const known = (id) => STATIONS_PLAYABLE.some((st) => st.id === id)
    const id = renamed(stored)
    return id == null || known(id) ? id : (readJson(RECENT_KEY, []).map(renamed).find(known) ?? null)
  })
  const [loadedId, setLoadedId] = useState(null)
  const [mode, setMode] = useStored(MODE_KEY, 'game')
  const [live, setLive] = useStored(LIVE_KEY, false)
  const [details, setDetails] = useState(false)
  // The radio wheel: which game it shows (or 'favs', 'recent'), and whether a finger or the Q key
  // is holding it open.
  const [wheel, setWheel] = useState(null)
  const [lastVolume, setLastVolume] = useState(80)
  const [favs, setFavs] = useStored(FAVS_KEY, [], (ids) => ids.map(renamed))
  const [recent, setRecent] = useStored(RECENT_KEY, [], (ids) => ids.map(renamed))
  const [awake, setAwake] = useStored(AWAKE_KEY, 'plugged')
  const [controls, setControls] = useStored(CONTROLS_KEY, sessionByDefault)
  // (An older version had a switch for songs only.)
  const [keys, setKeys] = useStored(KEYS_KEY, null, (stored) => stored ?? (readJson('radio:skip-songs', false) ? 'song' : 'station'))
  // The current station's tile, drawn for the lock screen: { id, url }.
  const [art, setArt] = useState(null)
  // A newer version is on the server, and couldn't be taken without interrupting something.
  const [updateReady, setUpdateReady] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  // The sleep timer: { min, at }, how long was asked for and when the radio stops. For this visit.
  const [sleep, setSleep] = useState(null)
  const [scrobbleError, setScrobbleError] = useState(null)
  // Whether a held finger has already tuned a station on this device: the hint can then go.
  const [knowsWheel, setKnowsWheel] = useStored(KNOWS_WHEEL_KEY, false)
  const scrobbleSettings = useScrobbleSettings()
  const { sync } = useSync()
  const hostRef = useRef(null)
  const stopStatic = useRef(null)
  const wheelRef = useRef(null)
  // While the wheel is held open: where the hold started and whether the pointer has moved since.
  const holding = useRef(null)
  // Mixcloud's player, for the shows that play there: shown, where YouTube's is tucked away.
  const mixHostRef = useRef(null)
  const yt = useYouTubePlayer(hostRef, live, mixHostRef)
  // A real station's live stream; it follows the same volume.
  const air = useStream(yt.volume)

  const stations = STATIONS_PLAYABLE
  const current = stations.find((st) => st.id === currentId)
  const byIds = (ids) => ids.map((id) => stations.find((st) => st.id === id)).filter(Boolean)
  const favStations = byIds(favs)
  const recentStations = byIds(recent)
  // What the wheel can show: favourites and recents when there are any, then every game.
  const wheelPages = [...(favStations.length ? ['favs'] : []), ...(recentStations.length ? ['recent'] : []), ...GAME_IDS]
  const wheelStations = (page) => (page === 'favs' ? favStations : page === 'recent' ? recentStations : stations.filter((st) => st.game === page))
  // What makes the sound for the station that is loaded: a real station's own stream, or
  // YouTube's player for a recording. They answer to the same few words.
  const onAir = Boolean(stations.find((st) => st.id === loadedId)?.stream)
  const status = onAir ? air.status : yt.status
  const toggleSound = onAir ? air.toggle : yt.toggle
  const isPlaying = status === 'playing' || status === 'buffering'
  const isCurrentLoaded = Boolean(current && loadedId === current.id)
  // A show from Mixcloud is on: its player is to be seen.
  const mixShown = Boolean(isCurrentLoaded && current.mixcloud)
  // The line of the list of songs that is playing, and its title.
  const trackNow = isCurrentLoaded ? trackIndex(current.tracks, yt.time.current) : -1
  const song = trackNow >= 0 ? current.tracks[trackNow][1] : null
  // A station made of several recordings (a radio show's episodes): the one that is on, which
  // is said where a song would be.
  const show = isCurrentLoaded ? current.shows?.find((sh) => sh.id === yt.recording) : undefined
  const showName = show?.label
  // What is on, to be read at a glance: a song as its title and who plays it; what isn't a song
  // (an ad, the DJ, the episode of a show) as the one line there is. Lists don't all put the
  // artist first: parseSong knows which way round each is.
  const played = song ? parseSong(song, current.videoId) : null
  const piece = song ? (played ? { title: played.track, by: played.artist } : { title: song }) : showName ? { title: showName } : null
  const onTitle = piece?.title
  const onBy = piece?.by

  // Come in by the old shortcut: its mark is taken off the address.
  useEffect(() => {
    if (OLD_SHORTCUT) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.hash)
  }, [])

  // The static stops once the new station is playing (or has failed).
  useEffect(() => {
    if (status !== 'buffering') {
      stopStatic.current?.()
      stopStatic.current = null
    }
  }, [status])

  // `at`: the second to begin at, for a song that was asked for.
  function tune(st, at) {
    // (A stream plays in the page itself: the phone's controls are the app's without help.)
    if (controls && !st.stream) holdSession(true)
    stopStatic.current?.()
    stopStatic.current = startStatic(yt.volume)
    setCurrentId(st.id)
    setLoadedId(st.id)
    remember(st)
    if (st.stream) {
      yt.pause()
      air.play(st.stream)
    } else {
      air.stop()
      yt.load(st.videoId, st.length, st.shows, at)
    }
  }

  function toggleFav(st) {
    setFavs((list) => (list.includes(st.id) ? list.filter((id) => id !== st.id) : [...list, st.id]))
  }

  function playStation(st) {
    if (!playable(st)) return bringUp(st)
    if (st.id !== loadedId) return tune(st)
    if (st.id === currentId) return status === 'error' ? tune(st) : toggleSound()
    // Back on the station that was left for one that opens elsewhere: it carries on.
    setCurrentId(st.id)
    if (!isPlaying) toggleSound()
  }
  // A real station without a stream isn't played here: it comes up on the screen, whatever was
  // playing goes quiet, and its play key opens it where it is on the air.
  function bringUp(st) {
    yt.pause()
    air.stop()
    setCurrentId(st.id)
  }
  // Puts a station at the top of the recents.
  function remember(st) {
    setRecent((list) => [st.id, ...list.filter((id) => id !== st.id)].slice(0, 12))
  }

  function togglePlay() {
    if (!current) return stations[0] && playStation(stations[0])
    if (!playable(current)) {
      // From the keyboard; the key on the screen is a link of its own.
      remember(current)
      window.open(elsewhere(current), '_blank', 'noopener')
    } else if (isCurrentLoaded && status !== 'error') toggleSound()
    // Not on yet, or it didn't come: (again) from the start.
    else tune(current)
  }

  // The stations in a row with the current one, in the chosen mode: its game's, its era's, or
  // all of them in this visit's shuffled order. It is what the home screen's row shows, and what
  // previous / next walk through.
  // A real station's row is always its city's, and no other row has real stations in it.
  const row = !current
    ? stations
    : current.link || mode === 'game'
      ? stations.filter((st) => st.game === current.game)
      : mode === 'random'
        ? shuffled
        : RECORDINGS.filter((st) => st[mode] === current[mode])

  function step(dir) {
    if (!row.length) return
    playStation(cycle(row, current, dir))
  }

  // To a station chosen by sliding the row or from the game picker: the radio follows if it is on;
  // if nothing has played yet, the station is only brought up, ready for the play key.
  function goTo(st) {
    if (loadedId != null) playStation(st)
    else setCurrentId(st.id)
  }

  function pickGame(id) {
    setPicking(false)
    if (current?.game === id) return
    // Back to the station last listened to in that game, when it is still among the recents.
    const target = recentStations.find((st) => st.game === id) ?? stations.find((st) => st.game === id)
    if (target) goTo(target)
  }

  // --- The phone's keys (lock screen, notification, car, assistant, launchers like AutoZen) ---

  function setPlaying(want) {
    if (!current) return want && stations[0] && playStation(stations[0])
    // A key of the phone can't open another app.
    if (!playable(current)) return
    if (!isCurrentLoaded || status === 'error') return want && tune(current)
    if (want !== isPlaying) toggleSound()
  }

  // Previous / next, as the phone, the car or a headset send them. A setting says what they do:
  // change station, like the swipe; go from song to song, where the list of songs is known (next
  // to the following song, previous to the start of this one, or to the one before when it has
  // just begun); or skip 30 seconds. A broadcast can't be moved: live, they change station.
  function skip(dir) {
    if (keys === 'station' || !isCurrentLoaded || live || !current.videoId) return step(dir)
    const list = keys === 'song' && current.tracks
    const songs = list ? list.map((_, i) => i).filter((i) => current.songs[i]) : []
    // No list to go by: 30 seconds, rather than leaving the station.
    if (!songs.length) return yt.hop(dir * HOP)
    let to
    if (dir > 0) to = songs.find((i) => i > trackNow) ?? songs[0]
    else if (current.songs[trackNow] && yt.time.current - list[trackNow][0] > 5) to = trackNow
    else to = songs.findLast((i) => i < trackNow) ?? songs[songs.length - 1]
    yt.skipTo(list[to][0])
  }

  // Rewind / fast-forward, and the notification's own seek bar. A broadcast can't be moved.
  function seekTo(t) {
    if (!isCurrentLoaded || !current.videoId || live || !(yt.time.duration > 0) || !(t >= 0)) return
    yt.seek(Math.min(t, yt.time.duration - 1))
  }
  const nudge = (by) => isCurrentLoaded && current.videoId && !live && yt.hop(by)


  function changeLive(on) {
    setLive(on)
    if (on && isCurrentLoaded && current.videoId) yt.goLive()
  }

  // Like in the games, the wheel opens on the current game's stations, whatever the mode.
  const wheelGame = () => current?.game ?? GAME_IDS[0]
  // With a page from the band (a game, 'favs', 'recent'), or on the current game's.
  const openWheel = (page) => setWheel({ game: typeof page === 'string' ? page : wheelGame(), hold: false })
  function closeWheel() {
    holding.current = null
    setWheel(null)
  }
  function turnWheel(dir) {
    setWheel((w) => w && { ...w, game: cycle(wheelPages, w.game, dir) })
  }
  function pickFromWheel(st) {
    if (st.id !== loadedId) playStation(st)
    closeWheel()
  }

  // Holding (a finger on the player, or the Q key) opens the wheel; moving towards a logo aims at
  // it and letting go tunes in, like in the games.
  function holdStart(x, y) {
    if (wheel) return
    holding.current = { x, y, moved: false }
    navigator.vibrate?.(10)
    setWheel({ game: wheelGame(), hold: true })
  }
  function holdMove(x, y) {
    const h = holding.current
    if (!h) return
    // The wheel opens under a finger that hasn't chosen anything yet: wait for it to move.
    if (!h.moved && Math.hypot(x - h.x, y - h.y) < 14) return
    h.moved = true
    wheelRef.current?.aim(x, y)
  }
  // Released on a logo: tune in. A finger released without having moved (`stay`): the wheel stays
  // open, to be tapped. Otherwise it closes and nothing changes.
  function holdEnd(stay) {
    const h = holding.current
    if (!h) return
    holding.current = null
    const st = wheelRef.current?.aimed()
    if (st) {
      pickFromWheel(st)
      // Only a finger teaches the finger hint; the Q hint stays, as shortcuts get forgotten.
      if (!Number.isNaN(h.x)) setKnowsWheel(true)
    } else if (stay && !h.moved) setWheel((w) => w && { ...w, hold: false })
    else setWheel(null)
  }
  const hold = { start: holdStart, move: holdMove, end: () => holdEnd(true), cancel: () => holdEnd(false) }
  // A quick press of Q isn't a hold: the wheel just stays open, to be clicked, and nothing the
  // mouse happened to cross on the way gets tuned.
  function holdToTap() {
    if (!holding.current) return
    holding.current = null
    wheelRef.current?.forget()
    setWheel((w) => w && { ...w, hold: false })
  }

  function closeSettings() {
    setSettingsOpen(false)
    setScrobbleError(null)
  }

  // A wheel that is being held isn't a layer yet: what's under it must keep receiving the finger
  // that holds it, and it will be gone before a back button could matter.
  const wheelLayer = Boolean(wheel) && !wheel.hold
  // The layers open over the home screen, the top one first, each with how it closes.
  const openLayers = [
    [wheelLayer, () => setWheel(null)],
    [settingsOpen, closeSettings],
    [searching, () => setSearching(false)],
    [picking, () => setPicking(false)],
    [details, () => setDetails(false)],
  ]
    .filter(([on]) => on)
    .map(([, close]) => close)
  const anyLayer = openLayers.length > 0
  // Escape and the phone's back button close one layer at a time, the top one first. (Escape
  // also lets go of a wheel being held.)
  function closeTop() {
    if (wheel) closeWheel()
    else openLayers[0]?.()
  }

  const actions = useRef({})
  useEffect(() => {
    actions.current = {
      togglePlay,
      setPlaying,
      skip,
      nudge,
      seekTo,
      closeTop,
      closeWheel,
      openLayers,
      // The wheel rolls to the next game by itself, then calls turnWheel.
      rollWheel: (dir) => wheelRef.current?.turn(dir),
      holdStart,
      holdMove,
      holdEnd,
      holdToTap,
      wheel,
      loaded: () => loadedId != null,
      // In the middle of something a reload would undo.
      step,
      busy: () => loadedId != null || settingsOpen || searching || picking || Boolean(wheel),
      layered: () => settingsOpen || searching || picking || details,
    }
  })

  useEffect(() => {
    let pressedAt = 0
    const onMouse = (e) => actions.current.holdMove(e.clientX, e.clientY)
    const release = (quick) => {
      window.removeEventListener('mousemove', onMouse)
      if (quick) actions.current.holdToTap()
      else actions.current.holdEnd(false)
    }
    const onKey = (e) => {
      if (e.target.closest('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return
      const a = actions.current
      if (e.key === 'q' || e.key === 'Q') {
        if (e.repeat) return
        // Q closes a wheel that was tapped open; otherwise it holds one open until released.
        if (a.wheel) return a.wheel.hold || a.closeWheel()
        pressedAt = Date.now()
        a.holdStart(NaN, NaN)
        window.addEventListener('mousemove', onMouse)
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        // In the wheel, the arrows turn to the next game; on the home screen, to the next station.
        const dir = e.code === 'ArrowLeft' ? -1 : 1
        // With Shift, anywhere but in the wheel: 30 seconds back or on.
        if (e.shiftKey && !a.wheel) a.nudge(dir * HOP)
        else if (a.wheel) a.rollWheel(dir)
        else if (!a.layered() && !e.target.closest('.stations')) a.step(dir)
        else return
        e.preventDefault()
      } else if (e.code === 'Space' && !e.target.closest('button')) {
        e.preventDefault()
        a.togglePlay()
      } else if (e.key === '/') {
        e.preventDefault()
        setSearching(true)
      } else if (e.code === 'Escape') a.closeTop()
    }
    const onKeyUp = (e) => (e.key === 'q' || e.key === 'Q') && release(Date.now() - pressedAt < 300)
    const onBlur = () => release(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    mediaKey('play', () => actions.current.setPlaying(true))
    mediaKey('pause', () => actions.current.setPlaying(false))
    mediaKey('stop', () => actions.current.setPlaying(false))
    mediaKey('previoustrack', () => actions.current.skip(-1))
    mediaKey('nexttrack', () => actions.current.skip(1))
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('mousemove', onMouse)
    }
  }, [])

  // The phone's back button (or a back swipe) closes the top layer instead of leaving the app:
  // while any layer is open, one extra history entry stands in for it.
  const justLoaded = useRef(true)
  useEffect(() => {
    const atLoad = justLoaded.current
    justLoaded.current = false
    if (anyLayer && !window.history.state?.layer) window.history.pushState({ layer: true }, '')
    else if (!anyLayer && window.history.state?.layer) {
      // An entry left from before a reload has nothing under it in this page: going back from it
      // would load the app a second time, so it just becomes a plain entry.
      if (atLoad) window.history.replaceState(null, '')
      else window.history.back()
    }
  }, [anyLayer])
  useEffect(() => {
    const onPop = () => {
      if (window.history.state?.layer) return
      const open = actions.current.openLayers
      if (!open.length) return
      open[0]()
      // Another layer is still open underneath: it keeps an entry.
      if (open.length > 1) window.history.pushState({ layer: true }, '')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const failed = isCurrentLoaded && status === 'error'
  const { status: scrobbleStatus, last: lastScrobble } = useScrobbler({
    videoId: (isCurrentLoaded && current.videoId) || null,
    tracks: current?.tracks,
    playing: !onAir && yt.status === 'playing',
    time: yt.time,
  })

  // A newer version on the server: taken at once when coming back to an app that is doing nothing,
  // otherwise announced in the settings, where it can be taken with one touch.
  useEffect(() => {
    let gone = false
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      const build = await newerBuild()
      if (!build || gone) return
      if (actions.current.busy() || !reloadFor(build)) setUpdateReady(true)
    }
    check()
    document.addEventListener('visibilitychange', check)
    const every = setInterval(check, 15 * 60_000)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', check)
      clearInterval(every)
    }
  }, [])

  // The sleep timer runs out: the radio stops, as with the pause key. The clock is looked at rather
  // than waited for, since a phone can put a long wait to sleep.
  useEffect(() => {
    if (!sleep) return
    const t = setInterval(() => {
      if (Date.now() < sleep.at) return
      setSleep(null)
      actions.current.setPlaying(false)
    }, 1000)
    return () => clearInterval(t)
  }, [sleep])

  // Back from Last.fm's login page with ?token=: finish connecting.
  useEffect(() => {
    finishLastfmLogin().then(
      (name) => name && setSettingsOpen(true),
      (e) => {
        setScrobbleError(e.message)
        setSettingsOpen(true)
      },
    )
  }, [])

  // Sync between devices: start it, and take in what other devices changed.
  useEffect(() => {
    startSync().then((fromLink) => fromLink && setSettingsOpen(true))
    const onSynced = (e) => {
      const keys = e.detail
      if (keys.includes(FAVS_KEY)) setFavs(readJson(FAVS_KEY, []))
      if (keys.includes(RECENT_KEY)) setRecent(readJson(RECENT_KEY, []))
      if (keys.includes(MODE_KEY)) setMode(readJson(MODE_KEY, 'game'))
      if (keys.includes(LIVE_KEY)) setLive(readJson(LIVE_KEY, false))
      // Take the synced station only while nothing is playing here, so it doesn't change under the listener.
      if (keys.includes(CURRENT_KEY) && !actions.current.loaded()) setCurrentId(readJson(CURRENT_KEY, null))
    }
    window.addEventListener('radio:synced', onSynced)
    return () => window.removeEventListener('radio:synced', onSynced)
  },[setCurrentId, setFavs, setLive, setMode, setRecent])
  const isFav = Boolean(current && favs.includes(current.id))

  // The station's tile for the lock screen, drawn once per station.
  useEffect(() => {
    if (!current) return
    let stale = false
    tile(current).then((url) => !stale && setArt(url && { id: current.id, url }))
    return () => {
      stale = true
    }
  }, [current])

  useEffect(() => {
    if (!current) return
    showOutside(`${current.name} · Radio`, {
      // A song as its title and its artist, as any player gives them (a car's screen, a
      // scrobbler reading the notification), with the station where the album goes.
      title: onTitle ?? current.name,
      artist: onBy ?? (onTitle ? current.name : current.dj || gameLabel(current.game)),
      album: onBy ? `${current.name} · ${gameLabel(current.game)}` : gameLabel(current.game),
      // The tile drawn for the station, once it is; a recording with a picture of its own shows
      // that. Never nothing: the phone would put the page's small icon there, blown up.
      artwork:
        art?.id === current.id
          ? [{ src: art.url, sizes: '512x512', type: 'image/png' }]
          : current.picture
            ? [{ src: show?.picture ?? current.picture, sizes: '640x640' }, APP_ICON]
            : current.art
              ? [{ src: thumbs(current, true)[0], sizes: '1280x720', type: 'image/jpeg' }, APP_ICON]
              : [APP_ICON],
    })
  }, [current, onTitle, onBy, art, show?.picture])

  // Playing or paused, as the phone should show it; and the silent track that keeps the phone's
  // controls with the app rather than with YouTube's player (see session.js).
  const sounding = isCurrentLoaded && isPlaying
  // There is no car screen: this one is made to be read from a mount too, and stays lit while a
  // station plays, when the phone is charging (as it is in a car) or always, as the setting says.
  const plugged = usePlugged()
  useWakeLock(sounding && (awake === 'always' || (awake === 'plugged' && plugged)))
  useEffect(() => {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = !isCurrentLoaded ? 'none' : sounding ? 'playing' : 'paused'
    holdSession(controls && sounding && !onAir)
  }, [controls, isCurrentLoaded, sounding, onAir])

  // The phone can stop that track on its own and leave YouTube's playing, which hands the
  // controls back to YouTube. So with each second the recording moves on, the track is put back
  // if it has stopped. (Only then: a recording the phone has stopped too is left alone, and so
  // is whatever it stopped them for.)
  const movedTo = useRef(0)
  useEffect(() => {
    const moved = yt.time.current !== movedTo.current
    movedTo.current = yt.time.current
    if (moved && controls && sounding && !onAir) holdSession(true)
  }, [controls, sounding, onAir, yt.time])

  // Where the recording is, for the notification's progress bar.
  useEffect(() => {
    if (!navigator.mediaSession?.setPositionState) return
    try {
      if (isCurrentLoaded && !onAir && yt.time.duration > 0) {
        navigator.mediaSession.setPositionState({ duration: yt.time.duration, position: Math.min(yt.time.current, yt.time.duration), playbackRate: 1 })
      } else navigator.mediaSession.setPositionState()
    } catch {
      // A position the browser won't take; the bar just stays where it was.
    }
  }, [isCurrentLoaded, onAir, yt.time])

  // No rewinding a broadcast: in live mode, and on a real station, the phone doesn't offer it.
  useEffect(() => {
    const fixed = live || onAir
    mediaKey('seekbackward', fixed ? null : (e) => actions.current.nudge(-(e.seekOffset || 30)))
    mediaKey('seekforward', fixed ? null : (e) => actions.current.nudge(e.seekOffset || 30))
    mediaKey('seekto', fixed ? null : (e) => actions.current.seekTo(e.seekTime))
  }, [live, onAir])

  // On the home screen, with a whole hand and without looking: sideways changes station (the row
  // of stations scrolls by itself; anywhere else, a swipe does it), up shows the details, down
  // the choice of games, and a held finger opens the wheel.
  const sheetSwipe = useSwipe({
    onEnd: (s) => {
      if (s.axis === 'x' && !s.strip && Math.abs(s.dx) > 70) step(s.dx < 0 ? 1 : -1)
      else if (s.axis === 'y' && s.dy < -70 && current && !current.link) setDetails(true)
      else if (s.axis === 'y' && s.dy > 70) setPicking(true)
    },
    hold,
  })
  const detailsSwipe = useSwipe({
    onEnd: (s) => s.axis === 'y' && s.dy > 90 && setDetails(false),
  })

  const playIcon = isCurrentLoaded && isPlaying ? PAUSE : PLAY
  const tuning = isCurrentLoaded && status === 'buffering'
  const pct = isCurrentLoaded && yt.time.duration ? (yt.time.current / yt.time.duration) * 100 : 0
  const transport = (
    <>
      <button className="ctrl" title="Station précédente" aria-label="Station précédente" onClick={() => step(-1)}>
        <Icon d={PREV} />
      </button>
      {current && !playable(current) ? (
        // A real station without a stream plays elsewhere: its key is the way there.
        <a
          className="ctrl ctrl--main"
          href={elsewhere(current)}
          target="_blank"
          rel="noopener"
          onClick={() => remember(current)}
          title={`Écouter ${outside(current)}`}
          aria-label={`Écouter ${current.name} ${outside(current)}`}
        >
          <Icon d={OUTSIDE} />
        </a>
      ) : (
        <button className="ctrl ctrl--main" title="Lecture / pause (espace)" aria-label="Lecture / pause" onClick={togglePlay}>
          <Icon d={playIcon} />
        </button>
      )}
      <button className="ctrl" title="Station suivante" aria-label="Station suivante" onClick={() => step(1)}>
        <Icon d={NEXT} />
      </button>
    </>
  )
  // Phones use their volume buttons; this only shows with a mouse.
  const volume = (
    <div className="volume">
      <button
        className="ctrl"
        title="Muet"
        aria-label="Muet"
        aria-pressed={yt.volume === 0}
        onClick={() => {
          if (yt.volume > 0) {
            setLastVolume(yt.volume)
            yt.setVolume(0)
          } else yt.setVolume(lastVolume || 80)
        }}
      >
        <Icon d={yt.volume > 0 ? VOL : MUTE} />
      </button>
      <input type="range" min="0" max="100" value={yt.volume} aria-label="Volume" onChange={(e) => yt.setVolume(Number(e.target.value))} style={{ '--pct': `${yt.volume}%` }} />
    </div>
  )

  return (
    <div className="app">
      <div ref={hostRef} className={`audio-host ${details && isCurrentLoaded ? 'audio-host--video' : ''}`} aria-hidden="true" />

      {/* The home screen is the radio itself: the station's sign in the night, what's on in a corner,
          one key, and the band of games along the bottom. Most of it is left empty on purpose. */}
      <main
        className={`sheet ${isCurrentLoaded && status === 'playing' ? 'is-playing' : ''} ${tuning ? 'is-tuning' : ''}`}
        style={{ '--accent': current?.color ?? '#2b2f34' }}
        inert={anyLayer}
        {...sheetSwipe}
      >
        {current && <Backdrop game={BACKDROPS[current.id] ? current.id : current.game} />}
        <header className="sheet-top">
          <h1 className="sheet-game">
            <button className="game-name" onClick={() => setPicking(true)} title="Choisir un jeu">
              {current ? gameLabel(current.game) : 'Choisis un jeu'}
              <Icon d={CHEVRON} size={18} />
            </button>
            {/* A real station is always live; a recording is when the setting says so. */}
            {(current?.stream || (live && !current?.link)) && <span className="lamp">En direct</span>}
          </h1>
          <span className="sheet-top-actions">
            <button className="ctrl" onClick={() => setSearching(true)} aria-label="Tous les postes" title="Tous les postes (/)">
              <Icon d={SEARCH} size={24} />
            </button>
            <button
              className={`ctrl ${scrobblingOn(scrobbleSettings) || sync || updateReady ? 'on' : ''}`}
              onClick={() => setSettingsOpen(true)}
              aria-label="Réglages"
              title="Réglages&nbsp;: écoute en direct, commandes du téléphone, synchro, scrobbling"
            >
              <Icon d={GEAR} size={24} />
            </button>
          </span>
        </header>
        <div className="sheet-stage">
          {current ? (
            <Carousel list={row} currentId={current.id} held={Boolean(wheel)} onChoose={goTo} onOpen={openWheel} onStep={step} />
          ) : (
            <button className="sheet-art--none" onClick={() => setPicking(true)} aria-label="Choisir un jeu">
              <Icon d={WHEEL} size={72} />
            </button>
          )}
        </div>
        {/* What's on, in a corner, and one key. Touching the text or the dial opens the details. */}
        <div className="now">
          <div className="now-main">
            <button className="now-text" onClick={() => setDetails(true)} disabled={!current || Boolean(current.link)} title="Liste des chansons, cadran et vidéo">
              {/* With something on, the station steps back to a label (its sign is right above)
                  and the song takes the large type: its title, then who plays it. */}
              <span className={`now-name ${piece && !failed ? 'now-name--label' : ''}`}>
                {current && <Bars />}
                {current?.name ?? 'Choisis un poste'}
              </span>
              {failed ? (
                <span className="now-song is-error" role="alert">
                  {failure()}
                </span>
              ) : piece ? (
                <span className="now-song now-song--piece">
                  <b className="now-title">{piece.title}</b>
                  {(piece.by || song) && (
                    <span className="now-by">
                      {piece.by}
                      {song && scrobbleStatus?.state === 'done' && <span className="song-scrobble song-scrobble--done"> ✓ envoyée</span>}
                      {song && scrobbleStatus?.state === 'error' && (
                        <span className="song-scrobble song-scrobble--error" title={scrobbleStatus.error}>
                          {' '}
                          ! non envoyée
                        </span>
                      )}
                    </span>
                  )}
                </span>
              ) : (
                <span className="now-song">
                  {!current && 'Touche « Choisis un jeu », en haut.'}
                  {current && [current.dj, current.genre].filter(Boolean).join(' · ')}
                </span>
              )}
            </button>
            {current && (
              <button className={`ctrl fav ${isFav ? 'on' : ''}`} onClick={() => toggleFav(current)} aria-label="Favori" aria-pressed={isFav}>
                <Icon d={isFav ? HEART : HEART_OUTLINE} size={24} />
              </button>
            )}
          </div>
          {/* A finger swipes to change station: only a mouse gets the two side keys. */}
          <div className="controls now-keys">{transport}</div>
          <div className="now-side">
            {volume}
            <button className={`hold-hint ${knowsWheel ? 'hold-hint--known' : ''}`} onClick={openWheel}>
              <span className="hold-hint--touch">Garde le doigt appuyé pour la roue</span>
              <span className="hold-hint--key">
                Garde <kbd>Q</kbd> enfoncé pour la roue
              </span>
            </button>
          </div>
        </div>
        {current?.link ? (
          // No recording, so no dial: where else the station is on the air, which is the way to
          // it when it has no stream, or when its stream won't come.
          <a className="sheet-dial sheet-outside legend" href={current.link} target="_blank" rel="noopener" onClick={() => remember(current)}>
            {current.stream || current.plain ? 'Aussi sur ' : 'En ondes sur '}
            {current.on === 'TuneIn' ? 'TuneIn' : 'le site du poste'}
          </a>
        ) : mixShown ? (
          // A show from Mixcloud: its player sits here, in the dial's place (see .mix-host).
          <div className="sheet-dial sheet-mix" />
        ) : (
          <button className="sheet-dial" onClick={() => setDetails(true)} disabled={!current} aria-label="Cadran, liste des chansons et vidéo">
            <span className="player-dial" style={{ '--pct': `${pct}%` }}>
              <i />
            </span>
          </button>
        )}
      </main>
      {/* Mixcloud's player, which Mixcloud wants seen: along the bottom of the home screen while
          one of its shows is on, and out of the way otherwise. Whatever opens over the home
          screen covers it too. */}
      <div ref={mixHostRef} className={`mix-host ${mixShown ? 'mix-host--shown' : ''}`} inert={!mixShown || anyLayer} />

      {/* Behind the dial: the video, the list of songs, the full dial and the swipe mode. */}
      {details && current && !current.link && (
        <div className={`details ${isCurrentLoaded && isPlaying ? 'is-playing' : ''}`} style={{ '--accent': current.color }} inert={wheelLayer || settingsOpen} {...detailsSwipe}>
          {/* The same night as the home screen, a shade darker: there is more to read here. */}
          <Backdrop game={BACKDROPS[current.id] ? current.id : current.game} />
          <div className="details-inner">
            <div className="sheet-top">
              <button className="ctrl" onClick={() => setDetails(false)} aria-label="Revenir au poste">
                <Icon d={CHEVRON} size={30} />
              </button>
              <span className="sheet-game">{current.name}</span>
              <span className="sheet-top-actions" />
            </div>
            {/* The video, and beside it (under it, on a wide screen) what is on, as on the home
                screen. The real YouTube iframe is positioned over the slot (see
                .audio-host--video). For one of several recordings, the picture is that of the
                one that is on. */}
            <div className="details-head">
              <div className="video-slot">
                {(!isCurrentLoaded || current.mixcloud) && <Cover key={show?.id ?? current.id} station={show ? { ...current, picture: show.picture } : current} big />}
              </div>
              <div className="details-now">
                {piece ? (
                  <>
                    <b className="now-title">{piece.title}</b>
                    {piece.by && <span className="now-by">{piece.by}</span>}
                  </>
                ) : (
                  <>
                    <b className="now-title">{current.dj || current.name}</b>
                    <span className="now-by">{current.genre}</span>
                  </>
                )}
              </div>
            </div>
            <div className="chips">
              {/* (Said beside the video when no song is: not twice.) */}
              {piece && current.dj && <span className="badge">{current.dj}</span>}
              {piece && <span className="badge">{current.genre}</span>}
              <span className="badge">{eraLabel(current.era)}</span>
              <TalkBadge talk={current.talk} />
            </div>
            {current.tracks ? (
              <Tracklist key={current.id} station={current} index={trackNow} onSeek={isCurrentLoaded && !live ? yt.seek : null} />
            ) : (
              <p className="tracks-none">Pas de liste de chansons pour ce poste.</p>
            )}
            <Dial
              rec={yt.heard[show?.id ?? current.videoId]}
              time={yt.time}
              enabled={isCurrentLoaded}
              live={live}
              onSeek={yt.seek}
              onHop={nudge}
              playIcon={playIcon}
              onToggle={togglePlay}
              onReset={() => yt.resetHeard(show?.id ?? current.videoId)}
            />
            <div className="legend" id="modes-legend">
              Glisser change de poste
            </div>
            <div className="modes" role="group" aria-labelledby="modes-legend">
              {MODES.map((m) => (
                <button key={m.id} className="mode-key" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
                  <Icon d={m.icon} size={18} />
                  {m.label}
                </button>
              ))}
            </div>
            {volume}
            {failed && (
              <p className="error" role="alert">
                {failure()}. La touche lecture réessaie.
              </p>
            )}
          </div>
        </div>
      )}


      {settingsOpen && (
        <Settings
          count={countScrobblable(stations)}
          total={RECORDINGS.length}
          sleep={sleep}
          onSleep={(min) => setSleep(min && { min, at: Date.now() + min * 60_000 })}
          live={live}
          onLive={changeLive}
          controls={controls}
          onControls={setControls}
          awake={awake}
          onAwake={setAwake}
          recording={sounding && !onAir}
          keys={keys}
          onKeys={setKeys}
          updateReady={updateReady}
          lastStatus={scrobbleError ? { state: 'error', error: scrobbleError } : lastScrobble}
          onClose={closeSettings}
        />
      )}

      {searching && (
        <Directory
          currentId={currentId}
          favs={favs}
          onPick={(st, at) => {
            // A song: from its start, whatever is on. A broadcast can't be moved to it.
            if (at != null && !live) tune(st, at)
            else if (st.id !== loadedId) playStation(st)
            setSearching(false)
          }}
          onClose={() => setSearching(false)}
        />
      )}

      {picking && (
        <GamePicker
          stations={stations}
          currentId={currentId}
          favStations={favStations}
          recentStations={recentStations}
          onGame={pickGame}
          onStation={(st) => {
            setPicking(false)
            if (st.id !== loadedId) playStation(st)
          }}
          onClose={() => setPicking(false)}
        />
      )}

      {wheel && (
        <RadioWheel
          ref={wheelRef}
          pages={[-1, 0, 1].map((dir) => {
            const id = cycle(wheelPages, wheel.game, dir)
            return { id, title: EXTRAS[id] ?? gameLabel(id), stations: wheelStations(id) }
          })}
          currentId={currentId}
          hold={wheel.hold}
          onPick={pickFromWheel}
          onGame={turnWheel}
          onClose={closeWheel}
        />
      )}
    </div>
  )
}
