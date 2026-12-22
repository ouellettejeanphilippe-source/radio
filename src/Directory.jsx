import { useMemo, useState } from 'react'
import { GAMES } from './stations.js'
import { find, gameLabel } from './catalog.js'
import { CLOSE, HEART, Icon, SEARCH } from './icons.jsx'

// Every station, as a plain list by game: where to look one up by name, DJ, genre or game.
// It is the search too: typing narrows the list, and brings the songs that match, which play from
// their start (live, a song only brings its station: `onPick` sees to that).
const MOST = 60

export default function Directory({ currentId, favs, onPick, onClose }) {
  const [query, setQuery] = useState('')
  const { stations: shown, songs } = useMemo(() => find(query), [query])
  return (
    <div className="directory" role="dialog" aria-modal="true" aria-label="Tous les postes">
      <div className="directory-inner">
        <div className="search-bar">
          <label className="search-field">
            <Icon d={SEARCH} />
            <input
              className="search"
              type="search"
              name="q"
              aria-label="Rechercher un poste, un DJ, un genre, un jeu ou une chanson"
              placeholder="Poste, jeu, genre, chanson…"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              // Opened by a tap on the search key: typing can start at once.
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              // The app's own Escape leaves text fields alone; this one closes the list.
              onKeyDown={(e) => e.key === 'Escape' && onClose()}
            />
          </label>
          <button className="ctrl" onClick={onClose} aria-label="Fermer">
            <Icon d={CLOSE} size={26} />
          </button>
        </div>
        <div className="directory-list">
          {GAMES.map((g) => {
            const list = shown.filter((st) => st.game === g.id)
            if (!list.length) return null
            return (
              <section key={g.id}>
                <h2 className="legend">{g.name}</h2>
                {list.map((st) => (
                  <button key={st.id} className={`track ${st.id === currentId ? 'now' : ''}`} onClick={() => onPick(st)} aria-current={st.id === currentId ? 'true' : undefined}>
                    <span className="track-title">{st.name}</span>
                    <span className="directory-sub">
                      {favs.includes(st.id) && <Icon d={HEART} size={12} />}
                      {st.dj || st.genre}
                    </span>
                  </button>
                ))}
              </section>
            )
          })}
          {songs.length > 0 && (
            <section>
              <h2 className="legend">Chansons</h2>
              {songs.slice(0, MOST).map(({ station, start, track, artist }) => (
                <button key={`${station.id} ${start}`} className="track track--song" onClick={() => onPick(station, start)}>
                  <span className="track-what">
                    <span className="track-title">{track}</span>
                    <span className="track-by">{artist}</span>
                  </span>
                  <span className="track-where">
                    <span>{station.name}</span>
                    <span>{gameLabel(station.game)}</span>
                  </span>
                </button>
              ))}
              {songs.length > MOST && <p className="tracks-none">Et {songs.length - MOST} autres : précise ta recherche.</p>}
            </section>
          )}
          {!shown.length && !songs.length && <p className="tracks-none">Aucun poste ni chanson trouvé.</p>}
        </div>
      </div>
    </div>
  )
}
