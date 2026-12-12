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
  appear?: 'good' | 'evil' // 모든 능력(공감인·요리사 등)에 선/악으로 보이는 상태 (스파이, 은둔자 등)
  herring?: boolean // 점쟁이에게만 악마로 보이는 선한 사람 (점쟁이의 「레드 헤링」)
  message: string // 이야기꾼이 이 플레이어에게 보내는 개인 메시지
  notes?: PlayerNote[] // 능력으로 받은 정보 기록 (몇 번째 밤/낮에 받았는지 포함)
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

/** 능력으로 받은 정보 한 건 */
export interface PlayerNote {
  day: number
  time: Time
  text: string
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
  me: { name: string; roleId: string | null; alive: boolean; ghostVoteUsed: boolean; message: string; notes: PlayerNote[] }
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

type Slot = string | string[] // 배열이면 그중 하나를 무작위로

/**
 * 시나리오별 인원별 추천 구성. 고정 직업 + "A 또는 B" 칸으로 이루어져 있어
 * 매번 다르지만 균형 잡힌 조합이 나온다. (정보직 포함, 가이드 기준)
 * 가이드에 없는 인원/시나리오는 인원표 안에서 무작위로 뽑는다.
 * 가이드의 「광대」는 점철되는 혼란에 없어서 처녀/까마귀지기로 대체했다.
 */
interface Tpl {
  t: Slot[]
  o: Slot[]
  m: Slot[]
  d?: Slot[] // 기본: 임프
}

const TB: Record<number, Tpl> = {
  5: { t: [['washerwoman', 'investigator'], 'empath', ['fortuneteller', 'slayer']], o: [], m: [['poisoner', 'scarletwoman']] },
  6: { t: [['chef', 'washerwoman'], 'empath', ['slayer', 'ravenkeeper']], o: [['drunk', 'saint']], m: [['poisoner', 'spy']] },
  7: { t: ['washerwoman', 'investigator', 'empath', 'fortuneteller', ['slayer', 'monk']], o: [], m: [['poisoner', 'scarletwoman']] },
  8: { t: ['washerwoman', 'investigator', 'empath', 'fortuneteller', ['slayer', 'undertaker']], o: [['drunk', 'recluse']], m: [['poisoner', 'spy']] },
  9: { t: [['chef', 'washerwoman'], 'investigator', 'empath', 'fortuneteller', ['slayer', 'monk']], o: ['drunk', ['recluse', 'saint']], m: [['poisoner', 'scarletwoman']] },
  10: { t: ['washerwoman', 'investigator', ['chef', 'librarian'], 'empath', 'fortuneteller', ['undertaker', 'monk'], ['slayer', 'virgin']], o: [], m: ['poisoner', ['scarletwoman', 'spy']] },
  11: { t: ['washerwoman', 'investigator', 'empath', 'fortuneteller', 'monk', ['undertaker', 'ravenkeeper'], ['slayer', 'virgin']], o: [['drunk', 'recluse']], m: ['poisoner', ['spy', 'scarletwoman']] },
  12: { t: [['washerwoman', 'librarian'], 'investigator', 'chef', 'empath', 'fortuneteller', 'monk', ['slayer', 'virgin']], o: ['drunk', ['recluse', 'saint']], m: ['poisoner', ['scarletwoman', 'spy']] },
  13: { t: ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', ['slayer', 'virgin']], o: [], m: ['poisoner', 'scarletwoman', ['spy', 'baron']] },
  14: { t: ['washerwoman', 'ravenkeeper', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', ['slayer', 'virgin']], o: [['drunk', 'recluse']], m: ['poisoner', 'scarletwoman', 'spy'] },
  15: { t: ['washerwoman', 'investigator', 'chef', 'empath', 'fortuneteller', 'monk', 'undertaker', 'virgin', ['slayer', 'ravenkeeper']], o: ['drunk', ['saint', 'recluse']], m: ['poisoner', 'scarletwoman', 'spy'] },
}

/** 피로 물든 달 (7~12인) */
const BMR: Record<number, Tpl> = {
  7: { t: ['grandmother', 'sailor', 'chambermaid', 'innkeeper', ['gambler', 'gossip']], o: [], m: [['devilsadvocate', 'assassin']], d: [['zombuul', 'pukka']] },
  8: { t: ['grandmother', 'chambermaid', 'innkeeper', 'gambler', ['exorcist', 'tealady']], o: [['lunatic', 'tinker']], m: [['devilsadvocate', 'assassin']], d: [['shabaloth', 'pukka']] },
  9: { t: ['grandmother', 'sailor', 'chambermaid', 'gossip', ['minstrel', 'fool']], o: ['lunatic', ['tinker', 'moonchild']], m: ['godfather'], d: [['po', 'shabaloth']] },
  10: { t: ['grandmother', 'sailor', 'chambermaid', 'innkeeper', 'gambler', 'gossip', ['tealady', 'minstrel']], o: [], m: ['devilsadvocate', ['assassin', 'godfather']], d: [['shabaloth', 'po']] },
  11: { t: ['grandmother', 'sailor', 'chambermaid', 'innkeeper', 'gambler', 'gossip', ['tealady', 'minstrel']], o: ['lunatic'], m: ['devilsadvocate', ['assassin', 'godfather']], d: [['shabaloth', 'po']] },
  12: { t: ['grandmother', 'sailor', 'chambermaid', 'innkeeper', 'gambler', 'gossip', ['tealady', 'minstrel']], o: ['lunatic', ['tinker', 'moonchild']], m: ['devilsadvocate', ['assassin', 'godfather']], d: [['shabaloth', 'po']] },
}

/** 화단에 꽃피운 이단 (7~12인). 7인은 외지인이 없어 팡구가 못 쓰이므로 볼톡스. */
const SV: Record<number, Tpl> = {
  7: { t: ['clockmaker', 'flowergirl', 'sage', 'artist', ['seamstress', 'philosopher']], o: [], m: [['witch', 'eviltwin']], d: ['vortox'] },
  8: { t: ['clockmaker', 'dreamer', 'towncrier', 'artist', ['sage', 'seamstress']], o: [['klutz', 'barber']], m: [['witch', 'cerenovus']], d: ['fanggu'] },
  9: { t: ['clockmaker', 'flowergirl', 'towncrier', 'snakecharmer', 'sage'], o: ['klutz', ['barber', 'sweetheart']], m: [['witch', 'pithag']], d: [['fanggu', 'nodashii']] },
  10: { t: ['clockmaker', 'dreamer', 'flowergirl', 'towncrier', 'artist', 'seamstress', ['sage', 'juggler']], o: [], m: ['witch', ['cerenovus', 'eviltwin']], d: [['vortox', 'nodashii']] },
  11: { t: ['clockmaker', 'dreamer', 'flowergirl', 'towncrier', 'artist', 'seamstress', ['sage', 'juggler']], o: ['klutz'], m: ['witch', ['cerenovus', 'eviltwin']], d: [['vortox', 'nodashii']] },
  12: { t: ['clockmaker', 'dreamer', 'flowergirl', 'towncrier', 'artist', 'seamstress', ['sage', 'juggler']], o: ['klutz', ['sweetheart', 'barber']], m: ['witch', ['cerenovus', 'eviltwin']], d: [['vortox', 'nodashii']] },
}

const TEMPLATES: Record<string, Record<number, Tpl>> = { tb: TB, bmr: BMR, sv: SV }
const choose = (s: Slot) => (Array.isArray(s) ? s[Math.floor(Math.random() * s.length)] : s)

function templateBag(scriptId: string, n: number): string[] | null {
  const tpl = TEMPLATES[scriptId]?.[n]
  if (!tpl) return null
  let t = tpl.t.map(choose)
  let o = tpl.o.map(choose)
  const m = tpl.m.map(choose)
  const d = (tpl.d ?? ['imp']).map(choose)
  if (m.includes('baron')) {
    // 남작: 외지인 +2, 마을주민 -2 (공감인은 남기고 줄인다)
    const droppable = shuffle(t.filter((r) => r !== 'empath')).slice(0, 2)
    t = t.filter((r) => !droppable.includes(r))
    const pool = shuffle(['drunk', 'recluse', 'saint', 'butler'].filter((r) => !o.includes(r)))
    o = [...o, ...pool.slice(0, 2)]
  }
  return [...t, ...o, ...m, ...d]
}

/** 인원 수에 맞춰 직업을 배정. 추천 구성이 있는 시나리오·인원은 그 규칙으로, 아니면 인원표 안에서 무작위로. */
export function randomAssign(state: HostState): HostState {
  const n = Math.min(15, Math.max(5, state.players.length))
  let bag: string[] | null = state.players.length >= 5 ? templateBag(state.scriptId, n) : null
  if (!bag) {
    const [t, o, m, d] = DISTRIBUTION[n]
    const minions = pick(state.scriptId, 'minion', m)
    const baron = minions.includes('baron') ? 2 : 0
    bag = [
      ...pick(state.scriptId, 'townsfolk', Math.max(0, t - baron)),
      ...pick(state.scriptId, 'outsider', o + baron),
      ...minions,
      ...pick(state.scriptId, 'demon', d),
    ]
  }
  const shuffled = shuffle(bag)
  const players = state.players.map((p, i) => ({
    ...p,
    roleId: shuffled[i],
    shownRoleId: undefined,
    afflict: undefined,
    appear: undefined,
    herring: undefined,
    notes: undefined,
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
  const registered = normalizeAppear(withShown) // 스파이는 선으로, 점쟁이가 있으면 선한 사람 한 명이 악으로 보이게
  return { ...state, players: registered, bluffs: randomBluffs({ ...state, players: registered }) }
}

/**
 * 「선/악으로 보임」·「점쟁이에게 악마로 보임」 기본값 적용.
 * - 실제 진영과 같은 선/악 표시는 의미가 없어 지운다.
 * - 스파이는 모든 능력에 선으로 보인다.
 * - 점쟁이가 있으면 선한 사람(점쟁이 제외) 한 명이 **점쟁이에게만** 악마로 보인다 (공감인·요리사 등에는 영향 없음).
 * - 점쟁이가 없으면 그 표시를 지운다.
 * focus 를 주면(직업 하나를 바꾼 경우) 그 사람의 직업에 해당하는 규칙만 새로 적용해서, 방장이 직접 끈 표시를 되살리지 않는다.
 */
export function normalizeAppear(players: HostPlayer[], focus?: string): HostPlayer[] {
  const goodTeam = (p: HostPlayer) => !!p.roleId && !isEvil(ROLES[p.roleId].team)
  let next = players.map((p) => {
    if (!p.roleId) return p
    let q = p
    if (q.appear && q.appear === (goodTeam(q) ? 'good' : 'evil')) q = { ...q, appear: undefined }
    if (q.herring && !goodTeam(q)) q = { ...q, herring: undefined } // 레드 헤링은 선한 사람만
    return q
  })
  const changed = focus ? next.find((p) => p.id === focus) : undefined
  // 스파이 → 선으로 보임
  next = next.map((p) => (p.roleId === 'spy' && !p.appear && (!focus || changed?.id === p.id) ? { ...p, appear: 'good' as const } : p))
  // 점쟁이 → 선한 사람 한 명이 점쟁이에게 악마로 보임
  const ft = next.find((p) => p.roleId === 'fortuneteller')
  if (!ft) {
    next = next.map((p) => (p.herring ? { ...p, herring: undefined } : p))
  } else if (!focus || changed?.roleId === 'fortuneteller') {
    const has = next.some((p) => p.id !== ft.id && p.herring)
    if (!has) {
      const pool = next.filter((p) => p.id !== ft.id && goodTeam(p))
      if (pool.length) {
        const chosen = pool[Math.floor(Math.random() * pool.length)].id
        next = next.map((p) => (p.id === chosen ? { ...p, herring: true } : p))
      }
    }
  }
  return next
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
      notes: me.notes ?? [],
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
/** 지금이 몇 일차 낮/밤인지 (대기실에서 미리 설정한 정보는 1일차 밤으로 취급) */
export const effectivePhase = (s: HostState): { day: number; time: Time } =>
  s.phase === 'lobby' ? { day: 1, time: 'night' } : { day: s.day, time: s.time }

export const makeCode = () =>
  Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('')
export const peerIdOf = (code: string) => `botc-room-${code.toUpperCase()}`
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
