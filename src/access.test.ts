import { afterEach, describe, expect, it, vi } from 'vitest'
import { grantOnActivation } from './access'

const flush = () => new Promise((r) => setTimeout(r))

function fakeHandle(...answers: string[]) {
  let state = 'prompt'
  return {
    queryPermission: vi.fn(async () => state),
    requestPermission: vi.fn(async () => {
      state = answers.shift() ?? state
      return state
    }),
  }
}

describe('grantOnActivation', () => {
  afterEach(() => vi.restoreAllMocks())

  it('asks for access on the first click, not before', async () => {
    const handle = fakeHandle('granted')
    const page = new EventTarget()
    const granted = grantOnActivation(() => handle, [page])
    await flush()
    expect(handle.requestPermission).not.toHaveBeenCalled()
    page.dispatchEvent(new Event('pointerdown'))
    expect(await granted).toBe(true)
  })

  it('listens in every window, and stops everywhere once granted', async () => {
    const handle = fakeHandle('granted')
    const [plugin, host] = [new EventTarget(), new EventTarget()]
    const granted = grantOnActivation(() => handle, [plugin, host])
    host.dispatchEvent(new Event('keydown'))
    expect(await granted).toBe(true)
    plugin.dispatchEvent(new Event('pointerdown'))
    host.dispatchEvent(new Event('pointerdown'))
    await flush()
    expect(handle.requestPermission).toHaveBeenCalledTimes(1)
  })

  it('tries again on the next click when the first one gave no answer', async () => {
    const handle = fakeHandle('prompt', 'granted')
    const page = new EventTarget()
    const granted = grantOnActivation(() => handle, [page])
    page.dispatchEvent(new Event('keydown'))
    await flush()
    page.dispatchEvent(new Event('pointerdown'))
    expect(await granted).toBe(true)
  })

  it('gives up when access is denied', async () => {
    const handle = fakeHandle('denied')
    const page = new EventTarget()
    const granted = grantOnActivation(() => handle, [page])
    page.dispatchEvent(new Event('pointerdown'))
    expect(await granted).toBe(false)
  })

  it('gives up when the folder was forgotten meanwhile', async () => {
    const page = new EventTarget()
    const granted = grantOnActivation(() => null, [page])
    page.dispatchEvent(new Event('pointerdown'))
    expect(await granted).toBe(false)
  })
})
