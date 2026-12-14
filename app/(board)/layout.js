import BoardToast from '../../components/BoardToast';
import SectionTabs from '../../components/SectionTabs';
import { getUser } from '../../lib/auth';
import { takeBoardFlash } from '../../lib/board-flash';
import { boardFlashMessage } from '../../lib/board-i18n';

export const dynamic = 'force-dynamic';

export default async function BoardLayout({ children }) {
  const user = await getUser();
  const flashKey = await takeBoardFlash();
  const toast = flashKey ? boardFlashMessage('de', flashKey) : '';

  return (
    <>
      {user ? <SectionTabs /> : null}
      {children}
      <BoardToast message={toast} />
    </>
  );
}
