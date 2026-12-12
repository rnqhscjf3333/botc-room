import { useId } from 'react'
import { phaseLabel } from '../lib/events'
import { Icon } from '../icons'
import { ROLES, TEAM_LABEL } from '../data/roles'
import type { PlayerView } from '../lib/game'
import { ClockLogo, RoleIcon } from '../components'

/** 내 직업 카드(뒤집기 애니메이션) + 개인 메시지 + 악 팀 정보. 온라인 플레이어/오프라인 토큰 확인 공용. */
export default function RoleCardPanel({
  view,
  shown,
  onToggle,
}: {
  view: PlayerView
  shown: boolean
  onToggle: () => void
}) {
  const role = view.me.roleId ? ROLES[view.me.roleId] : undefined
  const flipped = shown && !!role
  const pid = 'tok' + useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <>
      {!view.me.alive && (
        <div className="notice dead">
          <Icon name="skull" /> 사망했습니다 (토론에는 계속 참여할 수 있어요)
          <br />
          <b>유령 투표권: {view.me.ghostVoteUsed ? '사용함' : '사용 가능 (1회)'}</b>
        </div>
      )}

      {/* 실제 토큰처럼 둥근 원형 — 탭하면 뒤집혀서 직업이 보인다 */}
      <div
        className={`token-flip ${flipped ? 'flipped' : ''}`}
        onClick={onToggle}
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={flipped ? '내 직업 가리기' : '내 직업 확인'}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onToggle()}
      >
        <div className="tf-inner">
          <div className="tf-face tf-front">
            <ClockLogo size={88} />
            <span>탭해서 확인</span>
          </div>
          <div className={`tf-face tf-back ${role ? role.team : ''}`}>
            {role && (
              <>
                <RoleIcon id={role.id} size={160} />
                <svg className="tf-text" viewBox="0 0 200 200" aria-hidden="true">
                  <defs>
                    <path id={`${pid}-top`} d="M 30 100 A 70 70 0 0 1 170 100" />
                    <path id={`${pid}-bot`} d="M 22 100 A 78 78 0 0 0 178 100" />
                  </defs>
                  <text className="tf-team">
                    <textPath href={`#${pid}-top`} startOffset="50%" textAnchor="middle">
                      {TEAM_LABEL[role.team]}
                    </textPath>
                  </text>
                  <text className="tf-name" style={{ fontSize: role.ko.length > 5 ? 15 : 18 }}>
                    <textPath href={`#${pid}-bot`} startOffset="50%" textAnchor="middle">
                      {role.ko}
                    </textPath>
                  </text>
                </svg>
              </>
            )}
          </div>
        </div>
      </div>

      {flipped && role ? (
        <section className={`card token-info ${role.team}`}>
          <h2 className="role-name">{role.ko}</h2>
          <div className="muted small">{role.en}</div>
          <p className="ability">{role.ability}</p>
          <p className="muted small">토큰을 탭하면 가려져요</p>
        </section>
      ) : (
        <p className="muted small center">주변 사람이 못 보게 조심하세요. 다시 탭하면 가려져요.</p>
      )}

      {shown && (view.me.notes.length > 0 || view.me.message) && (
        <section className="card message">
          <h3>
            <Icon name="mail" /> 이야기꾼의 메시지
          </h3>
          {view.me.notes.length > 0 ? (
            <ul className="notes">
              {[...view.me.notes].reverse().map((n, i) => (
                <li key={i}>
                  <span className="note-when">
                    <Icon name={n.time === 'night' ? 'moon' : 'sun'} size={13} /> {phaseLabel(n.day, n.time)}
                  </span>
                  <p>{n.text}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>{view.me.message}</p>
          )}
        </section>
      )}

      {shown && view.evil && (
        <section className="card evil">
          <h3>
            <Icon name="evil" /> 악 팀 정보
          </h3>
          {view.evil.mates.length > 0 ? (
            <ul className="plain">
              {view.evil.mates.map((m) => (
                <li key={m.name} className="mate">
                  <RoleIcon id={m.roleId} size={40} />
                  <b>{m.name}</b>
                  <span className={`badge ${ROLES[m.roleId].team}`}>{ROLES[m.roleId].ko}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">동료가 없습니다.</p>
          )}
          {view.evil.bluffs.length > 0 && (
            <>
              <h3>미지정 직업 (블러프)</h3>
              <p className="muted small">이 세 직업은 이번 게임에 없는 선한 직업이에요. 연기에 활용하세요.</p>
              <ul className="bluffs">
                {view.evil.bluffs.map((b) => (
                  <li key={b} className="bluff">
                    <RoleIcon id={b} size={48} />
                    <div>
                      <span className={`badge ${ROLES[b].team}`}>{ROLES[b].ko}</span>
                      <div className="bluff-ability">{ROLES[b].ability}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  )
}
