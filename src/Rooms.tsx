import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Check,
  Copy,
  ArrowRight,
  Users,
  LogOut,
  Radio,
  QrCode,
  RefreshCw,
  ArrowLeft,
  Clock3,
} from 'lucide-react'
import { uid, roomCode, friendLabel, types, type Question } from './model'
import {
  transition,
  tick,
  counts,
  view,
  summary,
  deadline,
  handle,
  type Room,
  type GuestView,
} from './game'
import type { Data, Patch } from './vault'
import { host, connect } from './net'
import {
  Brand,
  Modal,
  CodeForm,
  Avatar,
  Media,
  SoundButton,
  SettingsButton,
  Fullscreen,
  AnswerForm,
  Music,
  sound,
  IconButton,
} from './ui'
import { Finale, Reveal, celebrate } from './Awards'
function Invite({ code }: { code: string }) {
  const addresses = window.LAN?.length ? window.LAN : [location.origin + location.pathname]
  const [base, set] = useState(addresses[0]),
    [ok, copy] = useState(false)
  const link = base + '#join/' + code
  return (
    <div className="invite stack center">
      <QRCodeSVG value={link} marginSize={3} size={188} bgColor="white" fgColor="#051330" />
      <small>Код комнаты</small>
      <b className="code">
        {code.slice(0, 3)} {code.slice(3)}
      </b>
      {addresses.length > 1 && (
        <select aria-label="Адрес сети" value={base} onChange={(e) => set(e.target.value)}>
          {addresses.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      )}
      <button
        className="btn quiet small"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            copy(true)
            setTimeout(() => copy(false), 2300)
          } catch {
            prompt('Ссылка на комнату', link)
          }
        }}
      >
        {ok ? <Check /> : <Copy />}
        {ok ? 'Скопировано' : 'Копировать ссылку'}
      </button>
      <small>{link}</small>
    </div>
  )
}
function Numbers({ ms }: { ms: number }) {
  return (
    <div className="countdown">
      <span key={Math.ceil(ms / 1050)}>{Math.max(1, Math.ceil(ms / 1050))}</span>
    </div>
  )
}
function OnScreen({ q, photos }: { q: Question; photos: Record<string, string> }) {
  return (
    <div className="stack center">
      <div className="eyebrow">
        {[q.round, q.category, types[q.kind][0]].filter(Boolean).join(' · ')}
      </div>
      <h2 className="focus">{q.title}</h2>
      <Media src={q.media} />
      <div className="answers">
        {q.options.map((o) => (
          <div className="item row" key={o.id}>
            {q.kind === 'award' && <Avatar f={{ name: o.label, photo: photos[o.id] }} />}
            {o.label}
          </div>
        ))}
      </div>
      {!q.options.length && (
        <p>{q.kind === 'scale' ? 'Оцените от 1 до 10' : 'Напишите ответ на телефоне'}</p>
      )}
    </div>
  )
}
export function Host({ data, patch, saved }: { data: Data; patch: Patch; saved: string }) {
  const r = data.room!,
    p = data.prefs,
    { quiz: d, phase, index, players, mode } = r
  const [network, status] = useState('Подключение…'),
    [online, connected] = useState<string[]>([]),
    [qr, invite] = useState(false)
  const [now, time] = useState(Date.now())
  const current = useRef(r),
    server = useRef<ReturnType<typeof host> | null>(null)
  const q = d.questions[index],
    live = mode === 'live',
    last = index === d.questions.length - 1
  const total = players.length
  const done = live
    ? players.filter((a) => a.answers[q.id]).length
    : players.filter((a) => a.index >= d.questions.length).length
  const end = live ? deadline(q, r.since) : 0
  const animating = useRef(p.animate)
  animating.current = p.animate
  function project(token: string) {
    const state = current.current
    const item = state.quiz.questions[state.index]
    if (state.phase === 'result' && item.kind === 'award' && animating.current) {
      const levels = new Set(
        counts(state, item)
          .rows.filter((o) => o.count)
          .map((o) => o.count),
      )
      const delay = Math.max(0, Math.min(3, levels.size) - 1) * 1150
      if (Date.now() < state.since + delay)
        return { ...view({ ...state, phase: 'countdown' }, token), remaining: 0 }
    }
    return view(state, token)
  }
  function change(next: Room) {
    if (next === current.current) return
    current.current = next
    patch({ room: next })
  }
  useEffect(() => {
    const s = host(
      r.code,
      (msg) => {
        try {
          change(tick(current.current))
          change(handle(current.current, msg))
          return { v: project(msg.token) }
        } catch (e) {
          return { error: e instanceof Error ? e.message : 'Ошибка ответа', v: project(msg?.token) }
        }
      },
      status,
      connected,
    )
    server.current = s
    const interval = window.setInterval(() => {
      const state = current.current
      if (state.phase === 'play' || state.phase === 'countdown') {
        change(tick(state))
        time(Date.now())
      }
    }, 160)
    return () => {
      clearInterval(interval)
      s.close()
    }
  }, [r.code])
  useEffect(() => {
    server.current?.broadcast((token) => ({ v: project(token) }))
    let revealTimer: number | undefined
    if (phase === 'result' && q.kind === 'award') {
      const levels = new Set(
        counts(r, q)
          .rows.filter((o) => o.count)
          .map((o) => o.count),
      )
      if (levels.size > 1)
        revealTimer = window.setTimeout(
          () => server.current?.broadcast((token) => ({ v: view(current.current, token) })),
          (Math.min(3, levels.size) - 1) * 1150 + 100,
        )
    }
    if (phase === 'countdown') sound(p, 'drum')
    if (phase === 'final') celebrate(p)
    if (phase === 'play') sound(p)
    if (phase !== 'lobby') window.scrollTo(0, 0)
    return () => clearTimeout(revealTimer)
  }, [phase, index])
  useEffect(() => {
    if (phase === 'lobby' || phase === 'play')
      server.current?.broadcast((token) => ({ v: view(current.current, token) }))
  }, [players])
  const advance = () => {
    if (document.querySelector('dialog[open]')) return
    if (phase === 'lobby') {
      if (!players.length && !confirm('В комнате пока никого нет. Начать без участников?')) return
      change(transition(r, 'play', 0))
    } else if (phase === 'play') {
      if (
        done < total &&
        (!end || now < end) &&
        !confirm('Не все успели ответить. Закрыть приём ответов?')
      )
        return
      change(transition(r, 'countdown', live ? index : 0))
    } else if (phase === 'result') {
      if (last) change(transition(r, 'final', index))
      else change(transition(r, live ? 'play' : 'countdown', index + 1))
    }
  }
  function leave() {
    if (
      phase !== 'final' &&
      !confirm('Завершить игру сейчас? Черновик останется. Прерванная игра не попадёт в историю.')
    )
      return
    const history =
      phase === 'final'
        ? [
            { date: Date.now(), room: { ...r, players: players.map((a) => ({ ...a, token: '' })) } },
            ...data.history,
          ]
        : data.history
    patch({ room: undefined, history })
    if (document.fullscreenElement) void document.exitFullscreen()
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        document.querySelector('dialog[open]') ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
      )
        return
      if (e.key === 'f' || e.key === 'а') {
        if (document.fullscreenElement) void document.exitFullscreen()
        else void document.documentElement.requestFullscreen?.()
      }
      if (phase !== 'final' && (e.key === 'ArrowRight' || e.key === ' ')) {
        e.preventDefault()
        advance()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const label =
    phase === 'lobby'
      ? 'Начать игру'
      : phase === 'play'
        ? live
          ? 'Раскрыть результат'
          : 'К результатам'
        : last
          ? 'Итоги года'
          : live
            ? 'Следующий вопрос'
            : 'Следующий результат'
  return (
    <main className="stage enter">
      <Music p={p} />
      <div className="line wrap stagehead">
        <div className="row">
          <button className="btn quiet small" onClick={() => invite(true)}>
            <QrCode />
            {r.code}
          </button>
          <small>
            <Users size={16} /> {players.filter((a) => online.includes(a.token)).length} в сети
          </small>
        </div>
        <div className="row tight">
          <SoundButton p={p} change={(prefs) => patch({ prefs })} />
          <SettingsButton
            data={data}
            patch={(u) => {
              if (u.prefs && u.prefs.hide !== current.current.hide) {
                const next = { ...current.current, hide: u.prefs.hide }
                current.current = next
                patch({ ...u, room: next })
                server.current?.broadcast((token) => ({ v: project(token) }))
              } else patch(u)
            }}
          />{' '}
          <Fullscreen />
          <IconButton title="Выйти из комнаты" click={leave}>
            <LogOut />
          </IconButton>
        </div>
      </div>
      {network && (
        <div className="line item wrap">
          {network}
          <button
            className="btn small"
            onClick={() => {
              if (confirm('Изменить код? Участникам нужно будет открыть новую ссылку.'))
                change({ ...r, code: roomCode() })
            }}
          >
            <RefreshCw />
            Сменить код
          </button>
        </div>
      )}
      <section className="panel pad stack show" key={phase + index}>
        {phase === 'lobby' ? (
          <div className="lobby">
            <div className="stack">
              <div className="eyebrow">{live ? 'Живое шоу' : 'Свободное прохождение'}</div>
              <h1>
                {d.title} <em>{d.year}</em>
              </h1>
              <Media src={d.cover} />
              {d.description && <p>{d.description}</p>}
              <h3>Участники · {total}</h3>
              {!total ? (
                <p>Покажите друзьям QR-код или отправьте ссылку</p>
              ) : (
                <div className="row wrap">
                  {players.map((a) => (
                    <div className="row chip" key={a.token}>
                      <Avatar f={a.friend} size={30} />
                      {friendLabel(a.friend)}
                      {!online.includes(a.token) && ' · не в сети'}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <Invite code={r.code} />
          </div>
        ) : phase === 'play' ? (
          <>
            {live ? (
              <>
                <div className="line">
                  <small>
                    Вопрос {index + 1} из {d.questions.length}
                  </small>
                  {!!end && (
                    <b className="goldtext">
                      <Clock3 /> {end > now ? Math.ceil((end - now) / 1000) + ' с' : 'Время вышло'}
                    </b>
                  )}
                </div>
                <OnScreen q={q} photos={Object.fromEntries(d.friends.map((f) => [f.id, f.photo]))} />
              </>
            ) : (
              <>
                <h2 className="focus">Свободное прохождение</h2>
                {d.questions.map((a, i) => (
                  <div className="line item" key={a.id}>
                    <span>
                      {i + 1}. {a.title}
                    </span>
                    <b>
                      {players.filter((p) => p.answers[a.id]).length} / {total}
                    </b>
                  </div>
                ))}
              </>
            )}
            <div className="stack compact">
              <h3>
                {live ? 'Ответили' : 'Завершили'} · {done} из {total}
              </h3>
              <div className="track">
                <i style={{ width: (100 * done) / (total || 1) + '%' }} />
              </div>
            </div>
          </>
        ) : phase === 'countdown' ? (
          <Numbers ms={Math.min(3150, 3150 + r.since - now)} />
        ) : phase === 'result' ? (
          <>
            <small>
              Результат {index + 1} из {d.questions.length}
            </small>
            <Reveal q={q} result={counts(r, q)} p={p} />
          </>
        ) : (
          <Finale stats={summary(r)} />
        )}
      </section>
      <div className="line wrap foot">
        <small>
          {saved} · {phase === 'final' ? '← → Слайды' : 'Пробел или →'} · F Полный экран
        </small>
        {phase === 'final' ? (
          <button className="btn gold" onClick={leave}>
            Завершить и сохранить
            <Check />
          </button>
        ) : (
          phase !== 'countdown' && (
            <button className="btn red" onClick={advance}>
              {label}
              <ArrowRight />
            </button>
          )
        )}
      </div>
      {qr && (
        <Modal title="Вход в комнату" close={() => invite(false)}>
          <Invite code={r.code} />
        </Modal>
      )}
    </main>
  )
}
export function Guest({ code }: { code: string }) {
  const [token] = useState(() => {
    const key = 'guest-2026-' + code
    let id = localStorage.getItem(key)
    if (!id) {
      id = uid()
      localStorage.setItem(key, id)
    }
    return id
  })
  const [v, set] = useState<GuestView>(),
    [status, info] = useState('Подключаемся…'),
    [error, warn] = useState(''),
    [name, type] = useState(''),
    [id, pick] = useState('')
  const [limit, until] = useState(0),
    [now, time] = useState(Date.now()),
    [waiting, wait] = useState(false)
  const connection = useRef<ReturnType<typeof connect> | null>(null)
  const valid = /^\d{6}$/.test(code)
  useEffect(() => {
    if (!valid) return
    const c = connect(
      code,
      token,
      (res) => {
        wait(false)
        warn(res.error || '')
        if (res.v) {
          const t = Date.now()
          set(res.v)
          until(t + res.v.remaining)
          time(t)
          if (res.v.phase === 'final' && res.v.summary) connection.current?.close()
        }
      },
      info,
    )
    connection.current = c
    const i = setInterval(() => time(Date.now()), 200)
    return () => {
      clearInterval(i)
      c.close()
    }
  }, [code])
  const q = v?.question
  const disabled = waiting || !!status
  const send = (packet: object) => {
    wait(true)
    warn('')
    connection.current?.send({ token, ...packet })
  }
  return (
    <main className="guest enter">
      <div className="line">
        <Brand />
        <Fullscreen />
      </div>
      <div className="panel pad stack">
        {!valid ? (
          <>
            <h2>Войти по коду</h2>
            <CodeForm />
          </>
        ) : (
          <>
            {status && <p className="notice">{status}</p>}
            {error && <strong role="alert">{error}</strong>}
            {v &&
              (!v.player ? (
                <>
                  <h2>
                    {v.title} <em>{v.year}</em>
                  </h2>
                  <Media src={v.cover} />
                  <p>{v.description}</p>
                  {v.roster ? (
                    <>
                      <h3>Кто вы?</h3>
                      {v.available?.length ? (
                        v.available.map((f) => (
                          <button
                            key={f.id}
                            className={'choice btn ' + (id === f.id ? 'chosen' : '')}
                            onClick={() => pick(f.id)}
                          >
                            <Avatar f={f} />
                            {friendLabel(f)}
                            {id === f.id && <Check />}
                          </button>
                        ))
                      ) : (
                        <small>Свободных имён нет</small>
                      )}
                    </>
                  ) : (
                    <label>
                      Ваше имя
                      <input maxLength={50} value={name} onChange={(e) => type(e.target.value)} />
                    </label>
                  )}
                  <button
                    className="btn red"
                    disabled={disabled || !(id || name.trim())}
                    onClick={() => send({ join: { id, name } })}
                  >
                    Войти в комнату
                  </button>
                </>
              ) : (
                <>
                  <div className="line">
                    <div className="row">
                      <Avatar f={v.player} size={32} />
                      <b>{friendLabel(v.player)}</b>
                    </div>
                    <small>{code}</small>
                  </div>
                  {v.phase === 'lobby' ? (
                    <div className="center stack">
                      <h2>
                        {v.title} <em>{v.year}</em>
                      </h2>
                      <Media src={v.cover} />
                      <p>{v.description}</p>
                      <Radio size={36} />
                      <h3>Вы в комнате!</h3>
                      <p>Ждём начала игры</p>
                    </div>
                  ) : v.phase === 'countdown' ? (
                    limit > now ? (
                      <Numbers ms={limit - now} />
                    ) : (
                      <h2>Подводим итоги…</h2>
                    )
                  ) : v.phase === 'result' && v.result && q ? (
                    <Reveal key={q.id} q={q} result={v.result} />
                  ) : v.phase === 'final' && v.summary ? (
                    <Finale stats={v.summary} />
                  ) : v.phase === 'play' && q ? (
                    <>
                      <div className="line">
                        <small>
                          Вопрос {v.index + 1} из {v.length}
                        </small>
                        {!!q.timer && (
                          <b className="goldtext">{Math.max(0, Math.ceil((limit - now) / 1000))} с</b>
                        )}
                      </div>
                      {v.answered ? (
                        <h2>Ответ принят</h2>
                      ) : q.timer > 0 && now >= limit ? (
                        <h2>Время вышло</h2>
                      ) : (
                        <>
                          <small>{[q.round, q.category].filter(Boolean).join(' · ')}</small>
                          <AnswerForm
                            key={q.id}
                            q={q}
                            self={v.player.id}
                            photos={v.photos}
                            disabled={disabled}
                            send={(answer) => send({ question: q.id, answer })}
                          />
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <h2>Вы закончили!</h2>
                      <p>Результаты объявит ведущий</p>
                    </>
                  )}
                </>
              ))}
          </>
        )}
      </div>
      <div className="line">
        <button className="textbtn" onClick={() => (location.hash = valid ? 'join' : '')}>
          <ArrowLeft />
          {valid ? 'Другой код' : 'На главную'}
        </button>
        {!!status && valid && (
          <button className="textbtn" onClick={() => location.reload()}>
            <RefreshCw />
            Повторить
          </button>
        )}
      </div>
    </main>
  )
}
