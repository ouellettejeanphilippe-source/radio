import { useEffect, useRef } from 'react'
import { TALK_LABELS } from './catalog.js'
import { parseSong } from './scrobble.js'
import { fmt } from './util.js'

// What the recording holds besides music.
export const TalkBadge = ({ talk }) => talk && <span className={`badge badge--${talk}`}>{TALK_LABELS[talk]}</span>

// The recording's running order, with the part that is playing lit. A tap jumps there; in live
// mode the list only reads, since a broadcast can't be rewound.
export default function Tracklist({ station, index, onSeek }) {
  const now = useRef(null)
  const opened = useRef(true)
  useEffect(() => {
    now.current?.scrollIntoView({ block: opened.current ? 'center' : 'nearest' })
    opened.current = false
  }, [index])
  return (
    <ol className="tracks" aria-label="Liste des chansons">
      {station.tracks.map(([start, title], i) => (
        <li key={start}>
          <button
            ref={i === index ? now : null}
            className={`track ${i === index ? 'now' : ''} ${station.songs[i] ? '' : 'track--talk'}`}
            onClick={() => onSeek(start)}
            disabled={!onSeek}
            aria-current={i === index ? 'true' : undefined}
          >
            <span className="track-time">{fmt(start)}</span>
            <Line title={title} videoId={station.videoId} />
          </button>
        </li>
      ))}
    </ol>
  )
}

// A line of the list: a song as its title with who plays it underneath; anything else as it is.
function Line({ title, videoId }) {
  const song = parseSong(title, videoId)
  return (
    <span className="track-what">
      <span className="track-title">{song ? song.track : title}</span>
      {song && <span className="track-by">{song.artist}</span>}
    </span>
  )
}
