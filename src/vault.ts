import { get, set } from 'idb-keyval'
import { blank, type Quiz, type Preferences, type Question } from './model'
import type { Room } from './game'
export type Archive = { date: number; room: Room }
export type Data = { quiz: Quiz; edit?: Question; prefs: Preferences; room?: Room; history: Archive[] }
export type Patch = (update: Partial<Data>) => void
export const initial = (): Data => ({
  quiz: blank(),
  prefs: {
    volume: 40,
    animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    sound: true,
    music: '',
    hide: true,
  },
  history: [],
})
type Cipher = { salt: Uint8Array<ArrayBuffer>; key: CryptoKey }
type Sealed = { salt: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer>; bytes: ArrayBuffer }
const vault = 'itogi-goda-2026-v1'
export const load = () => get<Data | Sealed>(vault)
export async function derive(
  pass: string,
  salt = crypto.getRandomValues(new Uint8Array(16)),
): Promise<Cipher> {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, [
    'deriveKey',
  ])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, hash: 'SHA-256', iterations: 600000 },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  return { key, salt }
}
let cipher: Cipher | undefined
export function isLocked() {
  return !!cipher
}
export async function unlock(data: Sealed, password: string) {
  const c = await derive(password, data.salt)
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.iv }, c.key, data.bytes)
  cipher = c
  return JSON.parse(new TextDecoder().decode(plaintext)) as Data
}
async function persist(data: Data, c?: Cipher) {
  if (!c) return set(vault, data)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    c.key,
    new TextEncoder().encode(JSON.stringify(data)),
  )
  await set(vault, { salt: c.salt, iv, bytes })
}
let queue = Promise.resolve()
let revision = 0
export function save(data: Data) {
  const request = ++revision
  queue = queue.catch(() => {}).then(() => (request === revision ? persist(data, cipher) : undefined))
  return queue
}
export async function changePassword(data: Data, old: string, pass: string) {
  if (cipher) {
    const stored = await load()
    if (!stored || !('salt' in stored)) throw Error()
    await unlock(stored, old)
  }
  const c = pass ? await derive(pass) : undefined
  await queue
  await persist(data, c)
  cipher = c
}
