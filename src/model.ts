export const types = {
  quiz: ['Викторина', 'Один правильный ответ'],
  poll: ['Голосование', 'Выбор без правильного ответа'],
  award: ['Номинация', 'Выбор победителя из друзей'],
  text: ['Текст', 'Ответ своими словами'],
  scale: ['Шкала', 'Оценка от 1 до 10'],
  multi: ['Мультивыбор', 'Несколько вариантов ответа'],
  photo: ['По фото', 'Угадать по изображению'],
  anon: ['Анонимно', 'Ответ без подписи'],
} as const
export type Kind = keyof typeof types
export type Friend = { id: string; name: string; nick: string; photo: string }
export type Option = { id: string; label: string }
export type Question = {
  id: string
  kind: Kind
  title: string
  round: string
  category: string
  media: string
  options: Option[]
  right: string[]
  timer: number
  comment: string
  noSelf: boolean
  hide: boolean
}
export type Quiz = {
  title: string
  year: number
  description: string
  cover: string
  friends: Friend[]
  rounds: string[]
  questions: Question[]
}
export type Preferences = {
  volume: number
  sound: boolean
  animate: boolean
  music: string
  hide: boolean
}
export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join(
    '',
  )
export const roomCode = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))
export const blank = (): Quiz => ({
  title: 'Итоги года',
  year: 2026,
  description: '',
  cover: '',
  questions: [],
  rounds: [],
  friends: [],
})
export const option = (): Option => ({ id: uid(), label: '' })
export const choices = (k: Kind) => ['quiz', 'photo', 'poll', 'multi', 'award'].includes(k)
export const graded = (k: Kind) => ['quiz', 'photo', 'multi'].includes(k)
export function makeQuestion(kind: Kind, round = ''): Question {
  return {
    kind,
    id: uid(),
    title: '',
    round,
    category: '',
    media: '',
    options: choices(kind) && kind !== 'award' ? [option(), option()] : [],
    right: [],
    timer: 0,
    comment: '',
    noSelf: kind === 'award',
    hide: kind === 'anon',
  }
}
export function questionIssue(q: Question) {
  if (!q.title.trim()) return 'Введите текст вопроса'
  if (q.kind === 'photo' && !q.media.startsWith('data:image/')) return 'Загрузите фотографию'
  if (choices(q.kind)) {
    if (q.options.length < 2) return 'Добавьте хотя бы два варианта'
    if (q.options.some((o) => !o.label.trim())) return 'Заполните все варианты'
    if (new Set(q.options.map((o) => normalize(o.label))).size !== q.options.length)
      return 'Варианты должны отличаться'
    if (graded(q.kind) && !q.right.length) return 'Отметьте правильный ответ'
  }
  if (!Number.isInteger(q.timer) || q.timer < 0 || q.timer > 3600)
    return 'Укажите время от 1 до 3600 секунд или отключите таймер'
  return ''
}
export const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
export const byRound = (d: Quiz) =>
  ['', ...d.rounds].flatMap((r) => d.questions.filter((q) => q.round === r))
export function plural(n: number, forms: string[]) {
  return (
    n +
    ' ' +
    forms[n % 100 > 10 && n % 100 < 15 ? 2 : n % 10 === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 ? 1 : 2]
  )
}
export const nQuestions = (n: number) => plural(n, ['вопрос', 'вопроса', 'вопросов'])
export const nFriends = (n: number) => plural(n, ['друг', 'друга', 'друзей'])
export const nVotes = (n: number) => plural(n, ['голос', 'голоса', 'голосов'])
export const friendLabel = (f: Friend) => (f.nick ? f.name + ' · ' + f.nick : f.name)
export const isImage = /^data:image\/(png|jpeg|gif|webp|avif);base64,/
export const isVideo = /^data:video\/(mp4|webm|ogg|quicktime);base64,/
export const isAudio = /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|aac|flac|webm);base64,/
export function parseQuiz(input: string): Quiz {
  const bad = (): never => {
    throw Error('Файл не соответствует формату викторины')
  }
  function str(v: unknown, max = 500, required = false) {
    if (typeof v !== 'string' || v.length > max || (required && !v.trim())) return bad()
    return v
  }
  function media(v: string, video = false) {
    if (!v && v === '') return ''
    if (
      (!isImage.test(v) && !(video && isVideo.test(v))) ||
      !/^[a-zA-Z0-9+/=]+$/.test(v.split(',')[1] || '') ||
      v.split(',').length !== 2
    )
      return bad()
    return str(v, 30 * 1024 * 1024)
  }
  function id(v: string) {
    return /^[a-f0-9]{24}$/.test(str(v)) ? v : bad()
  }
  function unique<T>(xs: T[]) {
    return new Set(xs).size === xs.length ? xs : bad()
  }
  const x: Quiz = JSON.parse(input)
  const d: Quiz = {
    title: str(x.title, 100, true),
    year: x.year,
    description: str(x.description, 1000),
    cover: media(x.cover),
    rounds: unique(x.rounds.map((r) => str(r, 80, true))),
    friends: x.friends.map((f) => ({
      id: id(f.id),
      name: str(f.name, 50, true),
      nick: str(f.nick, 40),
      photo: media(f.photo),
    })),
    questions: [],
  }
  if (!Number.isInteger(d.year) || d.year < 1 || d.year > 9999) return bad()
  unique(d.friends.map((f) => f.id))
  unique(d.friends.map((f) => normalize(friendLabel(f))))
  d.questions = x.questions.map((q) => {
    if (!Object.hasOwn(types, q.kind) || (q.round !== '' && !d.rounds.includes(q.round))) return bad()
    const opts = q.options.map((o) => ({ id: id(o.id), label: str(o.label, 150, true) }))
    const ids = unique(opts.map((o) => o.id))
    if (
      q.kind === 'award' &&
      opts.some((o) => !d.friends.some((f) => f.id === o.id && friendLabel(f) === o.label))
    )
      return bad()
    const right = unique(q.right.map(id))
    if (
      right.some((i) => !ids.includes(i)) ||
      (q.kind !== 'multi' && right.length > 1) ||
      (!graded(q.kind) && right.length)
    )
      return bad()
    const result = {
      id: id(q.id),
      kind: q.kind,
      title: str(q.title, 500, true),
      round: q.round,
      category: str(q.category, 80),
      media: media(q.media, true),
      options: opts,
      right,
      timer: q.timer,
      comment: str(q.comment, 1000),
      noSelf: !!q.noSelf,
      hide: !!q.hide || q.kind === 'anon',
    }
    if (questionIssue(result) && !(q.kind === 'award' && opts.length < 2)) return bad()
    return result
  })
  unique(d.questions.map((q) => q.id))
  return d
}
