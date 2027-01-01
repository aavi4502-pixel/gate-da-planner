import { useEffect, useRef, useState } from "react";
import { initial, type Plan } from "./planner";
import { serialize, parseBackup } from "./backup";
import {
  type CloudUser,
  pullCloudPlan,
  pushCloudPlan,
  supabase,
  toCloudUser,
} from "./cloudSync";

const key = "gate-da-planner:2027:v1";

export function useProgress() {
  const [plan, set] = useState<Plan>(initial);
  const [status, notify] = useState("Loading");
  const last = useRef<string | null>(null);
  const [ready, setReady] = useState(false);

  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [cloudStatus, setCloudStatus] = useState<string>("Signed out");
  const [cloudUpdatedAt, setCloudUpdatedAt] = useState<string | null>(null);
  const cloudPushTimer = useRef<number | null>(null);
  const latestPlanRef = useRef<Plan>(initial);

  function saveLocal(next: Plan) {
    set(next);
    latestPlanRef.current = next;
    try {
      const data = serialize(next);
      if (localStorage.getItem(key) !== last.current) {
        notify("Conflict");
        return false;
      }
      localStorage.setItem(key, data);
      last.current = data;
      notify("Saved");
      return true;
    } catch {
      notify("Unsaved");
      return false;
    }
  }

  function reload() {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw === null ? initial : parseBackup(raw);
      last.current = raw;
      set(parsed);
      latestPlanRef.current = parsed;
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

  async function syncUserOnLogin(user: CloudUser) {
    setCloudStatus("Syncing...");
    try {
      const remote = await pullCloudPlan(user.id);
      const hasLocalData = localStorage.getItem(key) !== null;
      if (remote) {
        setCloudUpdatedAt(remote.updatedAt);
        if (!hasLocalData) {
          saveLocal(remote.plan);
        }
        setCloudStatus("Synced");
      } else {
        const pushed = await pushCloudPlan(user.id, latestPlanRef.current);
        setCloudUpdatedAt(pushed.updatedAt);
        setCloudStatus("Synced");
      }
    } catch {
      setCloudStatus("Offline — saved locally");
    }
  }

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const u = toCloudUser(data.user);
      setCloudUser(u);
      if (u) {
        syncUserOnLogin(u);
      } else {
        setCloudStatus("Signed out");
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = toCloudUser(session?.user);
      setCloudUser(u);
      if (u) {
        syncUserOnLogin(u);
      } else {
        setCloudStatus("Signed out");
        setCloudUpdatedAt(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function save(next: Plan) {
    if (!ready) return;
    const ok = saveLocal(next);
    if (!ok || !cloudUser) return;

    setCloudStatus("Syncing...");
    if (cloudPushTimer.current !== null) {
      window.clearTimeout(cloudPushTimer.current);
    }
    const uid = cloudUser.id;
    cloudPushTimer.current = window.setTimeout(async () => {
      try {
        const res = await pushCloudPlan(uid, latestPlanRef.current);
        setCloudUpdatedAt(res.updatedAt);
        setCloudStatus("Synced");
      } catch {
        setCloudStatus("Offline — saved locally");
      }
    }, 600);
  }

  async function syncNow() {
    if (!cloudUser) return;
    setCloudStatus("Syncing...");
    try {
      const res = await pushCloudPlan(cloudUser.id, latestPlanRef.current);
      setCloudUpdatedAt(res.updatedAt);
      setCloudStatus("Synced");
    } catch (err) {
      setCloudStatus("Sync error");
      throw err;
    }
  }

  async function restoreFromCloud() {
    if (!cloudUser) return;
    setCloudStatus("Syncing...");
    try {
      const remote = await pullCloudPlan(cloudUser.id);
      if (!remote) {
        setCloudStatus("Synced");
        throw new Error("No cloud plan found for this account yet.");
      }
      last.current = localStorage.getItem(key);
      saveLocal(remote.plan);
      setCloudUpdatedAt(remote.updatedAt);
      setCloudStatus("Synced");
    } catch (err) {
      setCloudStatus("Sync error");
      throw err;
    }
  }

  return {
    plan,
    status,
    ready,
    save,
    retry: () => save(plan),
    reload,
    cloudUser,
    cloudStatus,
    cloudUpdatedAt,
    syncNow,
    restoreFromCloud,
  };
}
