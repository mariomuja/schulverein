/** @vitest-environment happy-dom */
import { createElement as h } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installBrowser } from './components-support.js'
import BackupRestorePanel from '../components/BackupRestorePanel.js'

vi.mock('../app/actions/backup.js', () => ({
  createBoardSnapshot: vi.fn(),
  restoreBoardSnapshot: vi.fn(),
}))

let restoreBrowser = () => {}

beforeEach(() => {
  restoreBrowser = installBrowser()
})

afterEach(() => {
  cleanup()
  restoreBrowser()
})

describe('BackupRestorePanel', () => {
  it('shows blob warning and snapshot controls', async () => {
    const user = userEvent.setup()
    const missingBare = render(h(BackupRestorePanel, { snapshots: [], blobReady: false }))
    expect(screen.getByText(/BLOB_READ_WRITE_TOKEN/)).toBeTruthy()
    expect(screen.queryByText(/Status:/)).toBeNull()
    missingBare.unmount()

    const missingYes = render(
      h(BackupRestorePanel, {
        snapshots: [],
        blobReady: false,
        blobStatus: { hasToken: true, hasStoreId: true, onVercel: false },
      })
    )
    expect(screen.getByText(/Token ja/)).toBeTruthy()
    expect(screen.getByText(/Store-ID ja/)).toBeTruthy()
    expect(screen.getByText(/Vercel nein/)).toBeTruthy()
    missingYes.unmount()

    const missingNo = render(
      h(BackupRestorePanel, {
        snapshots: [],
        blobReady: false,
        blobStatus: { hasToken: false, hasStoreId: false, onVercel: true },
      })
    )
    expect(screen.getByText(/Token nein/)).toBeTruthy()
    expect(screen.getByText(/Store-ID nein/)).toBeTruthy()
    expect(screen.getByText(/Vercel ja/)).toBeTruthy()
    missingNo.unmount()

    const empty = render(h(BackupRestorePanel, { snapshots: [], blobReady: true }))
    expect(screen.getByText(/Noch keine Snapshots/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Snapshot erstellen' })).toBeTruthy()
    empty.unmount()

    const readonly = render(
      h(BackupRestorePanel, {
        snapshots: [{ pathname: 'schulverein-backups/a.zip', label: 'Snap A' }],
        blobReady: true,
        canWrite: false,
      })
    )
    expect(screen.getByText(/Nur Leserecht — Snapshots können nicht erstellt/)).toBeTruthy()
    expect(screen.getByText(/Wiederherstellen ist nicht freigeschaltet/)).toBeTruthy()
    readonly.unmount()

    const snapshots = [
      { pathname: 'schulverein-backups/a.zip', label: 'Snap A' },
      { pathname: 'schulverein-backups/b.zip', label: '' },
    ]
    render(h(BackupRestorePanel, { snapshots, blobReady: true }))
    expect(screen.getByLabelText('Snapshot')).toBeTruthy()
    expect(screen.getByText(/Beim Wiederherstellen werden keine Daten gelöscht/)).toBeTruthy()
    await user.selectOptions(screen.getByLabelText('Snapshot'), 'schulverein-backups/b.zip')
    await user.click(screen.getByRole('button', { name: 'Wiederherstellen' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText(/nur fehlende Datensätze/)).toBeTruthy()
    expect(screen.getByText(/schulverein-backups\/b\.zip/)).toBeTruthy()
    const buttons = screen.getAllByRole('button', { name: 'Wiederherstellen' })
    expect(buttons.at(-1).disabled).toBe(true)
    await user.type(screen.getByLabelText(/WIEDERHERSTELLEN/), 'WIEDERHERSTELLEN')
    expect(buttons.at(-1).disabled).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Schließen' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Wiederherstellen' }))
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Wiederherstellen' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})