import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import '@fontsource-variable/manrope'
import '@fontsource-variable/playfair-display'
import './style.css'
import { load, save, unlock, initial, type Data, type Patch } from './vault'
import { Background, Brand, CodeForm } from './ui'
import { Builder } from './Builder'
import { Host, Guest } from './Rooms'
function Organizer() {
  const [data, set] = useState<Data>(),
    [loading, info] = useState('Загрузка…'),
    [pass, pw] = useState(''),
    [locked, lock] = useState(false),
    [saved, status] = useState('Сохранено')
  const current = useRef<Data | null>(null),
    write = useRef(0)
  function ready(d: Data) {
    current.current = d
    set(d)
  }
  useEffect(() => {
    let alive = true
    let release: (() => void) | undefined
    async function start() {
      try {
        const d = await load()
        if (!alive) return
        if (d && 'salt' in d) {
          lock(true)
          info('Введите пароль организатора')
        } else ready(d ?? initial())
      } catch {
        info('Не удалось открыть хранилище. Разрешите браузеру сохранять данные.')
      }
    }
    if (navigator.locks)
      void navigator.locks.request('itogi-editor', { ifAvailable: true }, async (l) => {
        if (!alive) return
        if (!l) {
          info('Конструктор открыт в другой вкладке. Закройте её и обновите страницу.')
          return
        }
        const held = new Promise<void>((resolve) => {
          release = resolve
        })
        await start()
        await held
      })
    else void start()
    function prevent(e: BeforeUnloadEvent) {
      if (write.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', prevent)
    return () => {
      alive = false
      release?.()
      window.removeEventListener('beforeunload', prevent)
    }
  }, [])
  const patch: Patch = (u) => {
    const next = { ...current.current!, ...u }
    ready(next)
    status('Сохранение…')
    write.current++
    void save(next).then(
      () => {
        if (!--write.current) status('Сохранено')
      },
      () => {
        write.current--
        status('Ошибка сохранения')
      },
    )
  }
  useEffect(() => {
    document.title =
      (data ? data.quiz.title + ' ' + data.quiz.year : 'Итоги года 2026') +
      ' · ' +
      (data?.room ? 'Шоу' : 'Конструктор')
  }, [data?.quiz.title, data?.quiz.year, !!data?.room])
  const animate = data?.prefs.animate ?? true
  return (
    <div className={animate ? '' : 'still'}>
      <Background animate={animate} />
      {!data ? (
        <main className="guest stack">
          <Brand />
          <div className="panel pad stack">
            <p>{loading}</p>
            {locked && (
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault()
                  try {
                    const d = await load()
                    if (d && 'salt' in d) {
                      ready(await unlock(d, pass))
                      pw('')
                    }
                  } catch {
                    info('Неверный пароль')
                  }
                }}
              >
                <input
                  aria-label="Пароль"
                  type="password"
                  value={pass}
                  onChange={(e) => pw(e.target.value)}
                />
                <button className="btn gold">Открыть конструктор</button>
              </form>
            )}
            <button className="textbtn" onClick={() => (location.hash = 'join')}>
              Войти по коду
            </button>
          </div>
        </main>
      ) : (
        <>
          {saved === 'Ошибка сохранения' && (
            <div role="alert" className="notice">
              Не удалось сохранить данные. Проверьте свободное место и сделайте экспорт в JSON.
            </div>
          )}
          {data.room ? (
            <Host data={data} patch={patch} saved={saved} />
          ) : (
            <Builder data={data} patch={patch} saved={saved} />
          )}
        </>
      )}
    </div>
  )
}
function App() {
  const [hash, set] = useState(location.hash)
  useEffect(() => {
    const update = () => set(location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  if (hash.startsWith('#join'))
    return (
      <>
        <Background animate={!matchMedia('(prefers-reduced-motion: reduce)').matches} />
        <Guest key={hash} code={hash.split('/')[1] || ''} />
      </>
    )
  if (window.LAN && !['localhost', '127.0.0.1'].includes(location.hostname))
    return (
      <>
        <Background animate />
        <main className="guest stack">
          <Brand />
          <div className="panel pad stack">
            <h2>Войти в комнату</h2>
            <CodeForm />
          </div>
        </main>
      </>
    )
  return <Organizer />
}
createRoot(document.getElementById('root')!).render(<App />)
