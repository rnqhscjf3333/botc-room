import { ROLES } from '../data/roles'
import type { HostState } from './game'

// 밤 행동 순서 (공식 밤 순서표 기준으로 정리한 것. 기억에 의존해 옮겼으니 룰북과 다르면 아래 배열을 고치세요)
// 'minion-info' / 'demon-info' 는 악 팀에게 서로의 정체·블러프를 알려주는 단계입니다.
const FIRST_NIGHT = [
  'philosopher', 'lunatic', 'minion-info', 'demon-info', 'sailor', 'poisoner', 'spy', 'courtier', 'snakecharmer',
  'godfather', 'devilsadvocate', 'eviltwin', 'witch', 'cerenovus', 'pukka', 'washerwoman', 'librarian',
  'investigator', 'clockmaker', 'chef', 'empath', 'fortuneteller', 'butler', 'grandmother', 'dreamer',
  'seamstress', 'chambermaid', 'mathematician',
]
const OTHER_NIGHTS = [
  'philosopher', 'sailor', 'poisoner', 'monk', 'spy', 'courtier', 'innkeeper', 'gambler', 'devilsadvocate',
  'witch', 'cerenovus', 'pithag', 'scarletwoman', 'lunatic', 'exorcist', 'imp', 'zombuul', 'pukka', 'shabaloth',
  'po', 'fanggu', 'vigormortis', 'nodashii', 'vortox', 'assassin', 'godfather', 'gossip', 'barber', 'sweetheart',
  'sage', 'professor', 'tinker', 'moonchild', 'grandmother', 'ravenkeeper', 'empath', 'fortuneteller',
  'undertaker', 'dreamer', 'snakecharmer', 'mathematician', 'flowergirl', 'towncrier', 'oracle', 'seamstress',
  'juggler', 'butler', 'chambermaid',
]
/** 낮에 쓰는 능력 (이야기꾼이 잊지 않도록 알려주는 용도) */
const DAY = ['juggler', 'gossip', 'savant', 'artist', 'slayer']
const DAY_FIRST_ONLY = new Set(['juggler'])
/** 죽어야 발동하는 능력: 이번 밤에 사망했을 때만 표시 */
const ON_DEATH = new Set(['ravenkeeper', 'sage', 'moonchild', 'tinker'])
/** 첫날 밤 정보가 있는 직업만 첫밤 목록에 있고, 낮 능력은 별도 */

export interface AgendaItem {
  key: string
  special?: 'evil-info'
  pid?: string
  roleId?: string
  done: boolean
  skipped: boolean
  note?: string
}

export const checkKey = (day: number, time: string, id: string) => `${day}-${time}-${id}`

/** 지금(또는 로비의 첫날 밤) 이야기꾼이 처리해야 할 능력 목록을 순서대로 만든다. */
export function buildAgenda(state: HostState, kind: 'night' | 'day'): AgendaItem[] {
  const lobby = state.phase === 'lobby'
  const day = lobby ? 1 : state.day
  const first = day === 1
  const order = kind === 'day' ? DAY.filter((r) => !DAY_FIRST_ONLY.has(r) || first) : first ? FIRST_NIGHT : OTHER_NIGHTS
  const checks = new Set(state.checks ?? [])
  const items: AgendaItem[] = []

  const diedTonight = (pid: string) =>
    state.events.some((e) => e.kind === 'death' && e.day === day && e.time === 'night' && e.targetIds.includes(pid))

  for (const id of order) {
    if (id === 'minion-info' || id === 'demon-info') {
      if (id === 'demon-info') continue // 한 항목으로 합침
      const key = checkKey(day, 'night', 'evil-info')
      if (state.players.some((p) => p.roleId && ROLES[p.roleId].team === 'minion'))
        items.push({ key, special: 'evil-info', done: state.revealEvil, skipped: checks.has(key) })
      continue
    }
    for (const p of state.players) {
      const acting = p.shownRoleId ?? p.roleId // 주정뱅이 등은 믿고 있는 직업으로 깨운다
      if (acting !== id) continue
      if (ON_DEATH.has(id)) {
        if (kind === 'night' && !diedTonight(p.id)) continue
      } else if (!p.alive) continue
      const key = checkKey(day, kind === 'night' ? 'night' : 'day', p.id)
      const done = state.events.some(
        (e) => e.kind === 'ability' && e.actorId === p.id && e.day === day && e.time === (kind === 'night' ? 'night' : 'day'),
      )
      items.push({
        key,
        pid: p.id,
        roleId: id,
        done,
        skipped: checks.has(key),
        note: p.roleId !== acting ? `실제 직업: ${ROLES[p.roleId!]?.ko}` : undefined,
      })
    }
  }
  return items
}
