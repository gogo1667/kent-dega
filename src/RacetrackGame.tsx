import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import './RacetrackGame.css'

const W = 400
const H = 560
const PLAYER_Y = H - 76
const PLAYER_R = 36
const HAZARD_R = 22
const SPAWN_MS = 950
const PUKE_MS = 2200
const PLAYER_PX_PER_MS = 0.42
const HAZARD_PX_PER_MS = 0.22

const kentFaceUrl = `${import.meta.env.BASE_URL}kent-face.png`

type HazardKind = 'fire' | 'bottle'

type Hazard = {
  id: number
  x: number
  y: number
  kind: HazardKind
}

type GameModel = {
  playerX: number
  hazards: Hazard[]
  nextId: number
  spawnAcc: number
  pukeUntil: number
}

const initialModel = (): GameModel => ({
  playerX: W / 2,
  hazards: [],
  nextId: 1,
  spawnAcc: 0,
  pukeUntil: 0,
})

function dist(ax: number, ay: number, bx: number, by: number) {
  const dx = ax - bx
  const dy = ay - by
  return Math.hypot(dx, dy)
}

export function RacetrackGame() {
  const model = useRef<GameModel>(initialModel())
  const keys = useRef<Set<string>>(new Set())
  const touchLeft = useRef(false)
  const touchRight = useRef(false)
  const outerRef = useRef<HTMLDivElement>(null)
  const [trackScale, setTrackScale] = useState(1)
  const [, tick] = useReducer((n: number) => n + 1, 0)
  const [imgOk, setImgOk] = useState(true)

  useLayoutEffect(() => {
    const el = outerRef.current
    if (!el) return
    const update = () => {
      const cw = el.clientWidth
      setTrackScale(cw > 0 ? Math.min(1, cw / W) : 1)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const setTouchSide = useCallback((side: 'left' | 'right', down: boolean) => {
    if (side === 'left') touchLeft.current = down
    else touchRight.current = down
  }, [])

  const onKey = useCallback((e: KeyboardEvent, down: boolean) => {
    const k = e.key.toLowerCase()
    if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) {
      e.preventDefault()
      if (down) keys.current.add(k)
      else keys.current.delete(k)
    }
  }, [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => onKey(e, true)
    const up = (e: KeyboardEvent) => onKey(e, false)
    const clearTouch = () => {
      touchLeft.current = false
      touchRight.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clearTouch)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clearTouch)
    }
  }, [onKey])

  useEffect(() => {
    model.current = initialModel()
    let last = performance.now()
    let frame = 0

    const loop = (now: number) => {
      const dt = Math.min(48, now - last)
      last = now
      const m = model.current
      const puking = now < m.pukeUntil

      if (!puking) {
        let dx = 0
        if (
          keys.current.has('arrowleft') ||
          keys.current.has('a') ||
          touchLeft.current
        ) {
          dx -= 1
        }
        if (
          keys.current.has('arrowright') ||
          keys.current.has('d') ||
          touchRight.current
        ) {
          dx += 1
        }
        m.playerX = Math.min(
          W - PLAYER_R,
          Math.max(PLAYER_R, m.playerX + dx * PLAYER_PX_PER_MS * dt),
        )
      }

      m.spawnAcc += dt
      while (m.spawnAcc >= SPAWN_MS) {
        m.spawnAcc -= SPAWN_MS
        const kind: HazardKind = Math.random() < 0.55 ? 'fire' : 'bottle'
        m.hazards.push({
          id: m.nextId++,
          x: HAZARD_R + Math.random() * (W - 2 * HAZARD_R),
          y: -HAZARD_R,
          kind,
        })
      }

      for (const h of m.hazards) {
        h.y += HAZARD_PX_PER_MS * dt
      }
      m.hazards = m.hazards.filter((h) => h.y < H + HAZARD_R)

      if (!puking) {
        for (let i = m.hazards.length - 1; i >= 0; i--) {
          const h = m.hazards[i]
          if (
            dist(h.x, h.y, m.playerX, PLAYER_Y) <
            PLAYER_R + HAZARD_R - 8
          ) {
            m.pukeUntil = now + PUKE_MS
            m.hazards.splice(i, 1)
            break
          }
        }
      }

      tick()
      frame = requestAnimationFrame(loop)
    }

    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [])

  const m = model.current
  const now = typeof performance !== 'undefined' ? performance.now() : 0
  const puking = now < m.pukeUntil
  const scaledH = H * trackScale

  const holdHandlers = (side: 'left' | 'right') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      setTouchSide(side, true)
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      setTouchSide(side, false)
      try {
        e.currentTarget.releasePointerCapture(e.pointerId)
      } catch {
        /* already released */
      }
    },
    onPointerCancel: () => setTouchSide(side, false),
    onLostPointerCapture: () => setTouchSide(side, false),
  })

  return (
    <div className="kd-wrap">
      <header className="kd-hud">
        <h1 className="kd-title">Kent-dega</h1>
      </header>

      <div
        ref={outerRef}
        className="kd-track-outer"
        style={{ height: scaledH }}
      >
        <div
          className="kd-track-scale"
          style={{
            width: W,
            height: H,
            transform: `translateX(-50%) scale(${trackScale})`,
          }}
        >
          <div
            className="kd-track"
            style={{ width: W, height: H }}
            role="application"
            aria-label="Dodge game on a racetrack"
          >
            <div className="kd-track-lines" aria-hidden />
            <div className="kd-grass kd-grass-left" aria-hidden />
            <div className="kd-grass kd-grass-right" aria-hidden />

            {m.hazards.map((h) => (
              <div
                key={h.id}
                className={
                  h.kind === 'fire'
                    ? 'kd-hazard kd-hazard-fire'
                    : 'kd-hazard kd-hazard-bottle'
                }
                style={{ left: h.x, top: h.y }}
              />
            ))}

            <div
              className={`kd-player ${puking ? 'kd-player-puke' : ''}`}
              style={{ left: m.playerX, top: PLAYER_Y }}
            >
              {imgOk ? (
                <img
                  className="kd-face"
                  src={kentFaceUrl}
                  alt="Kent"
                  draggable={false}
                  onError={() => setImgOk(false)}
                />
              ) : (
                <div className="kd-face-fallback" aria-hidden>
                  K
                </div>
              )}
              {puking ? (
                <span className="kd-puke-emoji" aria-hidden>
                  🤮
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="kd-touch">
        <button
          type="button"
          className="kd-touch-btn"
          aria-label="Steer left"
          {...holdHandlers('left')}
        >
          ◀
        </button>
        <button
          type="button"
          className="kd-touch-btn"
          aria-label="Steer right"
          {...holdHandlers('right')}
        >
          ▶
        </button>
      </div>
    </div>
  )
}
