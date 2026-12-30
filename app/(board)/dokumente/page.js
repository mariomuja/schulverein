import { redirect } from 'next/navigation';
import ApplicationFold from '../../../components/ApplicationFold';
import Protocols from '../../../components/Protocols';
import { canReadDocuments, canWriteProtocols, openBoardPath } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { query } from '../../../lib/db';
import { compareDocuments, documentColumn, documentSort } from '../../../lib/list-query';
import { maxProtocols, maxUploadFiles } from '../../../lib/receipts';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Dokumente · Schulverein Gymnasium Heidberg',
};

const hints = {
  recht: 'Dafür fehlt die Berechtigung.',
  datei: `Das Protokoll konnte nicht gespeichert werden. Erlaubt sind Fotos und PDF bis 4 MB, höchstens ${maxUploadFiles} Dateien je Upload und ${maxProtocols} gespeicherte Dateien.`,
  datum: 'Das Datum konnte nicht gespeichert werden.',
};

export default async function DocumentsPage({ searchParams }) {
  const user = await boardUser();
  if (!user) redirect('/');
  if (!canReadDocuments(user)) redirect(openBoardPath(user) || '/');
  const params = await searchParams;
  const hintKey = Array.isArray(params?.hinweis) ? params.hinweis[0] : params?.hinweis;
  const hint = hints[hintKey] ?? '';
  const sort = documentSort(params?.sort);
  const column = documentColumn(params?.spalte);
  const previewRaw = Array.isArray(params?.vorschau) ? params.vorschau[0] : params?.vorschau;
  const openId = Number(previewRaw);
  const previewId = Number.isInteger(openId) && openId > 0 ? openId : 0;
  const { rows } = await query(
    `SELECT id, file_name, document_date::text AS document_date
     FROM meeting_protocols`
  );
  const files = rows
    .map((row) => ({
      id: row.id,
      name: row.file_name,
      date: String(row.document_date ?? '').slice(0, 10),
    }))
    .sort((left, right) => compareDocuments(left, right, sort, column));
  const protocolFiles = files.filter((file) =>
    String(file.name ?? '')
      .trim()
      .toLowerCase()
      .startsWith('protokoll')
  );
  const otherFiles = files.filter((file) => !protocolFiles.includes(file));
  const canChange = canWriteProtocols(user);

  return (
    <>
      <h1 className="h4">Dokumente</h1>
      {hint ? (
        <div className="alert alert-warning" role="alert">
          {hint}
        </div>
      ) : null}
      {files.length === 0 ? <p className="text-secondary">Noch kein Protokoll.</p> : null}
      <ApplicationFold title="Protokolle" style={{ fontSize: '0.8125rem' }}>
        <Protocols
          files={protocolFiles}
          sort={sort}
          column={column}
          canChange={canChange}
          canAdd={false}
          openId={previewId}
        />
      </ApplicationFold>
      <Protocols
        files={otherFiles}
        sort={sort}
        column={column}
        canChange={canChange}
        openId={previewId}
      />
    </>
  );
}
