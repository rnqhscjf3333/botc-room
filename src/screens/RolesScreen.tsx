import { Icon } from '../icons'
import { useState } from 'react'
import { ROLES, SCRIPTS, TEAM_LABEL, type Team } from '../data/roles'
import { RoleCard, RoleDetail } from '../components'

const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']

/** 시나리오별 캐릭터 목록. 카드를 누르면 자세한 설명 모달. */
export default function RolesScreen({ onBack }: { onBack: () => void }) {
  const [sid, setSid] = useState(SCRIPTS[0].id)
  const [detail, setDetail] = useState<string | null>(null)
  const script = SCRIPTS.find((s) => s.id === sid)!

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

      {/* 진영은 줄을 나누지 않고 한 흐름으로 이어 붙이고, 카드 윗선 색으로 구분한다 */}
      <div className="legend roles-legend">
        {TEAMS.map((t) => {
          const n = script.roles.filter((r) => ROLES[r].team === t).length
          return n ? (
            <span key={t}>
              <i className={`team-dot ${t}`} />
              {TEAM_LABEL[t]} {n}
            </span>
          ) : null
        })}
      </div>
      <div className="rc-grid fit flow fade-in" key={sid}>
        {TEAMS.flatMap((t) => script.roles.filter((r) => ROLES[r].team === t)).map((r) => (
          <RoleCard key={r} id={r} onClick={() => setDetail(r)} />
        ))}
      </div>

      {detail && <RoleDetail id={detail} onClose={() => setDetail(null)} />}
    </main>
  )
}
