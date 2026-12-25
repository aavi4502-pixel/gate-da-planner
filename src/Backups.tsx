import React, { useState } from "react";
import { Download, Upload, LockKeyhole } from "lucide-react";
import { serialize, parseBackup } from "./backup";
import type { Plan } from "./planner";

export function Backups({
  plan,
  today,
  save,
  close,
}: {
  plan: Plan;
  today: string;
  save: (p: Plan) => void;
  close: () => void;
}) {
  const [next, stage] = useState<Plan | null>(null);
  const [error, warn] = useState("");
  function download() {
    const link = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([serialize(plan)], { type: "application/json" }),
    );
    link.href = url;
    link.download = "gate-da-backup-" + today + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function read(file?: File) {
    stage(null);
    warn("");
    if (!file) return;
    try {
      if (file.size > 4000000) throw new Error();
      stage(parseBackup(await file.text()));
    } catch {
      warn(
        "Choose a valid GATE DA Planner JSON backup under 4 MB. Your current plan is unchanged.",
      );
    }
  }
  return (
    <div className="details">
      <div className="hint">
        <LockKeyhole size={19} />
        Your plan stays in this browser profile. Anyone sharing this profile can
        see it.
      </div>
      <h3>Move to a different device</h3>
      <p>
        Download your backup before clearing the browser or moving the HTML
        file. Open your own copy of the planner on the other device and import
        the JSON file.
      </p>
      <button className="btn primary" onClick={download}>
        <Download />
        Download backup
      </button>
      <p className="muted note">
        Backups contain your scores and notes in plain text. Keep them out of
        public repositories.
      </p>
      <hr />
      <label className="backupLabel">
        <Upload size={19} />
        Import a backup
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => read(e.currentTarget.files?.[0])}
        />
      </label>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      {next && (
        <>
          <p>
            {Object.values(next.done).filter(Boolean).length} topics complete ·{" "}
            {next.pyqs.length} practice sets · {next.mocks.length} mocks
          </p>
          <p className="warning">
            Restoring replaces this browser’s plan. Download the current plan
            first if you need to keep it.
          </p>
          <div className="formEnd">
            <button className="btn" onClick={close}>
              Cancel
            </button>
            <button
              className="btn primary"
              onClick={() => {
                save(next);
                close();
              }}
            >
              Replace plan
            </button>
          </div>
        </>
      )}
    </div>
  );
}
