// 역할/시나리오 데이터. 한글 이름·능력 문구와 시나리오 이름은 botc.vnamu.com(커스텀 시계탑) 캐릭터 도감 기준.
// 능력 문구의 '*' 는 '첫날 밤 제외' 표기. (공식 아이콘은 저작권 때문에 포함하지 않고 팀 색상 배지로 대체)

import { EASY } from './easy'

export type Team = 'townsfolk' | 'outsider' | 'minion' | 'demon'

export interface Role {
  official: string // 공식(커뮤니티) 번역 원문
  id: string
  ko: string
  en: string
  team: Team
  ability: string
}

export interface Script {
  id: string
  name: string
  roles: string[]
}

export const TEAM_LABEL: Record<Team, string> = {
  townsfolk: '마을주민',
  outsider: '외지인',
  minion: '하수인',
  demon: '악마',
}

export const isEvil = (t: Team) => t === 'minion' || t === 'demon'

type Row = [id: string, ko: string, en: string, team: Team, ability: string]
const T: Team = 'townsfolk'
const O: Team = 'outsider'
const M: Team = 'minion'
const D: Team = 'demon'

const rows: Row[] = [
  // ───── Trouble Brewing ─────
  ['washerwoman', '세탁부', 'Washerwoman', T, '게임 시작 시, 플레이어 2명 중 1명이 특정 마을주민임을 알게 됩니다.'],
  ['librarian', '사서', 'Librarian', T, '게임 시작 시, 플레이어 2명 중 1명이 특정 외지인임을 (또는 게임에 참여하는 외지인이 없음을) 알게 됩니다.'],
  ['investigator', '수사관', 'Investigator', T, '게임 시작 시, 플레이어 2명 중 1명이 특정 하수인임을 알게 됩니다.'],
  ['chef', '요리사', 'Chef', T, '게임 시작 시, 서로 이웃하게 앉은 악한 플레이어 몇 쌍 있는지 알게 됩니다.'],
  ['empath', '초공감자', 'Empath', T, '매일 밤, 이웃 생존자 2명 중 몇 명이나 악한지를 알게 됩니다.'],
  ['fortuneteller', '점쟁이', 'Fortune Teller', T, '매일 밤, 플레이어 2명을 선택합니다: 그중 악마가 있는지 알게 됩니다. 단, 선한 플레이어 중 1명이 당신에게는 악마로 위장되어 보입니다.'],
  ['undertaker', '장의사', 'Undertaker', T, '매일 밤*, 오늘 낮에 처형으로 사망한 플레이어의 캐릭터를 알게 됩니다.'],
  ['monk', '수도사', 'Monk', T, '매일 밤*, (당신을 제외하고) 플레이어 1명을 선택합니다: 그는 오늘 밤 악마로부터 안전합니다.'],
  ['ravenkeeper', '까마귀지기', 'Ravenkeeper', T, '밤에 사망하면, 깨어나서 플레이어 1명을 선택합니다: 그의 캐릭터를 알게 됩니다.'],
  ['virgin', '성결자', 'Virgin', T, '처음으로 지목당했을 때, 당신을 지목한 플레이어가 마을주민이라면, 그는 즉시 처형당합니다.'],
  ['slayer', '처단자', 'Slayer', T, '게임당 1번, 낮 동안, 공개적으로 플레이어 1명을 선택합니다: 그가 악마면 그는 사망합니다.'],
  ['soldier', '군인', 'Soldier', T, '악마로부터 안전합니다.'],
  ['mayor', '시장', 'Mayor', T, '3명만 생존한 상황에서 처형이 일어나지 않았다면, 당신이 속한 팀이 승리합니다. 밤에 사망하면, 그 대신 다른 플레이어 1명이 사망할 수도 있습니다.'],
  ['butler', '집사', 'Butler', O, '매일 밤, (당신을 제외하고) 플레이어 1명을 선택합니다: 다음 날, 그가 투표에 참여한 경우에만 당신도 투표에 참여할 수 있습니다.'],
  ['drunk', '주정뱅이', 'Drunk', O, '당신은 자신이 주정뱅이라는 사실을 모릅니다. 대신 다른 마을주민 캐릭터라고 착각하지만, 사실은 주정뱅이입니다.'],
  ['recluse', '은둔자', 'Recluse', O, '당신은 악한 팀 소속의 하수인 또는 악마로 위장될 수도 있습니다(사망한 상태더라도).'],
  ['saint', '성자', 'Saint', O, '당신이 처형으로 사망하면, 당신이 속한 팀이 패배합니다.'],
  ['poisoner', '독살범', 'Poisoner', M, '매일 밤, 플레이어 1명을 선택합니다: 그는 황혼까지 중독됩니다.'],
  ['spy', '첩자', 'Spy', M, '매일 밤, 마도서를 확인해 봅니다. 당신은 선한 팀 소속의 특정 마을주민 또는 외지인으로 위장될 수도 있습니다(사망한 상태더라도).'],
  ['scarletwoman', '탕녀', 'Scarlet Woman', M, '플레이어가 5명 이상(여행자는 세지 않음) 생존해 있는 상황에서 악마가 사망하면, 당신이 악마가 됩니다.'],
  ['baron', '남작', 'Baron', M, '외지인이 추가로 게임에 참여합니다. [외지인 +2명]'],
  ['imp', '임프', 'Imp', D, '매일 밤*, 플레이어 1명을 선택합니다: 그는 사망합니다. 이 방법으로 자결하면, 하수인 1명이 임프가 됩니다.'],

  // ───── Bad Moon Rising ─────
  ['grandmother', '할머니', 'Grandmother', T, '게임 시작 시, 선한 플레이어 1명과 그의 캐릭터를 알게 됩니다. 악마가 그 플레이어를 죽이면, 당신도 사망합니다.'],
  ['sailor', '선원', 'Sailor', T, '매일 밤, 생존한 플레이어 1명을 선택합니다: 당신과 그중 1명은 황혼까지 취합니다. 당신은 사망할 수 없습니다.'],
  ['chambermaid', '객실 청소부', 'Chambermaid', T, '매일 밤, (당신을 제외하고) 생존한 플레이어 2명을 선택합니다: 그중 몇 명이 오늘 밤 자기 능력으로 인해 자신이 깨어났는지 알게 됩니다.'],
  ['exorcist', '구마사제', 'Exorcist', T, '매일 밤*, (지난밤에 선택하지 않았던) 플레이어 1명을 선택합니다: 악마가 선택된다면 그 악마는 당신의 정체를 알게 되지만 오늘 밤 깨지 않습니다.'],
  ['innkeeper', '여관 주인', 'Innkeeper', T, '매일 밤*, 플레이어 2명을 선택합니다: 이들은 오늘 밤 사망할 수 없으나, 그중 1명은 황혼까지 취합니다.'],
  ['gambler', '도박사', 'Gambler', T, '매일 밤*, 플레이어 1명을 선택하고 그의 캐릭터를 추측합니다: 추측이 틀리면, 당신은 사망합니다.'],
  ['gossip', '험담꾼', 'Gossip', T, '매일 낮, 당신은 공개 발언을 할 수 있습니다. 오늘 밤, 그 발언이 사실이었다면 플레이어 1명이 사망합니다.'],
  ['courtier', '궁정대신', 'Courtier', T, '게임당 1번, 밤에, 캐릭터 1명을 선택합니다: 그 플레이어는 3일 밤낮 동안 취합니다.'],
  ['professor', '교수', 'Professor', T, '게임당 1번, 밤*에, 사망한 플레이어 1명을 선택합니다: 그 플레이어가 마을주민이라면, 그 플레이어는 부활합니다.'],
  ['minstrel', '음유시인', 'Minstrel', T, '하수인 1명이 처형으로 사망하면, (여행자를 제외하고) 다른 모든 플레이어는 다음 날 황혼까지 취합니다.'],
  ['tealady', '찻집 여인', 'Tea Lady', T, '이웃 생존자 2명이 모두 선한 플레이어라면, 이들은 사망할 수 없습니다.'],
  ['pacifist', '평화주의자', 'Pacifist', T, '처형당한 선한 플레이어는 사망하지 않을 수도 있습니다.'],
  ['fool', '어릿광대', 'Fool', T, '처음으로 사망할 때, 사망하지 않습니다.'],
  ['goon', '건달', 'Goon', O, '매일 밤, 자기 능력으로 당신을 선택하는 첫 플레이어는 황혼까지 취합니다. 당신은 그 플레이어가 소속한 팀이 됩니다.'],
  ['lunatic', '미치광이', 'Lunatic', O, '당신은 악마가 아니지만, 악마라고 착각합니다. 악마는 당신이 누구인지 알고, 밤에 당신이 누구를 선택하는지 알게 됩니다.'],
  ['tinker', '땜장이', 'Tinker', O, '당신은 언제든지 돌연 사망할 수도 있습니다.'],
  ['moonchild', '달의 자손', 'Moonchild', O, '당신이 사망했음을 알게 될 때, 생존한 플레이어 1명을 공개적으로 선택합니다. 그가 선한 플레이어라면, 오늘 밤 그는 사망합니다.'],
  ['godfather', '대부', 'Godfather', M, '게임 시작 시, 어느 외지인이 게임에 참여하는지 알게 됩니다. 낮에 외지인이 1명 사망하면, 그날 밤에 플레이어 1명을 선택합니다: 그는 사망합니다. [외지인 -1명 또는 +1명]'],
  ['devilsadvocate', '악마의 변호사', 'Devil\'s Advocate', M, '매일 밤, (지난밤에 선택하지 않았던) 생존한 플레이어 1명을 선택합니다: 그 플레이어가 내일 처형당하면, 그는 사망하지 않습니다.'],
  ['assassin', '암살자', 'Assassin', M, '게임당 1번, 밤*에, 플레이어 1명을 선택합니다: 그는 이유불문 사망합니다.'],
  ['mastermind', '주모자', 'Mastermind', M, '악마가 처형으로 사망하면(게임 종료 조건), 하루 더 게임을 진행합니다. 그런 다음, 플레이어 1명이 처형당하면, 그 플레이어가 소속된 팀이 패배합니다.'],
  ['zombuul', '좀버얼', 'Zombuul', D, '매일 밤*, 오늘 낮에 누구도 사망하지 않았다면, 플레이어 1명을 선택합니다: 그는 사망합니다. 당신이 처음으로 사망할 때, 실제로는 생존해 있지만 사망한 상태로 위장합니다.'],
  ['pukka', '푸카', 'Pukka', D, '매일 밤, 플레이어 1명을 선택합니다: 그는 중독됩니다. 이전에 당신이 중독시켰던 플레이어는 사망하고, 건강한 상태가 됩니다.'],
  ['shabaloth', '샤발로스', 'Shabaloth', D, '매일 밤*, 플레이어 2명을 선택합니다: 그는 사망합니다. 지난 밤에 당신이 선택했던 사망한 플레이어를 다시 토해낼 수도 있습니다.'],
  ['po', '포', 'Po', D, '매일 밤*, 플레이어 1명을 선택할 수 있습니다: 그는 사망합니다. 이전에 누구도 선택하지 않았다면, 오늘 밤에는 사망할 플레이어 3명을 선택합니다.'],

  // ───── Sects & Violets ─────
  ['clockmaker', '시계공', 'Clockmaker', T, '게임 시작 시, 악마와 가장 가까운 하수인 사이의 거리를 알게 됩니다.'],
  ['dreamer', '꿈꾸는 자', 'Dreamer', T, '매일 밤, (당신과 여행자를 제외하고) 플레이어 1명을 선택합니다: 선한 캐릭터 하나와 악한 캐릭터 하나를 알게 됩니다. 둘 중 하나가 그의 정체입니다.'],
  ['snakecharmer', '뱀 조련사', 'Snake Charmer', T, '매일 밤, 생존한 플레이어 1명을 선택합니다: 악마를 선택했다면, 악마는 당신과 소속 및 캐릭터를 맞바꾼 다음 중독됩니다.'],
  ['mathematician', '수학자', 'Mathematician', T, '매일 밤, (새벽부터 지금까지) 다른 플레이어의 능력으로 인해 비정상적으로 작동한 플레이어 능력이 몇 개나 되는지를 알게 됩니다.'],
  ['flowergirl', '꽃팔이 소녀', 'Flowergirl', T, '매일 밤*, 오늘 낮에 악마가 투표했는지를 알게 됩니다.'],
  ['towncrier', '포고꾼', 'Town Crier', T, '매일 밤*, 오늘 낮에 하수인이 지목에 나섰는지를 알게 됩니다.'],
  ['oracle', '예언자', 'Oracle', T, '매일 밤*, 사망한 플레이어 가운데 몇 명이나 악한 팀인지를 알게 됩니다.'],
  ['savant', '백치천재', 'Savant', T, '매일 낮, 개인적으로 이야기꾼을 찾아가 두 가지 정보를 알게 됩니다. 그 중 하나는 진실이고 다른 하나는 거짓입니다.'],
  ['seamstress', '재봉사', 'Seamstress', T, '게임당 1번, 밤에, (당신을 제외하고) 플레이어 2명을 선택합니다: 그들이 같은 소속인지 아닌지를 알게 됩니다.'],
  ['philosopher', '철학자', 'Philosopher', T, '게임당 1번, 밤에, 선한 캐릭터 1명을 선택합니다: 그의 능력을 얻습니다. 그 캐릭터가 이미 게임에 참여하고 있다면, 그는 취합니다.'],
  ['artist', '화가', 'Artist', T, '게임당 1번, 낮 동안, 개인적으로 이야기꾼에게 예/아니오로 답할 수 있는 질문을 합니다.'],
  ['juggler', '곡예사', 'Juggler', T, '당신의 첫 번째 낮에, 공개적으로 플레이어들의 캐릭터를 최대 5번까지 추측합니다. 그날 밤, 그중 몇 개나 맞혔는지를 알게 됩니다.'],
  ['sage', '현자', 'Sage', T, '악마가 당신을 죽이면, 플레이어 2명을 알게 됩니다.그중 1명이 악마입니다.'],
  ['mutant', '변종', 'Mutant', O, '당신이 “외지인”이라는 사실에 집착한다면, 당신은 처형당할 수도 있습니다.'],
  ['sweetheart', '사랑꾼', 'Sweetheart', O, '당신이 사망할 때, 지금부터 플레이어 1명은 취함 상태가 됩니다.'],
  ['barber', '이발사', 'Barber', O, '오늘 낮 또는 오늘 밤에 사망했다면, 악마는 플레이어 2명(다른 악마는 제외)을 선택하여 그 두 명의 캐릭터를 맞바꿀 수 있습니다.'],
  ['klutz', '얼뜨기', 'Klutz', O, '당신이 사망했음을 알게 될 때, 생존한 플레이어 1명을 공개적으로 선택합니다: 그가 악한 플레이어라면, 당신이 속한 팀이 패배합니다.'],
  ['eviltwin', '사악한 쌍둥이', 'Evil Twin', M, '당신과 선한 쌍둥이는 서로를 알아봅니다. 선한 쌍둥이가 처형당하면, 악한 팀이 승리합니다. 쌍둥이가 둘 다 살아있는 한, 선한 팀은 승리할 수 없습니다.'],
  ['witch', '마녀', 'Witch', M, '매일 밤, 플레이어 1명을 선택합니다: 그가 다음 날 누군가를 지목한다면, 그는 사망합니다. 생존한 플레이어가 3명만 남았다면, 이 능력을 잃습니다.'],
  ['cerenovus', '세레노버스', 'Cerenovus', M, '매일 밤, 플레이어 1명과 선한 캐릭터 하나를 선택합니다: 선택된 플레이어는 다음 날 자신이 해당 캐릭터라고 집착해야 합니다. 그렇지 않으면, 처형당할 수도 있습니다.'],
  ['pithag', '마귀할멈', 'Pit-Hag', M, '매일 밤*, 플레이어 1명과 캐릭터 하나를 선택하고, (그 캐릭터가 게임에 참여하지 않았을 경우) 그를 선택한 캐릭터로 바꿉니다: 이 능력으로 악마를 만든다면, 오늘 밤 예측불허의 죽음이 찾아옵니다.'],
  ['fanggu', '팡 구', 'Fang Gu', D, '매일 밤*, 플레이어 1명을 선택합니다: 그는 사망합니다. 이 능력으로 사망한 첫 외지인만이 악한 팡 구가 되고 당신이 대신 사망합니다. [외지인 +1명]'],
  ['vigormortis', '비고르모르티스', 'Vigormortis', D, '매일 밤*, 플레이어 1명을 선택합니다: 그는 사망합니다. 당신이 죽인 하수인은 능력을 유지하며, 그의 이웃 마을주민 중 1명이 중독됩니다. [외지인 -1명]'],
  ['nodashii', '노 다시', 'No Dashii', D, '매일 밤*, 플레이어 1명을 선택합니다: 그는 사망합니다. 당신의 이웃 마을주민 2명은 중독됩니다.'],
  ['vortox', '보르톡스', 'Vortox', D, '매일 밤*, 플레이어 1명을 선택합니다: 그는 사망합니다. 마을주민의 능력은 거짓 정보만 제공합니다. 매일 낮, 누구도 처형되지 않으면 악한 팀이 승리합니다.'],
]

export const ROLES: Record<string, Role> = Object.fromEntries(
  rows.map(([id, ko, en, team, official]) => [id, { id, ko, en, team, ability: EASY[id] ?? official, official }]),
)

const ids = (...r: string[]) => r

export const SCRIPTS: Script[] = [
  {
    id: 'tb',
    name: '점철되는 혼란 (Trouble Brewing)',
    roles: ids(
      'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk',
      'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor', 'butler', 'drunk', 'recluse', 'saint',
      'poisoner', 'spy', 'scarletwoman', 'baron', 'imp',
    ),
  },
  {
    id: 'bmr',
    name: '피로 물든 달 (Bad Moon Rising)',
    roles: ids(
      'grandmother', 'sailor', 'chambermaid', 'exorcist', 'innkeeper', 'gambler', 'gossip', 'courtier',
      'professor', 'minstrel', 'tealady', 'pacifist', 'fool', 'goon', 'lunatic', 'tinker', 'moonchild',
      'godfather', 'devilsadvocate', 'assassin', 'mastermind', 'zombuul', 'pukka', 'shabaloth', 'po',
    ),
  },
  {
    id: 'sv',
    name: '화단에 꽃피운 이단 (Sects & Violets)',
    roles: ids(
      'clockmaker', 'dreamer', 'snakecharmer', 'mathematician', 'flowergirl', 'towncrier', 'oracle', 'savant',
      'seamstress', 'philosopher', 'artist', 'juggler', 'sage', 'mutant', 'sweetheart', 'barber', 'klutz',
      'eviltwin', 'witch', 'cerenovus', 'pithag', 'fanggu', 'vigormortis', 'nodashii', 'vortox',
    ),
  },
]

export const getScript = (id: string) => SCRIPTS.find((s) => s.id === id) ?? SCRIPTS[0]

// 인원별 [마을주민, 외지인, 하수인, 악마]
export const DISTRIBUTION: Record<number, [number, number, number, number]> = {
  5: [3, 0, 1, 1],
  6: [3, 1, 1, 1],
  7: [5, 0, 1, 1],
  8: [5, 1, 1, 1],
  9: [5, 2, 1, 1],
  10: [7, 0, 2, 1],
  11: [7, 1, 2, 1],
  12: [7, 2, 2, 1],
  13: [9, 0, 3, 1],
  14: [9, 1, 3, 1],
  15: [9, 2, 3, 1],
}

/** 능력 사용 시 선택하는 대상 수. 표에 없으면 1명. (0 = 정보/패시브 능력이라 대상 지정 없음) */
const TARGETS: Record<string, number> = {}
const setT = (n: number, ...ids: string[]) => ids.forEach((i) => (TARGETS[i] = n))
setT(2, 'fortuneteller', 'seamstress', 'chambermaid', 'innkeeper', 'shabaloth')
setT(
  0,
  'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'undertaker', 'virgin', 'soldier', 'mayor',
  'drunk', 'recluse', 'saint', 'spy', 'scarletwoman', 'baron', 'grandmother', 'gossip', 'minstrel', 'tealady',
  'pacifist', 'fool', 'goon', 'tinker', 'godfather', 'mastermind', 'clockmaker', 'mathematician', 'flowergirl',
  'towncrier', 'oracle', 'savant', 'philosopher', 'artist', 'juggler', 'sage', 'mutant', 'sweetheart', 'barber',
  'eviltwin', 'vortox',
)
export const abilityTargets = (roleId: string) => TARGETS[roleId] ?? 1
