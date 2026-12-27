/**
 * Read access to the KOReader folder. Chromium drops it on every Logseq
 * restart and renews it only in response to a click or key press.
 */

type FolderHandle = any

/**
 * Ensure read permission on a real FSA handle. Can only renew a lapsed
 * permission from a user-activation context (e.g. the Sync button's click
 * handler). Returns true if granted, false otherwise.
 * Fake input-fallback handles always return true — they hold File
 * objects directly and need no permission.
 */
export async function ensureReadPermission(handle: FolderHandle): Promise<boolean> {
  if (!handle || handle.__fakeFsHandle) return true
  try {
    const current = await handle.queryPermission?.({ mode: 'read' })
    if (current === 'granted') return true
    const granted = await handle.requestPermission?.({ mode: 'read' })
    return granted === 'granted'
  } catch (e) {
    console.warn('sync-koreader-highlights: ensureReadPermission threw', e)
    return false
  }
}

const ACTIVATION_EVENTS = ['pointerdown', 'keydown']

/**
 * Renew access on the user's next click or key press in any of `targets`.
 * Keeps trying while there is no answer, since some keys (Escape, modifiers)
 * don't count as activation. Resolves to false if access is denied or the
 * folder was forgotten.
 */
export function grantOnActivation(getHandle: () => FolderHandle, targets: EventTarget[]): Promise<boolean> {
  return new Promise((resolve) => {
    let asking = false
    const finish = (granted: boolean) => {
      for (const t of targets) for (const type of ACTIVATION_EVENTS) t.removeEventListener(type, onActivation, true)
      resolve(granted)
    }
    const onActivation = async () => {
      if (asking) return
      asking = true
      const handle = getHandle()
      if (!handle) return finish(false)
      if (await ensureReadPermission(handle)) return finish(true)
      const state = await handle.queryPermission?.({ mode: 'read' }).catch(() => 'denied')
      if (state !== 'prompt') return finish(false)
      asking = false
    }
    for (const t of targets) for (const type of ACTIVATION_EVENTS) t.addEventListener(type, onActivation, true)
  })
}
