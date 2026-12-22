// The stations as the app uses them: the list in stations.js, with what each recording is known by,
// its tracklist and how to search for it, and the few questions the rest of the app asks of them.
import { ERAS, GAMES, STATIONS } from './stations.js'
import { parseYouTubeId } from './youtube.js'
import { parseSong } from './scrobble.js'
import { fold } from './util.js'
import META from './meta.json'

// The recording's picture on YouTube: small, or as large as it comes (`big`), then small in case
// the large one doesn't exist.
export const thumbs = (st, big) => [...(big ? ['maxresdefault'] : []), 'mqdefault'].map((size) => `https://i.ytimg.com/vi/${st.videoId}/${size}.jpg`)

// What the recording holds besides music. Known per game where the rips are consistent,
// otherwise what the uploader says (see scripts/meta.mjs).
const GAME_TALK = { mafia2: 'full', mafia3: 'full', shows: 'dj', fo3: 'dj', fonv: 'dj', fo4: 'dj', sdogs: 'music', scarface: 'music', wd2: 'music', wdl: 'music', gtacw: 'music' }
// GTA rips are whole broadcasts, except these: Chinatown Wars has no DJ (above), and for the first
// games and GTA VI it depends on the upload, so the uploader's word is taken.
const GTA_VARIES = ['gtacw', 'gta1', 'gtalondon', 'gta6']
export const TALK_LABELS = { full: 'DJ + pubs', dj: 'DJ', music: 'Musique seulement', talk: 'Talk-show' }
function talkOf(st, videoId) {
  if (st.genre === 'Talk') return 'talk'
  if (st.game.startsWith('gta') && !GTA_VARIES.includes(st.game)) return 'full'
  const talk = GAME_TALK[st.game] ?? META[videoId]?.talk
  // Forza Horizon stations have DJs but no ads.
  return st.game.startsWith('fh') && talk === 'full' ? 'dj' : talk
}

export const gameLabel = (id) => GAMES.find((g) => g.id === id)?.name
export const STATIONS_PLAYABLE = STATIONS.map((st) => {
  // What the recording is known by: YouTube's id for the video, or the show's key at Mixcloud.
  const videoId = st.mixcloud || parseYouTubeId(st.youtube)
  const search = fold(`${st.name} ${st.dj} ${st.genre} ${gameLabel(st.game)}`)
  const tracks = META[videoId]?.tracks
  // Which lines are songs, as opposed to ads, DJ talk and news.
  const songs = tracks?.map(([, title]) => Boolean(parseSong(title, videoId)))
  return { ...st, videoId, talk: talkOf(st, videoId), tracks, songs, search }
}).filter((st) => st.videoId || st.link)
// Every song of every list, for the search: made the first time it is asked for.
let songs
const allSongs = () =>
  (songs ??= STATIONS_PLAYABLE.flatMap((station) =>
    (station.tracks ?? []).flatMap(([start, line]) => {
      const song = parseSong(line, station.videoId)
      return song ? [{ station, start, ...song, search: fold(`${song.artist} ${song.track}`) }] : []
    }),
  ))
// What a search finds: the stations and the songs that have all its words, in any order.
export function find(query) {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const has = (x) => words.every((w) => x.search.includes(w))
  return {
    stations: STATIONS_PLAYABLE.filter(has),
    // (One or two letters would bring half of them.)
    songs: words.join('').length > 2 ? allSongs().filter(has) : [],
  }
}
// The ones with a recording, as opposed to the real stations, which open elsewhere: what the
// shuffle, the eras and the counts are about.
export const RECORDINGS = STATIONS_PLAYABLE.filter((st) => st.videoId)
// Big Cuppa Radio was first a section of its own, with a station for each show: what a device
// remembers of those is the one station it is now.
export const renamed = (id) => (typeof id === 'string' && id.startsWith('bigcuppa-') ? 'shows-big-cuppa-radio' : id)
// Where a real station is on the air, as its play key says it.
export const outside = (st) => (st.plain ? 'dans un onglet' : st.on === 'TuneIn' ? 'sur TuneIn' : 'sur son site')
// Where that key leads: the station's own sound when it has some the app can't play (see `plain`
// in stations.js), or else the page it is on the air at.
export const elsewhere = (st) => st.plain || st.link
// What the app can play itself: a recording, or a real station's stream. The rest opens elsewhere.
export const playable = (st) => Boolean(st.videoId || st.stream)
// The games that have something to play, in the order of the home screen.
export const GAME_IDS = GAMES.map((g) => g.id).filter((id) => STATIONS_PLAYABLE.some((st) => st.game === id))
export const eraLabel = (id) => ERAS.find((e) => e.id === id)?.name
