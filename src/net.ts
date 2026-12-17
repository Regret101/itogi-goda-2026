import Peer, { type DataConnection } from 'peerjs'
import { uid } from './model'
import type { GuestView, Packet } from './game'

declare global {
  interface Window {
    LAN?: string[]
  }
}
export type Response = { v?: GuestView; error?: string }
type Link = { send: (v: unknown) => void; close: () => void }
const prefix = 'itogi26-ru-'
const statusError = 'Нет связи. Повторяем подключение…'
// Keep repeated media out of incremental state updates.
function encoder(send: (raw: string) => void) {
  const known = new Map<string, number>()
  return (v: unknown) => {
    const raw = JSON.stringify(v, (_, val) => {
      if (typeof val !== 'string' || val.length < 2048 || !val.startsWith('data:')) return val
      const id = known.get(val)
      if (id !== undefined) return { asset: id }
      known.set(val, known.size)
      return val
    })
    send(raw)
  }
}
function decoder() {
  const assets: string[] = []
  return (raw: string) =>
    JSON.parse(raw, (_, val) => {
      if (typeof val === 'string' && val.length >= 2048 && val.startsWith('data:')) assets.push(val)
      return val && typeof val === 'object' && typeof val.asset === 'number' ? assets[val.asset] : val
    })
}
// For GitHub Pages, only signaling goes through PeerServer. Use ordered
// 12 kB frames and bounded buffers, including on Safari.
function channel(c: DataConnection, guest: boolean, onData: (data: string) => void) {
  let pending = '',
    queue: string[] = [],
    timer = 0
  function flush() {
    clearTimeout(timer)
    while (queue.length && c.open) {
      if (c.dataChannel.bufferedAmount > 256000) {
        timer = window.setTimeout(flush, 25)
        return
      }
      c.send(queue.shift()!)
    }
  }
  c.on('data', (raw) => {
    if (typeof raw !== 'string' || raw.length > 14000 || pending.length > (guest ? 140e6 : 32000)) {
      c.close()
      return
    }
    pending += raw.slice(1)
    if (raw[0] === '!') {
      const msg = pending
      pending = ''
      onData(msg)
    }
  })
  c.on('close', () => {
    clearTimeout(timer)
    queue = []
  })
  return (s: string) => {
    const chunks = s.match(/[\s\S]{1,4000}/gu) || []
    for (let i = 0; i < chunks.length; i++)
      queue.push((i === chunks.length - 1 ? '!' : '+') + chunks[i])
    flush()
  }
}
type Client = { token: string; send: (res: Response) => void }
export function host(
  code: string,
  act: (p: Packet) => Response,
  status: (s: string) => void,
  online: (t: string[]) => void,
) {
  const clients = new Map<string, Client>()
  let stopped = false,
    peer: Peer | undefined,
    retry = 0,
    source: EventSource | undefined
  const refresh = () => online(Array.from(clients.values(), (c) => c.token))
  function receive(id: string, data: string, send: (res: Response) => void) {
    if (stopped) return
    try {
      const p = JSON.parse(data)
      if (clients.has(id) && clients.get(id)!.token !== p.token) return
      if (!clients.has(id)) {
        clients.set(id, { token: p.token, send })
        refresh()
      }
      send(act(p))
    } catch {
      send({ error: 'Не удалось обработать запрос' })
    }
  }
  function remove(id: string) {
    clients.delete(id)
    refresh()
  }
  function start() {
    if (stopped) return
    status('Подключаем комнату…')
    if (window.LAN) {
      source = new EventSource('/events/' + code + '/host')
      source.onopen = () => {
        clients.clear()
        refresh()
        status('')
      }
      source.onerror = () => status(statusError)
      source.onmessage = (e) => {
        const [id, data] = JSON.parse(e.data)
        if (!data) {
          remove(id)
          return
        }
        let queue = Promise.resolve()
        const send =
          clients.get(id)?.send ||
          encoder((raw) => {
            queue = queue.then(() => post(code, 'host', id, raw)).catch(() => remove(id))
          })
        receive(id, data, send)
      }
      return
    }
    const current = new Peer(prefix + code, { debug: 0 })
    peer = current
    current.on('open', () => status(''))
    current.on('connection', (c) => {
      const id = uid()
      const write = channel(c, false, (raw) => receive(id, raw, send))
      const send = encoder(write)
      c.on('close', () => remove(id))
      c.on('error', () => {
        remove(id)
        c.close()
      })
    })
    current.on('disconnected', restart)
    current.on('error', (e) => {
      if (e.type === 'peer-unavailable' || e.type === 'webrtc') return
      restart()
      if (e.type === 'unavailable-id') status('Код занят. Закройте другую вкладку или смените код.')
    })
    function restart() {
      if (stopped || current !== peer) return
      peer = undefined
      current.destroy()
      clients.clear()
      refresh()
      status(statusError)
      retry = window.setTimeout(start, 4200)
    }
  }
  start()
  return {
    broadcast: (get: (token: string) => Response) => clients.forEach((c) => c.send(get(c.token))),
    close() {
      stopped = true
      clearTimeout(retry)
      peer?.destroy()
      source?.close()
      clients.clear()
    },
  }
}

async function post(code: string, from: string, to: string, body: string) {
  const response = await fetch('/send/' + code + '/' + from + '/' + to, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  })
  if (!response.ok) throw Error('offline')
}

export function connect(
  code: string,
  token: string,
  update: (s: Response) => void,
  status: (s: string) => void,
): Link {
  let stopped = false,
    retry = 0,
    active: Link | undefined
  function start() {
    if (stopped) return
    let lost = false,
      source: EventSource | undefined,
      peer: Peer | undefined
    const decode = decoder()
    function disconnect() {
      source?.close()
      peer?.destroy()
      clearTimeout(timeout)
    }
    function again() {
      if (stopped || lost) return
      lost = true
      active = undefined
      disconnect()
      status('Не удалось связаться с ведущим. Проверьте код. Повторяем…')
      retry = window.setTimeout(start, 3200)
    }
    const timeout = window.setTimeout(again, 16000)
    function open(send: (s: string) => void) {
      if (lost || stopped) return
      active = { send: (p) => send(JSON.stringify(p)), close: disconnect }
      active.send({ token })
    }
    active = { close: disconnect, send: () => {} }
    function receive(raw: string) {
      if (lost || stopped) return
      clearTimeout(timeout)
      try {
        update(decode(raw))
        status('')
      } catch {
        again()
      }
    }
    if (window.LAN) {
      const id = uid()
      source = new EventSource('/events/' + code + '/' + id)
      let queue = Promise.resolve()
      source.onopen = () =>
        open((raw) => {
          queue = queue.then(() => post(code, id, 'host', raw)).catch(again)
        })
      source.onmessage = (e) => receive(JSON.parse(e.data)[1])
      source.onerror = again
    } else {
      peer = new Peer({ debug: 0 })
      peer.on('open', () => {
        const c = peer!.connect(prefix + code, { reliable: true, serialization: 'json' })
        const write = channel(c, true, receive)
        c.on('open', () => open(write))
        c.on('error', again)
        c.on('close', again)
      })
      peer.on('error', again)
      peer.on('disconnected', again)
    }
  }
  start()
  return {
    send: (p) => active?.send(p),
    close() {
      stopped = true
      clearTimeout(retry)
      active?.close()
    },
  }
}
