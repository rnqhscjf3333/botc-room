import { ROLES, isEvil, type Team } from '../data/roles'
import type { HostPlayer, HostState } from './game'

/** 두 명 중 한 명의 직업을 알려주는 정보 능력 */
export const PAIR_INFO: Record<string, Team> = { washerwoman: 'townsfolk', librarian: 'outsider', investigator: 'minion' }
/** 숫자를 알려주는 정보 능력 (자동 계산) */
export const COUNT_INFO = new Set(['chef', 'empath'])
export const hasAuto = (id: string) => id in PAIR_INFO || COUNT_INFO.has(id)

const TEAM_WORD: Record<Team, string> = { townsfolk: '마을주민', outsider: '외지인', minion: '하수인', demon: '악마' }

export function pairText(roleId: string, names: string[], shown: string | null): string {
  const team = PAIR_INFO[roleId]
  if (!shown) return `이번 게임에는 ${TEAM_WORD[team]}이(가) 없습니다.`
  return `${names.join(', ')} 중 한 명은 ${TEAM_WORD[team]} [${ROLES[shown].ko}]입니다.`
}

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]

/** 정보 능력 자동 생성: 진짜 대상 1명 + 가짜 1명을 골라 섞는다. */
export function autoPair(state: HostState, actorId: string, roleId: string) {
  const team = PAIR_INFO[roleId]
  const others = state.players.filter((p) => p.id !== actorId && p.roleId)
  const real = others.filter((p) => ROLES[p.roleId!].team === team)
  if (real.length === 0 || others.length < 2) return { targets: [] as string[], shown: null as string | null }
  const truth = pick(real)
  const decoyPool = others.filter((p) => p.id !== truth.id && ROLES[p.roleId!].team !== team)
  const decoy = pick(decoyPool.length ? decoyPool : others.filter((p) => p.id !== truth.id))
  const targets = Math.random() < 0.5 ? [truth.id, decoy.id] : [decoy.id, truth.id]
  return { targets, shown: truth.roleId! }
}

// 「선/악으로 보임」 상태가 있으면 실제 진영보다 그것을 우선한다 (스파이·은둔자 등)
const evil = (p: HostPlayer) => (p.appear ? p.appear === 'evil' : !!p.roleId && isEvil(ROLES[p.roleId].team))

/** 요리사: 이웃한 악 플레이어 쌍의 수 / 공감능력자: 살아있는 양쪽 이웃 중 악의 수 */
export function countInfo(state: HostState, actorId: string, roleId: string): string {
  const ps = state.players
  const n = ps.length
  if (roleId === 'chef') {
    let pairs = 0
    for (let i = 0; i < n; i++) if (evil(ps[i]) && evil(ps[(i + 1) % n]) && n > 2) pairs++
    return `이웃한 악 플레이어는 ${pairs}쌍입니다.`
  }
  const i = ps.findIndex((p) => p.id === actorId)
  const side = (d: 1 | -1) => {
    for (let k = 1; k < n; k++) {
      const q = ps[(i + d * k + n * n) % n]
      if (q.alive) return q
    }
    return null
  }
  const l = side(-1)
  const r = side(1)
  const list = l && r && l.id === r.id ? [l] : [l, r].filter(Boolean)
  return `살아있는 이웃 중 악 플레이어는 ${(list as HostPlayer[]).filter(evil).length}명입니다.`
}
