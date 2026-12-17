import {
  type Quiz,
  type Question,
  type Friend,
  uid,
  graded,
  choices,
  friendLabel,
  normalize,
  roomCode,
  byRound,
} from './model.ts'

export type Phase = 'lobby' | 'play' | 'countdown' | 'result' | 'final'
export type Answer = string[]
export type Player = {
  token: string
  friend: Friend
  index: number
  since: number
  answers: Record<string, Answer>
}
export type Room = {
  code: string
  mode: 'live' | 'free'
  quiz: Quiz
  phase: Phase
  index: number
  since: number
  players: Player[]
  hide: boolean
  anonymous: Record<string, string[]>
}
export type Packet = {
  token: string
  join?: { id: string; name: string }
  question?: string
  answer?: Answer
}
export const newRoom = (d: Quiz, mode: Room['mode'], hide: boolean): Room => ({
  quiz: { ...d, questions: byRound(d) },
  mode,
  code: roomCode(),
  phase: 'lobby',
  index: 0,
  since: Date.now(),
  players: [],
  hide,
  anonymous: {},
})
export const indexFor = (r: Room, p: Player) => (r.mode === 'live' ? r.index : p.index)
export const deadline = (q: Question, since: number) => (q?.timer ? since + q.timer * 1000 : 0)
export function transition(r: Room, phase: Phase, index: number, now = Date.now()): Room {
  return {
    ...r,
    phase,
    index,
    since: now,
    players: r.phase === 'lobby' ? r.players.map((p) => ({ ...p, since: now })) : r.players,
  }
}
export function tick(r: Room, now = Date.now()): Room {
  if (r.phase === 'countdown' && now >= r.since + 3150) return transition(r, 'result', r.index, now)
  if (r.phase !== 'play' || r.mode !== 'free') return r
  let changed = false
  const players = r.players.map((p) => {
    const end = deadline(r.quiz.questions[p.index], p.since)
    if (!end || now < end) return p
    changed = true
    return { ...p, index: p.index + 1, since: now }
  })
  return changed ? { ...r, players } : r
}
export function handle(r: Room, msg: Packet, now = Date.now()): Room {
  const fail = (m: string): never => {
    throw Error(m)
  }
  if (!msg || typeof msg.token !== 'string' || !/^[a-f0-9]{24}$/.test(msg.token))
    return fail('Сеанс недействителен')
  const player = r.players.find((p) => p.token === msg.token)
  if (!player) {
    if (!msg.join) return r
    if (r.phase !== 'play' && r.phase !== 'lobby') return fail('Приём ответов завершён')
    const { id, name } = msg.join
    const selected = r.quiz.friends.find((f) => f.id === id)
    if (
      !selected &&
      (r.quiz.friends.length || typeof name !== 'string' || !name.trim() || name.length > 50)
    )
      return fail('Выберите своё имя')
    const friend = selected || { name: name.trim(), nick: '', photo: '', id: uid() }
    if (
      r.players.some(
        (p) =>
          p.friend.id === friend.id ||
          normalize(friendLabel(p.friend)) === normalize(friendLabel(friend)),
      )
    )
      return fail('Это имя уже занято')
    return {
      ...r,
      players: [...r.players, { friend, token: msg.token, index: 0, since: now, answers: {} }],
    }
  }
  if (!msg.question) return r
  const q = r.quiz.questions[indexFor(r, player)]
  const a = msg.answer
  if (r.phase !== 'play' || !q || q.id !== msg.question || player.answers[q.id])
    return fail('Ответ уже принят или вопрос закрыт')
  const end = deadline(q, r.mode === 'live' ? r.since : player.since)
  if (end && now >= end) return fail('Время вышло')
  if (
    !Array.isArray(a) ||
    !a.length ||
    a.length > (q.kind === 'multi' ? q.options.length : 1) ||
    a.some((v) => typeof v !== 'string' || !v.trim() || v.length > 1000) ||
    new Set(a).size !== a.length
  )
    return fail('Проверьте ответ')
  if (
    choices(q.kind) &&
    a.some(
      (v) =>
        !q.options.some((o) => o.id === v) ||
        (q.kind === 'award' && q.noSelf && v === player.friend.id),
    )
  )
    return fail('Этот вариант недоступен')
  if (q.kind === 'scale' && !/^(10|[1-9])$/.test(a[0])) return fail('Выберите число от 1 до 10')
  // Keep only a participation marker on the player for unsigned text.
  const anon = q.kind === 'anon'
  const next = {
    ...player,
    index: player.index + 1,
    since: now,
    answers: { ...player.answers, [q.id]: anon ? [] : a },
  }
  const anonymous = anon
    ? {
        ...r.anonymous,
        [q.id]: [...(r.anonymous[q.id] || []), a[0]].sort((a, b) => a.localeCompare(b, 'ru')),
      }
    : r.anonymous
  return { ...r, anonymous, players: r.players.map((p) => (p === player ? next : p)) }
}
export function correct(p: Player, q: Question) {
  const a = p.answers[q.id]
  return !!a && graded(q.kind) && q.right.length === a.length && q.right.every((i) => a.includes(i))
}
export function counts(r: Room, q: Question) {
  const respondents = r.players.filter((p) => p.answers[q.id])
  const hidden = r.hide || q.hide || q.kind === 'anon'
  const total = respondents.length
  const opts =
    q.kind === 'scale'
      ? Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1), label: String(i + 1) }))
      : q.options
  const rows = opts.map((o) => {
    const voters = respondents.filter((p) => p.answers[q.id].includes(o.id))
    return {
      ...o,
      count: voters.length,
      pct: total ? Math.round((voters.length / total) * 100) : 0,
      authors: hidden ? [] : voters.map((p) => friendLabel(p.friend)),
      photo: r.quiz.friends.find((f) => f.id === o.id)?.photo || '',
    }
  })
  if (q.kind !== 'scale') rows.sort((a, b) => b.count - a.count)
  const winners = total ? rows.filter((x) => x.count === rows[0].count) : []
  const texts =
    q.kind === 'anon'
      ? (r.anonymous[q.id] || []).map((text) => ({ text, author: '' }))
      : opts.length
        ? []
        : respondents.map((p) => ({
            text: p.answers[q.id][0],
            author: hidden ? '' : friendLabel(p.friend),
          }))
  if (hidden) texts.sort((a, b) => a.text.localeCompare(b.text, 'ru'))
  return {
    total,
    rows,
    winners,
    texts,
    average:
      total && q.kind === 'scale'
        ? (respondents.reduce((s, p) => s + Number(p.answers[q.id][0]), 0) / total).toFixed(1)
        : '',
  }
}
export function summary(r: Room) {
  const awards: { title: string; people: Friend[] }[] = []
  const polls: { title: string; pct: number; lead: number }[] = []
  const roster = new Map([...r.quiz.friends, ...r.players.map((p) => p.friend)].map((f) => [f.id, f]))
  const gradedQs = r.quiz.questions.filter((q) => graded(q.kind))
  for (const q of r.quiz.questions) {
    if (q.kind !== 'award' && q.kind !== 'poll') continue
    const { total, winners, rows } = counts(r, q)
    if (!total) continue
    if (q.kind === 'award')
      awards.push({ title: q.title, people: winners.map((w) => roster.get(w.id)!) })
    polls.push({
      title: q.title,
      pct: rows[0].pct,
      lead: Math.round(((rows[0].count - rows[1].count) * 100) / total),
    })
  }
  const people = Array.from(roster.values())
    .map((f) => {
      const player = r.players.find((p) => p.friend.id === f.id)
      return {
        friend: f,
        played: !!player,
        score: player ? gradedQs.filter((q) => correct(player, q)).length : 0,
        answers: player ? Object.keys(player.answers).length : 0,
        awards: awards.filter((a) => a.people.includes(f)).map((a) => a.title),
      }
    })
    .sort((a, b) => b.score - a.score || b.awards.length - a.awards.length)
  return {
    title: r.quiz.title,
    year: r.quiz.year,
    count: r.players.length,
    questions: r.quiz.questions.length,
    graded: gradedQs.length,
    awards,
    people,
    unanimous: [...polls].sort((a, b) => b.pct - a.pct)[0],
    split: polls.sort((a, b) => a.lead - b.lead)[0],
  }
}
export type Summary = ReturnType<typeof summary>
export type Result = ReturnType<typeof counts>
export type GuestView = {
  title: string
  year: number
  description: string
  cover: string
  mode: Room['mode']
  phase: Phase
  index: number
  length: number
  remaining: number
  player?: Friend
  available?: Friend[]
  roster?: boolean
  photos?: Record<string, string>
  question?: Question
  answered?: boolean
  result?: Result
  summary?: Summary
}
// Build a per-device projection. Never send the draft, other tokens or the host's answer log.
export function view(r: Room, token: string, now = Date.now()): GuestView {
  const player = r.players.find((p) => p.token === token)
  const { title, year, description, cover, questions, friends } = r.quiz
  const index = player && r.phase === 'play' ? indexFor(r, player) : r.index
  const v: GuestView = {
    title,
    year,
    description,
    cover: r.phase === 'lobby' || !player ? cover : '',
    phase: r.phase,
    mode: r.mode,
    index,
    length: questions.length,
    remaining: 0,
  }
  if (!player) {
    v.roster = !!friends.length
    v.available = friends.filter((f) => !r.players.some((p) => p.friend.id === f.id))
    return v
  }
  v.player = player.friend
  if (r.phase === 'final') v.summary = summary(r)
  if (r.phase === 'countdown') v.remaining = Math.max(0, r.since + 3150 - now)
  const q = questions[index]
  if (q && r.phase === 'play') {
    v.question = { ...q, right: [], comment: '' }
    if (q.kind === 'award') v.photos = Object.fromEntries(friends.map((f) => [f.id, f.photo]))
    v.answered = !!player.answers[q.id]
    if (q.timer)
      v.remaining = Math.max(0, deadline(q, r.mode === 'live' ? r.since : player.since) - now)
  } else if (r.phase === 'result') {
    v.question = q
    v.result = counts(r, q)
  }
  return v
}
