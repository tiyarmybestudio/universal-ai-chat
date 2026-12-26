"use client";
import { useCallback, useState } from "react";
import Chat from "../components/Chat";
import Setup from "../components/Setup";
import type { Session } from "../lib/client";

export default function Page() {
  // The API key lives only in this state: a refresh or "Hapus API Key" discards it.
  const [session, setSession] = useState<Session | null>(null);
  const logout = useCallback(() => setSession(null), []);
  return session
    ? <Chat session={session} onChange={setSession} onLogout={logout} />
    : <Setup onStart={setSession} />;
}
