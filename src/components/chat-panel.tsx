"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Thread } from "@/components/thread";
import { button, field } from "@/components/ui";
import type { Message, Status } from "@/lib/types";

type Saved = { id: string; token: string };
type Props = { slug: string; business: string; suggestions?: string[]; className?: string };

export function ChatPanel({ slug, business, suggestions = [], className = "" }: Props) {
  const key = `replydesk:${slug}`;
  const url = `/api/chat/${slug}`;
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState<Status>("ai");
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const saved = useRef<Saved | null>(null);
  const busy = useRef(false);
  const log = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    if (!saved.current || busy.current) return;
    const { id, token } = saved.current;
    const response = await fetch(`${url}?id=${id}`, { headers: { "x-conversation-token": token } }).catch(() => null);
    // A message may have been sent while this was loading. Its answer is newer.
    if (!response || busy.current) return;
    if (response.status === 404) {
      saved.current = null;
      forget(key);
      return;
    }
    if (!response.ok) return;
    const data = await response.json();
    setMessages(data.messages);
    setStatus(data.status);
  }, [key, url]);

  useEffect(() => {
    saved.current = recall(key);
    const first = setTimeout(refresh, 0);
    // Checks for replies from the team while the tab is open.
    const timer = setInterval(() => document.visibilityState === "visible" && refresh(), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [key, refresh]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages.length, pending, error]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy.current) return;
    busy.current = true;
    setPending(message);
    setDraft("");
    setError("");
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, conversation: saved.current }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 404) {
          saved.current = null;
          forget(key);
          setMessages([]);
        }
        throw new Error(data.error ?? "Your message was not sent. Please try again.");
      }
      saved.current = data.conversation;
      remember(key, data.conversation);
      setMessages(data.messages);
      setStatus(data.status);
    } catch (e) {
      setDraft(message);
      setError(e instanceof TypeError ? "You seem to be offline. Please try again." : (e as Error).message);
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <section aria-label={`Chat with ${business}`} className={`flex flex-col overflow-hidden bg-canvas ${className}`}>
      <header className="bg-teal px-4 py-3 text-white">
        <h2 className="font-semibold">{business}</h2>
        <p className="text-sm text-white/85">
          {status === "waiting" || status === "human" ? "A team member will reply here" : "Answers from our help documents"}
        </p>
      </header>

      <div ref={log} role="log" aria-live="polite" tabIndex={0} aria-label="Messages" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {!messages.length && !pending && (
          <div className="my-auto">
            <p className="font-medium">How can we help?</p>
            <p className="mt-1 text-sm text-muted">Ask a question, or say you&apos;d like to talk to a person.</p>
            <div className="mt-4 flex flex-col items-start gap-2">
              {suggestions.map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-lg border border-line bg-white px-3 py-2 text-left text-sm text-teal-dark hover:border-teal">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        <Thread messages={messages} viewer="customer" />
        {pending && (
          <>
            <p className="max-w-[88%] self-end whitespace-pre-wrap rounded-2xl bg-teal px-3.5 py-2.5 text-[0.9375rem] text-white wrap-anywhere">{pending}</p>
            <p className="text-sm text-muted">{status === "ai" || status === "resolved" ? "Looking for the answer…" : "Sending…"}</p>
          </>
        )}
        {error && <p role="alert" className="text-sm text-red-ink">{error}</p>}
      </div>

      <form
        className="flex gap-2 border-t border-line bg-white p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <input aria-label="Your message" className={field} value={draft} maxLength={1000} autoComplete="off" placeholder="Type your question" onChange={(e) => setDraft(e.target.value)} />
        <button className={button} disabled={!!pending || !draft.trim()}>Send</button>
      </form>
    </section>
  );
}

// Browsers can block storage inside an embedded chat. The chat still works, it just isn't remembered.
function recall(key: string): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function remember(key: string, value: Saved) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
function forget(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
