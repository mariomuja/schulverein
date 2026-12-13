'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { chatMentionParts, onlineRoster, typingLine } from '../lib/chat-text';

const chatPollClosedMs = 30000;
const chatPollOpenMs = 10000;

const smileys = [
  '😀',
  '😃',
  '😄',
  '😁',
  '😆',
  '😅',
  '🤣',
  '😂',
  '🙂',
  '😉',
  '😊',
  '😇',
  '🥰',
  '😍',
  '🤩',
  '😘',
  '😗',
  '😚',
  '😙',
  '😋',
  '😛',
  '😜',
  '🤪',
  '😝',
  '🤑',
  '🤗',
  '🤭',
  '🤫',
  '🤔',
  '🤐',
  '🤨',
  '😐',
  '😑',
  '😶',
  '😏',
  '😒',
  '🙄',
  '😬',
  '🤥',
  '😌',
  '😔',
  '😪',
  '🤤',
  '😴',
  '😷',
  '🤒',
  '🤕',
  '🤢',
  '🥵',
  '🥶',
  '🥴',
  '😵',
  '🤯',
  '🤠',
  '🥳',
  '😎',
  '🤓',
  '🧐',
  '😕',
  '😟',
  '🙁',
  '😮',
  '😯',
  '😲',
  '😳',
  '🥺',
  '😦',
  '😧',
  '😨',
  '😰',
  '😥',
  '😢',
  '😭',
  '😱',
  '😖',
  '😣',
  '😞',
  '😓',
  '😩',
  '😫',
  '🥱',
  '😤',
  '😡',
  '😠',
  '🤬',
  '😈',
  '👿',
  '💀',
  '💩',
  '🤡',
  '👻',
  '😺',
  '😸',
  '😹',
  '😻',
  '😼',
  '😽',
  '🙀',
  '😿',
  '😾',
  '👋',
  '🤚',
  '✋',
  '🖖',
  '👌',
  '🤌',
  '🤏',
  '✌️',
  '🤞',
  '🤟',
  '🤘',
  '🤙',
  '👈',
  '👉',
  '👆',
  '👇',
  '☝️',
  '👍',
  '👎',
  '✊',
  '👊',
  '🤛',
  '🤜',
  '👏',
  '🙌',
  '🫶',
  '👐',
  '🤲',
  '🤝',
  '🙏',
  '❤️',
  '🧡',
  '💛',
  '💚',
  '💙',
  '💜',
  '🖤',
  '🤍',
  '🤎',
  '💔',
  '❣️',
  '💕',
  '💞',
  '💓',
  '💗',
  '💖',
  '💘',
  '💝',
  '💟',
  '💯',
  '💢',
  '💥',
  '💫',
  '💦',
  '💨',
  '💬',
  '🔥',
  '✨',
  '🌟',
  '⭐',
  '✅',
  '❌',
  '❓',
  '❗',
  '🎉',
  '🎊',
  '🎈',
  '🎁',
  '🏆',
  '🥇',
  '🎯',
  '📌',
  '☀️',
  '🌙',
  '🌈',
  '⚡',
];

function androidChat() {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

function applyChat(data) {
  return {
    notice: typeof data?.notice === 'string' ? data.notice : '',
    messages: Array.isArray(data?.messages) ? data.messages : [],
    self: typeof data?.self === 'string' ? data.self : '',
    online: Array.isArray(data?.online) ? data.online : [],
    typing: Array.isArray(data?.typing)
      ? data.typing.filter((name) => typeof name === 'string')
      : [],
    names: Array.isArray(data?.names) ? data.names.filter((name) => typeof name === 'string') : [],
  };
}

function ChatMessageText({ text, names }) {
  return chatMentionParts(text, names).map((part, index) =>
    part.mention ? (
      <span className="text-primary" key={index}>
        {part.text}
      </span>
    ) : (
      <span key={index}>{part.text}</span>
    )
  );
}

export default function BoardChat() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [notice, setNotice] = useState('');
  const [selfName, setSelfName] = useState('');
  const [online, setOnline] = useState([]);
  const [messages, setMessages] = useState([]);
  const [names, setNames] = useState([]);
  const [text, setText] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const titleId = useId();
  const fieldId = useId();
  const confirmTitleId = useId();
  const fieldRef = useRef(null);
  const footerRef = useRef(null);
  const focusDraft = useRef(false);
  const [fieldHeight, setFieldHeight] = useState(null);
  const [resizing, setResizing] = useState(false);
  const [typing, setTyping] = useState([]);
  const typingTimer = useRef(0);
  const lastTypingPing = useRef(0);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    function openFromGreeting(event) {
      const draft = typeof event?.detail?.draft === 'string' ? event.detail.draft : '';
      if (draft) {
        setText(draft.slice(0, 500));
        focusDraft.current = true;
      }
      setOpen(true);
    }
    window.addEventListener('sv-open-chat', openFromGreeting);
    return () => window.removeEventListener('sv-open-chat', openFromGreeting);
  }, []);

  useEffect(() => {
    if (!open || !focusDraft.current) return undefined;
    focusDraft.current = false;
    fieldRef.current?.focus();
    return undefined;
  }, [open, text]);

  useEffect(() => {
    if (!open) return undefined;
    const body = document.body;
    const y = window.scrollY;
    body.classList.add('modal-open');
    body.style.position = 'fixed';
    body.style.top = `-${y}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    return () => {
      body.classList.remove('modal-open');
      body.style.position = '';
      body.style.top = '';
      body.style.left = '';
      body.style.right = '';
      body.style.width = '';
      window.scrollTo(0, y);
    };
  }, [open]);

  useEffect(() => {
    let stopped = false;

    async function load() {
      try {
        const response = await fetch('/api/chat', { cache: 'no-store' });
        if (!response.ok) return;
        const next = applyChat(await response.json());
        if (stopped) return;
        setNotice(next.notice);
        setSelfName(next.self);
        setOnline(next.online);
        setMessages(next.messages);
        setNames(next.names);
        setTyping(next.typing);
      } catch {
        // Der nächste Abruf versucht es erneut.
      }
    }

    load();
    const timer = window.setInterval(load, open ? chatPollOpenMs : chatPollClosedMs);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [open]);

  useEffect(() => {
    if (!open && !pendingDelete) return undefined;
    function onKeyDown(event) {
      if (event.key !== 'Escape') return;
      if (pendingDelete) setPendingDelete(null);
      else setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, pendingDelete]);

  function onGripPointerDown(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const field = fieldRef.current;
    const footer = footerRef.current;
    const content = footer?.closest('.modal-content');
    if (!field || !footer || !content) return;
    const pointerId = event.pointerId;
    const startY = event.clientY;
    const startHeight = field.getBoundingClientRect().height;
    const minField = 72;
    const minLog = 96;
    setResizing(true);

    function limits() {
      const contentHeight = content.getBoundingClientRect().height;
      const headerHeight =
        content.querySelector('.modal-header')?.getBoundingClientRect().height ?? 0;
      const chrome = Math.max(
        0,
        footer.getBoundingClientRect().height - field.getBoundingClientRect().height
      );
      return Math.max(minField, contentHeight - headerHeight - minLog - chrome);
    }

    function move(moveEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      moveEvent.preventDefault();
      const next = startHeight + (startY - moveEvent.clientY);
      setFieldHeight(Math.round(Math.min(limits(), Math.max(minField, next))));
    }

    function end(endEvent) {
      if (endEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setResizing(false);
    }

    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  function noteTyping(value) {
    window.clearTimeout(typingTimer.current);
    const body = String(value ?? '').trim();
    if (!body) {
      if (!lastTypingPing.current) return;
      lastTypingPing.current = 0;
      fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ typing: false }),
      }).catch(() => {});
      return;
    }
    const elapsed = Date.now() - lastTypingPing.current; // eslint-disable-line
    const wait = lastTypingPing.current && elapsed < 1500 ? 1500 - elapsed : 300;
    typingTimer.current = window.setTimeout(() => {
      lastTypingPing.current = Date.now();
      fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ typing: true }),
      }).catch(() => {});
    }, wait);
  }

  function insertSmiley(smiley) {
    const next = `${text}${smiley}`.slice(0, 500);
    setText(next);
    noteTyping(next);
  }

  useEffect(() => () => window.clearTimeout(typingTimer.current), []);

  function onMessageKeyDown(event) {
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    send(event);
  }

  function askDelete(event, message) {
    event.preventDefault();
    event.stopPropagation();
    setDeleteError('');
    setPendingDelete(message);
  }

  async function confirmDelete() {
    if (deleting || !pendingDelete) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const response = await fetch('/api/chat', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pendingDelete.id }),
      });
      if (!response.ok) {
        setDeleteError('Die Nachricht konnte nicht gelöscht werden.');
        return;
      }
      const next = applyChat(await response.json());
      setNotice(next.notice);
      setSelfName(next.self);
      setOnline(next.online);
      setMessages(next.messages);
      setNames(next.names);
      setTyping(next.typing);
      setPendingDelete(null);
    } catch {
      setDeleteError('Die Nachricht konnte nicht gelöscht werden.');
    } finally {
      setDeleting(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    const body = text.trim();
    if (!body) return;
    window.clearTimeout(typingTimer.current);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: body }),
      });
      if (!response.ok) {
        noteTyping(body);
        return;
      }
      const next = applyChat(await response.json());
      lastTypingPing.current = 0;
      setText('');
      setNotice(next.notice);
      setSelfName(next.self);
      setOnline(next.online);
      setMessages(next.messages);
      setNames(next.names);
      setTyping(next.typing);
    } catch {
      noteTyping(body);
    }
  }

  const title = notice ? `${notice} Zum Chatten tippen.` : 'Chat';

  return (
    <>
      <button
        className={`board-chat-button${notice ? ' is-live' : ''}`}
        type="button"
        title={title}
        aria-label="Chat"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <i className="bi bi-chat-dots-fill" aria-hidden="true" />
      </button>
      {open && mounted
        ? createPortal(
            <>
              <div className="modal-backdrop fade show" onClick={() => setOpen(false)} />
              <div
                className="modal fade show d-block board-chat-modal"
                role="presentation"
                onClick={() => setOpen(false)}
              >
                <div
                  className={`modal-dialog modal-dialog-scrollable board-chat-dialog${androidChat() ? ' is-android' : ''}${resizing ? ' is-resizing' : ''}`}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="modal-content">
                    <div className="modal-header align-items-start">
                      <div>
                        <h2 className="modal-title h5" id={titleId}>
                          Chat
                        </h2>
                        <p className="board-chat-online small mb-0 mt-1">
                          <span className="board-chat-dot" aria-hidden="true" />
                          Gerade online: {onlineRoster(selfName, online) || '—'}
                        </p>
                      </div>
                      <button
                        className="btn-close"
                        type="button"
                        aria-label="Schließen"
                        onClick={() => setOpen(false)}
                      />
                    </div>
                    <div className="modal-body">
                      {typingLine(typing) ? (
                        <p className="board-chat-typing" role="status">
                          {typingLine(typing)}
                        </p>
                      ) : null}
                      <div className="board-chat-log">
                        {messages.length === 0 ? (
                          <p className="text-secondary mb-0">Noch keine Nachricht.</p>
                        ) : null}
                        {messages.map((message) => (
                          <div className="board-chat-line mb-2" key={message.id}>
                            <div className="board-chat-line-body">
                              <strong>{message.name}</strong>
                              {message.at ? (
                                <span className="text-secondary"> {message.at}</span>
                              ) : null}
                              <br />
                              <ChatMessageText text={message.text} names={names} />
                            </div>
                            <button
                              className="member-delete board-chat-delete"
                              type="button"
                              aria-label={`Nachricht von ${message.name} löschen`}
                              onClick={(event) => askDelete(event, message)}
                            >
                              <i className="bi bi-x-lg" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                    <form
                      ref={footerRef}
                      className="modal-footer flex-column align-items-stretch board-chat-composer"
                      onSubmit={send}
                    >
                      <button
                        className="board-chat-grip"
                        type="button"
                        aria-label="Höhe anpassen"
                        onPointerDown={onGripPointerDown}
                      >
                        <i className="bi bi-grip-horizontal" aria-hidden="true" />
                      </button>
                      <label className="form-label mb-0 board-chat-label" htmlFor={fieldId}>
                        Neue Nachricht:
                      </label>
                      <textarea
                        ref={fieldRef}
                        id={fieldId}
                        className="form-control board-chat-field"
                        rows={5}
                        style={fieldHeight == null ? undefined : { height: `${fieldHeight}px` }}
                        maxLength={500}
                        value={text}
                        onChange={(event) => {
                          setText(event.target.value);
                          noteTyping(event.target.value);
                        }}
                        onKeyDown={onMessageKeyDown}
                      />
                      <div className="board-chat-smileys">
                        {smileys.map((smiley) => (
                          <button
                            key={smiley}
                            type="button"
                            aria-label={smiley}
                            onClick={() => insertSmiley(smiley)}
                          >
                            {smiley}
                          </button>
                        ))}
                      </div>
                    </form>
                  </div>
                </div>
              </div>
              {pendingDelete ? (
                <>
                  <div
                    className="modal-backdrop fade show member-delete-backdrop"
                    onClick={() => setPendingDelete(null)}
                  />
                  <div
                    className="modal fade show d-block member-delete-modal"
                    role="presentation"
                    onClick={() => setPendingDelete(null)}
                  >
                    <div
                      className="modal-dialog modal-dialog-centered board-chat-confirm"
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby={confirmTitleId}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="modal-content">
                        <div className="modal-header">
                          <h2 className="modal-title h5" id={confirmTitleId}>
                            Nachricht löschen
                          </h2>
                          <button
                            className="btn-close"
                            type="button"
                            aria-label="Schließen"
                            onClick={() => setPendingDelete(null)}
                          />
                        </div>
                        <div className="modal-body">
                          <p className="mb-0">Die Nachricht wirklich löschen?</p>
                          {deleteError ? (
                            <div className="alert alert-warning mt-3 mb-0" role="status">
                              {deleteError}
                            </div>
                          ) : null}
                        </div>
                        <div className="modal-footer">
                          <button
                            className="btn btn-outline-secondary"
                            type="button"
                            onClick={() => setPendingDelete(null)}
                          >
                            Abbrechen
                          </button>
                          <button
                            className="btn btn-danger"
                            type="button"
                            onClick={confirmDelete}
                            disabled={deleting}
                          >
                            Löschen
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </>,
            document.body
          )
        : null}
    </>
  );
}
