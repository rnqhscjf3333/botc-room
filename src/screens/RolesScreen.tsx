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
  // 진영별 카드 크기가 같도록, 가장 많은 진영의 인원수를 열 수로 쓴다 (한 줄에 다 들어감)
  const cols = Math.max(...TEAMS.map((t) => script.roles.filter((r) => ROLES[r].team === t).length))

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

      {TEAMS.map((t) => {
        const list = script.roles.filter((r) => ROLES[r].team === t)
        if (!list.length) return null
        return (
          <section key={t} className="fade-in">
            <h3 className={`grid-title ${t}`}>
              {TEAM_LABEL[t]} ({list.length})
            </h3>
            <div className="rc-grid fit" style={{ ['--n' as string]: cols }}>
              {list.map((r) => (
                <RoleCard key={r} id={r} onClick={() => setDetail(r)} />
              ))}
            </div>
          </section>
        )
      })}

      {detail && <RoleDetail id={detail} onClose={() => setDetail(null)} />}
    </main>
  )
}
