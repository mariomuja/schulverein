import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/backup-restore.mjs', () => ({
  createBackupSnapshot: vi.fn(async () => ({ pathname: 'schulverein-backups/x.zip', tableCount: 1 })),
  restoreBackupSnapshot: vi.fn(async () => ({ ok: true, tableCount: 1 })),
  listBackupSnapshots: vi.fn(async () => []),
}))

vi.mock('../lib/backup-blob.mjs', async () => {
  const actual = await vi.importActual('../lib/backup-blob.mjs')
  return {
    ...actual,
    blobConfigured: vi.fn(() => true),
  }
})

vi.mock('../lib/auth.js', () => ({
  getUser: vi.fn(async () => ({ id: 1, name: 'Mario', role_label: 'Vorsitzende' })),
  boardUser: vi.fn(async () => ({ id: 1, name: 'Mario', role_label: 'Vorsitzende' })),
}))

import { createBoardSnapshot, restoreBoardSnapshot } from '../app/actions/backup.js'
import { createBackupSnapshot, restoreBackupSnapshot } from '../lib/backup-restore.mjs'
import { blobConfigured } from '../lib/backup-blob.mjs'
import { getUser } from '../lib/auth.js'

function form(data) {
  return {
    get(name) {
      return data[name]
    },
  }
}

async function redirected(run) {
  try {
    await run()
    return { url: '' }
  } catch (error) {
    return { url: error.url || '', message: error.message }
  }
}

beforeEach(() => {
  globalThis.__next.cookies.clear()
  globalThis.__next.revalidated.length = 0
  createBackupSnapshot.mockClear()
  restoreBackupSnapshot.mockClear()
  blobConfigured.mockReturnValue(true)
  getUser.mockResolvedValue({ id: 1, name: 'Mario', role_label: 'Vorsitzende' })
})

describe('backup actions', () => {
  it('creates and restores snapshots for the chair', async () => {
    expect((await redirected(() => createBoardSnapshot())).url).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-ok')
    expect(globalThis.__next.revalidated).toContain('/backup')

    globalThis.__next.cookies.clear()
    expect(
      (
        await redirected(() =>
          restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip', confirm: 'WIEDERHERSTELLEN' }))
        )
      ).url
    ).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-restored')
  })

  it('guards rights, blob config and confirm failures', async () => {
    getUser.mockResolvedValueOnce({ id: 2, name: 'Ada', role_label: 'Beisitzer', backup_access: 'none' })
    expect((await redirected(() => createBoardSnapshot())).url).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('recht')

    getUser.mockResolvedValueOnce({ id: 2, name: 'Ada', role_label: 'Beisitzer', backup_access: 'read' })
    expect((await redirected(() => createBoardSnapshot())).url).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('recht')

    getUser.mockResolvedValue({ id: 2, name: 'Ada', role_label: 'Beisitzer', backup_access: 'write' })
    expect((await redirected(() => createBoardSnapshot())).url).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-ok')

    getUser.mockResolvedValue({ id: 1, name: 'Mario', role_label: 'Vorsitzende' })
    blobConfigured.mockReturnValueOnce(false)
    expect((await redirected(() => createBoardSnapshot())).url).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-blob')

    blobConfigured.mockReturnValue(true)
    getUser.mockResolvedValueOnce({ id: 2, name: 'Ada', role_label: 'Beisitzer', backup_access: 'none' })
    expect(
      (await redirected(() => restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip', confirm: 'x' })))).url
    ).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('recht')

    getUser.mockResolvedValue({ id: 1, name: 'Mario', role_label: 'Vorsitzende' })
    blobConfigured.mockReturnValueOnce(false)
    expect(
      (await redirected(() => restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip', confirm: 'x' })))).url
    ).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-blob')

    blobConfigured.mockReturnValue(true)
    restoreBackupSnapshot.mockResolvedValueOnce({ ok: false, error: 'confirm' })
    expect(
      (await redirected(() => restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip', confirm: 'x' }))))
        .url
    ).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-confirm')

    restoreBackupSnapshot.mockResolvedValueOnce({ ok: false, error: 'snapshot' })
    expect(
      (
        await redirected(() =>
          restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip', confirm: 'WIEDERHERSTELLEN' }))
        )
      ).url
    ).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-fail')

    restoreBackupSnapshot.mockRejectedValueOnce(new Error('boom'))
    expect(
      (
        await redirected(() =>
          restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip', confirm: 'WIEDERHERSTELLEN' }))
        )
      ).url
    ).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-fail')

    createBackupSnapshot.mockRejectedValueOnce(new Error('nope'))
    expect((await redirected(() => createBoardSnapshot())).url).toBe('/backup')
    expect(globalThis.__next.cookies.get('sv_flash')).toBe('backup-fail')

    expect(
      (
        await redirected(() =>
          restoreBoardSnapshot(form({ pathname: null, confirm: null }))
        )
      ).url
    ).toBe('/backup')
  })
})
