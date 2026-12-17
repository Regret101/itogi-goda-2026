import test from 'node:test'
import assert from 'node:assert/strict'
import {
  uid,
  blank,
  makeQuestion,
  types,
  choices,
  graded,
  parseQuiz,
  byRound,
  questionIssue,
} from '../src/model.ts'
import { newRoom, view, handle, tick, transition, counts, summary } from '../src/game.ts'

const people = Array.from({ length: 3 }, () => ({ name: uid(), id: uid(), nick: '', photo: '' }))
const tokens = people.map(() => uid())
function build(kind) {
  const q = makeQuestion(kind)
  q.title = uid()
  q.comment = uid()
  if (kind === 'photo') q.media = 'data:image/png;base64,AA=='
  if (choices(kind)) q.options = people.map((p) => ({ id: p.id, label: p.name }))
  if (graded(kind)) q.right = [people[0].id]
  if (kind === 'multi') q.right.push(people[1].id)
  return q
}
const join = (i) => ({ token: tokens[i], join: { id: people[i].id, name: '' } })
function start(questions, mode = 'live') {
  let r = newRoom({ ...blank(), questions, friends: people }, mode, false)
  for (const i of [0, 1]) r = handle(r, join(i))
  return transition(r, 'play', 0, 1000)
}
const vote = (r, i, q, answer, now = 1001) =>
  handle(r, { token: tokens[i], question: q.id, answer }, now)
test('New organizer has no content and no shared default state', () => {
  const d = blank()
  assert.deepEqual([d.questions, d.friends, d.rounds], [[], [], []])
  d.friends.push(...people)
  assert.equal(blank().friends.length, 0)
})
for (const kind of Object.keys(types)) {
  test(kind + ' • participant projection, replay, disclosure', () => {
    const q = build(kind)
    const a = graded(kind)
      ? q.right
      : choices(kind)
        ? [people[1].id]
        : kind === 'scale'
          ? ['10']
          : [uid()]
    let r = start([q])
    const before = view(r, tokens[0])
    assert(!JSON.stringify(before).includes(q.comment))
    assert.deepEqual(before.question.right, [])
    assert.equal(before.result, undefined)
    assert.equal(before.summary, undefined)
    assert.throws(() => vote(r, 0, q, []))
    if (choices(kind)) assert.throws(() => vote(r, 0, q, [uid()]))
    if (kind === 'scale') assert.throws(() => vote(r, 0, q, ['11']))
    if (kind === 'award') assert.throws(() => vote(r, 0, q, [people[0].id]))
    r = vote(r, 0, q, a)
    assert.equal(handle(r, join(0)), r)
    assert.throws(() => vote(r, 0, q, a))
    assert.equal(view(r, tokens[0]).answered, true)
    assert.equal(view(r, tokens[1]).answered, false)
    assert.equal(view(r, tokens[1]).result, undefined)
    r = transition(r, 'countdown', 0, 2000)
    assert.equal(view(tick(r, 5149), tokens[1], 5149).result, undefined)
    r = tick(r, 5150)
    const after = view(r, tokens[1], 5150)
    assert.equal(after.result.total, 1)
    assert.equal(after.question.comment, q.comment)
    assert(!JSON.stringify(after).includes(tokens[0]))
    if (kind === 'anon') {
      assert(!JSON.stringify(r.players).includes(a[0]))
      assert.deepEqual(after.result.texts, [{ text: a[0], author: '' }])
    }
    if (kind === 'text') assert.equal(after.result.texts[0].author, people[0].name)
    if (graded(kind)) assert.equal(summary(r).people[0].score, 1)
  })
}
test('Unique names and valid multi-select grading', () => {
  const q = build('multi'),
    r = start([q])
  assert.throws(() => handle(r, { ...join(0), token: uid() }))
  assert.equal(summary(vote(r, 0, q, q.right.slice(1))).people[0].score, 0)
  assert.equal(summary(vote(r, 0, q, q.right.toReversed())).people[0].score, 1)
  assert.throws(() => vote(r, 0, q, [q.right[0], q.right[0]]))
})
test('Free mode has independent clocks and rejects stale submissions', () => {
  const a = build('quiz'),
    b = build('anon')
  a.timer = 1
  let r = start([a, b], 'free')
  r = vote(r, 1, a, a.right, 1220)
  assert.equal(view(r, tokens[0]).index, 0)
  assert.equal(view(r, tokens[1]).index, 1)
  assert.throws(() => vote(r, 0, a, a.right, 2000))
  r = tick(r, 2001)
  assert.equal(view(r, tokens[0]).index, 1)
  assert.throws(() => vote(r, 1, a, a.right, 2200))
  r = vote(r, 0, b, [uid()], 2300)
  assert.equal(view(r, tokens[0]).result, undefined)
  assert.equal(view(r, tokens[0]).question, undefined)
})
test('Tie, unanimity, empty questions and hidden names', () => {
  const [a, b, c] = ['award', 'poll', 'award'].map(build)
  let r = start([a, b, c], 'free')
  r = vote(vote(r, 0, a, [people[1].id]), 1, a, [people[0].id])
  r = vote(vote(r, 0, b, [people[1].id]), 1, b, [people[1].id])
  assert.equal(counts(r, a).winners.length, 2)
  assert.equal(counts(r, c).winners.length, 0)
  assert.deepEqual(counts({ ...r, hide: true }, b).rows[0].authors, [])
  assert.equal(summary(r).unanimous.pct, 100)
  assert.equal(summary(r).split.lead, 0)
  assert.equal(summary(r).awards.length, 1)
  assert.equal(summary(r).awards[0].people.length, 2)
})
test('JSON import roundtrip, ordering and malformed data rejection', () => {
  const d = { ...blank(), friends: people, questions: Object.keys(types).map(build), rounds: [uid()] }
  d.questions[0].round = d.rounds[0]
  assert.equal(byRound(d).at(-1).id, d.questions[0].id)
  assert.deepEqual(parseQuiz(JSON.stringify(d)), d)
  assert.throws(() => parseQuiz(JSON.stringify({ ...d, cover: 'https://example.invalid' })))
  d.questions[0].right = []
  assert(questionIssue(d.questions[0]))
  assert.throws(() => parseQuiz(JSON.stringify(d)))
})
