import { useEffect, useRef, useState } from 'react';
import { answer } from '../sim/assistant.js';
import { USERS } from '../sim/engine.js';

const SUGGESTIONS = [
  'I need a quiet room for 2, now',
  'Why is O.1.09 marked?',
  'I lost my water bottle',
  'Where can we hang out?',
];

export default function Assistant({ state, dispatch, onShow }) {
  const [input, setInput] = useState('');
  const listRef = useRef(null);
  const me = USERS[state.user];

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [state.messages.length]);

  const send = (text) => {
    const q = text.trim();
    if (!q) return;
    const a = answer(state, q);
    dispatch({
      type: 'ADD_MESSAGES',
      messages: [
        { from: 'user', who: me.name, text: q },
        { from: 'assistant', text: a.text, actions: a.actions },
      ],
    });
    setInput('');
  };

  const act = (a) => {
    if (a.type === 'claim') {
      dispatch({ type: 'BOOK', roomId: a.roomId, minutes: 60 });
      dispatch({ type: 'ADD_MESSAGES', messages: [{ from: 'assistant', text: `Done. ${a.label.replace('Claim ', '')} is yours for the next hour, ${me.name}. The door display shows it as booked now.` }] });
    }
    onShow(a.roomId);
  };

  return (
    <div className="assistant">
      <div className="messages" ref={listRef}>
        {state.messages.map((m, i) => (
          <div key={i} className={`msg msg-${m.from}`}>
            {m.from === 'user' && <span className="who">{m.who}</span>}
            <p>{m.text}</p>
            {m.actions?.length > 0 && (
              <div className="msg-actions">
                {m.actions.map((a, j) => (
                  <button key={j} className={`btn ${a.type === 'claim' ? 'primary' : 'ghost'}`} onClick={() => act(a)}>
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="suggestions">
        {SUGGESTIONS.map((s) => (
          <button key={s} className="chip" onClick={() => send(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={`Ask the room, ${me.name}…`} aria-label="Ask the assistant" />
        <button className="btn primary" type="submit">
          Ask
        </button>
      </form>
    </div>
  );
}
