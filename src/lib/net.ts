import Peer, { type DataConnection } from 'peerjs'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  buildView,
  makeCode,
  newState,
  normalize,
  peerIdOf,
  uid,
  type ChatMsg,
  type ClientMsg,
  type HostMsg,
  type HostState,
  type PlayerView,
} from './game'

const HOST_KEY = 'botc_host_state'
const CLIENT_KEY = 'botc_client'

const load = <T,>(k: string): T | null => {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : null
  } catch {
    return null
  }
}
const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* 저장 불가 환경은 무시 */
  }
}

export const hasSavedRoom = () => load<HostState>(HOST_KEY) !== null
export const clearSavedRoom = () => localStorage.removeItem(HOST_KEY)
export const savedClient = () => load<{ code: string; name: string }>(CLIENT_KEY)

const OFFLINE_KEY = 'botc_offline_state'
export const hasSavedOffline = () => load<HostState>(OFFLINE_KEY) !== null
export const clearSavedOffline = () => localStorage.removeItem(OFFLINE_KEY)

/** 연결 진단 로그 (화면에서 확인용) */
export function useLog() {
  const [lines, setLines] = useState<string[]>([])
  const log = useCallback((msg: string) => {
    const t = new Date().toLocaleTimeString('ko-KR', { hour12: false })
    setLines((l) => [...l.slice(-60), `${t} ${msg}`])
  }, [])
  return { lines, log }
}

// 직접 연결(STUN)이 막히는 네트워크(AP 격리, mDNS 미해석, 통신사 NAT 등)를 위한 TURN 중계.
// Metered 의 Credential API Key 는 크레덴셜 범위로 제한된 키라 프런트에 넣어도 되는 값이다.
const METERED_URL = 'https://koo3333.metered.live/api/v1/turn/credentials?apiKey=ffa7d0e0597e14106e46e3a6836b56874eb0'
const STUN_ONLY: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }]
let icePromise: Promise<RTCIceServer[]> | null = null

/** TURN 목록을 받아 온다. 실패하거나 4초 넘게 걸리면 STUN 만으로 계속 진행(접속을 막지 않음). */
function getIceServers(log: (m: string) => void): Promise<RTCIceServer[]> {
  icePromise ??= (async () => {
    try {
      const ctl = new AbortController()
      const t = setTimeout(() => ctl.abort(), 4000)
      const r = await fetch(METERED_URL, { signal: ctl.signal })
      clearTimeout(t)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const list = (await r.json()) as RTCIceServer[]
      log(`TURN 서버 ${list.length}개 수신`)
      return [...STUN_ONLY, ...list]
    } catch (e) {
      log(`⚠ TURN 목록을 못 받음(${String(e)}) → STUN만 사용`)
      icePromise = null
      return STUN_ONLY
    }
  })()
  return icePromise
}

export type NetStatus = 'connecting' | 'online' | 'offline' | 'error'

/** 호스트(이야기꾼) 측: 상태를 들고 있고, 접속한 각 플레이어에게 "본인 몫"만 보낸다. */
export function useHost(resume: boolean) {
  const [state, setState] = useState<HostState | null>(() => {
    const saved = resume ? load<HostState>(HOST_KEY) : null
    return saved ? normalize(saved) : null
  })
  const [status, setStatus] = useState<NetStatus>('connecting')
  const [error, setError] = useState('')
  const stateRef = useRef<HostState | null>(state)
  const conns = useRef(new Map<string, DataConnection>())
  const { lines: logs, log } = useLog()
  const [attempt, setAttempt] = useState(0)

  const send = useCallback((pid: string) => {
    const s = stateRef.current
    const c = conns.current.get(pid)
    if (!s || !c || !c.open) return
    const view = buildView(s, pid)
    if (view) c.send({ t: 'view', view } satisfies HostMsg)
  }, [])

  const commit = useCallback(
    (next: HostState) => {
      stateRef.current = next
      setState(next)
      save(HOST_KEY, next)
      next.players.forEach((p) => send(p.id))
    },
    [send],
  )

  const update = useCallback(
    (fn: (s: HostState) => HostState) => {
      if (stateRef.current) commit(fn(stateRef.current))
    },
    [commit],
  )

  const setConnected = useCallback(
    (pid: string, connected: boolean) => {
      const s = stateRef.current
      if (!s) return
      commit({ ...s, players: s.players.map((p) => (p.id === pid ? { ...p, connected } : p)) })
    },
    [commit],
  )

  useEffect(() => {
    let cancelled = false
    const connMap = conns.current

    const handleConn = (conn: DataConnection) => {
      let pid: string | null = null
      log('📥 플레이어 연결 요청 수신')
      const hpc = (conn as unknown as { peerConnection?: RTCPeerConnection }).peerConnection
      hpc?.addEventListener('iceconnectionstatechange', () => log(`호스트 ICE: ${hpc.iceConnectionState}`))
      conn.on('open', () => log('✅ 데이터 채널 열림'))
      conn.on('data', (raw) => {
        const msg = raw as ClientMsg
        const s = stateRef.current
        if (!s) return
        if (msg.t === 'chat') {
          const text = String(msg.text ?? '').trim().slice(0, 300)
          if (!pid || !text) return
          const from = pid
          const chat: ChatMsg = { id: uid(), from: 'player', text, day: s.day, time: s.time, ts: Date.now() }
          commit({
            ...s,
            chats: { ...s.chats, [from]: [...(s.chats[from] ?? []), chat] },
            unread: { ...s.unread, [from]: (s.unread[from] ?? 0) + 1 },
          })
          return
        }
        if (msg.t !== 'hello') return
        // pid로 먼저 찾고, 없으면(브라우저를 닫았다 다시 연 경우) 같은 이름의 끊긴 플레이어로 복구
        const existing =
          s.players.find((p) => p.id === msg.pid) ??
          s.players.find((p) => !p.connected && p.name === msg.name.trim().slice(0, 12))
        if (!existing && s.phase !== 'lobby') {
          conn.send({ t: 'rejected', reason: '이미 게임이 시작되었어요.' } satisfies HostMsg)
          return
        }
        pid = existing?.id ?? msg.pid
        connMap.get(pid)?.close()
        connMap.set(pid, conn)
        if (existing) {
          commit({
            ...s,
            players: s.players.map((p) => (p.id === pid ? { ...p, connected: true } : p)),
          })
        } else {
          commit({
            ...s,
            players: [
              ...s.players,
              { id: pid, name: msg.name.trim().slice(0, 12) || '이름없음', connected: true, alive: true, nominated: false, ghostVoteUsed: false, message: '' },
            ],
          })
        }
      })
      conn.on('close', () => {
        if (pid && connMap.get(pid) === conn) {
          connMap.delete(pid)
          setConnected(pid, false)
        }
      })
    }

    // 한 번에 하나의 Peer 만 살아 있게 관리한다. (이전엔 재시도 체인이 겹치면 참조를 잃은 Peer 가
    // 방 ID 를 계속 쥐고 있어서, 다시 연결해도 "ID is taken" 이 풀리지 않고 새로고침해야 했다)
    const peers = new Set<Peer>()
    let current: Peer | null = null
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let attempts = 0

    const kill = (p: Peer) => {
      peers.delete(p)
      if (current === p) current = null
      try {
        p.destroy()
      } catch {
        /* 이미 정리된 경우 */
      }
    }
    const retryStart = (ms: number) => {
      clearTimeout(retryTimer)
      retryTimer = setTimeout(() => void start(), ms)
    }

    const start = async () => {
      if (cancelled) return
      const iceServers = await getIceServers(log)
      if (cancelled) return
      // 새로 만들기 전에 이전 Peer 를 전부 정리
      for (const old of [...peers]) kill(old)
      const resumed = stateRef.current
      const code = resumed?.code ?? makeCode()
      log(`시그널링 서버에 방 ${code} 등록 중…`)
      const p = new Peer(peerIdOf(code), { config: { iceServers } })
      peers.add(p)
      current = p
      const stale = () => cancelled || current !== p // 이미 교체/정리된 Peer 의 늦은 이벤트는 무시

      p.on('open', () => {
        if (stale()) return kill(p)
        attempts = 0
        log('✅ 방 등록 완료, 입장 대기')
        if (!resumed) commit(newState(code))
        else
          commit({
            ...resumed,
            players: resumed.players.map((pl) => ({ ...pl, connected: false })),
          })
        setStatus('online')
      })
      p.on('connection', (c) => {
        if (stale()) c.close()
        else handleConn(c)
      })
      p.on('disconnected', () => {
        if (stale()) return
        setStatus('offline')
        p.reconnect()
      })
      p.on('error', (e) => {
        if (stale()) return
        const type = (e as { type?: string }).type
        log(`PeerJS 오류 [${type ?? '?'}]: ${(e as Error).message ?? e}`)
        if (type === 'unavailable-id') {
          // 서버에 이전 세션의 방 ID 가 남아 있는 경우: 풀릴 때까지 한 줄로 재시도.
          // 새 방이면 코드를 새로 뽑는다.
          attempts++
          kill(p)
          setStatus('connecting')
          if (!resumed) stateRef.current = null
          else log(`이전 방 ID가 서버에 남아 있어요. 풀릴 때까지 자동 재시도 중… (${attempts}회)`)
          retryStart(resumed ? 3000 : 0)
        } else if (type === 'network') {
          setStatus('offline')
        } else {
          setStatus('error')
          setError(String((e as Error).message ?? e))
        }
      })
    }
    void start()

    return () => {
      cancelled = true
      clearTimeout(retryTimer)
      for (const old of [...peers]) kill(old)
    }
  }, [commit, setConnected, log, attempt])

  const kick = useCallback((pid: string) => {
    conns.current.get(pid)?.close()
    conns.current.delete(pid)
  }, [])

  /** 연결이 끊겼을 때 수동으로 다시 시도 */
  const reconnect = useCallback(() => {
    log('수동 재연결')
    setStatus('connecting')
    setError('')
    setAttempt((n) => n + 1)
  }, [log])

  return { state, status, error, update, kick, logs, reconnect }
}

/** 플레이어 측: 방 코드로 접속하고, 끊기면 자동 재접속. */
export function useClient(code: string, name: string) {
  const [view, setView] = useState<PlayerView | null>(null)
  const [status, setStatus] = useState<NetStatus>('connecting')
  const [error, setError] = useState('')
  const connRef = useRef<DataConnection | null>(null)
  const { lines: logs, log } = useLog()
  const [attempt, setAttempt] = useState(0)

  const sendChat = useCallback((text: string) => {
    const c = connRef.current
    if (c?.open) c.send({ t: 'chat', text } satisfies ClientMsg)
  }, [])

  useEffect(() => {
    // pid는 탭 단위(sessionStorage)로 유지: 한 기기에서 탭 여러 개로 테스트해도 서로 안 겹침
    let pid = ''
    try {
      pid = sessionStorage.getItem('botc_pid') ?? ''
      if (!pid) sessionStorage.setItem('botc_pid', (pid = uid()))
    } catch {
      pid = uid()
    }
    save(CLIENT_KEY, { code, name })

    let peer: Peer | null = null
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let gaveUp = false

    const retry = (ms = 2000) => {
      if (cancelled || gaveUp) return
      log(`${ms / 1000}초 뒤 재시도`)
      setStatus('connecting')
      clearTimeout(timer)
      timer = setTimeout(connect, ms)
    }

    const connect = () => {
      if (cancelled || !peer || peer.destroyed) return
      log(`호스트(${peerIdOf(code)})에 연결 시도`)
      const c = peer.connect(peerIdOf(code), { reliable: true })
      connRef.current = c
      // 12초 안에 열리지 않으면 실패로 간주 (ICE/방화벽 문제 시 조용히 멈추는 경우 방지)
      const to = setTimeout(() => {
        if (!c.open && !cancelled) {
          log('❌ 12초 내 연결 안 됨 → 같은 와이파이 기기 간 차단(AP 격리)이거나 방화벽/NAT 문제일 가능성')
          c.close()
          retry()
        }
      }, 12000)
      const pc = (c as unknown as { peerConnection?: RTCPeerConnection }).peerConnection
      pc?.addEventListener('iceconnectionstatechange', () => log(`ICE: ${pc.iceConnectionState}`))
      c.on('open', () => {
        clearTimeout(to)
        log('✅ 호스트와 연결됨, 입장 요청 전송')
        setStatus('online')
        setError('')
        c.send({ t: 'hello', pid, name } satisfies ClientMsg)
      })
      c.on('data', (raw) => {
        const msg = raw as HostMsg
        if (msg.t === 'view') setView(msg.view)
        else if (msg.t === 'rejected') {
          gaveUp = true
          log(`호스트가 거절: ${msg.reason}`)
          setError(msg.reason)
          setStatus('error')
        }
      })
      c.on('close', () => {
        clearTimeout(to)
        log('연결 닫힘')
        retry()
      })
      c.on('error', (e) => {
        clearTimeout(to)
        log(`연결 오류: ${String(e)}`)
        retry()
      })
    }

    log('시그널링 서버(PeerJS)에 접속 중…')
    const startPeer = (iceServers: RTCIceServer[]) => {
      peer = new Peer({ config: { iceServers } })
      const openTimer = setTimeout(() => {
        if (!peer?.open) log('❌ 10초 내 시그널링 서버 접속 실패 → 인터넷 연결 또는 PeerJS 서버(0.peerjs.com) 차단 여부 확인')
      }, 10000)
      peer.on('open', (id) => {
        clearTimeout(openTimer)
        log(`시그널링 접속 완료 (내 ID ${id})`)
        connect()
      })
      peer.on('error', (e) => {
        const type = (e as { type?: string }).type
        log(`PeerJS 오류 [${type ?? '?'}]: ${(e as Error).message ?? e}`)
        if (type === 'peer-unavailable') {
          setError('방을 찾을 수 없어요. 코드를 확인하거나 호스트가 방을 열었는지 확인하세요.')
        }
        retry(3000)
      })
      peer.on('disconnected', () => {
        log('시그널링 서버와 끊김, 재접속')
        peer?.reconnect()
      })
    }
    void getIceServers(log).then((iceServers) => {
      if (!cancelled) startPeer(iceServers)
    })

    return () => {
      cancelled = true
      clearTimeout(timer)
      peer?.destroy()
    }
  }, [code, name, log, attempt])

  const reconnect = useCallback(() => {
    log('수동 재연결')
    setStatus('connecting')
    setError('')
    setAttempt((n) => n + 1)
  }, [log])

  return { view, status, error, sendChat, logs, reconnect }
}

/** 오프라인 모드: 네트워크 없이 한 기기에서 진행. 상태만 localStorage 에 저장한다. */
export function useOfflineHost(resume: boolean) {
  const [state, setState] = useState<HostState>(() => {
    const saved = resume ? load<HostState>(OFFLINE_KEY) : null
    return saved ? normalize(saved) : newState('LOCAL')
  })
  const update = useCallback((fn: (s: HostState) => HostState) => {
    setState((prev) => {
      const next = fn(prev)
      save(OFFLINE_KEY, next)
      return next
    })
  }, [])
  const kick = useCallback(() => {}, [])
  return { state, status: 'online' as NetStatus, error: '', update, kick }
}
