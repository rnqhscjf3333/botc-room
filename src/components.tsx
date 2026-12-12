import { Fragment, useEffect, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from 'react'
import QRCode from 'qrcode'
import { phaseLabel } from './lib/events'
import { Icon, SvgGlyph, type IconName } from './icons'
import type { ChatMsg } from './lib/game'
import { SHORT } from './data/short'
import { ROLES, SCRIPTS, TEAM_LABEL, getScript, type Team } from './data/roles'

const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']

/** 커스텀 시계탑(botc.vnamu.com)에서 가져온 아이콘. 없으면 이니셜 원으로 대체. */
export function RoleIcon({ id, size = 48 }: { id: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  const role = ROLES[id]
  if (failed || !role) {
    return (
      <span className={`role-icon fallback ${role?.team ?? ''}`} style={{ width: size, height: size, fontSize: size * 0.4 }}>
        {role?.ko.slice(0, 1) ?? '?'}
      </span>
    )
  }
  return (
    <img
      className="role-icon"
      src={`${import.meta.env.BASE_URL}icons/${id}.webp`}
      alt={role.ko}
      width={size}
      height={size}
      draggable={false}
      onError={() => setFailed(true)}
    />
  )
}

export function Modal({ title, onClose, children, wide }: { title?: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])
  // 모달 안에서 누른 채 바깥에서 떼도 닫히지 않도록, 누르기 시작한 곳이 배경일 때만 닫는다.
  const pressedBackdrop = useRef(false)
  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) onClose()
        pressedBackdrop.current = false
      }}
    >
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn small" onClick={onClose} aria-label="닫기">
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

/** 시나리오 직업을 아이콘 칸으로 보여주고 하나를 고르는 그리드 (커스텀 시계탑 스타일) */
export function RoleGrid({
  scriptId,
  selected,
  onPick,
  disabledIds,
}: {
  scriptId: string
  selected?: string
  onPick: (id: string) => void
  disabledIds?: Set<string>
}) {
  const roles = getScript(scriptId).roles
  const [hover, setHover] = useState<string | null>(null)
  const shown = hover ?? selected
  const sr = shown ? ROLES[shown] : undefined
  return (
    <div className="role-grid-wrap">
      {/* 마우스를 올리거나(키보드 포커스) 선택한 직업의 설명을 고정 패널로 보여준다 */}
      <div className={`role-preview ${sr ? sr.team : ''}`} aria-live="polite">
        {sr ? (
          <>
            <RoleIcon id={sr.id} size={48} />
            <div>
              <b>{sr.ko}</b> <span className="muted small">{sr.en} · {TEAM_LABEL[sr.team]}</span>
              <p>{sr.ability}</p>
            </div>
          </>
        ) : (
          <span className="muted small">직업 위에 마우스를 올리면 설명이 여기에 나와요.</span>
        )}
      </div>
      {TEAMS.map((t) => {
        const list = roles.filter((r) => ROLES[r].team === t)
        if (!list.length) return null
        return (
          <section key={t}>
            <h3 className={`grid-title ${t}`}>{TEAM_LABEL[t]}</h3>
            <div className="role-grid">
              {list.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`role-cell ${t} ${selected === r ? 'sel' : ''}`}
                  disabled={disabledIds?.has(r)}
                  onClick={() => onPick(r)}
                  onMouseEnter={() => setHover(r)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(r)}
                  onBlur={() => setHover(null)}
                >
                  <RoleIcon id={r} size={52} />
                  <span>{ROLES[r].ko}</span>
                </button>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export function RoleDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const r = ROLES[id]
  return (
    <Modal onClose={onClose} title={r.ko}>
      <div className="detail">
        <RoleIcon id={id} size={96} />
        <span className={`badge ${r.team}`}>{TEAM_LABEL[r.team]}</span>
        <div className="muted small">{r.en}</div>
        <p className="ability">{r.ability}</p>
        {/(중독|취)/.test(r.ability) && <p className="muted small">※ 중독·취함 = 능력이 제대로 작동하지 않는 상태예요. 정보 직업은 틀린 정보를 받을 수 있어요.</p>}
        <details className="official">
          <summary>공식 번역 원문 보기</summary>
          <p className="muted small">{r.official}</p>
        </details>
      </div>
    </Modal>
  )
}

export function ScriptPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {SCRIPTS.map((sc) => (
        <option key={sc.id} value={sc.id}>
          {sc.name}
        </option>
      ))}
    </select>
  )
}

export interface TableSeat {
  key: string
  name: string
  dead: boolean
  roleId?: string
  badge?: ReactNode // 토큰 모서리에 붙는 작은 표시
  afflict?: 'poisoned' | 'drunk' // 중독/취함 표시
  appear?: 'good' | 'evil' // 선/악으로 보임 표시
  herring?: boolean // 점쟁이에게 악마로 보임 표시
  real?: string // 가짜 직업으로 보일 때, 진짜 직업(모서리에 작게)
  highlight?: boolean
  cls?: string // 추가 클래스 (actor, picked, targetable 등)
}

export interface TableArrow {
  id: string
  from?: string // 좌석 key. 없으면 대상에 표식만 그린다(사망 등)
  to: string
  kind: 'nominate' | 'death' | 'revive' | 'kill' | 'protect' | 'poison' | 'info' | 'other'
  roleId?: string
  hot?: boolean // 가장 최근 이벤트 강조
  ghost?: number // 미리보기 화살표(투명도)
}

const ARROW_COLOR: Record<TableArrow['kind'], string> = {
  nominate: '#ff9f43',
  kill: '#ff4d4d',
  protect: '#3fd18a',
  poison: '#d65cf0',
  info: '#5cb8ff',
  other: '#9b95fa',
  death: '#ff5c5c',
  revive: '#4cd68a',
}
// 선 모양으로도 구분: 지목=긴 점선, 방어=점선, 독=파선, 살해/정보/기타=실선(살해는 더 굵게)
const ARROW_DASH: Partial<Record<TableArrow['kind'], string>> = { nominate: '2 1.4', protect: '0.6 1.1', poison: '2.4 0.8 0.5 0.8' }
const ARROW_GLYPH: Partial<Record<TableArrow['kind'], IconName>> = { nominate: 'target', kill: 'sword', protect: 'shield', poison: 'skull', info: 'eye', other: 'star' }

/**
 * 원형 좌석 배치. 0번 좌석이 12시 방향이고 시계 방향으로 진행.
 * onSwap 이 있으면 토큰을 드래그해서 다른 자리와 위치를 맞바꿀 수 있고,
 * 드래그하지 않고 눌렀을 때는 onSelect 가 호출된다.
 */
export function CircleTable({
  seats,
  center,
  showRole,
  arrows,
  onSelect,
  onSwap,
  onHover,
}: {
  seats: TableSeat[]
  arrows?: TableArrow[]
  center?: ReactNode
  showRole?: boolean
  onSelect?: (i: number) => void
  onSwap?: (a: number, b: number) => void
  onHover?: (i: number | null) => void // 마우스가 올라간 좌석 (마우스일 때만)
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ i: number; x: number; y: number } | null>(null)
  const start = useRef<{ i: number; x: number; y: number; moved: boolean } | null>(null)
  const n = seats.length
  const R = 38 // 중심에서 토큰 중심까지 거리(%)
  const size = n <= 8 ? 17 : n <= 11 ? 14.5 : 12.5 // 토큰 지름(%)

  const slot = (i: number) => {
    const a = (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2
    return { x: 50 + R * Math.cos(a), y: 50 + R * Math.sin(a) }
  }
  const toPct = (e: { clientX: number; clientY: number }) => {
    const r = boxRef.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }
  }

  const down = (e: RPointerEvent, i: number) => {
    start.current = { i, x: e.clientX, y: e.clientY, moved: false }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const move = (e: RPointerEvent) => {
    const s = start.current
    if (!s || !onSwap) return
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) return
    s.moved = true
    setDrag({ i: s.i, ...toPct(e) })
  }
  const up = (e: RPointerEvent) => {
    const s = start.current
    start.current = null
    setDrag(null)
    if (!s) return
    if (!s.moved) {
      onSelect?.(s.i)
      return
    }
    const p = toPct(e)
    let best = s.i
    let bestD = Infinity
    for (let j = 0; j < n; j++) {
      const q = slot(j)
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      if (d < bestD) {
        bestD = d
        best = j
      }
    }
    if (best !== s.i) onSwap?.(s.i, best)
  }

  const idx = (key?: string) => seats.findIndex((x) => x.key === key)
  const r = size / 2

  return (
    <div className="table-box" ref={boxRef}>
      <div className="table-ring" />
      {arrows && arrows.length > 0 && (
        <svg className="table-arrows" viewBox="0 0 100 100" aria-hidden>
          <defs>
            {(Object.keys(ARROW_COLOR) as TableArrow['kind'][]).map((k) => (
              <marker key={k} id={`ah-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill={ARROW_COLOR[k]} />
              </marker>
            ))}
          </defs>
          {arrows.map((a) => {
            const ti = idx(a.to)
            if (ti < 0) return null
            const T = slot(ti)
            const color = ARROW_COLOR[a.kind]
            const fi = idx(a.from)
            if (fi < 0) {
              // 출발점이 없는 표식(사망/부활)
              return (
                <g key={a.id} opacity={a.hot ? 1 : 0.9}>
                  <circle cx={T.x} cy={T.y} r={r * 0.62} fill="rgba(14,14,20,.78)" />
                  <SvgGlyph name={a.kind === 'death' ? 'skull' : 'revive'} x={T.x} y={T.y} size={r * 0.95} color={a.kind === 'death' ? '#ff6b6b' : '#7be08a'} />
                </g>
              )
            }
            const F = slot(fi)
            const dx = T.x - F.x
            const dy = T.y - F.y
            const len = Math.hypot(dx, dy) || 1
            const ux = dx / len
            const uy = dy / len
            // 서로 마주 보는 화살표가 겹치지 않도록 진행 방향의 왼쪽으로 살짝 휘게 한다
            const bend = Math.min(7, len * 0.12)
            const cx = (F.x + T.x) / 2 + uy * bend
            const cy = (F.y + T.y) / 2 - ux * bend
            const sx = F.x + ux * (r + 0.8)
            const sy = F.y + uy * (r + 0.8)
            const ex = T.x - ux * (r + 2.2)
            const ey = T.y - uy * (r + 2.2)
            const mx = 0.25 * sx + 0.5 * cx + 0.25 * ex
            const my = 0.25 * sy + 0.5 * cy + 0.25 * ey
            return (
              <g key={a.id} opacity={a.ghost ?? (a.hot ? 1 : 0.75)} style={a.ghost ? { pointerEvents: 'none' } : undefined}>
                <path d={`M${sx} ${sy} Q${cx} ${cy} ${ex} ${ey}`} fill="none" stroke={color} strokeWidth={(a.kind === 'kill' ? 1.4 : 0.8) + (a.hot ? 0.3 : 0)} strokeLinecap="round" markerEnd={`url(#ah-${a.kind})`} strokeDasharray={ARROW_DASH[a.kind]} />
                {a.roleId && a.kind !== 'nominate' ? (
                  <>
                    <circle cx={mx} cy={my} r={3.2} fill="#161621" stroke={color} strokeWidth={0.5} />
                    <image href={`${import.meta.env.BASE_URL}icons/${a.roleId}.webp`} x={mx - 2.8} y={my - 2.8} width={5.6} height={5.6} />
                    {ARROW_GLYPH[a.kind] && <SvgGlyph name={ARROW_GLYPH[a.kind]!} x={mx + 3.8} y={my - 2.6} size={3.6} color={color} />}
                  </>
                ) : (
                  ARROW_GLYPH[a.kind] && (
                    <>
                      <circle cx={mx} cy={my} r={3} fill="#161621" stroke={color} strokeWidth={0.5} />
                      <SvgGlyph name={ARROW_GLYPH[a.kind]!} x={mx} y={my} size={3.8} color={color} />
                    </>
                  )
                )}
              </g>
            )
          })}
        </svg>
      )}
      {center && <div className="table-center">{center}</div>}
      {seats.map((seat, i) => {
        const dragging = drag?.i === i
        const pos = dragging ? { x: drag.x, y: drag.y } : slot(i)
        const role = showRole && seat.roleId ? ROLES[seat.roleId] : undefined
        return (
          <div
            key={seat.key}
            className={`token ${seat.afflict ? 'afflict-' + seat.afflict : ''} ${seat.appear ? 'appear-' + seat.appear : ''} ${seat.herring ? 'herring' : ''} ${seat.dead ? 'dead' : ''} ${dragging ? 'dragging' : ''} ${seat.highlight ? 'hl' : ''} ${onSwap || onSelect ? 'interactive' : ''} ${seat.cls ?? ''}`}
            style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${size}%` }}
            onPointerDown={onSelect || onSwap ? (e) => down(e, i) : undefined}
            onPointerMove={move}
            onPointerEnter={onHover ? (e) => e.pointerType === 'mouse' && onHover(i) : undefined}
            onPointerLeave={onHover ? (e) => e.pointerType === 'mouse' && onHover(null) : undefined}
            onPointerUp={up}
            onPointerCancel={() => {
              start.current = null
              setDrag(null)
            }}
          >
            <div className={`token-face ${role ? role.team : 'plain'}`}>
              {role ? <RoleIcon id={role.id} size={200} /> : <span className="token-initial">{seat.name.slice(0, 1)}</span>}
              {showRole && seat.real && (
                <span className="token-real" title="진짜 직업">
                  <RoleIcon id={seat.real} size={64} />
                </span>
              )}
              {seat.herring && (
                <span className="token-herring" title="점쟁이에게 악마로 보임">
                  <Icon name="eye" size={14} />
                </span>
              )}
              {seat.appear && (
                <span className="token-appear" title={seat.appear === 'good' ? '선으로 보임' : '악으로 보임'}>
                  <Icon name={seat.appear === 'good' ? 'good' : 'evil'} size={15} />
                </span>
              )}
              {seat.afflict && <span className="token-status"><Icon name={seat.afflict === 'drunk' ? 'beer' : 'skull'} size={20} /></span>}
            </div>
            {seat.badge && <span className="token-badge">{seat.badge}</span>}
            <div className="token-name">{seat.name}</div>
          </div>
        )
      })}
    </div>
  )
}

const hhmm = (ts: number) => new Date(ts).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })

/** 호스트↔플레이어 1:1 대화창. side 는 지금 보는 쪽. */
export function ChatModal({
  title,
  side,
  messages,
  onSend,
  onClose,
}: {
  title: ReactNode
  side: 'host' | 'player'
  messages: ChatMsg[]
  onSend: (text: string) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const logRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length])
  const submit = () => {
    const t = text.trim()
    if (!t) return
    onSend(t)
    setText('')
  }
  return (
    <Modal title={title} onClose={onClose}>
      <div className="chat-log" ref={logRef}>
        {messages.length === 0 && <p className="muted small center">아직 대화가 없어요.</p>}
        {messages.map((m, i) => {
          const prev = messages[i - 1]
          const newPhase = m.day > 0 && (!prev || prev.day !== m.day || prev.time !== m.time)
          return (
            <Fragment key={m.id}>
              {newPhase && (
                <div className="chat-phase">
                  <Icon name={m.time === 'night' ? 'moon' : 'sun'} size={12} /> {phaseLabel(m.day, m.time)}
                </div>
              )}
              <div className={`bubble ${m.from === side ? 'me' : 'other'}`}>
                {m.text}
                <small>{hhmm(m.ts)}</small>
              </div>
            </Fragment>
          )
        })}
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input value={text} maxLength={300} placeholder="메시지 입력" onChange={(e) => setText(e.target.value)} autoFocus />
        <button className="btn primary" type="submit" disabled={!text.trim()}>
          보내기
        </button>
      </form>
    </Modal>
  )
}

/** 입장 링크 QR 코드 (흰 배경 + 여백으로 폰 카메라가 잘 읽도록) */
export function QrCode({ url, size = 220 }: { url: string; size?: number }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, { margin: 2, width: size * 2, errorCorrectionLevel: 'M' })
      .then((d) => alive && setSrc(d))
      .catch(() => alive && setSrc(''))
    return () => {
      alive = false
    }
  }, [url, size])
  return src ? <img className="qr" src={src} width={size} height={size} alt="방 입장 QR 코드" /> : <div className="qr" style={{ width: size, height: size }} />
}

export function LogPanel({ lines, open }: { lines: string[]; open?: boolean }) {
  return (
    <details className="card logpanel" open={open}>
      <summary><Icon name="wrench" /> 연결 로그 ({lines.length})</summary>
      <pre>{lines.length ? lines.join('\n') : '아직 로그가 없어요.'}</pre>
    </details>
  )
}

/** 시계탑 로고 (피 아이콘 대체) */
export function ClockLogo({ size = 64 }: { size?: number }) {
  return (
    <svg className="clock-logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M22 60V26l10-14 10 14v34z" fill="#1e1e2e" stroke="#9b95fa" strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 4v8" stroke="#9b95fa" strokeWidth="2" strokeLinecap="round" />
      <circle cx="32" cy="34" r="9" fill="#0e0e14" stroke="#e2c675" strokeWidth="2" />
      <path d="M32 28v6l4 3" fill="none" stroke="#e2c675" strokeWidth="2" strokeLinecap="round" />
      <rect x="28" y="48" width="8" height="12" rx="4" fill="#0e0e14" stroke="#9b95fa" strokeWidth="1.5" />
      <path d="M6 60h52" stroke="#9b95fa" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

/** 직업 카드: 아이콘 + 이름 + 짧은 능력(2줄). 누르면 상세 */
export function RoleCard({ id, onClick }: { id: string; onClick: () => void }) {
  const r = ROLES[id]
  return (
    <button className={`role-card-mini ${r.team}`} onClick={onClick}>
      <RoleIcon id={id} size={56} />
      <b className="rc-name">{r.ko}</b>
      <span className="rc-ab">{SHORT[id] ?? r.ability}</span>
    </button>
  )
}

/** 화살표 범례 (색 + 모양) */
export function ArrowLegend() {
  const items: { k: TableArrow['kind']; icon: IconName; label: string }[] = [
    { k: 'nominate', icon: 'target', label: '지목' },
    { k: 'kill', icon: 'sword', label: '살해' },
    { k: 'protect', icon: 'shield', label: '방어' },
    { k: 'poison', icon: 'skull', label: '중독·저주' },
    { k: 'info', icon: 'eye', label: '정보' },
    { k: 'other', icon: 'star', label: '기타' },
  ]
  return (
    <div className="legend">
      {items.map(({ k, icon, label }) => (
        <span key={k}>
          <i style={{ borderColor: ARROW_COLOR[k], borderTopStyle: ARROW_DASH[k] ? 'dashed' : 'solid', borderTopWidth: k === 'kill' ? 4 : 3 }} />
          <Icon name={icon} size={13} /> {label}
        </span>
      ))}
      <span>
        <Icon name="skull" size={13} /> 사망 · <Icon name="revive" size={13} /> 부활
      </span>
    </div>
  )
}

/** 다시 연결(새로고침) 아이콘 */
export function RefreshIcon({ size = 16 }: { size?: number }) {
  return <Icon name="refresh" size={size} className="icon-refresh" />
}
