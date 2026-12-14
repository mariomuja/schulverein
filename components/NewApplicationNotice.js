'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { boardHref } from '../lib/list-query';
import { schedulePoll } from '../lib/schedule-poll';

const hiddenByFilter = new Set(['abgeschlossen', 'genehmigt']);

function noticeLines(applications, members) {
  const lines = [];
  if (applications === 1) lines.push('Es gibt einen neuen Förderantrag.');
  if (applications > 1) lines.push('Es gibt neue Förderanträge.');
  if (members === 1) lines.push('Es gibt ein neues Mitglied.');
  if (members > 1) lines.push('Es gibt neue Mitglieder.');
  return lines;
}

function joinPage(pathname) {
  return pathname === '/beitritt' || pathname.startsWith('/beitritt/');
}

export default function NewApplicationNotice() {
  const router = useRouter();
  const pathname = usePathname() || '';
  const onJoinPage = joinPage(pathname);
  const known = useRef(null);
  const announced = useRef(new Set());
  const hideTimer = useRef(null);
  const node = useRef(null);
  const [lines, setLines] = useState([]);

  useEffect(() => {
    if (onJoinPage) return undefined;
    let stopped = false;

    function show(applications, members) {
      setLines(noticeLines(applications, members));
      window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setLines([]), 5000);
    }

    async function look() {
      if (stopped) return;
      if (node.current) node.current.dataset.status = 'looking';
      let response;
      try {
        response = await fetch('/api/antraege', { cache: 'no-store' });
      } catch {
        if (node.current) node.current.dataset.status = 'fetch-failed';
        return;
      }
      if (!response.ok) {
        if (node.current) node.current.dataset.status = `http-${response.status}`;
        return;
      }
      const data = await response.json();
      const ids = Array.isArray(data.ids) ? data.ids : [];
      const memberIds = Array.isArray(data.members) ? data.members : [];
      if (known.current === null) {
        known.current = { applications: new Set(ids), members: new Set(memberIds) };
        if (node.current) node.current.dataset.status = `ready-${ids.length}`;
        return;
      }
      const freshApplications = ids.filter(
        (id) => !known.current.applications.has(id) && !announced.current.has(`a:${id}`)
      );
      const freshMembers = memberIds.filter(
        (id) => !known.current.members.has(id) && !announced.current.has(`m:${id}`)
      );
      known.current = { applications: new Set(ids), members: new Set(memberIds) };
      if (freshApplications.length === 0 && freshMembers.length === 0) return;
      freshApplications.forEach((id) => announced.current.add(`a:${id}`));
      freshMembers.forEach((id) => announced.current.add(`m:${id}`));
      show(freshApplications.length, freshMembers.length);
      if (freshApplications.length > 0) {
        const params = new URLSearchParams(window.location.search);
        const sort = params.get('sort') === 'asc' ? 'asc' : 'desc';
        if (hiddenByFilter.has(params.get('filter'))) {
          router.push(boardHref({ sort }));
          return;
        }
      }
      router.refresh();
    }

    const stop = schedulePoll(look, 2000);
    return () => {
      stopped = true;
      stop();
      window.clearTimeout(hideTimer.current);
    };
  }, [onJoinPage, router]);

  if (onJoinPage) return null;

  return (
    <div
      ref={node}
      className={lines.length > 0 ? 'alert alert-warning new-application-notice' : 'd-none'}
      role="status"
      data-notice="antrag"
    >
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}
