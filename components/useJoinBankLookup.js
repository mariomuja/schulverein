'use client';

import { useRef, useState } from 'react';
import { lookupBank } from '../app/actions/join';
import { germanIbanParts } from '../lib/iban.mjs';

export default function useJoinBankLookup() {
  const lookupSeq = useRef(0);
  const [bank, setBank] = useState(null);
  const [looking, setLooking] = useState(false);
  const [bankMissing, setBankMissing] = useState(false);

  async function resolveBank(value) {
    const seq = ++lookupSeq.current;
    const parts = germanIbanParts(value);
    if (!parts || parts.country !== 'DE') {
      setBank(null);
      setBankMissing(false);
      setLooking(false);
      return;
    }
    setLooking(true);
    setBank(null);
    setBankMissing(false);
    try {
      const found = await lookupBank(parts.bankCode);
      if (seq !== lookupSeq.current) return;
      setBank(found);
      setBankMissing(!found);
    } catch {
      if (seq !== lookupSeq.current) return;
      setBank(null);
      setBankMissing(true);
    } finally {
      if (seq === lookupSeq.current) setLooking(false);
    }
  }

  return { bank, looking, bankMissing, setBankMissing, resolveBank };
}
