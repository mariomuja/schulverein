import BoardLanguageSwitcher from '../../components/BoardLanguageSwitcher';
import BoardToast from '../../components/BoardToast';
import SectionTabs from '../../components/SectionTabs';
import { getUser } from '../../lib/auth';
import { takeBoardFlash } from '../../lib/board-flash';
import { boardCopy, boardFlashMessage } from '../../lib/board-i18n';
import { getBoardLanguage } from '../../lib/board-language';

export const dynamic = 'force-dynamic';

export default async function BoardLayout({ children }) {
  const user = await getUser();
  const language = await getBoardLanguage();
  const flashKey = await takeBoardFlash();
  const toast = flashKey ? boardFlashMessage(language, flashKey) : '';
  const copy = boardCopy(language);

  return (
    <>
      {user ? (
        <div className="d-flex justify-content-end align-items-center gap-2 mb-2">
          <BoardLanguageSwitcher language={language} label={copy.language} />
        </div>
      ) : null}
      {user ? <SectionTabs /> : null}
      {children}
      <BoardToast message={toast} />
    </>
  );
}
