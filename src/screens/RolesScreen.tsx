import { Icon } from '../icons'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { ROLES, SCRIPTS, TEAM_LABEL, type Team } from '../data/roles'
import { RoleCard, RoleDetail } from '../components'

const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']

const GAP = 6 // 카드 사이
const GROUP_GAP = 22 // 진영 사이(조금 더 띄움)

type Group = { team: Team; ids: string[] }

/** 요소의 가로 폭을 따라간다 */
function useWidth(ref: RefObject<HTMLElement | null>) {
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setW(el.clientWidth)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

/**
 * 진영을 순서대로 줄에 채운다.
 * - 한 줄에 들어가면(진영 사이 간격 포함) 앞 진영 뒤에 이어 붙이고, 안 들어가면 그 진영을 통째로 다음 줄로 보낸다.
 * - 한 진영만으로 한 줄을 넘으면 그 진영만 여러 줄로 나눈다.
 */
function packRows(groups: Group[], width: number): { rows: Group[][]; cw: number } {
  const minW = width < 740 ? 74 : 104
  const cols = Math.max(1, Math.floor((width + GAP) / (minW + GAP)))
  const cw = width > 0 ? Math.floor((width - (cols - 1) * GAP) / cols) : minW
  const span = (n: number) => n * cw + (n - 1) * GAP // n장이 차지하는 폭
  const rows: Group[][] = [[]]
  let used = 0 // 현재 줄에서 쓴 폭
  for (const g of groups) {
    if (g.ids.length > cols) {
      // 한 줄보다 긴 진영: 새 줄에서 시작해 줄 단위로 자른다
      if (rows[rows.length - 1].length) rows.push([])
      for (let i = 0; i < g.ids.length; i += cols) {
        if (i > 0) rows.push([])
        rows[rows.length - 1].push({ team: g.team, ids: g.ids.slice(i, i + cols) })
      }
      const last = rows[rows.length - 1]
      used = span(last[last.length - 1].ids.length)
      continue
    }
    const need = span(g.ids.length)
    const cur = rows[rows.length - 1]
    if (cur.length && used + GROUP_GAP + need > width) {
      rows.push([])
      used = 0
    }
    const row = rows[rows.length - 1]
    used += row.length ? GROUP_GAP + need : need
    row.push(g)
  }
  return { rows: rows.filter((r) => r.length), cw }
}

/** 시나리오별 캐릭터 목록. 카드를 누르면 자세한 설명 모달. */
export default function RolesScreen({ onBack }: { onBack: () => void }) {
  const [sid, setSid] = useState(SCRIPTS[0].id)
  const [detail, setDetail] = useState<string | null>(null)
  const script = SCRIPTS.find((s) => s.id === sid)!
  const box = useRef<HTMLDivElement>(null)
  const width = useWidth(box)
  const groups = TEAMS.map((t) => ({ team: t, ids: script.roles.filter((r) => ROLES[r].team === t) })).filter((g) => g.ids.length)
  const { rows, cw } = packRows(groups, width)

  return (
    <main className="page wide">
      <header className="host-head">
        <h1 style={{ fontSize: '1.4rem' }}>
          <Icon name="book" size={22} /> 캐릭터 목록
        </h1>
        <button className="btn small" onClick={onBack}>
          <Icon name="arrowLeft" /> 처음으로
        </button>
      </header>

      <div className="chips">
        {SCRIPTS.map((s) => (
          <button key={s.id} className={`chip ${s.id === sid ? 'on' : ''}`} onClick={() => setSid(s.id)}>
            {s.name.replace(/ \(.*\)/, '')}
          </button>
        ))}
      </div>
      <p className="muted small">{script.name} · 카드를 누르면 자세한 설명이 나와요.</p>

      {/* 진영별로 묶어서, 한 줄에 다 들어가면 이어 붙이고 안 들어가면 그 진영을 통째로 다음 줄로 보낸다 */}
      <div className="legend roles-legend">
        {groups.map((g) => (
          <span key={g.team}>
            <i className={`team-dot ${g.team}`} />
            {TEAM_LABEL[g.team]} {g.ids.length}
          </span>
        ))}
      </div>
      <div className="role-rows fit" ref={box}>
        {rows.map((row, ri) => (
          <div className="role-row fade-in" key={`${sid}-${ri}`}>
            {row.map((g, gi) => (
              <div className="role-group" key={gi}>
                {g.ids.map((r) => (
                  <div key={r} className="role-slot" style={{ width: cw }}>
                    <RoleCard id={r} onClick={() => setDetail(r)} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>

      {detail && <RoleDetail id={detail} onClose={() => setDetail(null)} />}
    </main>
  )
}
