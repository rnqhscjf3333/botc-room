import { useRef, useState, type ReactNode } from 'react'
import { ClockLogo } from '../components'
import { Icon } from '../icons'

interface Slide {
  icon: ReactNode
  title: string
  lead: string
  points: string[]
}

const SLIDES: Slide[] = [
  {
    icon: <ClockLogo size={84} />,
    title: '시계탑에 흐른 피란?',
    lead: '작은 마을, 시계탑 아래에서 벌어지는 사회적 추리 게임이에요.',
    points: [
      '5~15명이 둘러앉아 하는 말과 거짓말의 게임',
      '마을 사람(선)은 악마를 찾아 처형하고, 악(하수인·악마)은 정체를 숨겨요',
      '진행을 맡는 「이야기꾼」이 한 명 있어서 모두가 게임에 집중할 수 있어요',
    ],
  },
  {
    icon: <Icon name="skull" size={72} className="intro-icon" />,
    title: '죽어도 탈락이 아니에요',
    lead: '마피아와 가장 큰 차이! 죽은 사람도 끝까지 게임에 남아요.',
    points: [
      '죽어도 토론에 계속 참여할 수 있어요',
      '죽은 사람은 평생 딱 한 번 쓸 수 있는 「유령 투표권」이 있어요',
      '"일찍 죽어서 구경만 하는" 시간이 없어요',
    ],
  },
  {
    icon: <Icon name="star" size={72} className="intro-icon" />,
    title: '모두가 고유 능력을 가져요',
    lead: '마피아의 "시민 / 마피아 / 경찰"처럼 몇 개의 역할이 아니라, 수십 종류의 직업이 있어요.',
    points: [
      '거의 모든 플레이어가 서로 다른 능력을 가져요',
      '밤마다 이야기꾼이 깨워 정보를 주거나 능력을 쓰게 해요',
      '시나리오에 따라 쓰이는 직업이 달라서 매 판이 새로워요',
    ],
  },
  {
    icon: <Icon name="users" size={72} className="intro-icon" />,
    title: '정보가 틀릴 수도 있어요',
    lead: '중독, 취함, 악마의 거짓말… 선한 편의 정보도 믿을 수 없을 때가 있어요.',
    points: [
      '자기가 선한 직업이라고 믿는 주정뱅이 같은 직업도 있어요',
      '악 팀은 서로 정체를 알고, 악마는 "이번 판에 없는 직업 3개(블러프)"를 받아 연기에 써요',
      '무엇을 믿을지 판단하는 것이 핵심이에요',
    ],
  },
  {
    icon: <Icon name="scale" size={72} className="intro-icon" />,
    title: '낮에는 토론, 밤에는 능력',
    lead: '낮에는 자유롭게 대화하고 지목·처형하고, 밤에는 각자 조용히 능력을 써요.',
    points: [
      '낮: 자유 토론, 비공개 대화, 의심되는 사람 지목, 처형 투표',
      '밤: 이야기꾼이 한 명씩 깨워 능력을 쓰게 해요',
      '선의 승리: 악마를 처형 / 악의 승리: 생존자를 아주 적게 만들기',
    ],
  },
  {
    icon: <Icon name="phone" size={72} className="intro-icon" />,
    title: '이 앱은 이렇게 써요',
    lead: '이야기꾼은 노트북이나 태블릿, 참가자는 폰으로 같이 즐겨요.',
    points: [
      '이야기꾼이 방을 만들고 QR 또는 코드로 참가자를 초대해요',
      '내 폰에서 내 직업 카드를 뒤집어 확인하고, 좌석과 직업 목록도 볼 수 있어요',
      '인터넷이 불안하면 오프라인 모드로 한 기기를 돌려가며 확인해요',
    ],
  },
]

export default function IntroScreen({ onBack }: { onBack: () => void }) {
  const [i, setI] = useState(0)
  const touch = useRef<number | null>(null)
  const last = SLIDES.length - 1
  const go = (n: number) => setI(Math.max(0, Math.min(last, n)))

  return (
    <main
      className="page narrow intro"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return
        const dx = e.changedTouches[0].clientX - touch.current
        if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1))
        touch.current = null
      }}
    >
      <header className="host-head">
        <span className="muted small">
          {i + 1} / {SLIDES.length}
        </span>
        <button className="btn small" onClick={onBack}>
          <Icon name="x" size={14} /> 닫기
        </button>
      </header>

      <div className="slides">
        <div className="slides-track" style={{ transform: `translateX(-${i * 100}%)` }}>
          {SLIDES.map((s, k) => (
            <section key={k} className="slide" aria-hidden={k !== i}>
              <div className="slide-icon">{s.icon}</div>
              <h2>{s.title}</h2>
              <p className="slide-lead">{s.lead}</p>
              <ul>
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <div className="dots">
        {SLIDES.map((_, k) => (
          <span key={k} className={k === i ? 'on' : ''} onClick={() => go(k)} />
        ))}
      </div>
      <div className="row">
        <button className="btn" style={{ flex: 1 }} onClick={() => go(i - 1)} disabled={i === 0}>
          <Icon name="chevronLeft" /> 이전
        </button>
        {i < last ? (
          <button className="btn primary" style={{ flex: 1 }} onClick={() => go(i + 1)}>
            다음 <Icon name="chevronRight" />
          </button>
        ) : (
          <button className="btn primary" style={{ flex: 1 }} onClick={onBack}>
            시작하기
          </button>
        )}
      </div>
    </main>
  )
}
