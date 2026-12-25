import { useEffect, useRef, useState } from "react";
import { initial, type Plan } from "./planner";
import { serialize, parseBackup } from "./backup";
const key = "gate-da-planner:2027:v1";
export function useProgress() {
  const [plan, set] = useState<Plan>(initial);
  const [status, notify] = useState("Loading");
  const last = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  function reload() {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw === null ? initial : parseBackup(raw);
      last.current = raw;
      set(parsed);
      notify(raw ? "Saved" : "Ready");
    } catch {
      notify("Unsaved");
    }
    setReady(true);
  }
  useEffect(() => {
    reload();
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key === null) notify("Conflict");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function save(next: Plan) {
    if (!ready) return;
    set(next);
    try {
      const data = serialize(next);
      if (localStorage.getItem(key) !== last.current) {
        notify("Conflict");
        return;
      }
      localStorage.setItem(key, data);
      last.current = data;
      notify("Saved");
    } catch {
      notify("Unsaved");
    }
  }
  return { plan, status, ready, save, retry: () => save(plan), reload };
}
