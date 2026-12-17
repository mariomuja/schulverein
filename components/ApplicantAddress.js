import MailAddressLink from './MailAddressLink';

export default function ApplicantAddress({ applicant }) {
  const text = String(applicant ?? '').trim();
  if (!text) return null;
  return <MailAddressLink address={text} className="small mail-address-plain" />;
}
