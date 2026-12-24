import { useEffect, useRef, useState } from 'react'
import { type Kind, type Student } from './garden.ts'
import { SPECIES } from './catalog.js'
import { stage } from './stage.js'

export function Avatar({
  kind,
  egg = false,
  dim = 52,
}: {
  kind: Kind | null
  egg?: boolean
  dim?: number
}) {
  const {
    colors: [c, d],
  } = SPECIES[kind || 'leaf']
  const fox = kind === 'flame',
    rabbit = kind === 'leaf',
    turtle = kind === 'aqua',
    dragon = kind === 'star',
    mouse = kind === 'volt'
  const ink = '#2c3746'
  if (!kind || egg)
    return (
      <svg width={dim} height={dim} viewBox="0 0 80 80" aria-hidden="true">
        <ellipse cx="40" cy="70" rx="25" ry="5" fill="#234849" opacity=".11" />
        <path d="M15 49C15 31 29 9 40 9S65 31 65 49Q64 70 40 70T15 49" fill={kind ? d : '#c9d2d5'} />
        <path d="M15 48C15 31 29 9 40 9S62 29 61 46Q60 65 39 65T15 48" fill={kind ? c : '#f0f2ed'} />
        <ellipse
          cx="32"
          cy="23"
          rx="4"
          ry="8"
          transform="rotate(35 32 23)"
          fill="white"
          opacity=".85"
        />
        <path
          fill={kind ? d : '#c9d2d5'}
          d="M44 24l3.3 7 7.5 1-5.5 5.4 1.3 7.5-6.6-3.5-6.8 3.5 1.3-7.5-5.4-5.4 7.5-1z"
        />
        <circle cx="26" cy="47" r="4.7" fill={kind ? d : '#c9d2d5'} />
        <circle cx="46" cy="56" r="4" fill={kind ? d : '#c9d2d5'} />
      </svg>
    )
  return (
    <svg width={dim} height={dim} viewBox="0 0 80 80" aria-hidden="true">
      <ellipse cx="40" cy="69" rx="29" ry="5" fill="#254845" opacity=".1" />
      {turtle && (
        <>
          <path d="M6 52Q4 15 40 15T74 52Z" fill={d} />
          <path d="M16 40Q20 19 40 19T64 40Z" fill="#69ced8" />
        </>
      )}
      {dragon && (
        <>
          <path d="M17 56Q3 49 4 32Q9 37 20 31ZM63 56Q77 49 76 32Q71 37 60 31Z" fill={d} />
          <path d="M20 29L16 8Q31 11 32 30M60 29L64 8Q49 11 48 30" fill="#ffbf56" />
        </>
      )}
      {[-1, 1].map((s) => (
        <g key={s} transform={'translate(40,0) scale(' + s + ',1)'}>
          {fox && (
            <>
              <path fill={d} d="M10 26Q16 12 30 9L28 42Z" />
              <path fill="#ffe7c1" d="M17 27L27 16 25 37Z" />
            </>
          )}
          {rabbit && (
            <>
              <ellipse cx="15" cy="20" rx="9" ry="18" fill={c} transform="rotate(15 15 20)" />
              <ellipse cx="15" cy="20" rx="4" ry="12" fill="#fff4db" transform="rotate(15 15 20)" />
            </>
          )}
          {mouse && (
            <>
              <circle cx="22" cy="23" r="13" fill={d} />
              <circle cx="22" cy="23" r="9" fill="#fff4b6" />
            </>
          )}
          <ellipse cx="14" cy="66" rx="9" ry="5" fill={d} />
        </g>
      ))}
      <path d="M10 47Q9 22 40 22T70 47Q70 69 40 69T10 47" fill={d} />
      <path d="M10 46Q9 22 40 22T70 46Q68 64 40 64T10 46" fill={c} />
      {fox && <path d="M10 44Q26 40 40 53Q54 40 70 44Q68 66 40 66T10 44" fill="#fff4df" />}
      {turtle && <path d="M21 55Q40 45 59 55Q54 67 40 67T21 55" fill="#e1fbff" />}
      {[-1, 1].map((s) => (
        <g key={s} transform={'translate(40,0) scale(' + s + ',1)'}>
          <ellipse cx="13" cy="44" rx="3.8" ry="5.5" fill={ink} />
          <circle cx="12.5" cy="42" r="1.6" fill="white" />
          <ellipse cx="20" cy="52" rx="4.6" ry="2.7" fill={mouse ? '#fb7559' : '#f5a49f'} />
        </g>
      ))}
      <path d="M35 52Q40 58 45 52" stroke={ink} fill="none" strokeWidth="2.5" strokeLinecap="round" />
      {rabbit && <path fill="#11905e" d="M40 30Q27 30 29 20Q39 20 40 27Q43 15 53 18Q53 29 40 30" />}
      {mouse && <path fill="white" d="M38 22L30 33H39L35 41 49 29H41L46 22Z" />}
      {dragon && (
        <path fill="#ffef9f" d="M40 16L43 24 52 25 45 30 47 38 40 33 33 38 35 30 28 25 37 24Z" />
      )}
      {fox && <path fill="#ffdf82" d="M31 28Q30 17 42 10L41 18 51 14 47 28Z" />}
    </svg>
  )
}

export function Scene({ who, effect }: { who: Student; effect: string }) {
  const mount = useRef<HTMLDivElement>(null)
  const viewer = useRef<ReturnType<typeof stage>>(null)
  const [flat, setFlat] = useState(false)
  const [blocks, toggle] = useState(false)
  const pet = who.pet
  useEffect(() => {
    if (!mount.current || flat) return
    try {
      viewer.current = stage(mount.current, () => setFlat(true))
      if (!viewer.current) setFlat(true)
    } catch {
      setFlat(true)
    }
    return () => {
      viewer.current?.destroy()
      viewer.current = null
    }
  }, [flat])
  useEffect(() => {
    if (!pet.speciesId) return
    try {
      viewer.current?.change(pet.speciesId, pet.stageIndex, pet.exp, effect.split(':')[0], blocks)
    } catch {
      setFlat(true)
    }
  }, [who.id, pet.speciesId, pet.stageIndex, pet.exp, effect, blocks])
  return (
    <div className="scene" aria-label="宠物互动区">
      <div className="clouds" />
      <div className="meadow" />
      {flat ? (
        <div className="fallback">
          <Avatar kind={pet.speciesId} egg={!pet.stageIndex} dim={226} />
        </div>
      ) : (
        <div
          className="canvas"
          ref={mount}
          tabIndex={0}
          role="img"
          aria-label="可拖动或按左右键旋转宠物"
          onKeyDown={(e) => {
            if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
              e.preventDefault()
              viewer.current?.turn(e.key === 'ArrowLeft' ? -0.24 : 0.24)
            }
          }}
        />
      )}
      {!flat && (
        <button className="changeLook" onClick={() => toggle(!blocks)}>
          {blocks ? '切换圆润造型' : '切换方块造型'}
        </button>
      )}
      <small>{flat ? '插画模式 · 当前设备未启用 3D' : '拖动旋转 · 点一点和它打招呼'}</small>
    </div>
  )
}
