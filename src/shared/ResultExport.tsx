import { type CSSProperties, type FormEvent, useId, useState } from "react";
import {
  type RoomResult,
  type RoomResultStats,
  createRoomResultExport,
  downloadRoomResultJson,
} from "./gameResultExport";

export type ResultExportProps = {
  roomResult: RoomResultStats;
  className?: string;
  onExport?: (exportedResult: RoomResult) => void;
};

const styles: Record<string, CSSProperties> = {
  section: {
    display: "grid",
    gap: "16px",
    width: "100%",
  },
  header: {
    display: "grid",
    gap: "6px",
  },
  title: {
    margin: 0,
    color: "#15202b",
    fontSize: "1.35rem",
    fontWeight: 800,
    lineHeight: 1.2,
  },
  subtitle: {
    margin: 0,
    color: "#5c6875",
    fontSize: "0.95rem",
    lineHeight: 1.5,
  },
  form: {
    display: "grid",
    gap: "12px",
  },
  label: {
    color: "#283746",
    fontSize: "0.82rem",
    fontWeight: 800,
  },
  row: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
  },
  input: {
    flex: "1 1 220px",
    minWidth: 0,
    border: "1px solid #c7d2dc",
    borderRadius: "8px",
    color: "#15202b",
    fontSize: "0.95rem",
    lineHeight: 1.2,
    padding: "11px 12px",
  },
  button: {
    border: "0",
    borderRadius: "8px",
    backgroundColor: "#15202b",
    color: "#ffffff",
    cursor: "pointer",
    fontSize: "0.94rem",
    fontWeight: 800,
    lineHeight: 1,
    padding: "13px 16px",
    boxShadow: "0 10px 22px rgba(21, 32, 43, 0.18)",
  },
  status: {
    margin: 0,
    color: "#3f4d5a",
    fontSize: "0.9rem",
    lineHeight: 1.45,
  },
};

export function ResultExport({
  roomResult,
  className,
  onExport,
}: ResultExportProps) {
  const playerNameId = useId();
  const [playerName, setPlayerName] = useState("");
  const [status, setStatus] = useState(
    "Add a player name if you want it included, then export the room result.",
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const exportedResult = createRoomResultExport(roomResult, playerName);

    try {
      downloadRoomResultJson(exportedResult);
      onExport?.(exportedResult);
      setStatus("Downloaded game-result.json.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Unable to download game-result.json.",
      );
    }
  }

  return (
    <section className={className} style={styles.section}>
      <div style={styles.header}>
        <h2 style={styles.title}>Export Room Result</h2>
        <p style={styles.subtitle}>
          Save this attempt result with completion status, lives, guide calls,
          inventory, and time.
        </p>
      </div>

      <form style={styles.form} onSubmit={handleSubmit}>
        <label htmlFor={playerNameId} style={styles.label}>
          Player name
        </label>
        <div style={styles.row}>
          <input
            id={playerNameId}
            type="text"
            value={playerName}
            autoComplete="name"
            placeholder="Optional"
            onChange={(event) => setPlayerName(event.target.value)}
            style={styles.input}
          />
          <button type="submit" style={styles.button}>
            Export JSON
          </button>
        </div>
      </form>

      <p aria-live="polite" style={styles.status}>
        {status}
      </p>
    </section>
  );
}

export default ResultExport;
