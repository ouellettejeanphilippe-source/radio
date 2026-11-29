import { useState } from 'react'
import { BACKDROPS } from './stations.js'
import { thumbs } from './catalog.js'
import { initials, sign, useFaces } from './sign.js'

// A station's picture: its logo; failing that, the recording's own picture where it has one
// (`art`, see stations.js); failing that, its name, written out as a sign (see sign.js), or its
// initials where the picture is small. `big` is for where it is shown large.
// `near`: in the row of stations, whether this is the one in the middle. A show's picture is
// heavy at full size, and only that one is seen large.
export function Cover({ station, big, near = true, className = '' }) {
  const picture = big && near ? station.picture : station.thumb
  const sources = [station.logo, station.logoAlt, picture, ...(station.art ? thumbs(station, big) : [])].filter(Boolean)
  const [index, setIndex] = useState(0)
  // Tiny in-game textures (GTA 2's logos are 64 px wide) are shown as the pixel art they are.
  const [tiny, setTiny] = useState(false)
  useFaces()
  const src = sources[index]
  const isLogo = src && (src === station.logo || src === station.logoAlt)
  if (src) {
    return (
      <div
        className={`cover ${isLogo ? 'cover--logo' : 'cover--thumb'} ${src === picture ? 'cover--square' : ''} ${isLogo && tiny ? 'cover--pixel' : ''} ${isLogo && station.paper ? 'cover--paper' : ''} ${className}`}
        style={{ '--c': station.color }}
      >
        {/* Fandom's image host refuses requests that carry a foreign Referer. */}
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            const width = e.target.naturalWidth
            // A picture YouTube doesn't have comes back as a grey placeholder, 120 px wide.
            if (!isLogo && width <= 120) setIndex(index + 1)
            // (A vector file states a size too, often a small one: it isn't pixel art.)
            else setTiny(width > 0 && width < 140 && !/\.svg/i.test(src))
          }}
          onError={() => setIndex(index + 1)}
        />
      </div>
    )
  }
  const { lines, size } = sign(station.name)
  return (
    <div className={`cover cover--gen ${className}`} style={{ '--c': station.color, '--fit': (size * 100).toFixed(1) }}>
      <span className="gen-name">{lines.join('\n')}</span>
      <span className="gen-initials">{initials(station.name)}</span>
    </div>
  )
}

// The picture behind the home screen: the game's city, or the real one. It comes in once it has
// loaded, over the plain night, which is also what stays when there is none or it can't be had.
// `game`: the game, or the one station that has a picture of its own.
export function Backdrop({ game }) {
  const picture = BACKDROPS[game]
  const [shown, setShown] = useState(null)
  if (!picture) return null
  return (
    <div key={game} className={`backdrop ${shown === game ? 'is-in' : ''}`}>
      <img
        src={picture.src}
        style={{ objectPosition: picture.at }}
        alt=""
        decoding="async"
        draggable={false}
        referrerPolicy="no-referrer"
        onLoad={() => setShown(game)}
      />
    </div>
  )
}
