import { joinLanguages, joinLanguage } from './join-i18n.mjs';

export const joinShareOrigin = 'https://schulverein.vercel.app';
export const joinShareImagePath = '/join/og-beitritt.jpg';
export const joinShareImageAlt = 'Plakat: Werde Mitglied im Schulverein des Gymnasiums Heidberg';

const siteName = 'Schulverein des Gymnasiums Heidberg e.V.';

const shareCopy = {
  de: {
    locale: 'de_DE',
    title: 'Werde Mitglied im Schulverein',
    description:
      'Mit einem selbst gewählten Jahresbeitrag unterstützt du Workshops, Material und Instrumente am Gymnasium Heidberg.',
  },
  en: {
    locale: 'en_GB',
    title: 'Become a member of the Schulverein',
    description:
      'A yearly contribution you choose supports workshops, materials and instruments at Gymnasium Heidberg.',
  },
  es: {
    locale: 'es_ES',
    title: 'Hazte socio del Schulverein',
    description:
      'Con una cuota anual que tú eliges apoyas talleres, material e instrumentos en el Gymnasium Heidberg.',
  },
  fr: {
    locale: 'fr_FR',
    title: 'Devenez membre du Schulverein',
    description:
      'Une cotisation annuelle que vous choisissez soutient ateliers, matériel et instruments au Gymnasium Heidberg.',
  },
  hi: {
    locale: 'hi_IN',
    title: 'Schulverein के सदस्य बनें',
    description:
      'आप जो वार्षिक योगदान चुनते हैं, वह Gymnasium Heidberg में कार्यशालाओं, सामग्री और वाद्ययंत्रों में मदद करता है।',
  },
  bn: {
    locale: 'bn_BD',
    title: 'Schulverein-এর সদস্য হন',
    description:
      'আপনার বেছে নেওয়া বার্ষিক চাঁদা Gymnasium Heidberg-এ কর্মশালা, উপকরণ ও বাদ্যযন্ত্রে সাহায্য করে।',
  },
  ar: {
    locale: 'ar_AR',
    title: 'كن عضوًا في Schulverein',
    description: 'مساهمة سنوية تختارها تدعم ورش العمل والمواد والآلات في Gymnasium Heidberg.',
  },
  tr: {
    locale: 'tr_TR',
    title: 'Schulverein üyesi olun',
    description:
      'Kendin belirlediğin yıllık aidat, Gymnasium Heidberg’de atölyeleri, malzemeyi ve çalgıları destekler.',
  },
  zh: {
    locale: 'zh_CN',
    title: '加入 Schulverein',
    description: '你自定的年费用于支持 Gymnasium Heidberg 的工作坊、材料和乐器。',
  },
  vi: {
    locale: 'vi_VN',
    title: 'Trở thành hội viên Schulverein',
    description:
      'Khoản đóng góp hằng năm do bạn chọn hỗ trợ hội thảo, vật liệu và nhạc cụ tại Gymnasium Heidberg.',
  },
  th: {
    locale: 'th_TH',
    title: 'สมัครเป็นสมาชิก Schulverein',
    description: 'เงินสมทบรายปีที่คุณกำหนดเองช่วยสนับสนุนเวิร์กช็อป วัสดุ และเครื่องดนตรีที่ Gymnasium Heidberg',
  },
};

/** Öffentliche Adresse der Beitrittsseite, Deutsch ohne Sprachparameter. */
export function joinShareUrl(language) {
  const lang = joinLanguage(language);
  if (lang === 'de') return `${joinShareOrigin}/beitritt`;
  return `${joinShareOrigin}/beitritt?sprache=${lang}`;
}

function shareLanguages() {
  return Object.fromEntries([
    ['x-default', joinShareUrl('de')],
    ...joinLanguages.map((language) => [language.id, joinShareUrl(language.id)]),
  ]);
}

/** Titel, Beschreibung, Open Graph und Twitter-Karte der Beitrittsseite. */
export function joinShareMetadata(language) {
  const lang = joinLanguage(language);
  const copy = shareCopy[lang];
  const url = joinShareUrl(lang);
  const image = `${joinShareOrigin}${joinShareImagePath}`;
  return {
    title: copy.title,
    description: copy.description,
    robots: { index: true, follow: true },
    alternates: {
      canonical: url,
      languages: shareLanguages(),
    },
    openGraph: {
      type: 'website',
      locale: copy.locale,
      url,
      siteName,
      title: copy.title,
      description: copy.description,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: joinShareImageAlt,
          type: 'image/jpeg',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: copy.title,
      description: copy.description,
      images: [image],
    },
    other: { google: 'notranslate' },
  };
}

/** Angaben zum Verein für Suchmaschinen. Die Facebook-Seite fehlt, solange ihre Adresse unbekannt ist. */
export function joinOrganizationLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteName,
    url: joinShareUrl('de'),
    email: 'schulverein@gymnasium-heidberg.de',
    logo: `${joinShareOrigin}/logo.png`,
    image: `${joinShareOrigin}${joinShareImagePath}`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Fritz-Schumacher-Allee 200',
      postalCode: '22417',
      addressLocality: 'Hamburg',
      addressCountry: 'DE',
    },
  };
}
