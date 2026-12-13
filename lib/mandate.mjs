export const creditorId = 'DE64ZZZ00000104062';

export function mandateReference(memberNumber) {
  const number = String(memberNumber ?? '').trim();
  return number ? `${number}Schulverein` : '';
}

export function mandateText({ amount, accountHolder, memberNumber }) {
  const contribution = String(amount ?? '').trim();
  const holder = String(accountHolder ?? '').trim();
  const reference = mandateReference(memberNumber);
  return [
    `Ich ermächtige den Schulverein des Gymnasiums Heidberg e.V., Gläubiger-Identifikationsnummer ${creditorId}, den Mitgliedsbeitrag von ${contribution} pro Schuljahr mittels wiederkehrender Lastschrift von meinem Konto einzuziehen. Kontoinhaber ist ${holder}. Zugleich weise ich mein Kreditinstitut an, die vom Schulverein des Gymnasiums Heidberg e.V. auf mein Konto gezogenen Lastschriften einzulösen.`,
    reference ? `Die Mandatsreferenz lautet ${reference}.` : '',
    'Ich kann innerhalb von acht Wochen, beginnend mit dem Belastungsdatum, die Erstattung des belasteten Betrags verlangen. Dafür muss ich keinen Grund angeben. Es gelten die mit meinem Kreditinstitut vereinbarten Bedingungen.',
    'Eine Abbuchung ohne gültiges Mandat kann ich bis zu 13 Monate nach der Belastung zurückgeben.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
