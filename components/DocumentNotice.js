'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { markDocumentNoticesSeen } from '../app/actions/documents';
import { documentsHref } from '../lib/list-query';

export default function DocumentNotice({ files }) {
  const [visible, setVisible] = useState(files.length > 0);
  const noticeKey = files.map((file) => file.id).join(',');

  useEffect(() => {
    if (!noticeKey) return undefined;
    markDocumentNoticesSeen(noticeKey.split(',').map((id) => Number(id)));
    const timer = window.setTimeout(() => setVisible(false), 10000);
    return () => window.clearTimeout(timer);
  }, [noticeKey]);

  if (!visible || files.length === 0) return null;

  return (
    <div className="alert alert-warning document-notice" role="status" data-notice="dokument">
      {files.map((file) => (
        <div key={file.id}>
          Es wurde ein neues Dokument eingestellt:{' '}
          <Link className="document-notice-link" href={documentsHref({ vorschau: file.id })}>
            {file.name}
          </Link>
        </div>
      ))}
    </div>
  );
}
