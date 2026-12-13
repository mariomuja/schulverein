import SectionTabs from '../../components/SectionTabs';
import { getUser } from '../../lib/auth';

export const dynamic = 'force-dynamic';

export default async function BoardLayout({ children }) {
  const user = await getUser();

  return (
    <>
      {user ? <SectionTabs /> : null}
      {children}
    </>
  );
}
