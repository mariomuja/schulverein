'use client';

import { usePathname } from 'next/navigation';
import { tabIdFromPath } from './section-tabs';
import SectionTabLink from './SectionTabLink';

export default function SectionTabBar({ tabs, active }) {
  const pathname = usePathname();
  const current = typeof active === 'string' ? active : tabIdFromPath(pathname);

  return (
    <ul className="nav nav-tabs flex-wrap mb-3">
      {tabs.map((tab) => (
        <li className="nav-item" key={tab.id}>
          <SectionTabLink
            className={`nav-link${current === tab.id ? ' active' : ''}`}
            href={tab.href}
            current={current === tab.id}
          >
            {tab.label}
          </SectionTabLink>
        </li>
      ))}
    </ul>
  );
}
