"use client"

import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"

export default function JoinImpressum({ copy, lang }) {
  const titleId = useId()
  const buttonRef = useRef(null)
  const dialogRef = useRef(null)
  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    dialogRef.current?.focus()
    document.body.classList.add("modal-open")
    function onKeyDown(event) {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.classList.remove("modal-open")
      document.removeEventListener("keydown", onKeyDown)
      buttonRef.current?.focus()
    }
  }, [open])

  if (!mounted) return null

  return createPortal(
    <>
      <div className="join-impressum-bar" dir={copy.dir} lang={lang}>
        <button
          ref={buttonRef}
          type="button"
          className="join-impressum-link"
          onClick={() => setOpen(true)}
        >
          {copy.impressum}
        </button>
      </div>
      {open ? (
        <>
          <div className="modal-backdrop fade show join-impressum-backdrop" onClick={() => setOpen(false)} />
          <div className="modal fade show d-block join-impressum-modal" role="presentation" onClick={() => setOpen(false)}>
            <div
              ref={dialogRef}
              className="modal-dialog modal-dialog-centered modal-dialog-scrollable"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              dir={copy.dir}
              lang={lang}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="modal-content">
                <div className="modal-header">
                  <h2 className="modal-title h5" id={titleId}>{copy.impressum}</h2>
                  <button className="btn-close" type="button" aria-label={copy.impressumClose} onClick={() => setOpen(false)} />
                </div>
                <div className="modal-body">
                  <p className="small text-secondary">{copy.impressumLaw}</p>
                  <p className="mb-2">
                    {copy.impressumName}
                    <br />
                    {copy.impressumStreet}
                    <br />
                    {copy.impressumCity}
                  </p>
                  <p className="mb-2">
                    {copy.impressumEmailLabel}:{" "}
                    <a href={`mailto:${copy.impressumEmail}`}>{copy.impressumEmail}</a>
                  </p>
                  <p className="mb-2">{copy.impressumRegister}</p>
                  <p className="mb-2">{copy.impressumRepresentative}</p>
                  <p className="mb-0">{copy.impressumResponsible}</p>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-outline-secondary" type="button" onClick={() => setOpen(false)}>
                    {copy.impressumClose}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </>,
    document.body,
  )
}
