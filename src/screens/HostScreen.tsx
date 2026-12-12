import { useEffect, useState, type ReactNode } from 'react'
import { ROLES, TEAM_LABEL, abilityTargets, getScript } from '../data/roles'
import { Icon } from '../icons'
import { ArrowLegend, ChatModal, CircleTable, LogPanel, Modal, QrCode, RefreshIcon, RoleGrid, RoleIcon, ScriptPicker, type TableArrow } from '../components'
import { abilityKind, arrowKindOf, describeEvent, phaseLabel } from '../lib/events'
import { buildAgenda, type AgendaItem } from '../lib/night'
import { COUNT_INFO, PAIR_INFO, autoPair, countInfo, hasAuto, pairText } from '../lib/info'
import {
  addEvent,
  randomAssign,
  afflictionOf,
  effectivePhase,
  normalizeAppear,
  pickDrunkRole,
  randomBluffs,
  uid,
  type ChatMsg,
  type GameEvent,
  type HostPlayer,
  type HostState,
} from '../lib/game'
import { clearSavedOffline, clearSavedRoom, useHost, useOfflineHost, type NetStatus } from '../lib/net'
import { useWakeLock } from '../lib/useWakeLock'
import CheckScreen from './CheckScreen'
import ReplayScreen from './ReplayScreen'

const STATUS_LABEL: Record<NetStatus, string> = {
  connecting: '서버 연결 중…',
  online: '온라인',
  offline: '연결 끊김(재시도 중)',
  error: '오류',
}

interface HostCtl {
  state: HostState | null
  status: NetStatus
  error: string
  update: (fn: (s: HostState) => HostState) => void
  kick: (pid: string) => void
  logs?: string[]
  reconnect?: () => void
}

/** 대상 선택 중인 행동 (지목 / 직업 능력) */
interface Pending {
  kind: 'nominate' | 'ability'
  actorId: string
  roleId?: string
  need: number
  picks: string[]
  info?: boolean // 두 명을 골라 그중 한 직업을 알려주는 정보 능력
}

/** 지목에 대한 투표 기록 창 */
interface VoteDraft {
  eventId: string
  initial: string[]
}

/** 정보 전달 확인 창 */
interface InfoDraft {
  actorId: string
  roleId: string
  targets: string[]
  text: string
  choices?: { pid: string; roleId: string }[] // 직접 고르는 경우: 알려줄 직업 후보
}

export default function HostScreen({ resume, offline, onExit }: { resume: boolean; offline: boolean; onExit: () => void }) {
  return offline ? <OfflineHost resume={resume} onExit={onExit} /> : <OnlineHost resume={resume} onExit={onExit} />
}

function OnlineHost({ resume, onExit }: { resume: boolean; onExit: () => void }) {
  return <HostView ctl={useHost(resume)} offline={false} onExit={onExit} />
}

function OfflineHost({ resume, onExit }: { resume: boolean; onExit: () => void }) {
  return <HostView ctl={useOfflineHost(resume)} offline onExit={onExit} />
}

function HostView({ ctl, offline, onExit }: { ctl: HostCtl; offline: boolean; onExit: () => void }) {
  const { state, status, error, update, kick, logs, reconnect } = ctl
  const [copied, setCopied] = useState(false)
  const [checkMode, setCheckMode] = useState(false)
  const [newName, setNewName] = useState('')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null) // 대상 선택 중 마우스가 올라간 좌석
  const [selected, setSelected] = useState<string | null>(null) // 편집 모달
  const [sheetId, setSheetId] = useState<string | null>(null) // 행동 선택 시트
  const [chatId, setChatId] = useState<string | null>(null)
  const [bluffSlot, setBluffSlot] = useState<number | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [info, setInfo] = useState<InfoDraft | null>(null)
  const [vote, setVote] = useState<VoteDraft | null>(null)
  const [endOpen, setEndOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [replayOpen, setReplayOpen] = useState(false)
  useWakeLock()

  // 대화창이 열려 있는 동안 도착한 메시지는 바로 읽은 것으로 처리
  const chatUnread = chatId && state ? state.unread[chatId] ?? 0 : 0
  useEffect(() => {
    if (chatId && chatUnread > 0) update((s) => ({ ...s, unread: { ...s.unread, [chatId]: 0 } }))
  }, [chatId, chatUnread, update])

  if (!state) {
    return (
      <main className="page narrow center">
        <p className="muted">{status === 'error' ? `연결 실패: ${error}` : '방을 만드는 중…'}</p>
        {status !== 'connecting' && reconnect && (
          <button className="btn primary" onClick={reconnect}>
            <RefreshIcon /> 다시 시도
          </button>
        )}
        <button className="btn" onClick={onExit}>
          돌아가기
        </button>
      </main>
    )
  }

  const playing = state.phase === 'playing'
  const ended = state.phase === 'ended'
  const nameOf = (id?: string) => state.players.find((p) => p.id === id)?.name ?? ''

  // ───── 상태 변경 ─────
  const patchPlayer = (id: string, patch: Partial<HostPlayer>) =>
    update((s) => {
      let fix = patch
      // 직업을 바꿀 때: 주정뱅이면 믿게 할 직업을 자동 배정, 아니면 이전 가짜 직업 해제
      if ('roleId' in patch && !('shownRoleId' in patch)) {
        const used = new Set(s.players.flatMap((p) => [p.roleId, p.shownRoleId].filter(Boolean) as string[]))
        fix = { ...patch, shownRoleId: patch.roleId === 'drunk' ? pickDrunkRole(s.scriptId, used) : undefined }
      }
      const players = s.players.map((p) => (p.id === id ? { ...p, ...fix } : p))
      // 직업이 바뀌면 스파이(선으로 보임)·점쟁이(선한 사람 한 명이 악으로 보임) 기본 상태도 함께 적용
      return { ...s, players: 'roleId' in patch ? normalizeAppear(players, id) : players }
    })
  const swap = (a: number, b: number) =>
    update((s) => {
      const players = [...s.players]
      ;[players[a], players[b]] = [players[b], players[a]]
      return { ...s, players }
    })
  const remove = (p: HostPlayer) => {
    if (!confirm(`${p.name} 님을 내보낼까요?`)) return
    kick(p.id)
    setSelected(null)
    setSheetId(null)
    update((s) => ({ ...s, players: s.players.filter((x) => x.id !== p.id) }))
  }
  const setAlive = (id: string, alive: boolean, cause?: GameEvent['cause']) =>
    update((s) => {
      const next = {
        ...s,
        players: s.players.map((p) => (p.id === id ? { ...p, alive, ghostVoteUsed: alive ? false : p.ghostVoteUsed } : p)),
      }
      if (s.phase !== 'playing') return next
      return addEvent(next, alive ? { kind: 'revive', targetIds: [id] } : { kind: 'death', targetIds: [id], cause: cause ?? 'other' })
    })
  const toggleTime = () => {
    setPending(null)
    update((s) => {
      const next: HostState =
        s.time === 'night'
          ? { ...s, time: 'day' }
          : { ...s, time: 'night', day: s.day + 1, players: s.players.map((p) => ({ ...p, nominated: false })) }
      return addEvent(next, { kind: 'phase' })
    })
  }
  const startGame = () =>
    update((s) =>
      addEvent({ ...s, phase: 'playing', time: 'night', day: 1, winner: undefined }, { kind: 'phase' }),
    )
  const resetToLobby = () =>
    update((s) => ({
      ...s,
      phase: 'lobby',
      day: 0,
      time: 'night',
      events: [],
      chats: {},
      unread: {},
      checks: [],
      winner: undefined,
      players: s.players.map((p) => ({ ...p, alive: true, nominated: false, ghostVoteUsed: false, message: '', notes: undefined })),
    }))
  const backToLobby = () => {
    if (!confirm('게임을 종료하고 로비로 돌아갈까요? (직업 배정은 유지되지만 이번 게임의 기록과 대화는 삭제됩니다)')) return
    setPending(null)
    setReplayOpen(false)
    resetToLobby()
  }
  const endGame = (winner: 'good' | 'evil') => {
    setEndOpen(false)
    setPending(null)
    update((s) => ({ ...s, phase: 'ended', winner }))
  }
  const closeRoom = () => {
    if (!confirm(offline ? '이 게임을 끝낼까요? 저장된 내용이 삭제됩니다.' : '방을 닫을까요? 모든 참가자의 연결이 끊어지고 저장된 방도 삭제됩니다.')) return
    if (offline) clearSavedOffline()
    else clearSavedRoom()
    onExit()
  }
  const join = `${location.origin}${location.pathname}#join=${state.code}`
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(join)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      prompt('링크를 복사하세요', join)
    }
  }
  const addPlayer = () => {
    const name = newName.trim().slice(0, 12)
    if (!name) return
    update((s) => ({
      ...s,
      players: [...s.players, { id: uid(), name, connected: true, alive: true, nominated: false, ghostVoteUsed: false, message: '' }],
    }))
    setNewName('')
  }

  // ───── 행동(지목/능력) ─────
  const startAction = (kind: Pending['kind'], actorId: string, roleId?: string) => {
    setSheetId(null)
    if (kind === 'ability' && roleId && roleId in PAIR_INFO) {
      setPending({ kind, actorId, roleId, need: 2, picks: [], info: true })
      return
    }
    const need = kind === 'nominate' ? 1 : abilityTargets(roleId ?? '')
    if (need === 0) {
      update((s) => addEvent(s, { kind, actorId, roleId, targetIds: [] }))
      return
    }
    setPending({ kind, actorId, roleId, need, picks: [] })
  }
  const pickTarget = (targetId: string) => {
    if (!pending || pending.picks.includes(targetId)) return
    const picks = [...pending.picks, targetId]
    if (picks.length < pending.need) {
      setPending({ ...pending, picks })
      return
    }
    const { kind, actorId, roleId } = pending
    if (pending.info && roleId) {
      const choices = picks.map((pid) => ({ pid, roleId: state.players.find((p) => p.id === pid)?.roleId ?? '' })).filter((c) => c.roleId)
      setInfo({ actorId, roleId, targets: picks, text: '', choices })
      setPending(null)
      return
    }
    const eventId = uid()
    update((s) => {
      let next = s
      if (kind === 'nominate') {
        next = { ...s, players: s.players.map((p) => (p.id === targetId ? { ...p, nominated: true } : p)) }
      }
      return addEvent(next, { id: eventId, kind, actorId, roleId, targetIds: picks })
    })
    setPending(null)
    if (kind === 'nominate') setVote({ eventId, initial: [] }) // 지목 직후 투표 기록 창
  }
  /** 투표 저장: 죽은 사람이 투표하면 유령 투표권을 사용 처리하고, 수정으로 빠진 유령 표는 되돌린다. */
  const saveVotes = (voters: string[]) => {
    if (!vote) return
    const { eventId, initial } = vote
    update((s) => ({
      ...s,
      events: s.events.map((e) => (e.id === eventId ? { ...e, voterIds: voters } : e)),
      players: s.players.map((p) => {
        if (p.alive) return p
        if (voters.includes(p.id)) return { ...p, ghostVoteUsed: true }
        if (initial.includes(p.id)) return { ...p, ghostVoteUsed: false }
        return p
      }),
    }))
    setVote(null)
  }
  const autoInfo = (actorId: string, roleId: string) => {
    setSheetId(null)
    if (roleId in PAIR_INFO) {
      const r = autoPair(state, actorId, roleId)
      const names = r.targets.map(nameOf)
      setInfo({ actorId, roleId, targets: r.targets, text: pairText(roleId, names, r.shown) })
    } else {
      setInfo({ actorId, roleId, targets: [], text: countInfo(state, actorId, roleId) })
    }
  }
  const sendInfo = (d: InfoDraft, text: string) => {
    update((s) => {
      const { day, time } = effectivePhase(s)
      const next: HostState = {
        ...s,
        players: s.players.map((p) => (p.id === d.actorId ? { ...p, message: text, notes: [...(p.notes ?? []), { day, time, text }] } : p)),
      }
      const withEvent = addEvent(next, { kind: 'ability', actorId: d.actorId, roleId: d.roleId, targetIds: d.targets, text })
      const msg: ChatMsg = { id: uid(), from: 'host', text, day, time, ts: Date.now() }
      return { ...withEvent, chats: { ...withEvent.chats, [d.actorId]: [...(withEvent.chats[d.actorId] ?? []), msg] } }
    })
    setInfo(null)
  }
  const toggleSkip = (key: string) =>
    update((s) => {
      const cur = new Set(s.checks ?? [])
      if (cur.has(key)) cur.delete(key)
      else cur.add(key)
      return { ...s, checks: [...cur] }
    })
  const runAgenda = (it: AgendaItem) => {
    if (!it.pid || !it.roleId) return
    // 세탁부·사서·조사관은 실제 능력처럼 좌석에서 두 명을 직접 고르고, 요리사·공감인은 자동 계산한 문장을 보여준다
    if (COUNT_INFO.has(it.roleId)) autoInfo(it.pid, it.roleId)
    else startAction('ability', it.pid, it.roleId)
  }
  const patchEvent = (id: string, patch: Partial<GameEvent>) =>
    update((s) => ({ ...s, events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
  const removeEvent = (id: string) => update((s) => ({ ...s, events: s.events.filter((e) => e.id !== id) }))

  // ───── 대화 ─────
  const sendChat = (pid: string, text: string) =>
    update((s) => {
      const msg: ChatMsg = { id: uid(), from: 'host', text, day: s.day, time: s.time, ts: Date.now() }
      return { ...s, chats: { ...s.chats, [pid]: [...(s.chats[pid] ?? []), msg] } }
    })
  const openChat = (pid: string) => {
    setSheetId(null)
    setChatId(pid)
    update((s) => ({ ...s, unread: { ...s.unread, [pid]: 0 } }))
  }

  if (checkMode) return <CheckScreen state={state} onExit={() => setCheckMode(false)} />
  if (ended) return <ReplayScreen state={state} onNewGame={resetToLobby} />
  if (replayOpen) return <ReplayScreen state={state} onClose={() => setReplayOpen(false)} />

  const allAssigned = state.players.length > 0 && state.players.every((p) => p.roleId)
  const enough = state.players.length >= 5
  const usedRoles = new Set(state.players.map((p) => p.roleId).filter(Boolean) as string[])
  const editing = state.players.find((p) => p.id === selected)
  const sheet = state.players.find((p) => p.id === sheetId)
  const chatPlayer = state.players.find((p) => p.id === chatId)
  const agendaKind = playing ? (state.time === 'night' ? 'night' : 'day') : 'night'
  const agenda = playing || allAssigned ? buildAgenda(state, agendaKind) : []
  const agendaTitle = !playing ? (
    <>
      <Icon name="moon" /> 첫날 밤 미리 설정
    </>
  ) : state.time === 'night' ? (
    <>
      <Icon name="moon" /> {state.day}일차 밤 — 깨울 순서
    </>
  ) : (
    <>
      <Icon name="sun" /> {state.day}일차 낮 — 능력 확인
    </>
  )
  const timeLabel = playing ? (
    <>
      <Icon name={state.time === 'night' ? 'moon' : 'sun'} /> {phaseLabel(state.day, state.time)}
    </>
  ) : (
    '대기 중'
  )

  // 이번 낮/밤의 이벤트 → 화살표
  const curDay = playing ? state.day : 1
  const curTime = playing ? state.time : 'night'
  const phaseEvents = state.events.filter((e) => e.day === curDay && e.time === curTime)
  const lastEvent = phaseEvents[phaseEvents.length - 1]
  const arrows: TableArrow[] = phaseEvents
    .filter((e) => e.kind !== 'phase')
    .flatMap((e) =>
      e.targetIds.map((t) => ({
        id: e.id + t,
        from: e.kind === 'death' || e.kind === 'revive' ? undefined : e.actorId,
        to: t,
        kind: arrowKindOf(e),
        roleId: e.roleId,
        hot: e === lastEvent,
      })),
    )

  // 대상 선택 중에는 이미 고른 대상과, 마우스를 올린 대상까지 흐린 화살표로 미리 보여준다
  if (pending) {
    const gKind = pending.kind === 'nominate' ? 'nominate' : arrowKindOf({ kind: 'ability', roleId: pending.roleId } as GameEvent)
    const hoverId = hoverIdx != null ? state.players[hoverIdx]?.id : undefined
    const ghosts = [...pending.picks.map((t) => ({ t, o: 0.6 })), ...(hoverId && hoverId !== pending.actorId && !pending.picks.includes(hoverId) && pending.picks.length < pending.need ? [{ t: hoverId, o: 0.4 }] : [])]
    for (const g of ghosts) arrows.push({ id: 'ghost-' + g.t, from: pending.actorId, to: g.t, kind: gKind, roleId: pending.roleId, ghost: g.o })
  }

  const pendingLabel = pending
    ? pending.kind === 'nominate'
      ? '지목'
      : `${ROLES[pending.roleId ?? '']?.ko ?? ''} 능력`
    : ''

  return (
    <main className="page host-page">
      <header className="host-head">
        {offline ? (
          <div>
            <div className="muted small">오프라인 모드 (이 기기 하나로 진행)</div>
            <div className="offline-title">
              <Icon name="wifiOff" size={18} /> 토큰 확인 방식
            </div>
          </div>
        ) : (
          <div>
            <div className="muted small">방 코드</div>
            <div className="room-code">{state.code}</div>
          </div>
        )}
        <div className="head-right">
          {!offline && <span className={`pill ${status}`}>{STATUS_LABEL[status]}</span>}
          {!offline && status !== 'online' && reconnect && (
            <button className="btn small primary" onClick={reconnect}>
              <RefreshIcon /> 다시 연결
            </button>
          )}
          {!offline && (
            <button className="btn small" onClick={copyLink}>
              {copied ? (
                <>
                  <Icon name="check" /> 복사됨
                </>
              ) : (
                '입장 링크 복사'
              )}
            </button>
          )}
          {!offline && (
            <button className="btn small" onClick={() => setQrOpen(true)}>
              <Icon name="qr" /> QR
            </button>
          )}
          <button className="btn small danger" onClick={closeRoom}>
            {offline ? '게임 끝내기' : '방 닫기'}
          </button>
        </div>
      </header>

      <div className="host-layout">
        <div className="host-main">
          <section className="card">
            <h2>
              좌석{' '}
              <span className="muted small">
                · 눌러서 행동 선택 · 드래그해서 자리 바꾸기
              </span>
            </h2>

            {pending && (
              <div className="pending">
                <span>
                  <b>{nameOf(pending.actorId)}</b>의 <b>{pendingLabel}</b> — 대상을 선택하세요 ({pending.picks.length}/{pending.need})
                </span>
                <span className="spacer" />
                <button className="btn small" onClick={() => setPending(null)}>
                  취소
                </button>
              </div>
            )}

            {offline && !playing && (
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault()
                  addPlayer()
                }}
              >
                <input
                  style={{ flex: 1 }}
                  value={newName}
                  maxLength={12}
                  placeholder="플레이어 이름 추가"
                  onChange={(e) => setNewName(e.target.value)}
                />
                <button className="btn primary" type="submit" disabled={!newName.trim()}>
                  추가
                </button>
              </form>
            )}
            {state.players.length === 0 ? (
              <p className="muted">
                {offline ? (
                  '위에서 참가자 이름을 한 명씩 추가하세요.'
                ) : (
                  <>
                    아직 아무도 없어요. 친구들이 <b>{state.code}</b> 코드로 입장하면 여기에 나타나요.
                  </>
                )}
              </p>
            ) : (
              <CircleTable
                showRole
                arrows={arrows}
                onHover={pending ? setHoverIdx : undefined}
                seats={state.players.map((p) => ({
                  key: p.id,
                  name: p.name,
                  dead: !p.alive,
                  // 방장 좌석에는 본인이 믿는(가짜) 직업으로 보이고, 진짜 직업은 모서리에 작게 표시
                  roleId: p.shownRoleId ?? p.roleId,
                  real: p.shownRoleId && p.shownRoleId !== p.roleId ? p.roleId : undefined,
                  afflict: afflictionOf(p),
                  appear: p.appear,
                  herring: p.herring,
                  badge: (
                    <>
                      {p.nominated && <Icon name="target" size={13} />}
                      {!p.alive && <Icon name={p.ghostVoteUsed ? 'ban' : 'vote'} size={13} />}
                      {(state.unread[p.id] ?? 0) > 0 && <Icon name="chat" size={13} />}
                    </>
                  ),
                  highlight: !offline && !p.connected,
                  cls: pending ? (pending.actorId === p.id ? 'actor targetable' : pending.picks.includes(p.id) ? 'picked' : 'targetable') : '',
                }))}
                center={<span className="table-center-text">{timeLabel}</span>}
                onSelect={(i) => {
                  const p = state.players[i]
                  if (pending) pickTarget(p.id)
                  else setSheetId(p.id)
                }}
                onSwap={pending ? undefined : swap}
              />
            )}
            <ArrowLegend />
            {playing && (
              <div className="legend">
                <span>
                  <Icon name="target" size={13} /> 지목됨 · <Icon name="vote" size={13} /> 유령 투표권 · <Icon name="ban" size={13} /> 사용함
                  {!offline && (
                    <>
                      {' · '}
                      <Icon name="chat" size={13} /> 새 메시지
                    </>
                  )}
                </span>
              </div>
            )}
            {!offline && <p className="muted small">보라색 테두리 = 접속 끊김</p>}
          </section>
        </div>

        <aside className="host-side">
          {playing ? (
            <>
              <section className="card controls">
                <div className="time-badge" data-time={state.time}>
                  {timeLabel}
                </div>
                <button className="btn primary" onClick={toggleTime}>
                  <Icon name={state.time === 'night' ? 'sun' : 'moon'} /> {state.time === 'night' ? '낮으로' : '밤으로'}
                </button>
                <button className="btn" onClick={() => setReplayOpen(true)}>
                  <Icon name="file" /> 기록
                </button>
                <button className="btn" onClick={() => setEndOpen(true)}>
                  <Icon name="flag" /> 게임 종료
                </button>
                <button className="btn" onClick={backToLobby}>
                  <Icon name="stop" /> 로비로
                </button>
              </section>

              <AgendaPanel
                title={agendaTitle}
                items={agenda}
                state={state}
                canAuto
                onRun={runAgenda}
                onAuto={(it) => it.pid && it.roleId && autoInfo(it.pid, it.roleId)}
                onSkip={(it) => toggleSkip(it.key)}
                onOpen={(pid) => setSheetId(pid)}
                emptyText={playing && state.time === 'day' ? '오늘 낮에 쓰는 능력이 있는 직업이 없어요.' : '이번 밤에 깨울 직업이 없어요.'}
              />

              <section className="card">
                <h2>이번 {state.time === 'night' ? '밤' : '낮'} 기록</h2>
                <p className="muted small">플레이어를 눌러 지목·능력을 기록하면 화살표로 표시돼요.</p>
                <ul className="events">
                  {phaseEvents.map((e) => (
                    <EventRow
                      key={e.id}
                      e={e}
                      players={state.players}
                      onNote={(text) => patchEvent(e.id, { text })}
                      onRemove={() => removeEvent(e.id)}
                      onVotes={() => setVote({ eventId: e.id, initial: e.voterIds ?? [] })}
                    />
                  ))}
                </ul>
              </section>
            </>
          ) : (
            <>
              <section className="card">
                <h2>1. 시나리오</h2>
                <ScriptPicker
                  value={state.scriptId}
                  onChange={(id) =>
                    update((s) => ({
                      ...s,
                      scriptId: id,
                      bluffs: [],
                      players: s.players.map((p) => ({ ...p, roleId: undefined, shownRoleId: undefined })),
                    }))
                  }
                />
              </section>

              <section className="card">
                <h2>2. 직업 배정</h2>
                <p className="muted small">
                  {state.players.length}명{offline ? ' 추가됨' : ' 접속 중'}
                  {!enough && ' · 5명 이상부터 자동 배정할 수 있어요'}. 자동 배정 후 토큰을 눌러 직업을 바꿀 수 있어요.
                </p>
                <button className="btn primary" disabled={!enough} onClick={() => update((s) => ({ ...randomAssign(s), events: [], chats: {}, unread: {} }))}>
                  <Icon name="dice" /> {allAssigned ? '다시 ' : ''}자동 배정
                </button>
                <h3>악마의 블러프 (미지정 직업 3개)</h3>
                <div className="bluff-slots">
                  {[0, 1, 2].map((i) => {
                    const id = state.bluffs[i]
                    return (
                      <button key={i} className={`slot ${id ? ROLES[id].team : ''}`} onClick={() => setBluffSlot(i)}>
                        {id ? (
                          <>
                            <RoleIcon id={id} size={44} />
                            <span>{ROLES[id].ko}</span>
                          </>
                        ) : (
                          <span className="slot-empty">＋</span>
                        )}
                      </button>
                    )
                  })}
                </div>
                <button className="btn small" onClick={() => update((s) => ({ ...s, bluffs: randomBluffs(s) }))}>
                  <Icon name="dice" /> 블러프 랜덤
                </button>
              </section>

              {agenda.length > 0 && (
              <AgendaPanel
                title={agendaTitle}
                items={agenda}
                state={state}
                canAuto
                onRun={runAgenda}
                onAuto={(it) => it.pid && it.roleId && autoInfo(it.pid, it.roleId)}
                onSkip={(it) => toggleSkip(it.key)}
                onOpen={(pid) => setSheetId(pid)}
                emptyText={playing && state.time === 'day' ? '오늘 낮에 쓰는 능력이 있는 직업이 없어요.' : '이번 밤에 깨울 직업이 없어요.'}
              />
              )}

              <section className="card">
                <h2>3. 시작</h2>
                <button className="btn primary big" disabled={!allAssigned} onClick={startGame}>
                  <Icon name="play" /> 게임 시작
                </button>
                {!allAssigned && <p className="muted small">모든 플레이어에게 직업을 배정해야 시작할 수 있어요.</p>}
              </section>
            </>
          )}

          {offline && allAssigned && (
            <section className="card">
              <h2>{playing ? '토큰 다시 확인' : '토큰 확인'}</h2>
              <p className="muted small">
                이 화면에는 모두의 직업이 보여요. 참가자가 확인할 때는 <b>이름만 보이는 화면</b>으로 바꿔서 한 명씩 건네주세요.
              </p>
              <button className="btn primary big" onClick={() => setCheckMode(true)}>
                <Icon name="token" /> 토큰 확인 화면 열기
              </button>
            </section>
          )}
        </aside>
      </div>

      {vote && (
        <VoteModal
          state={state}
          draft={vote}
          onSave={saveVotes}
          onClose={() => setVote(null)}
        />
      )}

      {info && <InfoModal d={info} state={state} onSend={(t) => sendInfo(info, t)} onClose={() => setInfo(null)} />}

      {!offline && logs && <LogPanel lines={logs} />}

      {/* 플레이어를 눌렀을 때 나오는 행동 선택 시트 */}
      {sheet && (
        <ActionSheet
          p={sheet}
          state={state}
          offline={offline}
          onClose={() => setSheetId(null)}
          onNominate={() => startAction('nominate', sheet.id)}
          playing={playing}
          onAbility={(roleId) => startAction('ability', sheet.id, roleId)}
          onAuto={(roleId) => autoInfo(sheet.id, roleId)}
          onChat={() => openChat(sheet.id)}
          onEdit={() => {
            setSheetId(null)
            setSelected(sheet.id)
          }}
        />
      )}

      {editing && (
        <PlayerModal
          key={editing.id}
          p={editing}
          state={state}
          offline={offline}
          playing={playing}
          onPatch={(patch) => patchPlayer(editing.id, patch)}
          onSetAlive={(alive, cause) => setAlive(editing.id, alive, cause)}
          onRemove={() => remove(editing)}
          onClose={() => setSelected(null)}
        />
      )}

      {chatPlayer && (
        <ChatModal
          title={
            <>
              <Icon name="chat" /> {chatPlayer.name}
            </>
          }
          side="host"
          messages={state.chats[chatPlayer.id] ?? []}
          onSend={(text) => sendChat(chatPlayer.id, text)}
          onClose={() => {
            setChatId(null)
            update((s) => ({ ...s, unread: { ...s.unread, [chatPlayer.id]: 0 } }))
          }}
        />
      )}

      {qrOpen && (
        <Modal
          title={
            <>
              <Icon name="qr" /> 방 {state.code} 입장 QR
            </>
          }
          onClose={() => setQrOpen(false)}>
          <div className="center" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <QrCode url={join} size={280} />
            <p className="muted small">폰 카메라로 스캔하면 이 방으로 바로 이동해요. 이름만 입력하면 입장!</p>
            <code className="small">{join}</code>
          </div>
        </Modal>
      )}

      {endOpen && (
        <Modal
          title={
            <>
              <Icon name="flag" /> 게임 종료
            </>
          }
          onClose={() => setEndOpen(false)}>
          <p className="muted">어느 팀이 이겼나요? 종료하면 기록 재현 화면이 열리고, 플레이어에게는 모두의 직업이 공개돼요.</p>
          <button className="btn big" onClick={() => endGame('good')}>
            <Icon name="good" /> 선한 팀 승리
          </button>
          <button className="btn big" onClick={() => endGame('evil')}>
            <Icon name="evil" /> 악한 팀 승리
          </button>
        </Modal>
      )}

      {bluffSlot !== null && (
        <Modal title={`블러프 ${bluffSlot + 1} 선택`} wide onClose={() => setBluffSlot(null)}>
          <p className="muted small">이미 배정되었거나 다른 블러프로 고른 직업은 선택할 수 없어요.</p>
          <RoleGrid
            scriptId={state.scriptId}
            selected={state.bluffs[bluffSlot]}
            disabledIds={new Set([...usedRoles, ...state.bluffs.filter((b, k) => b && k !== bluffSlot)])}
            onPick={(id) => {
              const i = bluffSlot
              update((s) => {
                const b = [...s.bluffs]
                b[i] = id
                return { ...s, bluffs: b }
              })
              setBluffSlot(null)
            }}
          />
        </Modal>
      )}
    </main>
  )
}

function EventRow({
  e,
  players,
  onNote,
  onRemove,
  onVotes,
}: {
  e: GameEvent
  players: HostPlayer[]
  onNote: (text: string) => void
  onRemove: () => void
  onVotes: () => void
}) {
  const [draft, setDraft] = useState(e.text ?? '')
  const noteable = e.kind === 'nominate' || e.kind === 'ability' || e.kind === 'death'
  return (
    <li className={`ev ${e.kind} ${e.kind === 'ability' ? 'k-' + abilityKind(e.roleId) : ''}`}>
      <div className="ev-main">
        <span>{describeEvent(e, players)}</span>
        {e.kind !== 'phase' && (
          <button className="x" onClick={onRemove} title="기록 삭제 (사망/부활 상태는 되돌려지지 않아요)" aria-label="기록 삭제">
            <Icon name="x" />
          </button>
        )}
      </div>
      {e.kind === 'nominate' && (
        <div className="voters">
          <span className="muted small">
            {e.voterIds?.length
              ? e.voterIds.map((id) => players.find((p) => p.id === id)?.name ?? '?').join(', ')
              : '투표 기록 없음'}
          </span>
          <button className="btn small" onClick={onVotes}>
            <Icon name="vote" /> 투표 {e.voterIds ? '수정' : '기록'}
          </button>
        </div>
      )}
      {noteable && (
        <input
          value={draft}
          placeholder="결과 메모 (예: 악마 없음)"
          onChange={(ev) => setDraft(ev.target.value)}
          onBlur={() => draft !== (e.text ?? '') && onNote(draft)}
        />
      )}
    </li>
  )
}

function ActionSheet({
  p,
  state,
  offline,
  onClose,
  playing,
  onNominate,
  onAbility,
  onAuto,
  onChat,
  onEdit,
}: {
  p: HostPlayer
  state: HostState
  offline: boolean
  onClose: () => void
  playing: boolean
  onNominate: () => void
  onAbility: (roleId: string) => void
  onAuto: (roleId: string) => void
  onChat: () => void
  onEdit: () => void
}) {
  const abilityRole = p.shownRoleId ?? p.roleId
  const role = abilityRole ? ROLES[abilityRole] : undefined
  const unread = state.unread[p.id] ?? 0
  const targets = role ? abilityTargets(role.id) : 0
  return (
    <Modal onClose={onClose} title={p.name}>
      <div className="sheet-head">
        {p.roleId && <RoleIcon id={p.roleId} size={52} />}
        <div>
          <b>{p.roleId ? ROLES[p.roleId].ko : '직업 미배정'}</b>
          {!p.alive && (
            <span className="flag skull">
              {' '}
              <Icon name="skull" size={14} /> 사망
            </span>
          )}
          <div className="muted small">{p.roleId ? TEAM_LABEL[ROLES[p.roleId].team] : ''}</div>
        </div>
      </div>
      {p.roleId && <p className="sheet-ability">{ROLES[p.roleId].ability}</p>}
      {p.shownRoleId && p.shownRoleId !== p.roleId && (
        <p className="muted small">본인은 「{ROLES[p.shownRoleId].ko}」(으)로 알고 있어요.</p>
      )}
      <div className="sheet-actions">
        {playing && state.time === 'day' && (
          <button className="btn" onClick={onNominate}>
            <Icon name="target" size={26} />
            <span>
              지목하기
              <small>이 플레이어가 누군가를 지목 → 대상 플레이어를 누르세요</small>
            </span>
          </button>
        )}
        {role && (
          <button className="btn" onClick={() => onAbility(role.id)}>
            <RoleIcon id={role.id} size={36} />
            <span>
              {role.ko} 능력 사용
              <small>{role.id in PAIR_INFO ? '좌석에서 2명을 직접 골라 알려줄 직업 선택' : targets === 0 ? '대상 지정 없이 기록' : `대상 ${targets}명을 선택`} · {role.ability.slice(0, 40)}…</small>
            </span>
          </button>
        )}
        {role && hasAuto(role.id) && (
          <button className="btn" onClick={() => onAuto(role.id)}>
            <Icon name="dice" size={26} />
            <span>
              {role.ko} 정보 자동 생성
              <small>컴퓨터가 알맞은 인원과 직업을 골라줘요 (보내기 전에 수정 가능)</small>
            </span>
          </button>
        )}
        {!offline && (
          <button className="btn" onClick={onChat}>
            <Icon name="chat" size={26} />
            <span>
              대화하기{unread > 0 && <span className="unread">{unread}</span>}
              <small>이 플레이어에게 메시지 보내기 / 받은 메시지 보기</small>
            </span>
          </button>
        )}
        <button className="btn" onClick={onEdit}>
          <Icon name="pencil" size={26} />
          <span>
            직업·상태 편집
            <small>직업 변경, 사망/부활, 유령 투표권</small>
          </span>
        </button>
      </div>
    </Modal>
  )
}

function PlayerModal({
  p,
  state,
  offline,
  playing,
  onPatch,
  onSetAlive,
  onRemove,
  onClose,
}: {
  p: HostPlayer
  state: HostState
  offline: boolean
  playing: boolean
  onPatch: (patch: Partial<HostPlayer>) => void
  onSetAlive: (alive: boolean, cause?: GameEvent['cause']) => void
  onRemove: () => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'role' | 'shown'>('role')
  // 편집 내용은 「완료」를 눌러야 적용된다. 그냥 닫으면(✕, 바깥, Esc, 취소) 모두 버려진다.
  const [draft, setDraft] = useState<Partial<HostPlayer> & { cause?: GameEvent['cause'] }>({})
  const dp = { ...p, ...draft } as HostPlayer
  const patch = (x: Partial<HostPlayer>) => setDraft((d) => ({ ...d, ...x }))
  const role = dp.roleId ? ROLES[dp.roleId] : undefined
  const script = getScript(state.scriptId)
  const pickRole = (id: string) => {
    const used = new Set(state.players.filter((q) => q.id !== p.id).flatMap((q) => [q.roleId, q.shownRoleId].filter(Boolean) as string[]))
    patch({ roleId: id, shownRoleId: id === 'drunk' ? pickDrunkRole(state.scriptId, used) : undefined })
  }
  const dirty = Object.keys(draft).length > 0
  const save = () => {
    const keys = ['roleId', 'shownRoleId', 'afflict', 'appear', 'herring', 'ghostVoteUsed', 'nominated', 'message'] as const
    const changed: Record<string, unknown> = {}
    for (const k of keys) if (k in draft && draft[k] !== p[k]) changed[k] = draft[k]
    if ('roleId' in changed) changed.shownRoleId = dp.shownRoleId // 직업이 바뀔 때 보이는 직업도 함께 확정
    if (dp.alive !== p.alive) onSetAlive(dp.alive, draft.cause)
    if (Object.keys(changed).length) onPatch(changed as Partial<HostPlayer>)
    onClose()
  }

  return (
    <Modal wide onClose={onClose} title={<>{p.name}{!offline && <span className={`dot inline ${p.connected ? 'on' : ''}`} />}</>}>
      <div className="pm">
        <div className="pm-cur">
          {role ? (
            <>
              <RoleIcon id={role.id} size={56} />
              <div>
                <div>
                  <b>{role.ko}</b> <span className={`badge ${role.team}`}>{TEAM_LABEL[role.team]}</span>
                </div>
                <div className="muted small">{role.ability}</div>
              </div>
            </>
          ) : (
            <span className="muted">직업 미배정 — 아래에서 선택하세요</span>
          )}
        </div>

        {dirty && <p className="notice small">수정한 내용은 「완료」를 눌러야 적용돼요. 그냥 닫으면 취소돼요.</p>}
        {draft.alive === false && p.alive && <p className="muted small">완료하면 사망 처리돼요.</p>}
        <div className="pm-flags">
          {dp.alive ? (
            <>
              <button className="btn" onClick={() => setDraft((d) => ({ ...d, alive: false, cause: 'execution' }))}><Icon name="scale" /> 처형으로 사망</button>
              <button className="btn" onClick={() => setDraft((d) => ({ ...d, alive: false, cause: 'night' }))}><Icon name="moon" /> 밤에 사망</button>
              <button className="btn" onClick={() => setDraft((d) => ({ ...d, alive: false, cause: 'other' }))}><Icon name="skull" /> 기타 사망</button>
            </>
          ) : (
            <>
              <button className="btn on" onClick={() => setDraft((d) => ({ ...d, alive: true, cause: undefined }))}><Icon name="revive" /> 부활 처리</button>
              <label className="check">
                <input type="checkbox" checked={dp.ghostVoteUsed} onChange={(e) => patch({ ghostVoteUsed: e.target.checked })} />
                유령 투표권 사용함
              </label>
            </>
          )}
          <button className={`btn ${dp.afflict === 'drunk' || dp.roleId === 'drunk' ? 'on' : ''}`} disabled={dp.roleId === 'drunk'} onClick={() => patch({ afflict: dp.afflict === 'drunk' ? undefined : 'drunk' })} title={dp.roleId === 'drunk' ? '주정뱅이는 항상 취해 있어요' : ''}>
            <Icon name="beer" /> 취함
          </button>
          <button className={`btn ${dp.afflict === 'poisoned' ? 'on' : ''}`} onClick={() => patch({ afflict: dp.afflict === 'poisoned' ? undefined : 'poisoned' })}>
            <Icon name="skull" /> 중독
          </button>
          <button className={`btn ${dp.appear === 'good' ? 'on' : ''}`} onClick={() => patch({ appear: dp.appear === 'good' ? undefined : 'good' })} title="모든 능력(공감인·요리사·점쟁이 등)에 선한 편으로 보여요 (예: 스파이)">
            <Icon name="good" /> 선으로 보임
          </button>
          <button className={`btn ${dp.appear === 'evil' ? 'on' : ''}`} onClick={() => patch({ appear: dp.appear === 'evil' ? undefined : 'evil' })} title="모든 능력(공감인·요리사·점쟁이 등)에 악한 편으로 보여요 (예: 은둔자)">
            <Icon name="evil" /> 악으로 보임
          </button>
          <button className={`btn ${dp.herring ? 'on' : ''}`} onClick={() => patch({ herring: dp.herring ? undefined : true })} title="점쟁이에게만 악마로 보여요. 공감인·요리사 등에는 영향이 없어요 (점쟁이가 있으면 선한 사람 한 명이 자동으로 걸려요)">
            <Icon name="eye" /> 점쟁이에게 악마로 보임
          </button>
          {playing && (
            <button className={`btn ${dp.nominated ? 'on' : ''}`} onClick={() => patch({ nominated: !dp.nominated })}>
              <Icon name="target" /> {dp.nominated ? '지목됨' : '지목됨으로 표시'}
            </button>
          )}
        </div>

        {offline && (
          <label>
            개인 메시지 <span className="muted small">(토큰 확인 때 이 사람에게 보여줄 정보)</span>
            <textarea
              rows={2}
              value={dp.message}
              placeholder="예: 3번과 5번 중 한 명이 세탁부입니다."
              onChange={(e) => patch({ message: e.target.value })}
            />
          </label>
        )}

        <div className="pm-tabs">
          <button className={`tab ${tab === 'role' ? 'on' : ''}`} onClick={() => setTab('role')}>
            실제 직업
          </button>
          <button className={`tab ${tab === 'shown' ? 'on' : ''}`} onClick={() => setTab('shown')}>
            본인에게 보일 직업{dp.shownRoleId && dp.shownRoleId !== dp.roleId ? ' *' : ''}
          </button>
        </div>
        {tab === 'role' ? (
          <RoleGrid scriptId={script.id} selected={dp.roleId} onPick={pickRole} />
        ) : (
          <>
            <p className="muted small">주정뱅이·광인처럼 본인이 다른 직업으로 알고 있어야 할 때만 지정하세요.</p>
            <button className="btn small" onClick={() => patch({ shownRoleId: undefined })} disabled={!dp.shownRoleId}>
              실제 직업과 동일하게
            </button>
            <RoleGrid scriptId={script.id} selected={dp.shownRoleId} onPick={(id) => patch({ shownRoleId: id })} />
          </>
        )}

        <div className="row">
          <span className="spacer" />
          <button className="btn small danger" onClick={onRemove}>
            내보내기
          </button>
          <button className="btn" onClick={onClose}>
            {dirty ? '취소' : '닫기'}
          </button>
          <button className="btn primary" onClick={save} disabled={!dirty}>
            완료
          </button>
        </div>
      </div>
    </Modal>
  )
}

function InfoModal({
  d,
  state,
  onSend,
  onClose,
}: {
  d: InfoDraft
  state: HostState
  onSend: (text: string) => void
  onClose: () => void
}) {
  const [text, setText] = useState(d.text)
  const actor = state.players.find((p) => p.id === d.actorId)
  const nm = (id: string) => state.players.find((p) => p.id === id)?.name ?? '?'
  const names = d.targets.map(nm)
  const role = ROLES[d.roleId]
  return (
    <Modal title={`${role.ko} 정보 → ${actor?.name ?? ''}`} onClose={onClose}>
      {d.choices && (
        <>
          <p className="muted small">
            선택한 두 사람 중, 어느 쪽의 직업을 알려줄까요? (알려줄 직업이 없으면 「없음」)
          </p>
          <div className="role-grid">
            {d.choices.map((c) => (
              <button key={c.pid} className="role-cell" onClick={() => setText(pairText(d.roleId, names, c.roleId))}>
                <RoleIcon id={c.roleId} size={52} />
                <span>
                  {nm(c.pid)}
                  <br />
                  {ROLES[c.roleId].ko}
                </span>
              </button>
            ))}
            <button className="role-cell" onClick={() => setText(pairText(d.roleId, names, null))}>
              <Icon name="ban" size={32} />
              <span>없음</span>
            </button>
          </div>
        </>
      )}
      <label>
        {actor?.name}에게 보낼 정보 <span className="muted small">(수정할 수 있어요)</span>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="위에서 알려줄 직업을 고르세요" />
      </label>
      <p className="muted small">{state.players.some((p) => p.roleId && ROLES[p.roleId].id === 'drunk') ? '※ 중독·취함 등으로 거짓 정보를 줘야 하면 문장을 직접 고치세요.' : ''}</p>
      <div className="row">
        <span className="spacer" />
        <button className="btn" onClick={onClose}>
          취소
        </button>
        <button className="btn primary" disabled={!text.trim()} onClick={() => onSend(text.trim())}>
          <Icon name="mail" /> 보내기
        </button>
      </div>
    </Modal>
  )
}

function AgendaPanel({
  title,
  items,
  state,
  onRun,
  onAuto,
  onSkip,
  onOpen,
  emptyText,
}: {
  title: ReactNode
  items: AgendaItem[]
  state: HostState
  canAuto?: boolean
  onRun: (it: AgendaItem) => void
  onAuto: (it: AgendaItem) => void
  onSkip: (it: AgendaItem) => void
  onOpen: (pid: string) => void
  emptyText: string
}) {
  const nextIdx = items.findIndex((i) => !i.done && !i.skipped)
  const left = items.filter((i) => !i.done && !i.skipped).length
  return (
    <section className="card agenda">
      <h2>{title}</h2>
      <p className="muted small">
        {items.length === 0 ? emptyText : left === 0 ? '모두 처리했어요!' : `남은 ${left}개 · 위에서부터 순서대로 진행하세요`}
      </p>
      <ol className="agenda-list">
        {items.map((it, idx) => {
          const p = state.players.find((x) => x.id === it.pid)
          const role = it.roleId ? ROLES[it.roleId] : undefined
          const state_ = it.done ? 'done' : it.skipped ? 'skip' : idx === nextIdx ? 'next' : ''
          return (
            <li key={it.key} className={`ag ${state_}`}>
              <button className="ag-main" onClick={() => (it.pid ? onOpen(it.pid) : onRun(it))}>
                <span className="ag-no">{it.done ? <Icon name="check" size={14} /> : it.skipped ? '—' : idx + 1}</span>
                {role ? <RoleIcon id={role.id} size={36} /> : <Icon name="evil" size={28} className="ag-icon" />}
                <span className="ag-txt">
                  <b>{`${role?.ko} · ${p?.name}`}</b>
                  <small>{it.note ?? role?.ability}</small>
                </span>
              </button>
              {!it.done && !it.skipped && (
                <div className="ag-btns">
                  <button className="btn small primary" onClick={() => onRun(it)}>
                    실행
                  </button>
                  {it.roleId && hasAuto(it.roleId) && (
                    <button className="btn small" onClick={() => onAuto(it)} title="자동 생성">
                      <Icon name="dice" />
                    </button>
                  )}
                  <button className="btn small" onClick={() => onSkip(it)} title="건너뛰기">
                    건너뜀
                  </button>
                </div>
              )}
              {it.skipped && !it.done && (
                <button className="btn small" onClick={() => onSkip(it)}>
                  되돌리기
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function VoteModal({
  state,
  draft,
  onSave,
  onClose,
}: {
  state: HostState
  draft: VoteDraft
  onSave: (voters: string[]) => void
  onClose: () => void
}) {
  const ev = state.events.find((e) => e.id === draft.eventId)
  const [sel, setSel] = useState<string[]>(ev?.voterIds ?? draft.initial)
  const nm = (id?: string) => state.players.find((p) => p.id === id)?.name ?? '?'
  const alive = state.players.filter((p) => p.alive).length
  const need = Math.ceil(alive / 2) // 처형 기준: 생존자의 절반 이상
  const toggle = (id: string) => setSel((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  const ghostVotes = sel.filter((id) => !state.players.find((p) => p.id === id)?.alive).length

  return (
    <Modal
      title={
        <>
          <Icon name="vote" /> 투표: {nm(ev?.actorId)} → {nm(ev?.targetIds[0])}
        </>
      }
      onClose={onClose}>
      <p className="muted small">
        투표한 사람을 눌러 체크하세요. 죽은 사람은 유령 투표권이 남아 있을 때만 1회 체크할 수 있고, 체크하면 투표권이 사용 처리돼요.
      </p>
      <div className="vote-grid">
        {state.players.map((p) => {
          const checked = sel.includes(p.id)
          const blocked = !p.alive && p.ghostVoteUsed && !draft.initial.includes(p.id) // 이미 유령 투표권을 씀
          return (
            <button
              key={p.id}
              type="button"
              className={`vote-btn ${checked ? 'on' : ''} ${p.alive ? '' : 'dead'}`}
              disabled={blocked}
              onClick={() => toggle(p.id)}
            >
              <Icon name={checked ? 'checkSquare' : p.alive ? 'square' : 'ghost'} size={20} />
              <b>{p.name}</b>
              <small>{p.alive ? '' : blocked ? '투표권 없음' : '유령 투표권 1회'}</small>
            </button>
          )
        })}
      </div>
      <div className={`vote-total ${sel.length >= need ? 'reach' : ''}`}>
        <b>{sel.length}표</b> <span className="muted small">(유령 {ghostVotes}표 포함) · 처형 기준 {need}표 이상 (생존 {alive}명의 절반)</span>
      </div>
      <div className="row">
        <span className="spacer" />
        <button className="btn" onClick={onClose}>
          나중에
        </button>
        <button className="btn primary" onClick={() => onSave(sel)}>
          저장
        </button>
      </div>
    </Modal>
  )
}
