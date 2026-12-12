import { useRef, useState } from 'react'
import { ROLES, getScript, TEAM_LABEL, type Team } from '../data/roles'
import { ChatModal, CircleTable, LogPanel, RoleDetail, RoleIcon, RefreshIcon } from '../components'
import { Icon } from '../icons'
import { useClient } from '../lib/net'
import { useWakeLock } from '../lib/useWakeLock'
import RoleCardPanel from './RoleCardPanel'

const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']
const TABS = ['내 직업', '좌석', '직업 목록']

export default function PlayerScreen({ code, name, onExit }: { code: string; name: string; onExit: () => void }) {
  const { view, status, error, sendChat, logs, reconnect } = useClient(code, name)
  const [shown, setShown] = useState(false)
  const [page, setPage] = useState(0)
  const [detail, setDetail] = useState<string | null>(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [seen, setSeen] = useState(0) // 마지막으로 확인한 호스트 메시지 수
  const scroller = useRef<HTMLDivElement>(null)
  const [deathFx, setDeathFx] = useState(0) // 내가 죽는 순간 효과를 한 번 재생
  const [wasAlive, setWasAlive] = useState<boolean | null>(null)
  useWakeLock()

  // 새 게임이 시작되거나(대기실 → 진행) 로비로 돌아가거나 내 직업이 바뀌면 토큰을 다시 가린다
  const gameKey = view ? `${view.phase === 'playing' ? 'p' : view.phase === 'lobby' ? 'l' : 'e'}:${view.me.roleId ?? ''}` : ''
  const [prevKey, setPrevKey] = useState(gameKey)
  if (gameKey !== prevKey) {
    setPrevKey(gameKey)
    const was = prevKey.split(':')
    const now = gameKey.split(':')
    // 진행 중 → 종료(결과 공개)는 그대로 두고, 그 외 변화는 가린 상태로 초기화
    if (!(was[0] === 'p' && now[0] === 'e' && was[1] === now[1])) {
      setShown(false)
    }
  }

  // 렌더 중 상태 비교: 살아있다가 죽은 순간에만 효과 재생
  if (view) {
    if (wasAlive !== view.me.alive) {
      setWasAlive(view.me.alive)
      if (wasAlive === true && !view.me.alive) setDeathFx((n) => n + 1)
    }
  }
  const playing = !!view && view.phase !== 'lobby'
  const ended = view?.phase === 'ended'
  const hostCount = view ? view.chat.filter((m) => m.from === 'host').length : 0
  const unread = chatOpen ? 0 : Math.max(0, hostCount - seen)
  const pages = playing ? 3 : 1

  const goto = (i: number) => {
    const el = scroller.current
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
  }
  const onScroll = () => {
    const el = scroller.current
    if (el) setPage(Math.round(el.scrollLeft / el.clientWidth))
  }
  // 화면 어디서 시작하든(버튼 누르기가 아니라 좌우로 밀기) 넘어가도록 보강한다.
  // 브라우저가 기본 스크롤로 처리하지 못한 가로 스와이프만 직접 페이지를 넘긴다.
  const swipe = useRef<{ x: number; y: number; left: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    swipe.current = { x: t.clientX, y: t.clientY, left: scroller.current?.scrollLeft ?? 0 }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = swipe.current
    swipe.current = null
    const el = scroller.current
    if (!s || !el) return
    const t = e.changedTouches[0]
    const dx = t.clientX - s.x
    const dy = t.clientY - s.y
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.3) return
    // 기본 스크롤/스냅이 멈출 때까지 기다린 뒤, 원래 페이지로 되돌아왔다면 스와이프 방향으로 직접 넘긴다
    const startPage = Math.round(s.left / el.clientWidth)
    let last = el.scrollLeft
    let still = 0
    const settle = window.setInterval(() => {
      const now = el.scrollLeft
      still = Math.abs(now - last) < 1 ? still + 1 : 0
      last = now
      if (still < 2) return
      window.clearInterval(settle)
      const cur = Math.round(now / el.clientWidth)
      if (cur !== startPage) return // 기본 동작으로 이미 넘어감
      const next = Math.min(pages - 1, Math.max(0, startPage + (dx < 0 ? 1 : -1)))
      if (next !== cur) goto(next)
    }, 60)
    window.setTimeout(() => window.clearInterval(settle), 1500)
  }

  const header = (
    <header className="player-head">
      <div>
        <b>{name}</b> <span className="muted">· 방 {code}</span>
      </div>
      <span className="head-right">
        <span className={`pill ${status}`}>
          {status === 'online' ? '연결됨' : status === 'connecting' ? '연결 중…' : '문제 발생'}
        </span>
        {status !== 'online' && (
          <button className="btn small" onClick={reconnect}>
            <RefreshIcon /> 다시 연결
          </button>
        )}
      </span>
    </header>
  )

  if (!view) {
    return (
      <main className="page narrow">
        {header}
        {error && <p className="notice error">{error}</p>}
        <section className="card center">
          <p className="muted">{status === 'online' ? '불러오는 중…' : '호스트에 연결하는 중…'}</p>
          {status !== 'online' && (
            <button className="btn primary" onClick={reconnect}>
              <RefreshIcon /> 다시 연결
            </button>
          )}
          <button className="btn" onClick={onExit}>
            나가기
          </button>
        </section>
        <LogPanel lines={logs} open />
      </main>
    )
  }

  const timeLabel = ended ? (
    <>
      <Icon name="flag" /> 게임 종료
    </>
  ) : playing ? (
    <>
      <Icon name={view.time === 'night' ? 'moon' : 'sun'} /> {view.day}일차 {view.time === 'night' ? '밤' : '낮'}
    </>
  ) : (
    <>
      <Icon name="hourglass" /> 게임 시작 대기 중
    </>
  )
  const script = getScript(view.scriptId)

  const seatsView = (
    <>
      <CircleTable
        showRole={ended}
        seats={view.seats.map((s) => ({ key: s.sid, name: s.name, dead: !s.alive, highlight: s.isMe, roleId: s.roleId }))}
        center={<span className="table-center-text">{timeLabel}</span>}
      />
      <p className="muted small center">{ended ? '게임이 끝나 모두의 직업이 공개됐어요 · ' : ''}회색 = 사망 · 보라색 테두리 = 나</p>
    </>
  )

  return (
    <main className="player-app">
      <div className="pa-top">
        {header}
        {error && <p className="notice error">{error}</p>}
        {playing && (
          <nav className="tabs" aria-label="화면 이동">
            {TABS.map((t, i) => (
              <button key={t} className={`tab ${page === i ? 'on' : ''}`} onClick={() => goto(i)}>
                {t}
              </button>
            ))}
          </nav>
        )}
      </div>

      <div className="pager" ref={scroller} onScroll={onScroll} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} style={{ ['--pages' as string]: pages }}>
        {playing ? (
          <>
            <section className="pane">
              <div className="time-badge" data-time={ended ? 'lobby' : view.time}>
                {timeLabel}
              </div>
              {ended && view.winner && (
                <div className={`winner ${view.winner}`}>{view.winner === 'good' ? (
              <>
                <Icon name="good" /> 선한 팀 승리
              </>
            ) : (
              <>
                <Icon name="evil" /> 악한 팀 승리
              </>
            )}</div>
              )}
              <RoleCardPanel view={view} shown={shown} onToggle={() => setShown((x) => !x)} />
            </section>

            <section className="pane">
              <h3 className="pane-title">좌석 ({view.seats.length}명)</h3>
              {seatsView}
            </section>

            <section className="pane">
              <h3 className="pane-title">{script.name}</h3>
              <p className="muted small">직업을 누르면 설명을 볼 수 있어요.</p>
              {TEAMS.map((t) => {
                const list = script.roles.filter((r) => ROLES[r].team === t)
                return (
                  <div key={t}>
                    <h3 className={`grid-title ${t}`}>{TEAM_LABEL[t]}</h3>
                    <div className="role-grid">
                      {list.map((r) => (
                        <button key={r} className={`role-cell ${t}`} onClick={() => setDetail(r)}>
                          <RoleIcon id={r} size={52} />
                          <span>{ROLES[r].ko}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </section>
          </>
        ) : (
          <section className="pane">
            <div className="time-badge" data-time="lobby">
              {timeLabel}
            </div>
            <h3 className="pane-title">현재 참가자 ({view.seats.length}명)</h3>
            {seatsView}
          </section>
        )}
      </div>

      {playing && (
        <div className="dots" aria-hidden>
          {TABS.map((_, i) => (
            <span key={i} className={page === i ? 'on' : ''} />
          ))}
        </div>
      )}

      <div className="pa-bottom">
        <button className="btn small" onClick={onExit}>
          나가기
        </button>
      </div>

      {detail && <RoleDetail id={detail} onClose={() => setDetail(null)} />}

      {deathFx > 0 && (
        <div key={deathFx} className="death-fx" aria-hidden>
          <Icon name="skull" size={72} />
          <b>당신은 사망했습니다</b>
        </div>
      )}

      <button className="fab" onClick={() => setChatOpen(true)} aria-label="이야기꾼과 대화">
        <Icon name="chat" size={24} />
        {unread > 0 && <span className="unread">{unread}</span>}
      </button>
      {chatOpen && (
        <ChatModal
          title={
            <>
              <Icon name="chat" /> 이야기꾼과 대화
            </>
          }
          side="player"
          messages={view.chat}
          onSend={sendChat}
          onClose={() => {
            setChatOpen(false)
            setSeen(hostCount)
          }}
        />
      )}
    </main>
  )
}
