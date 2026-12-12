import { ROLES } from '../data/roles'
import type { ChatMsg, GameEvent, HostPlayer, HostState, Time } from './game'

export const phaseLabel = (day: number, time: Time) => `${day}일차 ${time === 'night' ? '밤' : '낮'}`
export const phaseKey = (day: number, time: Time) => `${day}-${time}`

export type AbilityKind = 'kill' | 'protect' | 'poison' | 'info' | 'other'

const KIND_OF: Record<string, AbilityKind> = {}
const mark = (k: AbilityKind, ...ids: string[]) => ids.forEach((i) => (KIND_OF[i] = k))
mark('kill', 'imp', 'zombuul', 'shabaloth', 'po', 'fanggu', 'vigormortis', 'nodashii', 'vortox', 'godfather', 'assassin', 'slayer', 'gambler', 'moonchild', 'klutz')
mark('protect', 'monk', 'innkeeper', 'devilsadvocate', 'exorcist', 'tealady', 'soldier', 'pacifist', 'fool')
mark('poison', 'poisoner', 'pukka', 'witch', 'cerenovus', 'courtier', 'sailor', 'philosopher', 'minstrel')
mark('other', 'pithag', 'snakecharmer', 'professor', 'barber', 'goon', 'mastermind')
/** 능력 종류 → 화살표 모양/색을 정한다. 표에 없으면 마을주민은 정보, 나머지는 기타. */
export const abilityKind = (roleId?: string): AbilityKind => {
  if (!roleId) return 'other'
  return KIND_OF[roleId] ?? (ROLES[roleId]?.team === 'townsfolk' ? 'info' : 'other')
}
export const KIND_GLYPH: Record<AbilityKind, string> = { kill: '🗡', protect: '🛡', poison: '☠', info: '👁', other: '✨' }
export const KIND_LABEL: Record<AbilityKind, string> = { kill: '살해', protect: '방어', poison: '중독·저주·취함', info: '정보 확인', other: '기타 능력' }
/** 이벤트 → 화살표 종류 (지목/사망/부활 또는 능력 종류) */
export const arrowKindOf = (e: GameEvent): 'nominate' | 'death' | 'revive' | AbilityKind =>
  e.kind === 'ability' ? abilityKind(e.roleId) : (e.kind as 'nominate' | 'death' | 'revive')

const CAUSE: Record<NonNullable<GameEvent['cause']>, string> = {
  execution: '처형',
  night: '밤에 사망',
  other: '사망',
}

export function describeEvent(e: GameEvent, players: HostPlayer[]): string {
  const nm = (id?: string) => players.find((p) => p.id === id)?.name ?? '(나간 플레이어)'
  const targets = e.targetIds.map(nm).join(', ')
  switch (e.kind) {
    case 'phase':
      return `${phaseLabel(e.day, e.time)} 시작`
    case 'nominate':
      return `👉 ${nm(e.actorId)} → ${targets} 지목${e.voterIds ? ` · 🗳 ${e.voterIds.length}표` : ''}`
    case 'ability': {
      const r = e.roleId ? ROLES[e.roleId]?.ko : ''
      return `${KIND_GLYPH[abilityKind(e.roleId)]} ${nm(e.actorId)}(${r}) 능력${targets ? ` → ${targets}` : ' 사용'}`
    }
    case 'death':
      return `💀 ${targets} ${CAUSE[e.cause ?? 'other']}`
    case 'revive':
      return `♻ ${targets} 부활`
  }
}

export type Step =
  | { type: 'event'; ev: GameEvent; day: number; time: Time; ts: number }
  | { type: 'chat'; msg: ChatMsg; pid: string; day: number; time: Time; ts: number }

/** 이벤트와 대화를 시간순으로 합친 재생용 단계 목록 */
export function buildSteps(state: HostState): Step[] {
  const steps: Step[] = state.events.map((ev) => ({ type: 'event', ev, day: ev.day, time: ev.time, ts: ev.ts }))
  for (const [pid, list] of Object.entries(state.chats)) {
    for (const msg of list) if (msg.day > 0) steps.push({ type: 'chat', msg, pid, day: msg.day, time: msg.time, ts: msg.ts })
  }
  return steps.sort((a, b) => a.ts - b.ts)
}
