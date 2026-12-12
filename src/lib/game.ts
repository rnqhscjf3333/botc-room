import { DISTRIBUTION, ROLES, getScript, isEvil, type Team } from '../data/roles'

export interface HostPlayer {
  id: string
  name: string
  connected: boolean
  roleId?: string // 실제 직업
  shownRoleId?: string // 본인에게 보여줄 직업 (주정뱅이/광인 등 속이는 경우)
  alive: boolean
  nominated: boolean // 오늘 지목됨
  ghostVoteUsed: boolean // 사망 후 1회 투표권 사용 여부
  afflict?: 'poisoned' | 'drunk' // 중독/취함 상태 (주정뱅이 직업은 항상 취함으로 취급)
  message: string // 이야기꾼이 이 플레이어에게 보내는 개인 메시지
}

export type Time = 'day' | 'night'
export type Phase = 'lobby' | 'playing' | 'ended'

export type EventKind = 'phase' | 'nominate' | 'ability' | 'death' | 'revive'
export interface GameEvent {
  id: string
  ts: number
  day: number
  time: Time
  kind: EventKind
  actorId?: string
  targetIds: string[]
  roleId?: string // ability: 사용한 직업
  cause?: 'execution' | 'night' | 'other' // death: 사망 원인
  text?: string // 결과 메모
  voterIds?: string[] // nominate: 투표한 플레이어
}

export interface ChatMsg {
  id: string
  from: 'host' | 'player'
  text: string
  day: number
  time: Time
  ts: number
}

export interface HostState {
  code: string
  scriptId: string
  players: HostPlayer[] // 배열 순서 = 좌석 순서
  bluffs: string[] // 악마용 미지정 직업 3개
  phase: Phase
  time: Time
  day: number
  events: GameEvent[] // 게임 기록 (지목·능력·사망·낮/밤 전환)
  chats: Record<string, ChatMsg[]> // 플레이어별 호스트↔플레이어 대화
  unread: Record<string, number> // 호스트가 아직 안 읽은 플레이어 메시지 수
  winner?: 'good' | 'evil'
  checks?: string[] // 이야기꾼이 '건너뜀'으로 처리한 능력 목록 키
}

/** 예전 버전으로 저장된 상태에 새 필드를 채워 넣는다. */
export const normalize = (s: HostState): HostState => ({
  ...s,
  events: s.events ?? [],
  chats: s.chats ?? {},
  unread: s.unread ?? {},
  checks: s.checks ?? [],
  players: s.players.map((p) => ({ ...p, ghostVoteUsed: p.ghostVoteUsed ?? false })),
})

const hash = (str: string) => {
  let h = 5381
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

export const addEvent = (s: HostState, e: Partial<GameEvent> & { kind: EventKind }): HostState => ({
  ...s,
  events: [
    ...s.events,
    // 게임 시작 전(로비)에 미리 설정한 정보는 1일차 밤 기록으로 넣는다
    { id: uid(), ts: Date.now(), day: s.phase === 'lobby' ? 1 : s.day, time: s.phase === 'lobby' ? 'night' : s.time, targetIds: [], ...e },
  ],
})

export interface SeatView {
  sid: string // 좌석 식별자(애니메이션용, 실제 id 와 무관)
  name: string
  alive: boolean
  nominated: boolean
  isMe: boolean
  roleId?: string // 게임 종료 후에만 공개
}

export interface PlayerView {
  code: string
  phase: Phase
  time: Time
  day: number
  scriptId: string
  winner?: 'good' | 'evil'
  chat: ChatMsg[]
  me: { name: string; roleId: string | null; alive: boolean; ghostVoteUsed: boolean; message: string }
  seats: SeatView[]
  evil: { mates: { name: string; roleId: string }[]; bluffs: string[] } | null
}

export const newState = (code: string): HostState => ({
  code,
  scriptId: 'tb',
  players: [],
  bluffs: [],
  phase: 'lobby',
  time: 'night',
  day: 0,
  events: [],
  chats: {},
  unread: {},
})

const shuffle = <T,>(a: T[]): T[] => {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

const pick = (scriptId: string, team: Team, n: number) =>
  shuffle(getScript(scriptId).roles.filter((r) => ROLES[r].team === team)).slice(0, n)

/** 인원 수에 맞춰 랜덤 배정. 남작이 뽑히면 외지인 +2, 마을주민 -2 로 보정. */
export function randomAssign(state: HostState): HostState {
  const n = Math.min(15, Math.max(5, state.players.length))
  const [t, o, m, d] = DISTRIBUTION[n]
  const minions = pick(state.scriptId, 'minion', m)
  const baron = minions.includes('baron') ? 2 : 0
  const bag = [
    ...pick(state.scriptId, 'townsfolk', Math.max(0, t - baron)),
    ...pick(state.scriptId, 'outsider', o + baron),
    ...minions,
    ...pick(state.scriptId, 'demon', d),
  ]
  const shuffled = shuffle(bag)
  const players = state.players.map((p, i) => ({
    ...p,
    roleId: shuffled[i],
    shownRoleId: undefined,
    afflict: undefined,
    alive: true,
    nominated: false,
    ghostVoteUsed: false,
  }))
  // 주정뱅이는 본인이 믿는 마을주민 직업을 자동으로 배정
  const used = new Set<string>(players.map((p) => p.roleId!))
  const withShown = players.map((p) => {
    if (p.roleId !== 'drunk') return p
    const shown = pickDrunkRole(state.scriptId, used)
    if (shown) used.add(shown)
    return { ...p, shownRoleId: shown }
  })
  return { ...state, players: withShown, bluffs: randomBluffs({ ...state, players: withShown }) }
}

/** 주정뱅이가 믿게 할 마을주민 직업: 게임에 이미 쓰이지 않은 것 중 하나 */
export function pickDrunkRole(scriptId: string, used: Set<string>): string | undefined {
  const pool = getScript(scriptId).roles.filter((r) => ROLES[r].team === 'townsfolk' && !used.has(r))
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : undefined
}

/** 실제로 중독/취함 상태인지 (주정뱅이 직업은 항상 취함) */
export const afflictionOf = (p: HostPlayer): 'poisoned' | 'drunk' | undefined =>
  p.afflict ?? (p.roleId === 'drunk' ? 'drunk' : undefined)

/** 게임에 쓰이지 않은 선한 직업 중 3개를 무작위 추천 */
export function randomBluffs(state: HostState): string[] {
  const used = new Set(state.players.flatMap((p) => [p.roleId, p.shownRoleId]))
  const pool = getScript(state.scriptId).roles.filter(
    (r) => !used.has(r) && (ROLES[r].team === 'townsfolk' || ROLES[r].team === 'outsider'),
  )
  return shuffle(pool).slice(0, 3)
}

export function buildView(state: HostState, pid: string): PlayerView | null {
  const me = state.players.find((p) => p.id === pid)
  if (!me) return null
  const started = state.phase !== 'lobby'
  const ended = state.phase === 'ended'
  const myRole = me.roleId ? ROLES[me.roleId] : undefined
  let evil: PlayerView['evil'] = null
  if (started && myRole && isEvil(myRole.team)) {
    const mates = state.players
      .filter((p) => p.id !== me.id && p.roleId && isEvil(ROLES[p.roleId].team))
      .map((p) => ({ name: p.name, roleId: p.roleId! }))
    evil = { mates, bluffs: myRole.team === 'demon' ? state.bluffs.filter(Boolean) : [] }
  }
  return {
    code: state.code,
    phase: state.phase,
    time: state.time,
    day: state.day,
    scriptId: state.scriptId,
    winner: state.winner,
    chat: state.chats[pid] ?? [],
    me: {
      name: me.name,
      roleId: started ? (me.shownRoleId ?? me.roleId ?? null) : null,
      alive: me.alive,
      ghostVoteUsed: me.ghostVoteUsed,
      message: me.message,
    },
    seats: state.players.map((p) => ({
      sid: hash(state.code + p.id),
      name: p.name,
      alive: p.alive,
      nominated: p.nominated,
      isMe: p.id === pid,
      roleId: ended ? p.roleId : undefined,
    })),
    evil,
  }
}

export type ClientMsg = { t: 'hello'; pid: string; name: string } | { t: 'chat'; text: string }
export type HostMsg = { t: 'view'; view: PlayerView } | { t: 'rejected'; reason: string }

export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const makeCode = () =>
  Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('')
export const peerIdOf = (code: string) => `botc-room-${code.toUpperCase()}`
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
