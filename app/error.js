'use client';

import { useEffect } from 'react';

export default function Error({ error, retry }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="alert alert-warning" role="alert">
      <h1 className="h4 text-wrap">Die Seite konnte nicht geladen werden.</h1>
      <p className="mb-3 text-wrap">
        Beim Öffnen dieser Seite ist ein Fehler aufgetreten. Bitte den Vorgang erneut versuchen.
      </p>
      <button
        className="btn btn-primary btn-lg w-100 text-wrap"
        type="button"
        onClick={() => retry()}
      >
        Erneut versuchen
      </button>
    </div>
  );
}
