import { useState } from 'react'
import { Check, Eye, Plus, Users, ArrowLeft, X, Clock3 } from 'lucide-react'
import {
  option,
  choices,
  graded,
  types,
  questionIssue,
  friendLabel,
  normalize,
  uid,
  type Quiz,
  type Question,
  type Friend,
  type Kind,
} from './model'
import { Modal, AnswerForm, TypeIcon, Avatar, UploadFile, Toggle, IconButton } from './ui'
import type { Data, Patch } from './vault'
export const kinds = Object.keys(types) as Kind[]
export function TypePicker({ pick }: { pick: (k: Kind) => void }) {
  return (
    <div className="picker">
      {kinds.map((k) => (
        <button key={k} className="btn quiet" onClick={() => pick(k)}>
          <TypeIcon kind={k} />
          <span>
            <b>{types[k][0]}</b>
            <small>{types[k][1]}</small>
          </span>
        </button>
      ))}
    </div>
  )
}
export function FriendEditor({
  f,
  quiz,
  save,
  close,
}: {
  f?: Friend
  quiz: Quiz
  save: (f: Friend) => void
  close: () => void
}) {
  const [p, set] = useState<Friend>(f || { name: '', nick: '', photo: '', id: uid() })
  return (
    <Modal title={f ? 'Изменить друга' : 'Добавить друга'} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!p.name.trim()) return
          if (
            quiz.friends.some(
              (i) => i.id !== p.id && normalize(friendLabel(i)) === normalize(friendLabel(p)),
            )
          )
            return alert('Такое имя уже есть. Укажите другой никнейм.')
          save({ ...p, name: p.name.trim(), nick: p.nick.trim() })
        }}
      >
        <label>
          Имя
          <input
            required
            maxLength={50}
            value={p.name}
            onChange={(e) => set({ ...p, name: e.target.value })}
          />
        </label>
        <label>
          Никнейм
          <input maxLength={40} value={p.nick} onChange={(e) => set({ ...p, nick: e.target.value })} />
        </label>
        <UploadFile mode="portrait" value={p.photo} change={(photo) => set({ ...p, photo })} />
        <button className="btn gold" disabled={!p.name.trim()}>
          {f ? 'Сохранить' : 'Добавить друга'}
        </button>
      </form>
    </Modal>
  )
}
export function Preview({ q, d, close }: { q: Question; d: Quiz; close: () => void }) {
  const [done, set] = useState(false)
  return (
    <Modal title="Как увидит участник" close={close}>
      {done ? (
        <div className="stack center">
          <h2>Ответ принят</h2>
          <p>Это предпросмотр. Ответ не учитывается.</p>
          <button className="btn" onClick={() => set(false)}>
            Ещё раз
          </button>
        </div>
      ) : (
        <>
          <small>
            {[q.round, q.category, q.timer ? q.timer + ' сек.' : ''].filter(Boolean).join(' · ')}
          </small>
          <AnswerForm
            q={q}
            photos={Object.fromEntries(d.friends.map((f) => [f.id, f.photo]))}
            send={() => set(true)}
          />
        </>
      )}
    </Modal>
  )
}
export function Editor({ data, patch }: { data: Data; patch: Patch }) {
  const d = data.quiz,
    q = data.edit!
  const [preview, setPreview] = useState(false),
    [friend, setFriend] = useState(false)
  const [error, setError] = useState('')
  const exists = d.questions.some((i) => i.id === q.id)
  const change = (x: Partial<Question>) => {
    setError('')
    patch({ edit: { ...q, ...x } })
  }
  function submit() {
    const problem = questionIssue(q)
    if (problem) {
      setError(problem)
      return
    }
    patch({
      edit: undefined,
      quiz: {
        ...d,
        questions: exists ? d.questions.map((i) => (i.id === q.id ? q : i)) : [...d.questions, q],
      },
    })
  }
  function discard() {
    if (confirm('Отменить изменения вопроса?')) patch({ edit: undefined })
  }
  function toggle(o: string) {
    change({
      right:
        q.kind !== 'multi'
          ? [o]
          : q.right.includes(o)
            ? q.right.filter((i) => i !== o)
            : [...q.right, o],
    })
  }
  function addFriend(f: Friend) {
    patch({
      quiz: { ...d, friends: [...d.friends, f] },
      edit: { ...q, options: [...q.options, { id: f.id, label: friendLabel(f) }] },
    })
    setFriend(false)
  }
  return (
    <Modal title={exists ? 'Изменить вопрос' : 'Новый вопрос'} close={discard} wide>
      <div className="stack">
        <div className="line">
          <div className="row">
            <TypeIcon kind={q.kind} />
            <b>{types[q.kind][0]}</b>
          </div>
          <button className="btn quiet small" onClick={() => setPreview(true)}>
            <Eye />
            Предпросмотр
          </button>
        </div>
        <label>
          {q.kind === 'award' ? 'Название номинации' : 'Текст вопроса'}
          <textarea
            rows={2}
            placeholder={q.kind === 'award' ? 'Введите название' : 'Введите вопрос'}
            value={q.title}
            maxLength={500}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        <UploadFile
          value={q.media}
          mode={q.kind === 'photo' ? 'image' : 'all'}
          label={q.kind === 'photo' ? 'Добавить фотографию' : 'Фото, GIF или видео'}
          change={(media) => change({ media })}
        />
        {q.kind === 'award' ? (
          <>
            <div className="line wrap">
              <h3>Кандидаты · {q.options.length}</h3>
              <div className="row wrap">
                <button className="btn small" onClick={() => setFriend(true)}>
                  <Plus />
                  Друг
                </button>
                <button
                  className="btn small"
                  disabled={!d.friends.length}
                  onClick={() =>
                    change({ options: d.friends.map((f) => ({ id: f.id, label: friendLabel(f) })) })
                  }
                >
                  <Users />
                  Добавить всех
                </button>
              </div>
            </div>
            <div className="answers">
              {d.friends.map((f) => {
                const selected = q.options.some((o) => o.id === f.id)
                return (
                  <button
                    key={f.id}
                    className={'choice btn ' + (selected ? 'chosen' : '')}
                    onClick={() =>
                      change({
                        options: selected
                          ? q.options.filter((o) => o.id !== f.id)
                          : [...q.options, { id: f.id, label: friendLabel(f) }],
                      })
                    }
                  >
                    <Avatar f={f} />
                    {friendLabel(f)}
                    {selected && <Check />}
                  </button>
                )
              })}
            </div>
            <Toggle
              label="Запретить голосовать за себя"
              on={q.noSelf}
              change={(noSelf) => change({ noSelf })}
            />
          </>
        ) : choices(q.kind) ? (
          <div className="stack compact">
            <h3>Варианты ответа</h3>
            {graded(q.kind) && (
              <small>
                {q.kind === 'multi'
                  ? 'Отметьте все правильные варианты'
                  : 'Отметьте правильный вариант слева'}
              </small>
            )}
            {q.options.map((o, i) => (
              <div className="row" key={o.id}>
                {graded(q.kind) && (
                  <button
                    aria-label={'Правильный вариант ' + (i + 1)}
                    aria-pressed={q.right.includes(o.id)}
                    className={
                      'mark ' +
                      (q.right.includes(o.id) ? 'picked ' : '') +
                      (q.kind === 'multi' ? 'box' : '')
                    }
                    onClick={() => toggle(o.id)}
                  >
                    {q.right.includes(o.id) && <Check />}
                  </button>
                )}
                <input
                  placeholder={'Вариант ' + (i + 1)}
                  maxLength={150}
                  value={o.label}
                  onChange={(e) =>
                    change({
                      options: q.options.map((a) => (a === o ? { ...o, label: e.target.value } : a)),
                    })
                  }
                />
                <IconButton
                  title="Удалить вариант"
                  click={() => {
                    if (!o.label || confirm('Удалить вариант?'))
                      change({
                        options: q.options.filter((a) => a !== o),
                        right: q.right.filter((a) => a !== o.id),
                      })
                  }}
                >
                  <X />
                </IconButton>
              </div>
            ))}
            <button className="textbtn" onClick={() => change({ options: [...q.options, option()] })}>
              <Plus />
              Добавить вариант
            </button>
          </div>
        ) : (
          <small>{types[q.kind][1]}</small>
        )}
        <div className="grid2">
          <label>
            Раунд
            <select
              value={q.round}
              onChange={(e) => {
                const round = e.target.value
                if (round !== '@new') change({ round })
                else {
                  const name = prompt('Название раунда')?.trim().slice(0, 80)
                  if (name && name !== '@new')
                    patch({
                      quiz: { ...d, rounds: Array.from(new Set([...d.rounds, name])) },
                      edit: { ...q, round: name },
                    })
                }
              }}
            >
              <option value="">Без раунда</option>
              {d.rounds.map((r) => (
                <option key={r}>{r}</option>
              ))}
              <option value="@new">+ Создать раунд</option>
            </select>
          </label>
          <label>
            Категория
            <input
              list="categories"
              placeholder="Без категории"
              maxLength={80}
              value={q.category}
              onChange={(e) => change({ category: e.target.value })}
            />
          </label>
          <datalist id="categories">
            {[...new Set(d.questions.map((i) => i.category))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </datalist>
        </div>
        <div className="row">
          <Clock3 />
          <Toggle label="Таймер" on={!!q.timer} change={(on) => change({ timer: on ? 30 : 0 })} />
          {q.timer !== 0 && (
            <>
              <input
                aria-label="Секунды"
                style={{ width: 100 }}
                type="number"
                min={1}
                max={3600}
                value={q.timer === -1 ? '' : q.timer}
                onChange={(e) => change({ timer: e.target.value === '' ? -1 : +e.target.value })}
              />
              сек.
            </>
          )}
        </div>
        {q.kind !== 'anon' && (
          <Toggle label="Всегда скрывать авторов" on={q.hide} change={(hide) => change({ hide })} />
        )}
        <label>
          Комментарий после раскрытия
          <textarea
            rows={2}
            maxLength={1000}
            placeholder="Необязательно"
            value={q.comment}
            onChange={(e) => change({ comment: e.target.value })}
          />
        </label>

        <div className="line wrap editor-actions">
          {error && (
            <strong role="alert" style={{ width: '100%' }}>
              {error}
            </strong>
          )}
          <button className="textbtn" onClick={discard}>
            <ArrowLeft />
            Отмена
          </button>
          <button className="btn red" onClick={submit}>
            <Check />
            {exists ? 'Сохранить изменения' : 'Добавить вопрос'}
          </button>
        </div>
      </div>
      {preview && <Preview q={q} d={d} close={() => setPreview(false)} />}
      {friend && <FriendEditor quiz={d} save={addFriend} close={() => setFriend(false)} />}
    </Modal>
  )
}
