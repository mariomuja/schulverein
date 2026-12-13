import { redirect } from 'next/navigation';
import { documentsHref } from '../../lib/list-query';

export const dynamic = 'force-dynamic';

export default async function OldDocumentsPage({ searchParams }) {
  const params = await searchParams;
  const hint = Array.isArray(params?.hinweis) ? params.hinweis[0] : params?.hinweis;
  const sort = Array.isArray(params?.sort) ? params.sort[0] : params?.sort;
  redirect(documentsHref({ sort, hinweis: hint }));
}
