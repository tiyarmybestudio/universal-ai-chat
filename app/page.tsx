"use client";
import { useState } from "react";
import Chat from "../components/Chat";
import Setup from "../components/Setup";
import type { Session } from "../lib/client";

export default function Page() {
  // The API key lives only in this state: a refresh or "Hapus API Key" discards it.
  const [session, setSession] = useState<Session | null>(null);
  return session
    ? <Chat session={session} onChange={setSession} onLogout={() => setSession(null)} />
    : <Setup onStart={setSession} />;
}
