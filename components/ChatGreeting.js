'use client';

export default function ChatGreeting({ name }) {
  return (
    <p className="mb-2 small">
      <a
        className="chat-greeting"
        href="#chat"
        onClick={(event) => {
          event.preventDefault();
          window.dispatchEvent(new Event('sv-open-chat'));
        }}
      >
        Hallo {name}! Schön, dass du wieder hier bist.
      </a>
    </p>
  );
}
