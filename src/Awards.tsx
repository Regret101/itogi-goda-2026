import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Crown, Trophy, Download, Check, Medal } from 'lucide-react'
import confetti from 'canvas-confetti'
import type { Summary, Result } from './game'
import { nVotes, friendLabel, graded, plural, type Preferences, type Question } from './model'
import { Avatar, sound } from './ui'
export function celebrate(p: Preferences) {
  sound(p, 'win')
  if (!p.animate) return
  const colors = ['#ffc755', '#f04654', '#37dfba', '#fff4cc', '#88aaff']
  confetti({ particleCount: 125, spread: 110, startVelocity: 52, colors, origin: { y: 0.63 } })
  for (let i = 0; i < 6; i++)
    setTimeout(
      () =>
        confetti({
          particleCount: 50,
          startVelocity: 28,
          spread: 360,
          ticks: 80,
          gravity: 0.65,
          colors,
          shapes: ['star', 'circle'],
          origin: { x: i % 2 ? 0.83 : 0.17, y: 0.2 + Math.random() * 0.38 },
        }),
      300 + i * 370,
    )
}
export function Reveal({ q, result, p }: { q: Question; result: Result; p?: Preferences }) {
  const { winners, rows, total, texts, average } = result
  const award = q.kind === 'award' && !!total
  const levels = [...new Set(rows.filter((r) => r.count).map((r) => r.count))].slice(0, 3)
  const [stage, setStage] = useState(award && p?.animate ? levels.length : 1)
  useEffect(() => {
    if (stage > 1) {
      const id = setTimeout(() => setStage(stage - 1), 1150)
      return () => clearTimeout(id)
    }
    if (p && total) {
      if (award || q.kind === 'poll' || graded(q.kind)) celebrate(p)
      else sound(p)
    }
  }, [stage])
  return (
    <div className="stack reveal">
      <div className="center stack compact">
        <h2 className="focus">{q.title}</h2>
        <small>{nVotes(total)}</small>
      </div>
      {!total ? (
        <h3 className="center">Никто не ответил</h3>
      ) : (
        <>
          {award && (
            <div className="center stack">
              <div className="winners" key={stage}>
                {rows
                  .filter((a) => a.count === levels[stage - 1])
                  .map((a) => (
                    <div key={a.id} className="champion">
                      {stage === 1 ? (
                        <Crown className="crown" fill="#ffb630" />
                      ) : (
                        <Medal className="crown" />
                      )}
                      <Avatar f={{ name: a.label, photo: a.photo }} size={stage === 1 ? 150 : 102} />
                      <h2>{a.label}</h2>
                    </div>
                  ))}
              </div>
              <h3 className="goldtext">
                {stage === 1
                  ? winners.length > 1
                    ? 'Ничья! Первое место делят несколько участников'
                    : 'Победитель номинации'
                  : stage + '-е место'}
              </h3>
            </div>
          )}
          {stage === 1 && (
            <>
              {graded(q.kind) && <p className="center">Правильные ответы отмечены галочкой</p>}
              {q.kind === 'poll' && (
                <h3 className="goldtext center">
                  {winners.length > 1 ? 'Ничья · ' : 'Лидер · '}
                  {winners.map((w) => w.label).join(' и ')}
                </h3>
              )}
              {average && <h2 className="center goldtext">В среднем {average} из 10</h2>}
              {q.kind === 'multi' && (
                <small>Процент от числа ответивших. Можно было выбрать несколько вариантов.</small>
              )}
              <div className="stack charts">
                {rows.map((r, i) => {
                  const right = q.right.includes(r.id)
                  return (
                    <div
                      key={r.id}
                      className={
                        'stat ' +
                        (right
                          ? 'correct'
                          : winners.includes(r) && !graded(q.kind) && !average
                            ? 'first'
                            : '')
                      }
                    >
                      <div className="line">
                        <b>
                          {right && <Check />}
                          {r.label}
                        </b>
                        <span>
                          {r.count} · {r.pct}%
                        </span>
                      </div>
                      <div className="track">
                        <i style={{ width: r.pct + '%', animationDelay: i * 0.055 + 's' }} />
                      </div>
                      {!!r.authors.length && <small>{r.authors.join(', ')}</small>}
                    </div>
                  )
                })}
              </div>
              {texts.map((t, i) => (
                <div className="item enter" key={i}>
                  {t.text}
                  {t.author && <small>{t.author}</small>}
                </div>
              ))}
            </>
          )}
        </>
      )}
      {q.comment && stage === 1 && <div className="comment">{q.comment}</div>}
    </div>
  )
}
type Person = Summary['people'][number]
async function card(s: Summary, p: Person) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!
  const load = async (src: string) => {
    const a = new Image()
    a.src = src
    await a.decode()
    return a
  }
  const [bg, icon, portrait] = await Promise.all([
    load('./winter.webp'),
    load('./star.svg'),
    p.friend.photo ? load(p.friend.photo).catch(() => null) : null,
  ])
  await document.fonts.ready
  function line(t: string, y: number, size: number, color = '#fff', serif = false) {
    g.fillStyle = color
    g.textAlign = 'center'
    g.font = '800 ' + size + 'px "' + (serif ? 'Playfair Display' : 'Manrope') + ' Variable",sans-serif'
    g.fillText(t, 540, y, 938)
  }
  const titles = p.awards.flatMap((title) => {
    g.font = '800 36px "Manrope Variable"'
    const lines: string[] = []
    let row = ''
    for (const w of title.split(/(\s+)/)) {
      if (g.measureText(row + w).width > 870) {
        if (row) lines.push(row.trim())
        row = ''
      }
      row += w
    }
    return [...lines, row.trim(), '']
  })
  c.width = 1080
  c.height = Math.max(1320, 1100 + titles.length * 48)
  const h = c.height
  g.fillStyle = '#06132e'
  g.fillRect(0, 0, 1080, h)
  g.drawImage(bg, 0, h - 960, 1080, 960)
  const grad = g.createLinearGradient(0, h - 960, 0, h - 380)
  grad.addColorStop(0, '#06132e')
  grad.addColorStop(1, '#06132e33')
  g.fillStyle = grad
  g.fillRect(0, h - 960, 1080, 960)
  g.strokeStyle = '#ffdb8d'
  g.lineWidth = 3
  g.beginPath()
  g.roundRect(32, 32, 1016, h - 64, 34)
  g.stroke()
  const gold = '#ffd580'
  g.drawImage(icon, 490, 81, 100, 100)
  line(s.title + ' ' + s.year, 260, 61, gold, true)
  g.save()
  g.beginPath()
  g.arc(540, 482, 149, 0, 2 * Math.PI)
  g.fillStyle = '#203961'
  g.fill()
  if (portrait) {
    g.clip()
    const k = 298 / Math.min(portrait.width, portrait.height)
    g.drawImage(
      portrait,
      540 - (portrait.width * k) / 2,
      482 - (portrait.height * k) / 2,
      portrait.width * k,
      portrait.height * k,
    )
  } else line(p.friend.name[0].toUpperCase(), 518, 110)
  g.restore()
  g.stroke()
  line(friendLabel(p.friend), 750, 76, '#ffffff', true)
  line(
    plural(p.awards.length, ['награда', 'награды', 'наград']) +
      '   ·   ' +
      plural(p.answers, ['ответ', 'ответа', 'ответов']),
    842,
    46,
    gold,
  )
  if (s.graded) line('Верных ответов  ' + p.score + ' из ' + s.graded, 921, 38)
  titles.forEach((v, i) => line(v, 1015 + i * 48, 36, '#fff4d8'))
  const a = document.createElement('a')
  a.href = c.toDataURL('image/png')
  a.download = p.friend.name + ' ' + s.year + '.png'
  a.click()
}
export function Finale({ stats: s }: { stats: Summary }) {
  const [slide, show] = useState(0)
  const pages = ['Итоги года', 'Номинации', 'Рейтинг', 'Карточки']
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') show((i) => Math.min(i + 1, 3))
      if (e.key === 'ArrowLeft') show((i) => Math.max(0, i - 1))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const ranking = s.people.filter((p) => p.played)
  return (
    <div className="stack finale">
      <div className="row tabs">
        {pages.map((t, i) => (
          <button key={i} className={slide === i ? 'active' : ''} onClick={() => show(i)}>
            {t}
          </button>
        ))}
      </div>
      <div key={slide} className="stack enter">
        {slide === 0 ? (
          <>
            <div className="center stack">
              <Trophy className="crown" />
              <h1>
                {s.title} <em>{s.year}</em>
              </h1>
              <p>
                {plural(s.count, ['участник', 'участника', 'участников'])} ·{' '}
                {plural(s.questions, ['вопрос', 'вопроса', 'вопросов'])} ·{' '}
                {plural(s.awards.length, ['номинация', 'номинации', 'номинаций'])}
              </p>
            </div>
            {s.unanimous && (
              <div className="item">
                <small>Самое единогласное голосование · {s.unanimous.pct}% за лидера</small>
                <h3>{s.unanimous.title}</h3>
              </div>
            )}
            {s.split && (
              <div className="item">
                <small>Самое спорное голосование · разрыв {s.split.lead} п. п.</small>
                <h3>{s.split.title}</h3>
              </div>
            )}
          </>
        ) : slide === 1 ? (
          s.awards.length ? (
            s.awards.map((a, i) => (
              <div className="item stack" key={i}>
                <h3 className="goldtext">{a.title}</h3>
                {a.people.map((f) => (
                  <div key={f.id} className="row">
                    <Avatar f={f} />
                    {friendLabel(f)}
                  </div>
                ))}
              </div>
            ))
          ) : (
            <p>Нет номинаций с голосами</p>
          )
        ) : slide === 2 ? (
          ranking.length ? (
            <>
              <h3>Правильные ответы и награды</h3>
              {ranking.map((a) => (
                <div key={a.friend.id} className="line item wrap">
                  <div className="row">
                    {!!s.graded && (
                      <b className="goldtext">{1 + ranking.filter((p) => p.score > a.score).length}</b>
                    )}
                    <Avatar f={a.friend} />
                    {friendLabel(a.friend)}
                  </div>
                  <div className="row">
                    {!!s.graded && (
                      <span>
                        {a.score} / {s.graded}
                      </span>
                    )}
                    <Medal />
                    {a.awards.length}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <p>Нет участников</p>
          )
        ) : s.people.length ? (
          s.people.map((p) => (
            <div className="item stack" key={p.friend.id}>
              <div className="line wrap">
                <div className="row">
                  <Avatar f={p.friend} />
                  <b>{friendLabel(p.friend)}</b>
                </div>
                <button
                  className="btn small"
                  onClick={() => void card(s, p).catch(() => alert('Не удалось создать карточку'))}
                >
                  <Download />
                  Скачать PNG
                </button>
              </div>
              <p>
                {plural(p.awards.length, ['награда', 'награды', 'наград'])} ·{' '}
                {plural(p.answers, ['ответ', 'ответа', 'ответов'])}
                {s.graded ? ' · Верных ' + p.score + ' из ' + s.graded : ''}
              </p>
              {p.awards.map((a, i) => (
                <small key={i}>★ {a}</small>
              ))}
            </div>
          ))
        ) : (
          <p>Нет карточек</p>
        )}
      </div>
      <div className="line">
        <button className="btn small" disabled={!slide} onClick={() => show(slide - 1)}>
          <ArrowLeft />
          Назад
        </button>
        <button className="btn small" disabled={slide === 3} onClick={() => show(slide + 1)}>
          Далее
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}
