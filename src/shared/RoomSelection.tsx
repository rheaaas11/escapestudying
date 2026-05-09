import type { CSSProperties } from "react";

export interface GeneratedRoom {
  id?: string | number;
  theme: string;
  subject: string;
  chapter: string | number;
  topic: string;
  storyIntro: string;
}

interface RoomSelectionProps {
  rooms: GeneratedRoom[];
  onSelectRoom: (room: GeneratedRoom) => void;
}

const styles: Record<string, CSSProperties> = {
  section: {
    width: "100%",
    display: "grid",
    gap: "20px",
  },
  header: {
    display: "grid",
    gap: "6px",
  },
  title: {
    margin: 0,
    color: "#ffffff",
    fontSize: "1.55rem",
    fontWeight: 800,
    lineHeight: 1.15,
  },
  subtitle: {
    margin: 0,
    color: "#a9d5d8",
    fontSize: "0.95rem",
    lineHeight: 1.5,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: "16px",
  },
  card: {
    position: "relative",
    minHeight: "280px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    gap: "18px",
    overflow: "hidden",
    border: "1px solid rgba(169, 213, 216, 0.24)",
    borderRadius: "8px",
    background:
      "linear-gradient(135deg, rgba(238,248,248,0.12), rgba(255,255,255,0.06))",
    boxShadow: "0 18px 40px rgba(4, 12, 18, 0.28)",
    padding: "20px",
  },
  accent: {
    position: "absolute",
    inset: "0 0 auto",
    height: "5px",
    background: "linear-gradient(90deg, #1b8a8f, #f2b84b, #d45f5f)",
  },
  cardBody: {
    display: "grid",
    gap: "14px",
  },
  metaRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
  },
  badge: {
    maxWidth: "100%",
    border: "1px solid rgba(169, 213, 216, 0.28)",
    borderRadius: "999px",
    backgroundColor: "rgba(238, 248, 248, 0.12)",
    color: "#eef8f8",
    fontSize: "0.76rem",
    fontWeight: 700,
    lineHeight: 1.2,
    padding: "6px 10px",
  },
  cardTitle: {
    margin: 0,
    color: "#ffffff",
    fontSize: "1.18rem",
    fontWeight: 800,
    lineHeight: 1.22,
  },
  detailList: {
    display: "grid",
    gap: "9px",
    margin: 0,
  },
  detailItem: {
    display: "grid",
    gridTemplateColumns: "74px 1fr",
    gap: "10px",
    alignItems: "baseline",
  },
  detailLabel: {
    color: "#a9d5d8",
    fontSize: "0.74rem",
    fontWeight: 800,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
  },
  detailValue: {
    color: "#eef8f8",
    fontSize: "0.93rem",
    fontWeight: 650,
    lineHeight: 1.35,
  },
  preview: {
    margin: 0,
    color: "#cfe5e7",
    fontSize: "0.95rem",
    lineHeight: 1.55,
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 4,
    overflow: "hidden",
  },
  button: {
    width: "100%",
    border: "0",
    borderRadius: "8px",
    backgroundColor: "#f2b84b",
    color: "#15202b",
    cursor: "pointer",
    fontSize: "0.94rem",
    fontWeight: 800,
    lineHeight: 1,
    padding: "13px 16px",
    boxShadow: "0 10px 22px rgba(242, 184, 75, 0.18)",
  },
  emptyState: {
    border: "1px dashed rgba(169, 213, 216, 0.34)",
    borderRadius: "8px",
    color: "#a9d5d8",
    padding: "28px",
    textAlign: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
};

function roomKey(room: GeneratedRoom, index: number) {
  return room.id ?? `${room.subject}-${room.chapter}-${room.topic}-${index}`;
}

export function RoomSelection({ rooms, onSelectRoom }: RoomSelectionProps) {
  if (rooms.length === 0) {
    return (
      <section style={styles.section} aria-labelledby="room-selection-title">
        <div style={styles.header}>
          <h2 id="room-selection-title" style={styles.title}>
            Choose a room
          </h2>
          <p style={styles.subtitle}>Generated rooms will appear here.</p>
        </div>
        <div style={styles.emptyState}>No rooms available yet.</div>
      </section>
    );
  }

  return (
    <section style={styles.section} aria-labelledby="room-selection-title">
      <div style={styles.header}>
        <h2 id="room-selection-title" style={styles.title}>
          Choose a room
        </h2>
        <p style={styles.subtitle}>
          Pick a generated story room to begin exploring its lesson path.
        </p>
      </div>

      <div style={styles.grid}>
        {rooms.map((room, index) => (
          <article key={roomKey(room, index)} style={styles.card}>
            <div style={styles.accent} aria-hidden="true" />

            <div style={styles.cardBody}>
              <div style={styles.metaRow}>
                <span style={styles.badge}>{room.theme}</span>
                <span style={styles.badge}>{room.subject}</span>
              </div>

              <h3 style={styles.cardTitle}>{room.topic}</h3>

              <dl style={styles.detailList}>
                <div style={styles.detailItem}>
                  <dt style={styles.detailLabel}>Chapter</dt>
                  <dd style={styles.detailValue}>{room.chapter}</dd>
                </div>
                <div style={styles.detailItem}>
                  <dt style={styles.detailLabel}>Subject</dt>
                  <dd style={styles.detailValue}>{room.subject}</dd>
                </div>
                <div style={styles.detailItem}>
                  <dt style={styles.detailLabel}>Theme</dt>
                  <dd style={styles.detailValue}>{room.theme}</dd>
                </div>
              </dl>

              <p style={styles.preview}>{room.storyIntro}</p>
            </div>

            <button
              type="button"
              style={styles.button}
              onClick={() => onSelectRoom(room)}
            >
              Enter Room
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

export default RoomSelection;
