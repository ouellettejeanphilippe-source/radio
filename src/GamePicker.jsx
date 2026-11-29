import { useState } from 'react'
import { GAMES, SERIES } from './stations.js'
import { eraLabel, gameLabel } from './catalog.js'
import { CLOSE, GAMEPAD, HEART, Icon } from './icons.jsx'

// Choosing a game, and the favourites: a sheet that comes up from the bottom on a phone, a panel
// in the middle of the screen on a computer.
export default function GamePicker({ stations, currentId, favStations, recentStations, onGame, onStation, onClose }) {
  const [tab, setTab] = useState('games')
  const current = stations.find((st) => st.id === currentId)
  // Consecutive games of one series share a heading; the ones without a series follow each other.
  const groups = []
  for (const g of GAMES) {
    const count = stations.filter((st) => st.game === g.id).length
    if (!count) continue
    const last = groups[groups.length - 1]
    if (last && last.series === g.series) last.games.push({ ...g, count })
    else groups.push({ series: g.series, games: [{ ...g, count }] })
  }
  const row = (st) => (
    <button key={st.id} className={`track ${st.id === currentId ? 'now' : ''}`} onClick={() => onStation(st)} aria-current={st.id === currentId ? 'true' : undefined}>
      <span className="track-title">{st.name}</span>
      <span className="directory-sub">{gameLabel(st.game)}</span>
    </button>
  )
  return (
    <div className="picker-backdrop" onClick={onClose}>
      <div className="picker" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Choisir un jeu">
        <div className="picker-head">
          <div className="modes picker-tabs" role="group" aria-label="Quoi choisir">
            <button className="mode-key" aria-pressed={tab === 'games'} onClick={() => setTab('games')}>
              <Icon d={GAMEPAD} size={18} />
              Jeux
            </button>
            <button className="mode-key" aria-pressed={tab === 'favs'} onClick={() => setTab('favs')}>
              <Icon d={HEART} size={16} />
              Favoris
            </button>
          </div>
          <button className="ctrl" onClick={onClose} aria-label="Fermer">
            <Icon d={CLOSE} size={26} />
          </button>
        </div>
        <div className="picker-body">
          {tab === 'games' &&
            groups.map((group) => (
              <section key={group.games[0].id}>
                {group.series && <h2 className="legend">{SERIES[group.series]}</h2>}
                <div className="picker-grid">
                  {group.games.map((g) => (
                    <button key={g.id} className="game-key" onClick={() => onGame(g.id)} aria-current={current?.game === g.id ? 'true' : undefined}>
                      <b>{g.name}</b>
                      <small>
                        {g.count} poste{g.count > 1 ? 's' : ''} · {g.series === 'real' ? 'FM et AM' : (g.where ?? eraLabel(g.era))}
                      </small>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          {tab === 'favs' && (
            <>
              {favStations.length ? (
                <section>
                  <h2 className="legend">Favoris</h2>
                  {favStations.map(row)}
                </section>
              ) : (
                <p className="tracks-none">Pas encore de favoris. Le cœur à côté du nom d'un poste l'ajoute ici.</p>
              )}
              {recentStations.length > 0 && (
                <section>
                  <h2 className="legend">Récemment écoutés</h2>
                  {recentStations.map(row)}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
