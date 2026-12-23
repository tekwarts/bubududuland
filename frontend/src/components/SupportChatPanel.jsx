import { useEffect, useRef, useState } from "react";
import { Rich, useSiteContent } from "./SiteContent";
import { ContactForm } from "./SupportForms";

// Which FAQ entries to offer: [block, question] in pages.faq.blocks (same order in every language).
// Delivery time, tracking, change or cancel, duties, returns, damaged or wrong item.
const QUESTIONS = [[1, 1], [1, 6], [1, 7], [1, 5], [5, 2], [5, 4]];

/** Ready answers from the FAQ, or a message to the shop. Not a live chat, and it says so. */
export default function SupportChatPanel() {
  const { copy, vars } = useSiteContent();
  const [asked, setAsked] = useState([]); // indexes into QUESTIONS
  const [writing, setWriting] = useState(false);
  const end = useRef(null);
  const panel = useRef(null);
  const chat = copy.chat;
  const entry = ([block, question]) => copy.pages.faq.blocks[block][1][question];

  useEffect(() => panel.current?.focus(), []);
  useEffect(() => {
    if (asked.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [asked]);

  return (
    <section ref={panel} className="chat-panel" role="dialog" aria-label={chat.title} tabIndex={-1}>
      <header className="chat-head">
        <span className="chat-face" aria-hidden="true" />
        <div>
          <strong>{chat.title}</strong>
          <small>{chat.role}</small>
        </div>
      </header>
      <div className="chat-body">
        {writing ? (
          <>
            <button type="button" className="chat-link" onClick={() => setWriting(false)}>← {chat.back}</button>
            <ContactForm labels={copy.forms} />
          </>
        ) : (
          <>
            <p className="chat-msg">{chat.hello}</p>
            <div aria-live="polite" className="chat-log">
              {asked.map((i) => (
                <div key={i} className="chat-log">
                  <p className="chat-msg chat-mine">{entry(QUESTIONS[i])[0]}</p>
                  <p className="chat-msg"><Rich text={entry(QUESTIONS[i])[1]} vars={vars} /></p>
                </div>
              ))}
            </div>
            <div className="chat-options" role="group" aria-label={chat.questions}>
              {QUESTIONS.map((q, i) =>
                asked.includes(i) ? null : (
                  <button key={i} type="button" onClick={() => setAsked((a) => [...a, i])}>{entry(q)[0]}</button>
                )
              )}
            </div>
            <span ref={end} />
          </>
        )}
      </div>
      {!writing && (
        <footer className="chat-foot">
          <button type="button" className="pb-btn" onClick={() => setWriting(true)}>{chat.message}</button>
        </footer>
      )}
    </section>
  );
}
