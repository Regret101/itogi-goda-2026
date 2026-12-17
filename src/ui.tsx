import {
  useEffect,
  useState,
  useRef,
  type ReactNode,
  type CSSProperties,
  type ComponentType,
} from 'react'
import {
  Camera,
  Check,
  CircleHelp,
  BarChart3,
  Medal,
  MessageCircle,
  Star,
  ListChecks,
  VenetianMask,
  X,
  Upload,
  Volume2,
  VolumeX,
  Settings,
  Maximize,
  Minimize,
  Trash2,
  Music2,
  LockKeyhole,
  LogIn,
} from 'lucide-react'
import {
  isAudio,
  isImage,
  isVideo,
  types,
  type Kind,
  type Preferences,
  type Question,
  type Friend,
} from './model'
import { changePassword, isLocked, type Data, type Patch } from './vault'
export const icons: Record<Kind, [ComponentType<any>, string]> = {
  quiz: [CircleHelp, '#80b7ff'],
  poll: [BarChart3, '#5ee6c4'],
  award: [Medal, '#ffcb71'],
  text: [MessageCircle, '#c09bff'],
  scale: [Star, '#ffa368'],
  multi: [ListChecks, '#75dbff'],
  photo: [Camera, '#ff94b1'],
  anon: [VenetianMask, '#a2aaff'],
}
export function TypeIcon({ kind }: { kind: Kind }) {
  const [Icon, color] = icons[kind]
  return (
    <span className="typeIcon" style={{ '--tone': color } as CSSProperties}>
      <Icon size={24} />
    </span>
  )
}
export function IconButton({
  title,
  click,
  children,
  cls = '',
  disabled = false,
}: {
  title: string
  click: () => void
  children: ReactNode
  cls?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className={'icon ' + cls}
      aria-label={title}
      title={title}
      disabled={disabled}
      onClick={click}
    >
      {children}
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="line">
          <h2>{title}</h2>
          <IconButton title="Закрыть" click={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Toggle({
  label,
  on,
  change,
}: {
  label: string
  on: boolean
  change: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="toggle line"
      onClick={() => change(!on)}
    >
      {label}
      <i />
    </button>
  )
}
export function Avatar({ f, size = 42 }: { f: Pick<Friend, 'photo' | 'name'>; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {f.photo ? <img alt="" src={f.photo} /> : f.name.slice(0, 1).toUpperCase()}
    </span>
  )
}
export function Media({ src }: { src: string }) {
  if (!src) return null
  if (isVideo.test(src)) return <video controls playsInline src={src} className="media" />
  if (isAudio.test(src)) return <audio controls src={src} />
  return <img alt="Иллюстрация" src={src} className="media" />
}
export function UploadFile({
  value,
  change,
  mode = 'image',
  label = 'Загрузить фото',
}: {
  value: string
  change: (s: string) => void
  mode?: 'image' | 'all' | 'audio' | 'portrait'
  label?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function read(file: File) {
    setBusy(true)
    try {
      if (file.size > 20 * 1024 * 1024) throw Error('Размер файла должен быть до 20 МБ')
      let data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      if (
        !(mode === 'audio'
          ? isAudio.test(data)
          : isImage.test(data) || (mode === 'all' && isVideo.test(data)))
      )
        throw Error('Выберите поддерживаемый формат файла')
      if (isImage.test(data) && !data.startsWith('data:image/gif')) {
        const img = new Image()
        img.src = data
        await img.decode()
        const limit = mode === 'portrait' ? 400 : 1600
        const k = Math.min(1, limit / Math.max(img.width, img.height))
        if (k < 1 || file.size > 600000) {
          const c = document.createElement('canvas')
          c.width = img.width * k
          c.height = img.height * k
          c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
          data = c.toDataURL('image/webp', 0.88)
        }
      }
      change(data)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Не удалось загрузить файл')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="upload stack">
      {value && <Media src={value} />}
      <div className="row">
        <input
          hidden
          type="file"
          ref={input}
          accept={mode === 'audio' ? 'audio/*' : mode === 'all' ? 'image/*,video/*' : 'image/*'}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void read(f)
            e.target.value = ''
          }}
        />
        <button
          type="button"
          className="btn quiet"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload />
          {busy ? 'Загрузка…' : value ? 'Заменить' : label}
        </button>
        {value && (
          <IconButton
            title="Удалить файл"
            click={() => {
              if (confirm('Удалить файл?')) change('')
            }}
          >
            <Trash2 />
          </IconButton>
        )}
      </div>
    </div>
  )
}
export function Background({ animate }: { animate: boolean }) {
  return (
    <div className="scene" aria-hidden="true">
      <div className="sky" />
      {[0, 1].map((side) => (
        <svg key={side} className={'lights side' + side} viewBox="0 0 360 112">
          <path d="M-20 23 Q175 132 368 -16" stroke="#01081a" strokeWidth="3" fill="none" />
          {Array.from({ length: 14 }, (_, i) => {
            const t = (i + 0.45) / 14,
              x = -20 + 390 * t - 2 * t * t,
              y = 23 + 218 * t - 257 * t * t
            return (
              <g
                key={i}
                transform={'translate(' + x + ' ' + y + ') rotate(' + ((i % 3) * 14 - 13) + ')'}
              >
                <rect x="-3" y="0" width="6" height="8" fill="#74563a" />
                <ellipse cy="12" rx="4" ry="6.3" style={{ animationDelay: -i * 0.71 + 's' }} />
              </g>
            )
          })}
        </svg>
      ))}
      {animate &&
        Array.from({ length: 87 }, (_, i) => (
          <i
            key={i}
            className="flake"
            style={{
              left: ((i * 37.03) % 100) + '%',
              width: 1 + (i % 4),
              animationDelay: -((i * 7.7) % 19) + 's',
              animationDuration: 9 + ((i * 3.73) % 15) + 's',
              opacity: 0.25 + (i % 5) * 0.11,
            }}
          />
        ))}
    </div>
  )
}
export function Brand() {
  return (
    <div className="brand">
      <img src="./star.svg" alt="" />
      Итоги года
    </div>
  )
}
export function Fullscreen() {
  const [full, set] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const f = () => set(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  return document.fullscreenEnabled ? (
    <IconButton
      title={full ? 'Выйти из полного экрана' : 'На весь экран'}
      click={() => {
        void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
          () => {},
        )
      }}
    >
      {full ? <Minimize /> : <Maximize />}
    </IconButton>
  ) : null
}
let ctx: AudioContext | undefined
export function sound(p: Preferences, kind: 'chime' | 'drum' | 'win' = 'chime') {
  if (!p.sound || !p.volume || !window.AudioContext) return
  const c = (ctx ??= new AudioContext())
  void c.resume()
  function note(f: number, t: number, d: number, g: number, type: OscillatorType = 'sine') {
    const a = c.createGain(),
      o = c.createOscillator(),
      start = c.currentTime + t
    o.type = type
    o.frequency.value = f
    o.connect(a)
    a.connect(c.destination)
    a.gain.setValueAtTime(0, start)
    a.gain.linearRampToValueAtTime((g * p.volume) / 100, start + 0.009)
    a.gain.exponentialRampToValueAtTime(0.0001, start + d)
    o.start(start)
    o.stop(start + d)
  }
  if (kind === 'drum') {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * 0.15), c.sampleRate),
      arr = b.getChannelData(0)
    for (let i = 0; i < arr.length; i++) arr[i] = Math.random() * 2 - 1
    for (let i = 0; i < 42; i++) {
      const t = c.currentTime + i * 0.074,
        o = c.createBufferSource(),
        g = c.createGain()
      o.buffer = b
      o.connect(g)
      g.connect(c.destination)
      g.gain.setValueAtTime(((0.018 + i * 0.002) * p.volume) / 100, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11)
      o.start(t)
      note(i % 2 ? 145 : 172, i * 0.074, 0.15, 0.07 + i * 0.004, 'triangle')
    }
  } else
    (kind === 'win' ? [392, 523, 659, 784, 1047, 1319, 1568] : [880, 1319]).forEach((f, i) => {
      note(f, 0.107 * i, 1, 0.16)
      note(f * 2, 0.107 * i, 0.5, 0.04)
    })
}
export function Music({ p }: { p: Preferences }) {
  const ref = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.volume = p.volume / 180
    if (!p.sound || !p.music) {
      el.pause()
      return
    }
    const play = () => void el.play().catch(() => {})
    play()
    document.addEventListener('pointerdown', play)
    return () => document.removeEventListener('pointerdown', play)
  }, [p.music, p.volume, p.sound])
  return <audio loop ref={ref} src={p.music || undefined} />
}
export function SoundButton({ p, change }: { p: Preferences; change: (p: Preferences) => void }) {
  return (
    <IconButton
      title={p.sound ? 'Выключить звук' : 'Включить звук'}
      click={() => {
        const next = { ...p, sound: !p.sound }
        change(next)
        sound(next)
      }}
    >
      {p.sound ? <Volume2 /> : <VolumeX />}
    </IconButton>
  )
}
export function SettingsButton({ data, patch }: { data: Data; patch: Patch }) {
  const [show, set] = useState(false),
    [security, lock] = useState(false),
    [pass, pw] = useState(''),
    [old, prev] = useState('')
  const p = data.prefs
  const put = (u: Partial<Preferences>) => patch({ prefs: { ...p, ...u } })
  function close() {
    set(false)
    lock(false)
    pw('')
    prev('')
  }
  return (
    <>
      <IconButton title="Настройки" click={() => set(true)}>
        <Settings />
      </IconButton>
      {show && (
        <Modal title="Настройки" close={close}>
          <div className="stack">
            <Toggle
              label="Праздничные звуки"
              on={p.sound}
              change={(soundOn) => {
                put({ sound: soundOn })
                sound({ ...p, sound: soundOn })
              }}
            />
            <label>
              Громкость · {p.volume} %
              <input
                type="range"
                min="0"
                max="100"
                value={p.volume}
                onChange={(e) => put({ volume: +e.target.value })}
                onPointerUp={() => sound(p)}
              />
            </label>
            <Toggle label="Анимации и снег" on={p.animate} change={(animate) => put({ animate })} />
            <Toggle label="Скрывать авторов ответов" on={p.hide} change={(hide) => put({ hide })} />
            <h3>
              <Music2 /> Музыка для шоу
            </h3>
            <UploadFile
              mode="audio"
              label="Выбрать аудиофайл"
              value={p.music}
              change={(music) => put({ music })}
            />
            {!data.room && (
              <>
                <button className="btn" onClick={() => lock(!security)}>
                  <LockKeyhole />
                  {isLocked() ? 'Изменить пароль' : 'Защитить паролем'}
                </button>
                {security && (
                  <form
                    className="stack"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      if (!pass && !confirm('Отключить защиту паролем?')) return
                      try {
                        await changePassword(data, old, pass)
                        close()
                        alert(
                          pass
                            ? 'Пароль установлен. Он понадобится при следующем открытии.'
                            : 'Пароль снят',
                        )
                      } catch {
                        alert('Проверьте старый пароль и доступ к хранилищу')
                      }
                    }}
                  >
                    <p>
                      Пароль шифрует данные на этом устройстве. Восстановить его нельзя. Сначала
                      сохраните копию JSON.
                    </p>
                    {isLocked() && (
                      <label>
                        Старый пароль
                        <input
                          type="password"
                          value={old}
                          required
                          onChange={(e) => prev(e.target.value)}
                        />
                      </label>
                    )}
                    <label>
                      Новый пароль {isLocked() ? '(оставьте пустым для снятия)' : ''}
                      <input
                        type="password"
                        minLength={6}
                        placeholder="От 6 символов"
                        value={pass}
                        required={!isLocked()}
                        onChange={(e) => pw(e.target.value)}
                      />
                    </label>
                    <button className="btn gold">Сохранить защиту</button>
                  </form>
                )}
                {isLocked() && (
                  <button className="btn" onClick={() => location.reload()}>
                    Заблокировать панель
                  </button>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
export function AnswerForm({
  q,
  self,
  photos,
  send,
  disabled = false,
}: {
  q: Question
  self?: string
  photos?: Record<string, string>
  send: (a: string[]) => void
  disabled?: boolean
}) {
  const [selected, select] = useState<string[]>([])
  const options =
    q.kind === 'scale'
      ? Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1), label: String(i + 1) }))
      : q.options
  return (
    <div className="stack">
      <div className="eyebrow">
        {types[q.kind][0]}
        {q.kind === 'anon' ? ' · без подписи' : ''}
      </div>
      <h2>{q.title || 'Текст вопроса'}</h2>
      <Media src={q.media} />
      {q.kind === 'multi' && <small>Выберите все подходящие варианты</small>}
      {options.length ? (
        <div className={'answers ' + (q.kind === 'scale' ? 'scale' : '')}>
          {options.map((o) => {
            const mine = q.kind === 'award' && q.noSelf && o.id === self
            const yes = selected.includes(o.id)
            return (
              <button
                key={o.id}
                className={'btn choice ' + (yes ? 'chosen' : '')}
                aria-pressed={yes}
                disabled={disabled || mine}
                onClick={() =>
                  select(
                    q.kind !== 'multi'
                      ? [o.id]
                      : yes
                        ? selected.filter((s) => s !== o.id)
                        : [...selected, o.id],
                  )
                }
              >
                {q.kind === 'award' && <Avatar f={{ name: o.label, photo: photos?.[o.id] || '' }} />}
                {o.label || 'Вариант'}
                {mine ? ' (вы)' : ''}
                {yes && q.kind !== 'scale' && <Check />}
              </button>
            )
          })}
        </div>
      ) : (
        <textarea
          disabled={disabled}
          maxLength={1000}
          value={selected[0] || ''}
          onChange={(e) => select([e.target.value])}
          placeholder="Ваш ответ"
          rows={4}
        />
      )}
      <button
        className="btn red"
        disabled={disabled || !selected[0]?.trim()}
        onClick={() => send(selected)}
      >
        Отправить ответ
      </button>
    </div>
  )
}
export function CodeForm({ initial = '' }: { initial?: string }) {
  const [value, set] = useState(initial)
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        location.hash = 'join/' + value
      }}
    >
      <label>
        Код комнаты
        <input
          required
          inputMode="numeric"
          pattern="[0-9]{6}"
          placeholder="6 цифр"
          value={value}
          onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
      </label>
      <button className="btn red" disabled={value.length !== 6}>
        <LogIn />
        Подключиться
      </button>
    </form>
  )
}
