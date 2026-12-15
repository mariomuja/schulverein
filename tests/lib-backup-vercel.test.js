import { beforeEach, describe, expect, it, vi } from 'vitest'

const put = vi.fn(async (pathname) => ({ pathname, url: `https://blob.test/${pathname}` }))
const list = vi.fn(async () => ({ blobs: [] }))
const get = vi.fn(async () => ({ statusCode: 200, stream: null, blob: {} }))
const del = vi.fn(async () => undefined)

vi.mock('@vercel/blob', () => ({ put, list, get, del }))

describe('vercel blob store adapter', () => {
  beforeEach(() => {
    put.mockClear()
    list.mockClear()
    get.mockClear()
    del.mockClear()
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    process.env.BACKUP_BLOB_MODE = ''
    process.env.VERCEL = '1'
  })

  it('forwards private blob operations', async () => {
    const { createVercelBlobStore, defaultBlobStore, blobConfigured } = await import(
      '../lib/backup-blob.mjs'
    )
    expect(blobConfigured()).toBe(true)
    expect(defaultBlobStore().put).toBeTypeOf('function')
    const store = createVercelBlobStore()
    await store.put('schulverein-backups/a.zip', Buffer.from('zip'))
    expect(put).toHaveBeenCalledWith(
      'schulverein-backups/a.zip',
      expect.any(Buffer),
      expect.objectContaining({ access: 'private', addRandomSuffix: false })
    )
    await store.put('schulverein-backups/b.zip', Buffer.from('zip'), { contentType: 'application/zip' })
    await store.list({})
    expect(list).toHaveBeenCalled()
    await store.get('schulverein-backups/a.zip')
    expect(get).toHaveBeenCalledWith(
      'schulverein-backups/a.zip',
      expect.objectContaining({ access: 'private', useCache: false })
    )
    await store.del('https://blob.test/schulverein-backups/a.zip')
    expect(del).toHaveBeenCalled()
  })
})
