import { useState, useRef } from 'react'
import {
  LayoutGrid,
  Users,
  History,
  LogIn,
  Play,
  Plus,
  CloudCheck,
  Pencil,
  Ellipsis,
  Layers,
  Upload,
  Download,
  Copy,
  Trash2,
  ArrowDown,
  ArrowUp,
  GripVertical,
  Eye,
  Radio,
  Route,
  CalendarPlus,
  ChevronRight,
  FilePlus2,
  Check,
  LockKeyhole,
} from 'lucide-react'
import {
  byRound,
  blank,
  uid,
  types,
  parseQuiz,
  nFriends,
  nQuestions,
  friendLabel,
  questionIssue,
  makeQuestion,
  type Quiz,
  type Kind,
  type Question,
  type Friend,
} from './model'
import { newRoom, summary } from './game'
import { isLocked, type Data, type Patch } from './vault'
import {
  Brand,
  TypeIcon,
  Avatar,
  Modal,
  IconButton,
  SettingsButton,
  SoundButton,
  UploadFile,
  Toggle,
  sound,
} from './ui'
import { FriendEditor, Editor, Preview, TypePicker, kinds } from './Editor'
import { Finale } from './Awards'
function Details({ d, save, close }: { d: Quiz; save: (d: Quiz) => void; close: () => void }) {
  const [x, set] = useState(d)
  return (
    <Modal title="О викторине" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          save({ ...x, title: x.title.trim() })
        }}
      >
        <label>
          Название
          <input
            value={x.title}
            maxLength={100}
            required
            onChange={(e) => set({ ...x, title: e.target.value })}
          />
        </label>
        <label>
          Год
          <input
            type="number"
            min={1}
            max={9999}
            value={x.year || ''}
            required
            onChange={(e) => set({ ...x, year: +e.target.value })}
          />
        </label>
        <label>
          Описание
          <textarea
            rows={3}
            maxLength={1000}
            value={x.description}
            onChange={(e) => set({ ...x, description: e.target.value })}
          />
        </label>
        <UploadFile
          label="Загрузить обложку"
          value={x.cover}
          change={(cover) => set({ ...x, cover })}
        />
        <button className="btn gold" disabled={!x.title.trim()}>
          Сохранить
        </button>
      </form>
    </Modal>
  )
}
function exportQuiz(d: Quiz) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }))
  a.download = d.title + ' ' + d.year + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
export function Builder({ data, patch, saved }: { data: Data; patch: Patch; saved: string }) {
  const d = data.quiz,
    p = data.prefs
  const [tab, page] = useState(0),
    [dialog, set] = useState(''),
    [round, group] = useState(''),
    [original, rename] = useState(''),
    [friend, editFriend] = useState<Friend>(),
    [preview, peek] = useState<Question>(),
    [archive, past] = useState(0),
    [mode, choose] = useState<'live' | 'free'>('live')
  const [filter, category] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  const categories = [...new Set(d.questions.map((q) => q.category).filter(Boolean))]
  const close = () => set('')
  function update(x: Partial<Quiz>) {
    patch({ quiz: { ...d, ...x } })
  }
  function replace(x: Quiz) {
    if (confirm('Заменить текущий черновик? История игр сохранится.')) {
      patch({ quiz: x, edit: undefined })
      page(0)
      category('')
      close()
    }
  }
  function newQ(k: Kind, r = '') {
    patch({ edit: makeQuestion(k, r) })
    close()
  }
  function picker(r = '') {
    group(r)
    set('type')
  }
  function manage(r = '') {
    group(r)
    rename(r)
    set('round')
  }
  function removeRound(r: string) {
    if (confirm('Удалить раунд «' + r + '»? Вопросы останутся без раунда.'))
      update({
        rounds: d.rounds.filter((i) => i !== r),
        questions: d.questions.map((i) => (i.round === r ? { ...i, round: '' } : i)),
      })
  }
  function changeFriend(f: Friend, remove = false) {
    if (remove && !confirm('Удалить друга и убрать его из номинаций?')) return
    update({
      friends: remove
        ? d.friends.filter((a) => a.id !== f.id)
        : friend
          ? d.friends.map((i) => (i.id === f.id ? f : i))
          : [...d.friends, f],
      questions: d.questions.map((q) =>
        q.kind !== 'award'
          ? q
          : {
              ...q,
              options: remove
                ? q.options.filter((o) => o.id !== f.id)
                : q.options.map((o) => (o.id === f.id ? { ...o, label: friendLabel(f) } : o)),
            },
      ),
    })
    close()
  }
  function move(id: string, round: string, before?: string, after = false) {
    const q = d.questions.find((a) => a.id === id)
    if (!q || id === before) return
    const list = d.questions.filter((a) => a !== q)
    list.splice(before ? list.findIndex((a) => a.id === before) + (after ? 1 : 0) : list.length, 0, {
      ...q,
      round,
    })
    update({ questions: list })
  }
  const list = byRound(d)
  const broken = list.find((q) => questionIssue(q))
  const archived = data.history[archive]
  function rows(r: string) {
    const qs = list.filter(
      (q) => q.round === r && (!categories.includes(filter) || q.category === filter),
    )
    if (!r && !qs.length) return null
    return (
      <section
        className="round stack"
        key={r}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          move(e.dataTransfer.getData('text/plain'), r)
        }}
      >
        {r && (
          <div className="line">
            <h3>{r}</h3>
            <div className="row tight">
              <IconButton title="Изменить раунд" click={() => manage(r)}>
                <Pencil />
              </IconButton>
              <IconButton title="Удалить раунд" click={() => removeRound(r)}>
                <Trash2 />
              </IconButton>
              <IconButton title="Вопрос в раунд" click={() => picker(r)}>
                <Plus />
              </IconButton>
            </div>
          </div>
        )}
        {qs.map((q) => {
          const index = list.indexOf(q)
          return (
            <div
              key={q.id}
              className="qrow row"
              draggable
              onDragStart={(e) => e.dataTransfer.setData('text/plain', q.id)}
              onDragOver={(e) => {
                e.preventDefault()
                e.currentTarget.classList.add('over')
              }}
              onDragLeave={(e) => e.currentTarget.classList.remove('over')}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                e.currentTarget.classList.remove('over')
                move(
                  e.dataTransfer.getData('text/plain'),
                  r,
                  q.id,
                  list.findIndex((i) => i.id === e.dataTransfer.getData('text/plain')) < index,
                )
              }}
            >
              <GripVertical className="grip" />
              <span className="number">{index + 1}</span>
              <TypeIcon kind={q.kind} />
              <button className="qname" onClick={() => patch({ edit: q })}>
                <b>{q.title}</b>
                <small>
                  {[types[q.kind][0], q.category, q.timer ? q.timer + ' с' : '', questionIssue(q)]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </button>
              <div className="row tight">
                <IconButton
                  title="Выше"
                  disabled={!index}
                  click={() => move(q.id, list[index - 1].round, list[index - 1].id)}
                >
                  <ArrowUp />
                </IconButton>
                <IconButton
                  title="Ниже"
                  disabled={index === list.length - 1}
                  click={() => move(q.id, list[index + 1].round, list[index + 1].id, true)}
                >
                  <ArrowDown />
                </IconButton>
                <IconButton title="Предпросмотр" click={() => peek(q)}>
                  <Eye />
                </IconButton>
                <IconButton title="Изменить вопрос" click={() => patch({ edit: q })}>
                  <Pencil />
                </IconButton>
                <IconButton
                  title="Дублировать"
                  click={() => {
                    const copy = [...list]
                    copy.splice(index + 1, 0, { ...q, id: uid() })
                    update({ questions: copy })
                  }}
                >
                  <Copy />
                </IconButton>
                <IconButton
                  title="Удалить вопрос"
                  click={() => {
                    if (confirm('Удалить вопрос?'))
                      update({ questions: d.questions.filter((a) => a !== q) })
                  }}
                >
                  <Trash2 />
                </IconButton>
              </div>
            </div>
          )
        })}
        {!qs.length && (
          <button className="textbtn" onClick={() => picker(r)}>
            <Plus />
            Добавить вопрос в раунд
          </button>
        )}
      </section>
    )
  }
  return (
    <>
      <header>
        <div className="bar">
          <Brand />
          <nav>
            {[LayoutGrid, Users, History].map((Icon, i) => (
              <button key={i} className={tab === i ? 'active' : ''} onClick={() => page(i)}>
                <Icon />
                {['Конструктор', 'Друзья', 'История'][i]}
              </button>
            ))}
          </nav>
          <div className="row tools">
            <SoundButton p={p} change={(prefs) => patch({ prefs })} />
            <SettingsButton data={data} patch={patch} />
            <span className="divider" />
            <button className="btn quiet small" onClick={() => (location.hash = 'join')}>
              <LogIn />
              Войти по коду
            </button>
          </div>
        </div>
      </header>
      <main className="desk enter" key={tab}>
        {tab === 0 ? (
          <>
            <div className="hero line">
              <div className="intro">
                <div className="row title">
                  {d.cover && <img src={d.cover} alt="" />}
                  <h1>
                    {d.title} <em>{d.year}</em>
                  </h1>
                  <IconButton title="Изменить викторину" click={() => set('details')}>
                    <Pencil />
                  </IconButton>
                </div>
                <div className="meta row">
                  <span className="row">
                    {isLocked() ? <LockKeyhole /> : <CloudCheck />}
                    {saved}
                  </span>
                  <i />
                  {nQuestions(list.length)}
                  <i />
                  {nFriends(d.friends.length)}
                </div>
              </div>
              <div className="row actions">
                <button className="btn red" onClick={() => set('room')}>
                  <Play fill="currentColor" />
                  Создать комнату
                </button>
                <IconButton title="Меню викторины" cls="outline" click={() => set('more')}>
                  <Ellipsis />
                </IconButton>
              </div>
            </div>
            <section className="panel questions">
              <div className="line panelhead">
                <h2>
                  <Layers />
                  Вопросы <span className="badge">{list.length}</span>
                </h2>
                <div className="row">
                  {!!categories.length && (
                    <select
                      aria-label="Фильтр по категории"
                      value={filter}
                      onChange={(e) => category(e.target.value)}
                    >
                      <option value="">Все категории</option>
                      {categories.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  )}
                  <button className="btn quiet small" onClick={() => manage()}>
                    <Plus />
                    Добавить раунд
                  </button>
                </div>
              </div>
              {!list.length && !d.rounds.length ? (
                <div className="empty">
                  <div className="gift">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <img src="./gift.webp" alt="" />
                  </div>
                  <h2>Пока нет вопросов</h2>
                  <p>Добавьте первый вопрос, чтобы начать викторину</p>
                  <button className="btn gold" onClick={() => picker()}>
                    <Plus />
                    Добавить вопрос
                  </button>
                </div>
              ) : (
                <div className="rounds">
                  {['', ...d.rounds].map(rows)}
                  <button className="btn gold" onClick={() => picker()}>
                    <Plus />
                    Добавить вопрос
                  </button>
                </div>
              )}
            </section>
            <div className="quick">
              <h3>Быстрое добавление</h3>
              <div className="typegrid">
                {kinds.map((k) => (
                  <button key={k} title={types[k][1]} onClick={() => newQ(k)}>
                    <TypeIcon kind={k} />
                    {types[k][0]}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : tab === 1 ? (
          <>
            <div className="hero line">
              <div>
                <h1>
                  Друзья <em>{d.friends.length}</em>
                </h1>
                <p>Участники и кандидаты для номинаций</p>
              </div>
              <button
                className="btn red"
                onClick={() => {
                  editFriend(undefined)
                  set('friend')
                }}
              >
                <Plus />
                Добавить друга
              </button>
            </div>
            <section className="panel pad stack">
              {!d.friends.length ? (
                <div className="empty">
                  <Users size={54} />
                  <h2>Список пока пуст</h2>
                  <p>
                    Без списка гости смогут ввести имя при входе.
                    <br />
                    Если вы добавите друзей, войти можно будет только под одним из их имён.
                  </p>
                </div>
              ) : (
                d.friends.map((f) => (
                  <div className="line item" key={f.id}>
                    <div className="row">
                      <Avatar f={f} />
                      <b>{friendLabel(f)}</b>
                    </div>
                    <div className="row">
                      <IconButton
                        title="Изменить друга"
                        click={() => {
                          editFriend(f)
                          set('friend')
                        }}
                      >
                        <Pencil />
                      </IconButton>
                      <IconButton title="Удалить друга" click={() => changeFriend(f, true)}>
                        <Trash2 />
                      </IconButton>
                    </div>
                  </div>
                ))
              )}
            </section>
          </>
        ) : (
          <>
            <div className="hero">
              <h1>История игр</h1>
            </div>
            <section className="panel pad stack">
              {!data.history.length ? (
                <div className="empty">
                  <History size={54} />
                  <h2>Здесь появятся итоги</h2>
                  <p>Завершённые игры сохраняются в этом браузере</p>
                </div>
              ) : (
                data.history.map(({ date, room }, i) => (
                  <div className="line item wrap" key={date}>
                    <div>
                      <b>
                        {room.quiz.title} {room.quiz.year}
                      </b>
                      <small>
                        {new Date(date).toLocaleString('ru')} · {nQuestions(room.quiz.questions.length)}
                      </small>
                    </div>
                    <div className="row wrap">
                      <button
                        className="btn small"
                        onClick={() => {
                          past(i)
                          set('past')
                        }}
                      >
                        Итоги
                        <ChevronRight />
                      </button>
                      <button
                        className="btn small"
                        onClick={() => replace({ ...room.quiz, year: room.quiz.year + 1 })}
                      >
                        <CalendarPlus />
                        Как шаблон
                      </button>
                      <IconButton
                        title="Удалить игру"
                        click={() => {
                          if (confirm('Удалить игру из истории?'))
                            patch({ history: data.history.filter((a) => a.date !== date) })
                        }}
                      >
                        <Trash2 />
                      </IconButton>
                    </div>
                  </div>
                ))
              )}
            </section>
          </>
        )}
      </main>
      {dialog === 'past' && archived && (
        <Modal wide title="История игры" close={close}>
          <Finale stats={summary(archived.room)} />
        </Modal>
      )}
      {dialog === 'details' && (
        <Details
          d={d}
          save={(quiz) => {
            update(quiz)
            close()
          }}
          close={close}
        />
      )}
      {dialog === 'friend' && <FriendEditor f={friend} quiz={d} save={changeFriend} close={close} />}
      {dialog === 'type' && (
        <Modal title="Выберите тип вопроса" close={close} wide>
          <TypePicker pick={(k) => newQ(k, round)} />
        </Modal>
      )}
      {dialog === 'round' && (
        <Modal title={original ? 'Изменить раунд' : 'Добавить раунд'} close={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const name = round.trim()
              if (!name || name === '@new' || (d.rounds.includes(name) && name !== original))
                return alert('Укажите уникальное название раунда')
              update({
                rounds: original
                  ? d.rounds.map((i) => (i === original ? name : i))
                  : [...d.rounds, name],
                questions: original
                  ? d.questions.map((q) => (q.round === original ? { ...q, round: name } : q))
                  : d.questions,
              })
              close()
            }}
          >
            <label>
              Название раунда
              <input value={round} maxLength={80} onChange={(e) => group(e.target.value)} />
            </label>
            <button className="btn gold" disabled={!round.trim()}>
              Сохранить
            </button>
          </form>
        </Modal>
      )}
      {dialog === 'more' && (
        <Modal title="Меню викторины" close={close}>
          <div className="stack">
            <button className="btn" onClick={() => set('details')}>
              <Pencil />
              Название и обложка
            </button>
            <button
              className="btn"
              onClick={() => {
                exportQuiz(d)
                close()
              }}
            >
              <Download />
              Экспорт в JSON
            </button>
            <button className="btn" onClick={() => upload.current?.click()}>
              <Upload />
              Импорт из JSON
            </button>
            <input
              hidden
              ref={upload}
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  replace(parseQuiz(await f.text()))
                } catch {
                  alert('Файл повреждён или имеет неподходящий формат. Текущий черновик сохранён.')
                }
              }}
            />
            <button className="btn" onClick={() => replace({ ...d, year: d.year + 1 })}>
              <CalendarPlus />
              Использовать в следующем году
            </button>
            <button className="btn" onClick={() => replace(blank())}>
              <FilePlus2 />
              Новая викторина
            </button>
            <small>
              Данные хранятся только в этом браузере. Для переноса на другое устройство сохраните JSON.
            </small>
          </div>
        </Modal>
      )}
      {dialog === 'room' && (
        <Modal title="Создать комнату" close={close}>
          <div className="stack">
            {!list.length ? (
              <>
                <p>Сначала добавьте хотя бы один вопрос.</p>
                <button className="btn gold" onClick={() => picker()}>
                  <Plus />
                  Добавить вопрос
                </button>
              </>
            ) : broken ? (
              <>
                <p>
                  «{broken.title}». {questionIssue(broken)}
                </p>
                <button
                  className="btn gold"
                  onClick={() => {
                    close()
                    patch({ edit: broken })
                  }}
                >
                  Исправить
                </button>
              </>
            ) : (
              <>
                <button
                  className={'choice btn ' + (mode === 'live' ? 'chosen' : '')}
                  onClick={() => choose('live')}
                >
                  <Radio />
                  <span>
                    Живое шоу<small>Вы переключаете вопросы на общем экране</small>
                  </span>
                  {mode === 'live' && <Check />}
                </button>
                <button
                  className={'choice btn ' + (mode === 'free' ? 'chosen' : '')}
                  onClick={() => choose('free')}
                >
                  <Route />
                  <span>
                    Свободное прохождение<small>Каждый отвечает в своём темпе</small>
                  </span>
                  {mode === 'free' && <Check />}
                </button>
                <Toggle
                  label="Скрывать авторов ответов"
                  on={p.hide}
                  change={(hide) => patch({ prefs: { ...p, hide } })}
                />
                <small>
                  Оставьте вкладку ведущего открытой до конца игры.{' '}
                  {window.LAN
                    ? 'Подключитесь к одной сети Wi-Fi.'
                    : 'Для подключения нужен интернет. Связь между браузерами устанавливается через PeerJS.'}
                </small>
                <button
                  className="btn red"
                  onClick={() => {
                    sound(p)
                    patch({ room: newRoom(d, mode, p.hide) })
                  }}
                >
                  <Play />
                  Открыть комнату
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {data.edit && <Editor data={data} patch={patch} />}
      {preview && <Preview q={preview} d={d} close={() => peek(undefined)} />}
    </>
  )
}
