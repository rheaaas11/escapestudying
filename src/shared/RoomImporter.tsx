import { type ChangeEvent, useEffect, useRef, useState } from "react";
import mockGeneratedRooms from "./mockGeneratedRooms.json";
import {
  parseGeneratedRoomsJson,
  type GeneratedRoom,
  type RoomImportSource,
} from "./generatedRoom";

type ImportStatus =
  | { type: "idle"; message: string }
  | { type: "success"; message: string }
  | { type: "error"; message: string };

export type RoomImporterProps = {
  onRoomsImported: (rooms: GeneratedRoom[], source: RoomImportSource) => void;
  className?: string;
};

const mockRooms = mockGeneratedRooms as GeneratedRoom[];
let roomImporterId = 0;

export function RoomImporter({
  onRoomsImported,
  className,
}: RoomImporterProps) {
  const inputIdRef = useRef<string | null>(null);
  if (inputIdRef.current === null) {
    roomImporterId += 1;
    inputIdRef.current = `room-importer-${roomImporterId}`;
  }
  const inputId = inputIdRef.current;
  const onRoomsImportedRef = useRef(onRoomsImported);
  const [status, setStatus] = useState<ImportStatus>({
    type: "idle",
    message: "No room file uploaded. Using mockGeneratedRooms.json.",
  });
  const [fileName, setFileName] = useState<string>("mockGeneratedRooms.json");

  useEffect(() => {
    onRoomsImportedRef.current = onRoomsImported;
  }, [onRoomsImported]);

  useEffect(() => {
    onRoomsImportedRef.current(mockRooms, {
      type: "mock",
      fileName: "mockGeneratedRooms.json",
    });
    setStatus({
      type: "success",
      message: `Loaded ${mockRooms.length} mock rooms from mockGeneratedRooms.json.`,
    });
  }, []);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      setFileName("mockGeneratedRooms.json");
      onRoomsImportedRef.current(mockRooms, {
        type: "mock",
        fileName: "mockGeneratedRooms.json",
      });
      setStatus({
        type: "success",
        message: `Loaded ${mockRooms.length} mock rooms from mockGeneratedRooms.json.`,
      });
      return;
    }

    try {
      const selectedFileName = file.name;
      const rooms = parseGeneratedRoomsJson(await file.text());

      setFileName(selectedFileName);
      onRoomsImportedRef.current(rooms, {
        type: "file",
        fileName: selectedFileName,
      });
      setStatus({
        type: "success",
        message: `Imported ${rooms.length} generated rooms from ${selectedFileName}.`,
      });
    } catch (error) {
      setStatus({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Unable to import generated rooms.",
      });
    }
  }

  return (
    <section className={className} aria-labelledby={`${inputId}-title`}>
      <div>
        <h2 id={`${inputId}-title`}>Room Import</h2>
        <p>Upload generated-rooms.json to import rooms.</p>
      </div>

      <label htmlFor={inputId}>Room JSON file</label>
      <input
        id={inputId}
        type="file"
        accept="application/json,.json"
        onChange={handleFileChange}
      />

      <p aria-live="polite">Current source: {fileName}</p>
      <p role={status.type === "error" ? "alert" : "status"}>{status.message}</p>
    </section>
  );
}
