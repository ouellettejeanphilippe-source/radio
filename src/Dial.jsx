import ConfirmButton from './Confirm.jsx'
import { heardRatio } from './heard.js'
import { Icon, REPLAY } from './icons.jsx'
import { fmt, HOP } from './util.js'

const PERCENT = new Intl.NumberFormat('fr-CA', { style: 'percent' })

// The dial: one band shows where you are (the needle, which you can drag) and which parts of the
// recording you've already heard (lit).
export default function Dial({ rec, time, enabled, live, playIcon, onSeek, onHop, onToggle, onReset }) {
  const ratio = heardRatio(rec)
  const current = enabled ? time.current : 0
  return (
    <div className="dial">
      <div className="dial-band">
        {rec?.d > 0 &&
          rec.iv.map(([a, b]) => <span key={a} style={{ left: `${(a / rec.d) * 100}%`, width: `${((b - a) / rec.d) * 100}%` }} />)}
        <input
          type="range"
          min="0"
          max={Math.max(1, Math.floor(time.duration))}
          value={Math.floor(current)}
          disabled={!enabled || live}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Position dans l'enregistrement"
          aria-valuetext={fmt(current)}
        />
      </div>
      <span className="dial-time">{fmt(current)}</span>
      {/* The play key, as on the home screen, between two keys that skip 30 seconds: past a
          glitch, or a song heard twice. */}
      <div className="dial-keys">
        <button className="ctrl hop" disabled={!enabled || live} onClick={() => onHop(-HOP)} title="Reculer de 30 secondes (Maj + ←)" aria-label="Reculer de 30 secondes">
          <Icon d={REPLAY} />
          <span>{HOP}</span>
        </button>
        <button className="ctrl ctrl--main dial-play" onClick={onToggle} title="Lecture / pause (espace)" aria-label="Lecture / pause">
          <Icon d={playIcon} />
        </button>
        <button className="ctrl hop hop--on" disabled={!enabled || live} onClick={() => onHop(HOP)} title="Avancer de 30 secondes (Maj + →)" aria-label="Avancer de 30 secondes">
          <Icon d={REPLAY} />
          <span>{HOP}</span>
        </button>
      </div>
      <span className="dial-time dial-time--end">{fmt(enabled ? time.duration : 0)}</span>
      {live ? (
        // A broadcast can't be rewound: the needle only shows where it is.
        <span className="dial-heard">
          <span className="lamp">En direct</span>
        </span>
      ) : (
        <span className="dial-heard">
          {PERCENT.format(ratio)} entendu
          {ratio > 0 && <ConfirmButton onConfirm={onReset}>Recommencer</ConfirmButton>}
        </span>
      )}
    </div>
  )
}
