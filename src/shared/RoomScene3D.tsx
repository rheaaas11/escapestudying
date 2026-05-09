import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { Html, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { GeneratedRoom } from "./generatedRoom";
import type {
  PlannedDecorativeObject,
  PlannedObstacle,
  PlannedRoom,
  PlannedRoomDirection,
} from "./roomPlanner";
import {
  resolveRoomTemplate,
  roomTemplates,
  type RoomTemplate,
} from "./roomTemplates";

export type RoomSceneAction = "entry" | "puzzle" | "guide" | "reward" | "exit" | "clue";

export type RoomSceneInspection = {
  objectId: string;
  action: RoomSceneAction;
  title: string;
  body: string;
  detail?: string;
  obstacleId?: string;
  obstacle?: PlannedObstacle;
  isSolved?: boolean;
  isFinalUnlocked?: boolean;
};

export type RoomScene3DProps = {
  room: GeneratedRoom;
  plannedRoom: PlannedRoom;
  solvedObstacleIds: readonly string[];
  livesRemaining: number;
  selectedObjectId?: string;
  onInspect: (inspection: RoomSceneInspection) => void;
};

const cameraStart: [number, number, number] = [0, 1.6, 0.85];
type SceneSlot = {
  position: [number, number, number];
  scale: [number, number, number];
  rotation?: [number, number, number];
};

const actionSlots: Record<RoomSceneAction, SceneSlot> = {
  entry: {
    position: [-3.55, 1, -2.45],
    scale: [0.88, 1.25, 0.22],
  },
  puzzle: {
    position: [-2.8, 1.15, -4.2],
    scale: [1.05, 1.7, 0.24],
  },
  guide: {
    position: [2.85, 0.85, -3.5],
    scale: [1.1, 1.05, 0.42],
  },
  reward: {
    position: [-3.25, 0.45, -1.4],
    scale: [1.15, 0.62, 0.86],
  },
  exit: {
    position: [0, 1.45, 3.08],
    scale: [1.55, 2.55, 0.18],
    rotation: [0, Math.PI, 0],
  },
  clue: {
    position: [0.15, 0.72, -2.15],
    scale: [1.05, 0.12, 0.72],
  },
};

const immersiveObstacleSlots: Record<PlannedRoomDirection, SceneSlot[]> = {
  front: [
    { position: [-1.75, 1.32, -5.08], scale: [0.9, 1.15, 0.22] },
    { position: [1.75, 1.18, -5.08], scale: [0.92, 0.95, 0.24] },
  ],
  left: [
    { position: [-4.82, 1.28, -3.05], scale: [0.24, 1.12, 0.86], rotation: [0, Math.PI / 2, 0] },
    { position: [-4.82, 0.9, -0.8], scale: [0.24, 0.78, 1.08], rotation: [0, Math.PI / 2, 0] },
  ],
  right: [
    { position: [4.82, 1.22, -2.45], scale: [0.24, 1.02, 0.88], rotation: [0, -Math.PI / 2, 0] },
    { position: [4.82, 0.92, 0.1], scale: [0.24, 0.8, 1.06], rotation: [0, -Math.PI / 2, 0] },
  ],
  back: [
    { position: [-1.55, 1.25, 3.08], scale: [0.86, 1.04, 0.24], rotation: [0, Math.PI, 0] },
    { position: [1.55, 1.04, 3.08], scale: [0.92, 0.82, 0.24], rotation: [0, Math.PI, 0] },
  ],
  center: [
    { position: [-2.15, 0.92, -1.28], scale: [0.84, 0.54, 0.62] },
    { position: [2.12, 0.92, -1.05], scale: [0.82, 0.52, 0.64] },
  ],
  ceiling: [
    { position: [-0.9, 2.08, -1.85], scale: [0.78, 0.18, 0.64], rotation: [0.1, 0, 0.16] },
    { position: [1.35, 2.04, -0.15], scale: [0.74, 0.18, 0.6], rotation: [-0.08, 0.2, -0.14] },
  ],
  floor: [
    { position: [-2.45, 0.2, 1.45], scale: [0.82, 0.14, 0.66] },
    { position: [2.45, 0.2, 1.45], scale: [0.8, 0.14, 0.66] },
  ],
  corner: [
    { position: [-4.25, 0.92, 2.48], scale: [0.48, 0.86, 0.56], rotation: [0, Math.PI * 0.72, 0] },
    { position: [4.25, 0.95, 2.32], scale: [0.48, 0.9, 0.56], rotation: [0, -Math.PI * 0.72, 0] },
  ],
};

const moveHotspots: Array<{
  id: string;
  position: [number, number, number];
  target: [number, number, number];
}> = [
  { id: "front-left", position: [-2.8, 0.03, -3.45], target: [-2.8, 1.6, -2.6] },
  { id: "front-right", position: [2.8, 0.03, -3.25], target: [2.8, 1.6, -2.45] },
  { id: "center", position: [0, 0.03, -1.8], target: [0, 1.6, -1.1] },
  { id: "left-rail", position: [-3.7, 0.03, -0.35], target: [-3.45, 1.6, 0.12] },
  { id: "right-rail", position: [3.7, 0.03, -0.35], target: [3.45, 1.6, 0.12] },
  { id: "rear-left", position: [-2.9, 0.03, 2.2], target: [-2.75, 1.6, 1.86] },
  { id: "rear-right", position: [2.9, 0.03, 2.2], target: [2.75, 1.6, 1.86] },
  { id: "back", position: [0, 0.03, 0.95], target: [0, 1.6, 1.25] },
];

const OBJECT_INTERACTION_DISTANCE = 2.65;
const OBJECT_DISCOVERY_DOT = 0.56;

const roomAccentVariations = [
  { accent: "#61d8ff", accentAlt: "#ffcf70", glow: "#8ff7ff" },
  { accent: "#ff7a90", accentAlt: "#73f7c7", glow: "#ffd166" },
  { accent: "#8bffb2", accentAlt: "#79a7ff", glow: "#b7ffea" },
  { accent: "#f08cff", accentAlt: "#a6e56a", glow: "#f7c7ff" },
  { accent: "#ff9f43", accentAlt: "#58e6ff", glow: "#ffe29a" },
  { accent: "#7dd3fc", accentAlt: "#fca5a5", glow: "#bae6fd" },
  { accent: "#facc15", accentAlt: "#38bdf8", glow: "#fde68a" },
  { accent: "#a7f3d0", accentAlt: "#c084fc", glow: "#ccfbf1" },
] as const;

type SceneObject = {
  objectId: string;
  action: RoomSceneAction;
  title: string;
  body: string;
  detail?: string;
  subtitle?: string;
  avatarImageUrl?: string;
  avatarAltText?: string;
  obstacle?: PlannedObstacle;
  isSolved?: boolean;
  isFinalUnlocked?: boolean;
  order: number;
  position: [number, number, number];
  scale: [number, number, number];
  rotation?: [number, number, number];
  colorRole: "accent" | "accentAlt" | "furniture" | "metal" | "glow";
};

export function RoomScene3D({
  room,
  plannedRoom,
  solvedObstacleIds,
  livesRemaining,
  selectedObjectId,
  onInspect,
}: RoomScene3DProps) {
  const baseTemplate = plannedRoom.roomStyle === "antigravity-space-lab"
    ? roomTemplates["antigravity-space-lab"]
    : resolveRoomTemplate(room);
  const template = useMemo(
    () => applyRoomAccentVariation(baseTemplate, room, plannedRoom),
    [baseTemplate, plannedRoom, room],
  );
  const solvedSet = useMemo(() => new Set(solvedObstacleIds), [solvedObstacleIds]);
  const isFinalUnlocked = plannedRoom.obstacles.every((obstacle) =>
    solvedSet.has(obstacle.id),
  );
  const sceneObjects = useMemo(
    () => buildSceneObjects(room, plannedRoom, solvedSet, isFinalUnlocked),
    [isFinalUnlocked, plannedRoom, room, solvedSet],
  );
  const [hasWebGl, setHasWebGl] = useState(true);
  const [moveTarget, setMoveTarget] = useState<[number, number, number] | null>(null);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    const context =
      canvas.getContext("webgl2") ?? canvas.getContext("webgl");

    setHasWebGl(Boolean(context));
  }, []);

  if (!hasWebGl) {
    return (
        <FallbackRoomScene
          room={room}
          template={template}
          plannedRoom={plannedRoom}
          solvedObstacleIds={solvedObstacleIds}
          livesRemaining={livesRemaining}
          selectedObjectId={selectedObjectId}
          onInspect={onInspect}
        />
    );
  }

  return (
    <section
      className={`room3d-shell room3d-shell-${template.id}`}
      aria-label="Walkable escape room"
    >
      <Canvas
        shadows
        camera={{ position: cameraStart, fov: 66 }}
        dpr={[1, 1.75]}
        style={{ width: "100%", height: "100%" }}
      >
        <color attach="background" args={["#050b14"]} />
        <fog attach="fog" args={["#07111f", 7, 19]} />
        <ambientLight intensity={0.86} />
        <directionalLight
          castShadow
          position={[2.5, 5.8, 2.4]}
          intensity={1.55}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <pointLight
          position={[-3, 2.2, -3]}
          color={template.palette.glow}
          intensity={2.2}
        />
        <pointLight
          position={[3, 1.8, -2]}
          color={template.palette.accentAlt}
          intensity={1.15}
        />
        <pointLight position={[0, 3.05, -0.4]} color="#b7d6ff" intensity={1.35} />

        <FirstPersonRig moveTarget={moveTarget} onTargetReached={() => setMoveTarget(null)} />
        <VisibleMouseLook />
        <RoomGeometry template={template} plannedRoom={plannedRoom} />
        {moveHotspots.map((hotspot) => (
          <MoveHotspot
            key={hotspot.id}
            template={template}
            position={hotspot.position}
            onMove={() => setMoveTarget(hotspot.target)}
          />
        ))}

        {sceneObjects.map((sceneObject) => (
          <InteractiveRoomObject
            key={sceneObject.objectId}
            sceneObject={sceneObject}
            template={template}
            isSelected={selectedObjectId === sceneObject.objectId}
            onInspect={onInspect}
          />
        ))}
      </Canvas>
    </section>
  );
}

function applyRoomAccentVariation(
  template: RoomTemplate,
  room: GeneratedRoom,
  plannedRoom: PlannedRoom,
): RoomTemplate {
  const seed = [
    plannedRoom.roomId,
    plannedRoom.title,
    plannedRoom.topic,
    plannedRoom.theme,
    room.imagePrompt,
    room.aestheticPrompt,
  ]
    .filter(Boolean)
    .join("|");
  const variation = roomAccentVariations[positiveHash(seed) % roomAccentVariations.length];

  return {
    ...template,
    palette: {
      ...template.palette,
      accent: variation.accent,
      accentAlt: variation.accentAlt,
      glow: variation.glow,
      success: template.palette.success ?? variation.accentAlt,
    },
  };
}

function positiveHash(value: string) {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }

  return Math.abs(hash);
}

function FallbackRoomScene({
  room,
  template,
  plannedRoom,
  solvedObstacleIds,
  livesRemaining,
  selectedObjectId,
  onInspect,
}: RoomScene3DProps & { template: RoomTemplate }) {
  const solvedSet = useMemo(() => new Set(solvedObstacleIds), [solvedObstacleIds]);
  const isFinalUnlocked = plannedRoom.obstacles.every((obstacle) =>
    solvedSet.has(obstacle.id),
  );
  const sceneObjects = useMemo(
    () => buildSceneObjects(room, plannedRoom, solvedSet, isFinalUnlocked),
    [isFinalUnlocked, plannedRoom, room, solvedSet],
  );

  return (
    <section
      className={`room3d-shell room3d-shell-${template.id} room3d-fallback room3d-fallback-${template.id}`}
      aria-label="Playable escape room scene"
    >
      <div className="fallback-room-ceiling" />
      <div className="fallback-room-wall fallback-room-wall-left" />
      <div className="fallback-room-wall fallback-room-wall-right" />
      <div className="fallback-room-back-wall">
        <div className="fallback-room-title">
          <span>{template.name}</span>
          <strong>{plannedRoom.title}</strong>
        </div>

        {sceneObjects.map((sceneObject) => {
          return (
            <button
              key={sceneObject.objectId}
              type="button"
              className={`fallback-room-object fallback-room-object-${sceneObject.action}${
                selectedObjectId === sceneObject.objectId ? " is-selected" : ""
              }`}
              onClick={() =>
                onInspect(getInspection(sceneObject))
              }
            >
              {sceneObject.action === "guide" && sceneObject.avatarImageUrl ? (
                <span className="fallback-guide-avatar" aria-hidden="true">
                  <img src={sceneObject.avatarImageUrl} alt="" />
                </span>
              ) : null}
              {sceneObject.title}
            </button>
          );
        })}
      </div>
      <div className="fallback-room-floor" />
      <div className="room3d-overlay">
        <p>WebGL is unavailable here, so this room is using the playable fallback view.</p>
        <p>{plannedRoom.title} | {livesRemaining} lives</p>
      </div>
    </section>
  );
}

function FirstPersonRig({
  moveTarget,
  onTargetReached,
}: {
  moveTarget: [number, number, number] | null;
  onTargetReached: () => void;
}) {
  const { camera } = useThree();
  const keysRef = useRef(new Set<string>());
  const forward = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const move = useMemo(() => new THREE.Vector3(), []);
  const targetVector = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    camera.position.set(...cameraStart);

    const handleKeyDown = (event: KeyboardEvent) => {
      keysRef.current.add(event.code);
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      keysRef.current.delete(event.code);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [camera]);

  useFrame((_, delta) => {
    const keys = keysRef.current;
    const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 3.5 : 2.25;
    const forwardAmount =
      (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
      (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
    const rightAmount =
      (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
      (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);

    if (moveTarget && forwardAmount === 0 && rightAmount === 0) {
      targetVector.set(...moveTarget);
      const distance = camera.position.distanceTo(targetVector);

      if (distance <= 0.08) {
        onTargetReached();
      } else {
        camera.position.lerp(targetVector, Math.min(1, delta * 2.8));
      }
    } else if (forwardAmount !== 0 || rightAmount !== 0) {
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      right.crossVectors(forward, camera.up).normalize();
      move.set(0, 0, 0);
      move.addScaledVector(forward, forwardAmount);
      move.addScaledVector(right, rightAmount);

      if (move.lengthSq() > 0) {
        move.normalize();
        camera.position.addScaledVector(move, speed * delta);
      }
    }

    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -4.35, 4.35);
    camera.position.y = 1.6;
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -4.55, 2.55);
  });

  return null;
}

function VisibleMouseLook() {
  const { camera, gl } = useThree();
  const isDraggingRef = useRef(false);
  const lastPositionRef = useRef<{ x: number; y: number } | null>(null);
  const pitchRef = useRef(0);
  const yawRef = useRef(0);

  useEffect(() => {
    camera.rotation.order = "YXZ";
    yawRef.current = camera.rotation.y;
    pitchRef.current = camera.rotation.x;
    const canvas = gl.domElement;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }

      isDraggingRef.current = true;
      lastPositionRef.current = { x: event.clientX, y: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!isDraggingRef.current || !lastPositionRef.current) {
        return;
      }

      const deltaX = event.clientX - lastPositionRef.current.x;
      const deltaY = event.clientY - lastPositionRef.current.y;
      lastPositionRef.current = { x: event.clientX, y: event.clientY };
      yawRef.current -= deltaX * 0.003;
      pitchRef.current = THREE.MathUtils.clamp(
        pitchRef.current - deltaY * 0.003,
        -0.68,
        0.68,
      );
      camera.rotation.set(pitchRef.current, yawRef.current, 0);
    };

    const handlePointerUp = () => {
      isDraggingRef.current = false;
      lastPositionRef.current = null;
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      canvas.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [camera, gl]);

  return null;
}

function MoveHotspot({
  template,
  position,
  onMove,
}: {
  template: RoomTemplate;
  position: [number, number, number];
  onMove: () => void;
}) {
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={position}
      onClick={(event) => {
        event.stopPropagation();
        onMove();
      }}
      onPointerOver={() => {
        document.body.style.cursor = "crosshair";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      <circleGeometry args={[0.32, 32]} />
      <meshStandardMaterial
        color={template.palette.glow}
        emissive={template.palette.glow}
        emissiveIntensity={0.18}
        transparent
        opacity={0.26}
      />
    </mesh>
  );
}

function RoomGeometry({
  template,
  plannedRoom,
}: {
  template: RoomTemplate;
  plannedRoom: PlannedRoom;
}) {
  return (
    <group>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -1]}>
        <planeGeometry args={[9.6, 8.4]} />
        <meshStandardMaterial
          color={template.palette.floor}
          roughness={0.52}
          metalness={0.28}
        />
      </mesh>
      {template.id === "antigravity-space-lab" ? (
        <PhysicsFloorGrid template={template} />
      ) : null}

      <Wall position={[0, 1.7, -5.25]} scale={[9.8, 3.4, 0.18]} color={template.palette.wall} />
      <Wall position={[-4.9, 1.7, -1]} scale={[0.18, 3.4, 8.5]} color={template.palette.wall} />
      <Wall position={[4.9, 1.7, -1]} scale={[0.18, 3.4, 8.5]} color={template.palette.wall} />
      <Wall position={[0, 1.7, 3.25]} scale={[9.8, 3.4, 0.18]} color={template.palette.wall} />
      <Wall position={[0, 3.42, -1]} scale={[9.8, 0.16, 8.5]} color={template.id === "antigravity-space-lab" ? "#dbe8ee" : "#202a31"} />
      {template.id === "antigravity-space-lab" ? (
        <>
          <StationWallDetails template={template} />
          <ObservationWindows template={template} />
          <FloatingPhysicsLab template={template} />
        </>
      ) : null}

      <mesh position={[0, 2.92, -4.88]}>
        <boxGeometry args={[2.85, 0.28, 0.08]} />
        <meshStandardMaterial
          color={template.palette.glow}
          emissive={template.palette.glow}
          emissiveIntensity={0.48}
        />
      </mesh>

      <Html position={[0, 2.9, -4.78]} transform center distanceFactor={4.7}>
        <div className="room3d-title-card">
          <span>{template.name}</span>
          <strong>{plannedRoom.title}</strong>
        </div>
      </Html>

      <TemplateFurniture template={template} />
      <DecorativeRoomProps plannedRoom={plannedRoom} template={template} />
    </group>
  );
}

function Wall({
  position,
  scale,
  color,
}: {
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
}) {
  return (
    <mesh receiveShadow position={position}>
      <boxGeometry args={scale} />
      <meshStandardMaterial color={color} roughness={0.48} metalness={0.18} />
    </mesh>
  );
}

function DecorativeRoomProps({
  plannedRoom,
  template,
}: {
  plannedRoom: PlannedRoom;
  template: RoomTemplate;
}) {
  const zoneById = new Map(plannedRoom.roomZones.map((zone) => [zone.id, zone]));

  return (
    <group>
      {plannedRoom.decorativeObjects.slice(0, 5).map((decorativeObject, index) => {
        const zone = zoneById.get(decorativeObject.zoneId);
        const slot = decorativeSlotForDirection(zone?.direction ?? "center", index);

        return (
          <group
            key={decorativeObject.id}
            position={slot.position}
            rotation={slot.rotation}
          >
            <DecorativeProp
              decorativeObject={decorativeObject}
              template={template}
              subject={plannedRoom.subject}
            />
          </group>
        );
      })}
    </group>
  );
}

function DecorativeProp({
  decorativeObject,
  template,
  subject,
}: {
  decorativeObject: PlannedDecorativeObject;
  template: RoomTemplate;
  subject: string;
}) {
  const lower = `${subject} ${decorativeObject.label} ${decorativeObject.kind}`.toLocaleLowerCase();

  if (decorativeObject.kind === "formula" || lower.includes("equation")) {
    return <FormulaPanel template={template} />;
  }
  if (decorativeObject.kind === "diagram" || lower.includes("map") || lower.includes("timeline")) {
    return <DiagramProp template={template} />;
  }
  if (decorativeObject.kind === "document" || lower.includes("scroll") || lower.includes("tablet")) {
    return <DocumentProp template={template} />;
  }
  if (decorativeObject.kind === "machine" || lower.includes("circuit") || lower.includes("meter")) {
    return <MachineProp template={template} />;
  }
  if (decorativeObject.kind === "equipment" || lower.includes("prism") || lower.includes("burette")) {
    return <EquipmentProp template={template} />;
  }
  if (decorativeObject.kind === "specimen") {
    return <SpecimenProp template={template} />;
  }

  return <ArtifactProp template={template} />;
}

function FormulaPanel({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <RoundedBox args={[0.96, 0.55, 0.06]} radius={0.035}>
        <meshStandardMaterial color="#0b1f31" emissive={template.palette.glow} emissiveIntensity={0.08} roughness={0.26} />
      </RoundedBox>
      {[0.18, 0, -0.18].map((y, index) => (
        <mesh key={y} position={[0, y, 0.045]}>
          <boxGeometry args={[0.64 - index * 0.08, 0.012, 0.014]} />
          <meshBasicMaterial color={index === 1 ? template.palette.accentAlt : template.palette.glow} transparent opacity={0.72} />
        </mesh>
      ))}
    </group>
  );
}

function DiagramProp({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <RoundedBox args={[0.9, 0.48, 0.05]} radius={0.03}>
        <meshStandardMaterial color={template.palette.furniture} roughness={0.45} />
      </RoundedBox>
      <mesh position={[-0.16, 0.02, 0.04]}>
        <ringGeometry args={[0.11, 0.118, 28]} />
        <meshBasicMaterial color={template.palette.glow} transparent opacity={0.72} />
      </mesh>
      <mesh position={[0.18, 0.05, 0.04]} rotation={[0, 0, -0.65]}>
        <boxGeometry args={[0.34, 0.014, 0.014]} />
        <meshBasicMaterial color={template.palette.accentAlt} transparent opacity={0.74} />
      </mesh>
    </group>
  );
}

function DocumentProp({ template }: { template: RoomTemplate }) {
  return (
    <group rotation={[0.08, 0.1, -0.08]}>
      <RoundedBox args={[0.62, 0.035, 0.42]} radius={0.018}>
        <meshStandardMaterial color="#e5d5a8" roughness={0.72} />
      </RoundedBox>
      {[-0.12, 0.02, 0.16].map((z) => (
        <mesh key={z} position={[0.05, 0.028, z]}>
          <boxGeometry args={[0.38, 0.01, 0.012]} />
          <meshStandardMaterial color={template.palette.accent} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function MachineProp({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <RoundedBox args={[0.58, 0.48, 0.42]} radius={0.045}>
        <meshStandardMaterial color={template.palette.metal} metalness={0.5} roughness={0.28} />
      </RoundedBox>
      <mesh position={[0, 0.04, 0.24]}>
        <boxGeometry args={[0.36, 0.16, 0.026]} />
        <meshStandardMaterial color={template.palette.glow} emissive={template.palette.glow} emissiveIntensity={0.18} />
      </mesh>
      {[-0.14, 0.14].map((x) => (
        <mesh key={x} position={[x, -0.16, 0.25]}>
          <sphereGeometry args={[0.045, 16, 8]} />
          <meshStandardMaterial color={template.palette.accentAlt} emissive={template.palette.accentAlt} emissiveIntensity={0.16} />
        </mesh>
      ))}
    </group>
  );
}

function EquipmentProp({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <mesh position={[-0.16, 0.03, 0]} rotation={[0, 0, Math.PI / 6]}>
        <cylinderGeometry args={[0.16, 0.16, 0.16, 3]} />
        <meshStandardMaterial color={template.palette.accentAlt} emissive={template.palette.accentAlt} emissiveIntensity={0.12} transparent opacity={0.72} />
      </mesh>
      <mesh position={[0.18, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.17, 0.012, 12, 36]} />
        <meshStandardMaterial color={template.palette.glow} emissive={template.palette.glow} emissiveIntensity={0.28} />
      </mesh>
      <mesh position={[0, -0.18, 0]}>
        <boxGeometry args={[0.66, 0.055, 0.32]} />
        <meshStandardMaterial color={template.palette.metal} metalness={0.48} roughness={0.26} />
      </mesh>
    </group>
  );
}

function SpecimenProp({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.18, 0.18, 0.56, 28]} />
        <meshStandardMaterial color={template.palette.glow} transparent opacity={0.34} roughness={0.08} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.09, 18, 10]} />
        <meshStandardMaterial color={template.palette.accent} emissive={template.palette.accent} emissiveIntensity={0.2} />
      </mesh>
    </group>
  );
}

function ArtifactProp({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <mesh position={[0, -0.14, 0]}>
        <cylinderGeometry args={[0.24, 0.3, 0.16, 28]} />
        <meshStandardMaterial color={template.palette.furniture} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <dodecahedronGeometry args={[0.2]} />
        <meshStandardMaterial color={template.palette.accentAlt} metalness={0.32} roughness={0.34} />
      </mesh>
    </group>
  );
}

function decorativeSlotForDirection(
  direction: PlannedRoomDirection,
  index: number,
): { position: [number, number, number]; rotation?: [number, number, number] } {
  const variant = index % 2;
  const slots: Record<PlannedRoomDirection, { position: [number, number, number]; rotation?: [number, number, number] }> = {
    front: { position: [-3.35 + variant * 6.7, 1.08, -4.92] },
    left: { position: [-4.64, 1.16, -3.75 + variant * 2.2], rotation: [0, Math.PI / 2, 0] },
    right: { position: [4.64, 1.12, -2.85 + variant * 2.1], rotation: [0, -Math.PI / 2, 0] },
    back: { position: [-2.9 + variant * 5.8, 1.08, 3.02], rotation: [0, Math.PI, 0] },
    center: { position: [-3.3 + variant * 6.6, 0.94, -0.85] },
    ceiling: { position: [-2.35 + variant * 4.7, 2.24, -0.7], rotation: [0.14, 0, 0.16] },
    floor: { position: [-2.9 + variant * 5.8, 0.32, 1.55] },
    corner: { position: [-4.08 + variant * 8.16, 0.88, 2.58], rotation: [0, variant === 0 ? Math.PI * 0.72 : -Math.PI * 0.72, 0] },
  };

  return slots[direction];
}

function paletteColor(
  template: RoomTemplate,
  colorRole: string,
  fallback: string,
) {
  return template.palette[colorRole as keyof RoomTemplate["palette"]] ?? fallback;
}

function PhysicsFloorGrid({ template }: { template: RoomTemplate }) {
  const gridColor = paletteColor(template, "metal", "#a8b1b8");

  return (
    <group position={[0, 0.012, -1]}>
      {[-4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8].map((x) => (
        <mesh key={`x-${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0, 0]}>
          <planeGeometry args={[0.015, 8.4]} />
          <meshBasicMaterial color={gridColor} transparent opacity={0.22} />
        </mesh>
      ))}
      {[-4.2, -3, -1.8, -0.6, 0.6, 1.8, 3, 4.2].map((z) => (
        <mesh key={`z-${z}`} rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[0, 0, z]}>
          <planeGeometry args={[0.015, 9.6]} />
          <meshBasicMaterial color={gridColor} transparent opacity={0.18} />
        </mesh>
      ))}
      <gridHelper args={[9.4, 22, template.palette.glow, "#25394b"]} position={[0, 0.02, 0]} />
    </group>
  );
}

function StationWallDetails({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[-3.85, -2.05, -0.25, 1.55, 3.35].map((x) => (
        <RoundedBox key={`back-rib-${x}`} args={[0.08, 3.35, 0.12]} radius={0.03} position={[x, 1.72, -5.08]}>
          <meshStandardMaterial color={template.palette.metal} metalness={0.68} roughness={0.22} />
        </RoundedBox>
      ))}
      {[-4.72, 4.72].map((x) => (
        <group key={`side-rail-${x}`} position={[x, 1.78, -1]}>
          {[-2.85, -0.9, 1.05].map((z) => (
            <RoundedBox key={z} args={[0.1, 0.08, 1.35]} radius={0.025} position={[0, 0.9, z]}>
              <meshStandardMaterial
                color={template.palette.glow}
                emissive={template.palette.glow}
                emissiveIntensity={0.34}
                metalness={0.4}
                roughness={0.2}
              />
            </RoundedBox>
          ))}
          <RoundedBox args={[0.12, 2.6, 0.08]} radius={0.03} position={[0, 0, -3.2]}>
            <meshStandardMaterial color="#2a3540" metalness={0.62} roughness={0.22} />
          </RoundedBox>
          <RoundedBox args={[0.12, 2.6, 0.08]} radius={0.03} position={[0, 0, 1.7]}>
            <meshStandardMaterial color="#2a3540" metalness={0.62} roughness={0.22} />
          </RoundedBox>
        </group>
      ))}
      {[-3.6, -1.8, 0, 1.8, 3.6].map((x) => (
        <mesh key={`ceiling-light-${x}`} position={[x, 3.31, -1.05]}>
          <boxGeometry args={[0.75, 0.035, 5.2]} />
          <meshStandardMaterial
            color="#d9fbff"
            emissive={template.palette.glow}
            emissiveIntensity={0.22}
            roughness={0.24}
          />
        </mesh>
      ))}
      <MeasurementPanel template={template} position={[-4.78, 1.8, -1.6]} rotation={[0, Math.PI / 2, 0]} />
      <MeasurementPanel template={template} position={[4.78, 1.55, -2.65]} rotation={[0, -Math.PI / 2, 0]} />
    </group>
  );
}

function ObservationWindows({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <group position={[0, 1.82, -5.12]}>
        <RoundedBox args={[3.8, 1.45, 0.08]} radius={0.12}>
          <meshStandardMaterial color="#111a25" metalness={0.45} roughness={0.18} />
        </RoundedBox>
        <mesh position={[0, 0, 0.055]}>
          <boxGeometry args={[3.42, 1.05, 0.035]} />
          <meshStandardMaterial
            color="#050914"
            emissive="#102342"
            emissiveIntensity={0.2}
            transparent
            opacity={0.92}
            roughness={0.05}
          />
        </mesh>
        <MoonSurface />
        <StarCluster />
      </group>
      <group position={[-4.82, 2.0, -3.25]} rotation={[0, Math.PI / 2, 0]}>
        <RoundedBox args={[1.8, 1.0, 0.08]} radius={0.1}>
          <meshStandardMaterial color="#101923" metalness={0.48} roughness={0.2} />
        </RoundedBox>
        <mesh position={[0, 0, 0.055]}>
          <boxGeometry args={[1.42, 0.64, 0.035]} />
          <meshStandardMaterial color="#050914" emissive="#15365d" emissiveIntensity={0.18} transparent opacity={0.92} />
        </mesh>
        <mesh position={[-0.36, 0.08, 0.12]}>
          <sphereGeometry args={[0.2, 32, 16]} />
          <meshStandardMaterial color="#2d7dff" emissive="#1e95ff" emissiveIntensity={0.32} roughness={0.38} />
        </mesh>
      </group>
      <group position={[4.82, 2.05, -3.65]} rotation={[0, -Math.PI / 2, 0]}>
        <RoundedBox args={[1.6, 0.92, 0.08]} radius={0.1}>
          <meshStandardMaterial color="#101923" metalness={0.48} roughness={0.2} />
        </RoundedBox>
        <mesh position={[0, 0, 0.055]}>
          <boxGeometry args={[1.24, 0.58, 0.035]} />
          <meshStandardMaterial color="#050914" emissive="#24194d" emissiveIntensity={0.16} transparent opacity={0.92} />
        </mesh>
        <StarCluster compact />
      </group>
      <mesh position={[0, 1.82, -4.96]}>
        <ringGeometry args={[1.62, 1.68, 84]} />
        <meshBasicMaterial color={template.palette.glow} transparent opacity={0.18} />
      </mesh>
    </group>
  );
}

function FloatingPhysicsLab({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <FloatGroup position={[-3.55, 1.74, -2.72]} phase={0.2}>
        <FloatingNotebook template={template} />
      </FloatGroup>
      <FloatGroup position={[3.55, 1.72, -2.42]} phase={1.6}>
        <GyroscopeModel template={template} />
      </FloatGroup>
      <FloatGroup position={[-2.05, 1.46, -4.42]} phase={2.5}>
        <SpringModel template={template} />
      </FloatGroup>
      <FloatGroup position={[2.08, 1.62, -4.42]} phase={3.4}>
        <PendulumModel template={template} />
      </FloatGroup>
      <FloatGroup position={[3.86, 1.22, 0.32]} phase={4.2}>
        <PrismAndLensModel template={template} />
      </FloatGroup>
      <FloatGroup position={[-3.86, 1.18, 0.35]} phase={5.1}>
        <CircuitPartsModel template={template} />
      </FloatGroup>
      <ForceDiagramPanel template={template} position={[0, 1.72, -4.96]} />
    </group>
  );
}

function FloatGroup({
  children,
  phase,
  position,
}: {
  children: ReactNode;
  phase: number;
  position: [number, number, number];
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!groupRef.current) {
      return;
    }

    const t = clock.elapsedTime + phase;
    groupRef.current.position.y = position[1] + Math.sin(t * 0.65) * 0.035;
    groupRef.current.rotation.y = Math.sin(t * 0.34) * 0.055;
    groupRef.current.rotation.z = Math.cos(t * 0.3) * 0.025;
  });

  return (
    <group ref={groupRef} position={position}>
      {children}
    </group>
  );
}

function FloatingNotebook({ template }: { template: RoomTemplate }) {
  return (
    <group rotation={[0.15, -0.45, 0.28]}>
      <RoundedBox args={[0.82, 0.05, 0.56]} radius={0.025}>
        <meshStandardMaterial color="#eef7fb" roughness={0.44} />
      </RoundedBox>
      {[0.16, 0, -0.16].map((z) => (
        <mesh key={z} position={[0.08, 0.035, z]}>
          <boxGeometry args={[0.52, 0.012, 0.018]} />
          <meshStandardMaterial color={template.palette.accent} emissive={template.palette.accent} emissiveIntensity={0.1} />
        </mesh>
      ))}
      <mesh position={[-0.34, 0.04, 0]}>
        <boxGeometry args={[0.035, 0.02, 0.5]} />
        <meshStandardMaterial color={template.palette.metal} metalness={0.55} roughness={0.24} />
      </mesh>
    </group>
  );
}

function GyroscopeModel({ template }: { template: RoomTemplate }) {
  return (
    <group rotation={[0.72, 0.25, 0.2]}>
      {[0, Math.PI / 2, Math.PI / 4].map((rotation) => (
        <mesh key={rotation} rotation={[rotation, 0, 0]}>
          <torusGeometry args={[0.34, 0.015, 12, 48]} />
          <meshStandardMaterial color={template.palette.glow} emissive={template.palette.glow} emissiveIntensity={0.35} metalness={0.48} />
        </mesh>
      ))}
      <mesh>
        <sphereGeometry args={[0.08, 24, 12]} />
        <meshStandardMaterial color={template.palette.accentAlt} emissive={template.palette.accentAlt} emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

function SpringModel({ template }: { template: RoomTemplate }) {
  return (
    <group rotation={[0.35, 0.1, -0.2]}>
      {[-0.18, -0.09, 0, 0.09, 0.18].map((x) => (
        <mesh key={x} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.16, 0.012, 10, 30]} />
          <meshStandardMaterial color={template.palette.accent} emissive={template.palette.accent} emissiveIntensity={0.28} metalness={0.56} />
        </mesh>
      ))}
      {[-0.32, 0.32].map((x) => (
        <mesh key={x} position={[x, 0, 0]}>
          <boxGeometry args={[0.08, 0.08, 0.08]} />
          <meshStandardMaterial color={template.palette.metal} metalness={0.62} roughness={0.22} />
        </mesh>
      ))}
    </group>
  );
}

function PendulumModel({ template }: { template: RoomTemplate }) {
  return (
    <group rotation={[0, 0, 0.22]}>
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[0.56, 0.05, 0.05]} />
        <meshStandardMaterial color={template.palette.metal} metalness={0.64} roughness={0.24} />
      </mesh>
      <mesh position={[0.12, -0.04, 0]} rotation={[0, 0, 0.24]}>
        <cylinderGeometry args={[0.008, 0.008, 0.62, 10]} />
        <meshStandardMaterial color="#dff8ff" emissive={template.palette.glow} emissiveIntensity={0.18} />
      </mesh>
      <mesh position={[0.22, -0.36, 0]}>
        <sphereGeometry args={[0.09, 24, 12]} />
        <meshStandardMaterial color={template.palette.accentAlt} emissive={template.palette.accentAlt} emissiveIntensity={0.26} metalness={0.32} />
      </mesh>
    </group>
  );
}

function PrismAndLensModel({ template }: { template: RoomTemplate }) {
  return (
    <group rotation={[0.1, 0.52, -0.12]}>
      <mesh position={[-0.22, 0, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.035, 32]} />
        <meshStandardMaterial color="#bdeeff" transparent opacity={0.45} roughness={0.02} />
      </mesh>
      <mesh position={[0.18, 0, 0]} rotation={[0, 0, Math.PI / 6]}>
        <cylinderGeometry args={[0.18, 0.18, 0.18, 3]} />
        <meshStandardMaterial color="#cfb8ff" emissive="#7c5cff" emissiveIntensity={0.14} transparent opacity={0.62} roughness={0.04} />
      </mesh>
      <mesh position={[0.52, 0, 0]}>
        <boxGeometry args={[0.34, 0.012, 0.012]} />
        <meshBasicMaterial color={template.palette.glow} transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

function CircuitPartsModel({ template }: { template: RoomTemplate }) {
  return (
    <group rotation={[0.18, -0.42, 0.18]}>
      <RoundedBox args={[0.68, 0.04, 0.38]} radius={0.02}>
        <meshStandardMaterial color="#16334a" metalness={0.25} roughness={0.35} />
      </RoundedBox>
      {[-0.18, 0.08, 0.24].map((x, index) => (
        <mesh key={x} position={[x, 0.04, index === 1 ? -0.07 : 0.09]}>
          <boxGeometry args={[0.12, 0.035, 0.08]} />
          <meshStandardMaterial color={index === 0 ? template.palette.accentAlt : template.palette.glow} emissive={template.palette.glow} emissiveIntensity={0.08} />
        </mesh>
      ))}
      {[-0.26, 0, 0.28].map((x) => (
        <mesh key={x} position={[x, 0.065, -0.16]}>
          <sphereGeometry args={[0.025, 12, 8]} />
          <meshStandardMaterial color={template.palette.accent} emissive={template.palette.accent} emissiveIntensity={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function ForceDiagramPanel({
  template,
  position,
}: {
  template: RoomTemplate;
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      <mesh>
        <planeGeometry args={[1.35, 0.72]} />
        <meshBasicMaterial color="#092034" transparent opacity={0.42} />
      </mesh>
      <mesh position={[0, 0, 0.015]}>
        <ringGeometry args={[0.2, 0.205, 36]} />
        <meshBasicMaterial color={template.palette.glow} transparent opacity={0.62} />
      </mesh>
      {[
        { label: "F", x: 0, y: 0.19, rotation: 0 },
        { label: "N", x: 0.26, y: -0.02, rotation: -Math.PI / 2 },
        { label: "mg", x: 0, y: -0.23, rotation: Math.PI },
      ].map((arrow) => (
        <group key={arrow.label} position={[arrow.x, arrow.y, 0.025]} rotation={[0, 0, arrow.rotation]}>
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[0.018, 0.22, 0.01]} />
            <meshBasicMaterial color={template.palette.glow} transparent opacity={0.8} />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <coneGeometry args={[0.045, 0.09, 16]} />
            <meshBasicMaterial color={template.palette.glow} transparent opacity={0.8} />
          </mesh>
          <Html position={[0.11, 0.18, 0]} transform center distanceFactor={5.5}>
            <span className="physics-diagram-label">{arrow.label}</span>
          </Html>
        </group>
      ))}
    </group>
  );
}

function MeasurementPanel({
  template,
  position,
  rotation,
}: {
  template: RoomTemplate;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  return (
    <group position={position} rotation={rotation}>
      <RoundedBox args={[1.05, 0.74, 0.035]} radius={0.035}>
        <meshStandardMaterial color="#0b1f31" emissive="#071522" emissiveIntensity={0.18} transparent opacity={0.82} />
      </RoundedBox>
      {[-0.32, -0.16, 0, 0.16, 0.32].map((x) => (
        <mesh key={`grid-x-${x}`} position={[x, 0, 0.03]}>
          <boxGeometry args={[0.008, 0.58, 0.008]} />
          <meshBasicMaterial color={template.palette.glow} transparent opacity={0.34} />
        </mesh>
      ))}
      {[-0.18, 0, 0.18].map((y) => (
        <mesh key={`grid-y-${y}`} position={[0, y, 0.031]}>
          <boxGeometry args={[0.74, 0.008, 0.008]} />
          <meshBasicMaterial color={template.palette.glow} transparent opacity={0.28} />
        </mesh>
      ))}
      <Html position={[0, -0.43, 0.03]} transform center distanceFactor={5.4}>
        <span className="physics-diagram-label">FIELD STABLE</span>
      </Html>
    </group>
  );
}

function MoonSurface() {
  return (
    <group position={[0, -0.42, 0.12]}>
      <mesh>
        <sphereGeometry args={[0.8, 32, 16]} />
        <meshStandardMaterial color="#b8c4cc" roughness={0.82} metalness={0.02} />
      </mesh>
      {[-0.28, 0.08, 0.35].map((x, index) => (
        <mesh key={x} position={[x, 0.24 + index * 0.08, 0.58]}>
          <circleGeometry args={[0.055 + index * 0.018, 18]} />
          <meshBasicMaterial color="#83909b" transparent opacity={0.42} />
        </mesh>
      ))}
    </group>
  );
}

function StarCluster({ compact = false }: { compact?: boolean }) {
  const stars = compact
    ? [[-0.42, 0.18], [-0.16, -0.12], [0.22, 0.16], [0.46, -0.18]]
    : [[-1.25, 0.34], [-0.82, -0.15], [-0.4, 0.2], [0.62, 0.31], [1.04, -0.05], [1.32, 0.23]];

  return (
    <group>
      {stars.map(([x, y]) => (
        <mesh key={`${x}-${y}`} position={[x, y, 0.13]}>
          <sphereGeometry args={[0.018, 8, 6]} />
          <meshBasicMaterial color="#eafcff" />
        </mesh>
      ))}
    </group>
  );
}

function ExperimentRails({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[-4.45, 4.45].map((x) => (
        <group key={x} position={[x, 1.05, -2.38]}>
          <RoundedBox castShadow receiveShadow args={[0.45, 1.95, 1.35]} radius={0.05}>
            <meshStandardMaterial color="#172635" metalness={0.5} roughness={0.26} />
          </RoundedBox>
          {[-0.46, 0, 0.46].map((z) => (
            <mesh key={z} position={[0, 0.52, z]}>
              <boxGeometry args={[0.5, 0.035, 0.05]} />
              <meshStandardMaterial color={template.palette.glow} emissive={template.palette.glow} emissiveIntensity={0.22} />
            </mesh>
          ))}
        </group>
      ))}
      <group position={[0, 0.86, -1.72]}>
        <RoundedBox castShadow receiveShadow args={[2.85, 0.16, 1.12]} radius={0.045}>
          <meshStandardMaterial color="#dce8ed" roughness={0.34} metalness={0.18} />
        </RoundedBox>
        <RoundedBox args={[2.72, 0.04, 0.96]} radius={0.025} position={[0, 0.12, 0]}>
          <meshStandardMaterial color="#182837" metalness={0.55} roughness={0.2} />
        </RoundedBox>
      </group>
    </group>
  );
}

function TemplateFurniture({ template }: { template: RoomTemplate }) {
  if (template.id === "mutant-lab") {
    return (
      <group>
        <GlassPanels template={template} />
        <SpecimenTanks template={template} />
        <WorkTable template={template} position={[0, 0.48, -1.7]} />
        <LabGlass template={template} />
        <SideCabinets template={template} />
      </group>
    );
  }

  if (template.id === "dungeon-puzzle") {
    return (
      <group>
        <RuneGate template={template} />
        <WorkTable template={template} position={[0, 0.48, -1.7]} />
        <SideCabinets template={template} />
      </group>
    );
  }

  if (template.id === "antigravity-space-lab") {
    return (
      <group>
        <AntigravityCore template={template} />
        <OrbitalControls template={template} />
        <ExperimentRails template={template} />
      </group>
    );
  }

  if (template.id === "math-vault") {
    return (
      <group>
        <RoundedBox castShadow receiveShadow args={[2.4, 2.4, 0.35]} radius={0.08} position={[0, 1.35, -5]}>
          <meshStandardMaterial color={template.palette.metal} metalness={0.55} roughness={0.34} />
        </RoundedBox>
        <mesh position={[0, 1.35, -4.78]}>
          <torusGeometry args={[0.7, 0.08, 16, 48]} />
          <meshStandardMaterial color={template.palette.accentAlt} emissive={template.palette.accentAlt} emissiveIntensity={0.2} metalness={0.65} />
        </mesh>
        <WorkTable template={template} position={[0, 0.48, -1.7]} />
        <SideCabinets template={template} />
      </group>
    );
  }

  if (template.id === "biology-greenhouse") {
    return (
      <group>
        <GlassPanels template={template} />
        <WorkTable template={template} position={[0, 0.48, -1.7]} />
        <PlantCluster template={template} position={[-3.7, 0.55, -3.9]} />
        <PlantCluster template={template} position={[3.6, 0.55, -2.7]} />
        <SideCabinets template={template} />
      </group>
    );
  }

  if (template.id === "history-archive" || template.id === "library") {
    return (
      <group>
        <Bookshelves template={template} />
        <WorkTable template={template} position={[0, 0.48, -1.7]} />
        <SideCabinets template={template} />
      </group>
    );
  }

  if (template.id === "chemistry-lab") {
    return (
      <ModernChemistryLab template={template} />
    );
  }

  return (
    <group>
      <WorkTable template={template} position={[0, 0.48, -1.7]} />
      <SideCabinets template={template} />
      <Bookshelves template={template} />
    </group>
  );
}

function WorkTable({
  template,
  position,
}: {
  template: RoomTemplate;
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      <RoundedBox castShadow receiveShadow args={[2.75, 0.22, 1.1]} radius={0.05} position={[0, 0.45, 0]}>
        <meshStandardMaterial color={template.palette.furniture} roughness={0.58} />
      </RoundedBox>
      {[-1.1, 1.1].map((x) =>
        [-0.38, 0.38].map((z) => (
          <mesh key={`${x}-${z}`} castShadow position={[x, 0.04, z]}>
            <boxGeometry args={[0.16, 0.82, 0.16]} />
            <meshStandardMaterial color={template.palette.metal} roughness={0.5} metalness={0.25} />
          </mesh>
        )),
      )}
    </group>
  );
}

function SideCabinets({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <RoundedBox castShadow receiveShadow args={[0.65, 1.65, 1.4]} radius={0.06} position={[-4.45, 0.82, -3.4]}>
        <meshStandardMaterial color={template.palette.furniture} roughness={0.62} />
      </RoundedBox>
      <RoundedBox castShadow receiveShadow args={[0.65, 1.45, 1.2]} radius={0.06} position={[4.45, 0.72, -2.2]}>
        <meshStandardMaterial color={template.palette.furniture} roughness={0.62} />
      </RoundedBox>
    </group>
  );
}

function LabGlass({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[-0.65, 0, 0.65].map((x, index) => (
        <mesh key={x} castShadow position={[x, 1.05, -1.72]}>
          <cylinderGeometry args={[0.12 + index * 0.02, 0.09, 0.46, 24]} />
          <meshStandardMaterial
            color={template.palette.glow}
            emissive={template.palette.glow}
            emissiveIntensity={0.35}
            transparent
            opacity={0.74}
            roughness={0.1}
          />
        </mesh>
      ))}
    </group>
  );
}

function ModernChemistryLab({ template }: { template: RoomTemplate }) {
  return (
    <group>
      <ChemistryBench template={template} position={[0, 0.48, -1.55]} />
      <ChemistryBench template={template} position={[2.9, 0.48, -3.52]} scale={[0.78, 1, 0.82]} />
      <ChemistryBench template={template} position={[-2.9, 0.48, -3.52]} scale={[0.78, 1, 0.82]} />
      <ReagentShelves template={template} />
      <ModernLabCabinets template={template} />
      <ChemistryGlassware template={template} />
      <BuretteStand template={template} position={[-0.92, 1.12, -1.55]} />
      <PHMeter template={template} position={[0.7, 1.07, -1.53]} />
      <LitmusTray template={template} position={[0.03, 1.02, -1.16]} />
      <SafetyLabels template={template} />
    </group>
  );
}

function ChemistryBench({
  template,
  position,
  scale = [1, 1, 1],
}: {
  template: RoomTemplate;
  position: [number, number, number];
  scale?: [number, number, number];
}) {
  return (
    <group position={position} scale={scale}>
      <RoundedBox castShadow receiveShadow args={[2.8, 0.2, 1.18]} radius={0.035} position={[0, 0.45, 0]}>
        <meshStandardMaterial
          color={paletteColor(template, "surface", "#f4f7f8")}
          roughness={0.42}
          metalness={0.04}
        />
      </RoundedBox>
      <RoundedBox castShadow receiveShadow args={[2.86, 0.07, 1.24]} radius={0.025} position={[0, 0.58, 0]}>
        <meshStandardMaterial color={template.palette.metal} roughness={0.28} metalness={0.58} />
      </RoundedBox>
      {[-1.14, 1.14].map((x) =>
        [-0.42, 0.42].map((z) => (
          <mesh key={`${x}-${z}`} castShadow position={[x, 0.1, z]}>
            <boxGeometry args={[0.12, 0.74, 0.12]} />
            <meshStandardMaterial color={template.palette.metal} roughness={0.24} metalness={0.72} />
          </mesh>
        )),
      )}
    </group>
  );
}

function ReagentShelves({ template }: { template: RoomTemplate }) {
  return (
    <group position={[0, 1.95, -5.07]}>
      <RoundedBox castShadow receiveShadow args={[5.9, 1.05, 0.18]} radius={0.035}>
        <meshStandardMaterial color={paletteColor(template, "surface", "#f4f7f8")} roughness={0.36} />
      </RoundedBox>
      {[-0.32, 0.25].map((y) => (
        <mesh key={y} position={[0, y, 0.13]}>
          <boxGeometry args={[5.55, 0.035, 0.12]} />
          <meshStandardMaterial color={template.palette.metal} roughness={0.26} metalness={0.5} />
        </mesh>
      ))}
      {[-2.25, -1.55, -0.85, -0.15, 0.55, 1.25, 1.95, 2.55].map((x, index) => (
        <group key={x} position={[x, index % 2 === 0 ? -0.05 : 0.42, 0.24]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.09, 0.09, 0.32, 18]} />
            <meshStandardMaterial
              color={index % 3 === 0 ? paletteColor(template, "accentAlt", "#7c5fb8") : paletteColor(template, "glass", "#b9e6ff")}
              transparent
              opacity={0.78}
              roughness={0.08}
            />
          </mesh>
          <mesh position={[0, 0.19, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 0.04, 18]} />
            <meshStandardMaterial color={template.palette.metal} metalness={0.5} roughness={0.32} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function ModernLabCabinets({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[-4.45, 4.45].map((x, sideIndex) => (
        <group key={x} position={[x, 0.84, sideIndex === 0 ? -3.2 : -2.35]}>
          <RoundedBox castShadow receiveShadow args={[0.64, 1.62, 1.28]} radius={0.035}>
            <meshStandardMaterial color={template.palette.furniture} roughness={0.38} />
          </RoundedBox>
          {[-0.34, 0.1, 0.54].map((y) => (
            <mesh key={y} position={[0, y, 0.66]}>
              <boxGeometry args={[0.42, 0.035, 0.035]} />
              <meshStandardMaterial color={template.palette.metal} roughness={0.2} metalness={0.7} />
            </mesh>
          ))}
          <mesh position={[0, 0.72, 0.68]}>
            <boxGeometry args={[0.38, 0.18, 0.035]} />
            <meshStandardMaterial color={paletteColor(template, "warning", "#f5c84c")} roughness={0.42} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function ChemistryGlassware({ template }: { template: RoomTemplate }) {
  const glassColor = paletteColor(template, "glass", "#b9e6ff");
  const liquidColors = [
    paletteColor(template, "accent", "#64aee8"),
    paletteColor(template, "accentAlt", "#7c5fb8"),
    paletteColor(template, "warning", "#f5c84c"),
  ];

  return (
    <group>
      {[-0.55, 0.22, 1.08].map((x, index) => (
        <group key={x} position={[x, 1.04, -1.92]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.15 + index * 0.025, 0.11, 0.42, 28]} />
            <meshStandardMaterial color={glassColor} transparent opacity={0.42} roughness={0.02} />
          </mesh>
          <mesh position={[0, -0.12, 0]}>
            <cylinderGeometry args={[0.13 + index * 0.02, 0.1, 0.15, 28]} />
            <meshStandardMaterial color={liquidColors[index]} transparent opacity={0.68} roughness={0.08} />
          </mesh>
        </group>
      ))}
      <group position={[-1.34, 1.0, -1.25]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.18, 0.28, 0.38, 28]} />
          <meshStandardMaterial color={glassColor} transparent opacity={0.38} roughness={0.04} />
        </mesh>
        <mesh position={[0, -0.09, 0]}>
          <cylinderGeometry args={[0.16, 0.24, 0.14, 28]} />
          <meshStandardMaterial color={paletteColor(template, "accentAlt", "#7c5fb8")} transparent opacity={0.66} />
        </mesh>
      </group>
    </group>
  );
}

function BuretteStand({
  template,
  position,
}: {
  template: RoomTemplate;
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, -0.22, 0]}>
        <boxGeometry args={[0.58, 0.04, 0.3]} />
        <meshStandardMaterial color={template.palette.metal} metalness={0.72} roughness={0.2} />
      </mesh>
      <mesh castShadow position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 1.05, 16]} />
        <meshStandardMaterial color={template.palette.metal} metalness={0.75} roughness={0.18} />
      </mesh>
      <mesh castShadow position={[0.17, 0.32, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.78, 16]} />
        <meshStandardMaterial color={paletteColor(template, "glass", "#b9e6ff")} transparent opacity={0.48} roughness={0.02} />
      </mesh>
      <mesh position={[0.17, 0.02, 0]}>
        <cylinderGeometry args={[0.021, 0.021, 0.22, 16]} />
        <meshStandardMaterial color={paletteColor(template, "accent", "#64aee8")} transparent opacity={0.72} />
      </mesh>
    </group>
  );
}

function PHMeter({
  template,
  position,
}: {
  template: RoomTemplate;
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      <RoundedBox castShadow receiveShadow args={[0.56, 0.34, 0.2]} radius={0.035}>
        <meshStandardMaterial color="#edf3f5" roughness={0.3} />
      </RoundedBox>
      <mesh position={[0, 0.035, 0.115]}>
        <boxGeometry args={[0.38, 0.14, 0.018]} />
        <meshStandardMaterial
          color={paletteColor(template, "success", "#35a66a")}
          emissive={paletteColor(template, "success", "#35a66a")}
          emissiveIntensity={0.12}
        />
      </mesh>
      <Html position={[0, 0.04, 0.14]} transform center distanceFactor={5.8}>
        <span className="chemistry-mini-display">pH 7.0</span>
      </Html>
    </group>
  );
}

function LitmusTray({
  template,
  position,
}: {
  template: RoomTemplate;
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      <RoundedBox castShadow receiveShadow args={[0.68, 0.055, 0.34]} radius={0.025}>
        <meshStandardMaterial color={template.palette.metal} roughness={0.26} metalness={0.54} />
      </RoundedBox>
      {[-0.21, 0, 0.21].map((x, index) => (
        <mesh key={x} position={[x, 0.04, 0]}>
          <boxGeometry args={[0.13, 0.018, 0.28]} />
          <meshStandardMaterial
            color={
              index === 0
                ? paletteColor(template, "accent", "#64aee8")
                : index === 1
                  ? paletteColor(template, "accentAlt", "#7c5fb8")
                  : paletteColor(template, "warning", "#f5c84c")
            }
            roughness={0.46}
          />
        </mesh>
      ))}
    </group>
  );
}

function SafetyLabels({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[
        { position: [-4.78, 1.68, -2.55] as [number, number, number], label: "PPE" },
        { position: [4.78, 1.45, -1.6] as [number, number, number], label: "EYE WASH" },
      ].map((sign) => (
        <Html key={sign.label} position={sign.position} transform center distanceFactor={6.4}>
          <span className="chemistry-safety-label">{sign.label}</span>
        </Html>
      ))}
      <mesh position={[-4.82, 1.68, -2.55]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[0.025, 0.36, 0.62]} />
        <meshStandardMaterial color={paletteColor(template, "warning", "#f5c84c")} roughness={0.42} />
      </mesh>
      <mesh position={[4.82, 1.45, -1.6]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[0.025, 0.36, 0.72]} />
        <meshStandardMaterial color={paletteColor(template, "accent", "#64aee8")} roughness={0.42} />
      </mesh>
    </group>
  );
}

function Bookshelves({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[-3.15, 3.15].map((x) => (
        <group key={x} position={[x, 1.25, -4.88]}>
          <RoundedBox castShadow receiveShadow args={[1.65, 2.15, 0.28]} radius={0.04}>
            <meshStandardMaterial color={template.palette.furniture} roughness={0.66} />
          </RoundedBox>
          {[-0.55, 0, 0.55].map((y) => (
            <mesh key={y} position={[0, y, 0.18]}>
              <boxGeometry args={[1.45, 0.08, 0.12]} />
              <meshStandardMaterial color={template.palette.accentAlt} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function GlassPanels({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[-2.7, -1.35, 1.35, 2.7].map((x) => (
        <mesh key={x} position={[x, 2.0, -5.12]}>
          <boxGeometry args={[0.85, 1.7, 0.06]} />
          <meshStandardMaterial color={template.palette.glow} transparent opacity={0.22} roughness={0.05} />
        </mesh>
      ))}
    </group>
  );
}

function SpecimenTanks({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[-2.7, 2.7].map((x) => (
        <group key={x} position={[x, 1.12, -4.55]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.38, 0.38, 1.8, 32]} />
            <meshStandardMaterial
              color={template.palette.glow}
              emissive={template.palette.glow}
              emissiveIntensity={0.28}
              transparent
              opacity={0.34}
              roughness={0.1}
            />
          </mesh>
          <mesh position={[0, -1.02, 0]}>
            <cylinderGeometry args={[0.46, 0.46, 0.16, 32]} />
            <meshStandardMaterial color={template.palette.metal} metalness={0.36} roughness={0.38} />
          </mesh>
          <mesh position={[0, 1.02, 0]}>
            <cylinderGeometry args={[0.46, 0.46, 0.16, 32]} />
            <meshStandardMaterial color={template.palette.metal} metalness={0.36} roughness={0.38} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function RuneGate({ template }: { template: RoomTemplate }) {
  return (
    <group position={[0, 1.35, -5]}>
      <RoundedBox castShadow receiveShadow args={[2.55, 2.35, 0.28]} radius={0.04}>
        <meshStandardMaterial color={template.palette.furniture} roughness={0.78} />
      </RoundedBox>
      {[-0.72, 0, 0.72].map((x, index) => (
        <mesh key={x} position={[x, 0.38 - index * 0.38, 0.18]}>
          <torusGeometry args={[0.18, 0.025, 12, 28]} />
          <meshStandardMaterial
            color={template.palette.glow}
            emissive={template.palette.glow}
            emissiveIntensity={0.28}
          />
        </mesh>
      ))}
    </group>
  );
}

function AntigravityCore({ template }: { template: RoomTemplate }) {
  return (
    <group position={[0, 1.45, -4.72]}>
      <mesh castShadow receiveShadow>
        <torusGeometry args={[0.78, 0.075, 18, 64]} />
        <meshStandardMaterial
          color={template.palette.glow}
          emissive={template.palette.glow}
          emissiveIntensity={0.42}
          metalness={0.55}
          roughness={0.18}
        />
      </mesh>
      <mesh castShadow receiveShadow rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.46, 0.04, 16, 48]} />
        <meshStandardMaterial
          color={template.palette.accentAlt}
          emissive={template.palette.accentAlt}
          emissiveIntensity={0.25}
          metalness={0.48}
          roughness={0.22}
        />
      </mesh>
      <mesh position={[0, 0, 0.08]}>
        <sphereGeometry args={[0.22, 32, 16]} />
        <meshStandardMaterial
          color={template.palette.accent}
          emissive={template.palette.accent}
          emissiveIntensity={0.65}
          transparent
          opacity={0.76}
        />
      </mesh>
    </group>
  );
}

function OrbitalControls({ template }: { template: RoomTemplate }) {
  return (
    <group>
      {[-2.8, 2.8].map((x, index) => (
        <group key={x} position={[x, 1.1, -4.85]}>
          <RoundedBox castShadow receiveShadow args={[1.15, 0.84, 0.2]} radius={0.06}>
            <meshStandardMaterial color={template.palette.metal} metalness={0.42} roughness={0.28} />
          </RoundedBox>
          <mesh position={[0, 0.02, 0.16]}>
            <circleGeometry args={[0.28, 32]} />
            <meshStandardMaterial
              color={index === 0 ? template.palette.accent : template.palette.accentAlt}
              emissive={index === 0 ? template.palette.accent : template.palette.accentAlt}
              emissiveIntensity={0.38}
            />
          </mesh>
        </group>
      ))}
      {[-1.2, 0, 1.2].map((x, index) => (
        <mesh key={x} castShadow position={[x, 1.28 + index * 0.18, -2.35]}>
          <sphereGeometry args={[0.16, 24, 12]} />
          <meshStandardMaterial
            color={template.palette.glow}
            emissive={template.palette.glow}
            emissiveIntensity={0.5}
          />
        </mesh>
      ))}
    </group>
  );
}

function PlantCluster({
  template,
  position,
}: {
  template: RoomTemplate;
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      <mesh castShadow position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.34, 0.26, 0.3, 24]} />
        <meshStandardMaterial color={template.palette.accentAlt} />
      </mesh>
      {[0, 1.7, 3.3].map((rotation) => (
        <mesh key={rotation} castShadow position={[0, 0.58, 0]} rotation={[0.9, rotation, 0.25]}>
          <boxGeometry args={[0.14, 0.82, 0.05]} />
          <meshStandardMaterial color={template.palette.accent} />
        </mesh>
      ))}
    </group>
  );
}

function InteractiveRoomObject({
  sceneObject,
  template,
  isSelected,
  onInspect,
}: {
  sceneObject: SceneObject;
  template: RoomTemplate;
  isSelected: boolean;
  onInspect: (inspection: RoomSceneInspection) => void;
}) {
  const objectRef = useRef<THREE.Group>(null);
  const isNearRef = useRef(false);
  const { camera } = useThree();
  const [isHovered, setIsHovered] = useState(false);
  const [isNear, setIsNear] = useState(false);
  const [isDiscoverable, setIsDiscoverable] = useState(false);
  const color = template.palette[sceneObject.colorRole];
  const isChemistryLab = template.id === "chemistry-lab";
  const isPhysicsLab = template.id === "antigravity-space-lab";
  const isActive = isSelected || (isNear && isHovered) || isDiscoverable;
  const chemistrySolvedColor = paletteColor(template, "success", "#35a66a");
  const physicsSolvedColor = paletteColor(template, "glow", "#8ff7ff");
  const materialColor =
    isChemistryLab && sceneObject.isSolved
      ? chemistrySolvedColor
      : isPhysicsLab && sceneObject.isSolved
        ? physicsSolvedColor
        : color;
  const inspection = getInspection(sceneObject);
  const worldPosition = useMemo(() => new THREE.Vector3(), []);
  const cameraDirection = useMemo(() => new THREE.Vector3(), []);
  const objectDirection = useMemo(() => new THREE.Vector3(), []);
  const emissiveIntensity = isChemistryLab
    ? isActive
      ? 0.16
      : sceneObject.isSolved
        ? 0.1
        : 0.02
    : isPhysicsLab
      ? isActive
        ? 0.78
        : sceneObject.isSolved
          ? 0.34
          : 0.025
    : isSelected
      ? 0.72
      : isNear && (isHovered || isDiscoverable)
        ? 0.58
        : sceneObject.isSolved
          ? 0.26
          : 0.04;

  useFrame((state) => {
    if (!objectRef.current) {
      return;
    }

    if (isPhysicsLab && sceneObject.action === "puzzle") {
      const floatOffset = sceneObject.isSolved
        ? 0
        : Math.sin(state.clock.elapsedTime * 1.4 + sceneObject.order * 0.7) * 0.045;

      objectRef.current.position.y = sceneObject.position[1] + floatOffset;
    }

    objectRef.current.getWorldPosition(worldPosition);
    camera.getWorldDirection(cameraDirection);
    objectDirection.copy(worldPosition).sub(camera.position);
    const distance = objectDirection.length();
    const near = distance <= OBJECT_INTERACTION_DISTANCE;

    isNearRef.current = near;
    setIsNear(near);

    if (!near && isHovered) {
      setIsHovered(false);
      document.body.style.cursor = "";
    }

    objectDirection.normalize();
    setIsDiscoverable(near && cameraDirection.dot(objectDirection) > OBJECT_DISCOVERY_DOT);
  });

  function handleClick(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();

    if (!isNearRef.current) {
      return;
    }

    onInspect(inspection);
  }

  return (
    <group ref={objectRef} position={sceneObject.position} rotation={sceneObject.rotation}>
      <RoundedBox
        castShadow
        receiveShadow
        args={sceneObject.scale}
        radius={0.08}
        onClick={handleClick}
        onPointerOver={(event) => {
          event.stopPropagation();

          if (!isNearRef.current) {
            setIsHovered(false);
            document.body.style.cursor = "";
            return;
          }

          setIsHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setIsHovered(false);
          document.body.style.cursor = "";
        }}
      >
        <meshStandardMaterial
          color={materialColor}
          emissive={
            isChemistryLab
              ? paletteColor(template, "accent", "#64aee8")
              : isPhysicsLab
                ? paletteColor(template, "glow", "#8ff7ff")
                : color
          }
          emissiveIntensity={emissiveIntensity}
          metalness={isChemistryLab || isPhysicsLab ? 0.28 : sceneObject.action === "exit" ? 0.42 : 0.12}
          roughness={isChemistryLab || isPhysicsLab ? 0.28 : 0.34}
        />
      </RoundedBox>
      {isChemistryLab ? (
        <ChemistryObjectFeedback
          sceneObject={sceneObject}
          template={template}
          isActive={isActive}
        />
      ) : null}
      {isPhysicsLab ? (
        <PhysicsObjectFeedback
          sceneObject={sceneObject}
          template={template}
          isActive={isActive}
        />
      ) : null}
      {sceneObject.action === "guide" && sceneObject.avatarImageUrl ? (
        <NpcGuideHologram
          sceneObject={sceneObject}
          template={template}
          isActive={isActive}
        />
      ) : null}
      {(isNear && (isHovered || isDiscoverable || isSelected)) ? (
        <Html position={[0, sceneObject.scale[1] / 2 + 0.26, 0]} center distanceFactor={5.5}>
        <button
          type="button"
          className={`room3d-object-label${isSelected ? " is-selected" : ""}`}
          onClick={() => {
            if (isNearRef.current) {
              onInspect(inspection);
            }
          }}
        >
          Inspect
        </button>
      </Html>
      ) : null}
    </group>
  );
}

function NpcGuideHologram({
  sceneObject,
  template,
  isActive,
}: {
  sceneObject: SceneObject;
  template: RoomTemplate;
  isActive: boolean;
}) {
  const glow = paletteColor(template, "glow", "#8ff7ff");
  const accentAlt = paletteColor(template, "accentAlt", "#b69cff");

  return (
    <group position={[0, sceneObject.scale[1] / 2 + 0.62, 0.08]}>
      <mesh>
        <planeGeometry args={[1.18, 1.34]} />
        <meshBasicMaterial
          color={glow}
          transparent
          opacity={isActive ? 0.22 : 0.13}
        />
      </mesh>
      <mesh position={[0, 0, 0.018]}>
        <ringGeometry args={[0.57, 0.6, 48]} />
        <meshBasicMaterial color={accentAlt} transparent opacity={isActive ? 0.58 : 0.34} />
      </mesh>
      <Html position={[0, 0, 0.04]} transform center distanceFactor={4.2}>
        <div className="room3d-guide-avatar-card" aria-hidden="true">
          <img src={sceneObject.avatarImageUrl} alt="" />
          <span>{sceneObject.title}</span>
          {sceneObject.subtitle ? <small>{sceneObject.subtitle}</small> : null}
        </div>
      </Html>
    </group>
  );
}

function PhysicsObjectFeedback({
  sceneObject,
  template,
  isActive,
}: {
  sceneObject: SceneObject;
  template: RoomTemplate;
  isActive: boolean;
}) {
  const solved = Boolean(sceneObject.isSolved);
  const cyan = paletteColor(template, "glow", "#8ff7ff");
  const violet = paletteColor(template, "accentAlt", "#b69cff");
  const indicator = solved ? cyan : violet;

  return (
    <group>
      {isActive || solved ? (
        <RoundedBox
          args={[
            sceneObject.scale[0] + 0.09,
            sceneObject.scale[1] + 0.09,
            sceneObject.scale[2] + 0.09,
          ]}
          radius={0.1}
        >
          <meshBasicMaterial
            color={cyan}
            transparent
            opacity={solved ? 0.14 : 0.1}
            wireframe
          />
        </RoundedBox>
      ) : null}

      {isActive || solved ? (
        <mesh position={[0, sceneObject.scale[1] / 2 + 0.08, 0]}>
          <torusGeometry args={[0.18, 0.012, 12, 36]} />
          <meshStandardMaterial
            color={indicator}
            emissive={indicator}
            emissiveIntensity={solved ? 0.22 : 0.12}
            metalness={0.4}
            roughness={0.22}
          />
        </mesh>
      ) : null}

      {solved ? (
        <Html position={[0, sceneObject.scale[1] / 2 + 0.25, 0]} transform center distanceFactor={6}>
          <span className="physics-mini-display">FIELD STABLE</span>
        </Html>
      ) : null}
    </group>
  );
}

function ChemistryObjectFeedback({
  sceneObject,
  template,
  isActive,
}: {
  sceneObject: SceneObject;
  template: RoomTemplate;
  isActive: boolean;
}) {
  const solved = Boolean(sceneObject.isSolved);
  const feedbackType = getChemistryFeedbackType(sceneObject.obstacle);
  const accent = paletteColor(template, "accent", "#64aee8");
  const success = paletteColor(template, "success", "#35a66a");
  const indicator = solved ? success : accent;

  return (
    <group>
      {isActive || solved ? (
        <RoundedBox
          args={[
            sceneObject.scale[0] + 0.07,
            sceneObject.scale[1] + 0.07,
            sceneObject.scale[2] + 0.07,
          ]}
          radius={0.09}
        >
          <meshBasicMaterial
            color={indicator}
            transparent
            opacity={solved ? 0.18 : 0.15}
            wireframe
          />
        </RoundedBox>
      ) : null}

      <mesh position={[
        sceneObject.scale[0] / 2 - 0.12,
        sceneObject.scale[1] / 2 + 0.08,
        sceneObject.scale[2] / 2 + 0.025,
      ]}>
        <sphereGeometry args={[0.055, 18, 10]} />
        <meshStandardMaterial
          color={indicator}
          emissive={indicator}
          emissiveIntensity={solved ? 0.24 : 0.1}
          roughness={0.2}
        />
      </mesh>

      {feedbackType === "color-change" ? (
        <mesh position={[0, sceneObject.scale[1] / 2 + 0.12, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 0.11, 24]} />
          <meshStandardMaterial
            color={solved ? success : paletteColor(template, "accentAlt", "#7c5fb8")}
            transparent
            opacity={0.76}
            roughness={0.08}
          />
        </mesh>
      ) : null}

      {feedbackType === "ph-update" ? (
        <Html position={[0, sceneObject.scale[1] / 2 + 0.16, 0]} transform center distanceFactor={6}>
          <span className="chemistry-mini-display">{solved ? "pH OK" : "pH --"}</span>
        </Html>
      ) : null}

      {feedbackType === "cabinet-unlock" ? (
        <mesh position={[0, 0, sceneObject.scale[2] / 2 + 0.025]}>
          <boxGeometry args={[sceneObject.scale[0] * 0.58, 0.055, 0.03]} />
          <meshStandardMaterial
            color={solved ? success : paletteColor(template, "warning", "#f5c84c")}
            emissive={solved ? success : paletteColor(template, "warning", "#f5c84c")}
            emissiveIntensity={solved ? 0.16 : 0.04}
            roughness={0.28}
          />
        </mesh>
      ) : null}
    </group>
  );
}

function buildSceneObjects(
  room: GeneratedRoom,
  plannedRoom: PlannedRoom,
  solvedSet: Set<string>,
  isFinalUnlocked: boolean,
): SceneObject[] {
  const guideSlot = actionSlots.guide;
  const exitSlot = actionSlots.exit;
  const npc = room.npc;
  const guideObject: SceneObject = {
    objectId: "guide-hologram",
    action: "guide",
    title: plannedRoom.guideLabel,
    subtitle: npc?.role,
    body:
      npc?.dialogue?.roomIntro?.text ??
      npc?.narrationScript ??
      "The guide is ready to help decode the room.",
    detail: npc?.description ?? plannedRoom.aestheticPrompt,
    avatarImageUrl: npc?.avatarImagePath,
    avatarAltText: npc?.avatarAltText,
    order: -1,
    position: guideSlot.position,
    scale: guideSlot.scale,
    rotation: guideSlot.rotation,
    colorRole: "glow",
  };
  const obstacleObjects = getVisibleObstacleEntries(plannedRoom, solvedSet).map(({ obstacle, index }) => {
    const slot = getObstacleSlot(plannedRoom, index);

    return {
      objectId: obstacle.id,
      action: "puzzle" as const,
      title: obstacle.roomObjectLabel,
      body: `${obstacle.clueText} Location: ${obstacle.zoneLabel}.`,
      detail: `${obstacle.visualHint} Surface: ${obstacle.placementSurface}.`,
      obstacle,
      isSolved: solvedSet.has(obstacle.id),
      order: index,
      position: slot.position,
      scale: scaleForInteraction(obstacle, slot.scale),
      rotation: slot.rotation,
      colorRole: colorRoleFromInteraction(obstacle),
    };
  });
  const finalQuestionCount = plannedRoom.finalObstacle.questions.length;
  const isPhysicsRoom = plannedRoom.roomStyle === "antigravity-space-lab";
  const finalObject: SceneObject = {
    objectId: plannedRoom.finalObstacle.id,
    action: "exit",
    title: plannedRoom.finalDoorLabel,
    body: isFinalUnlocked
      ? isPhysicsRoom
        ? `The gravity field is stable. The final ${finalQuestionCount === 1 ? "question" : "question set"} remains before the airlock opens.`
        : `${plannedRoom.keyItem} fits. The final ${finalQuestionCount === 1 ? "question" : "question set"} remains before the room opens.`
      : isPhysicsRoom
        ? `The airlock is sealed. Follow the active cyan physics signal and recover ${plannedRoom.keyItem}.`
        : `The exit is sealed. Find the room objects and recover ${plannedRoom.keyItem}.`,
    detail: plannedRoom.finalObstacle.visualHint,
    obstacle: plannedRoom.finalObstacle,
    isFinalUnlocked,
    isSolved: solvedSet.has(plannedRoom.finalObstacle.id),
    order: plannedRoom.obstacles.length,
    position: exitSlot.position,
    scale: exitSlot.scale,
    rotation: exitSlot.rotation,
    colorRole: isFinalUnlocked ? "accentAlt" : "metal",
  };

  return [guideObject, ...obstacleObjects, finalObject];
}

function getVisibleObstacleEntries(
  plannedRoom: PlannedRoom,
  solvedSet: Set<string>,
) {
  const entries = plannedRoom.obstacles.map((obstacle, index) => ({
    obstacle,
    index,
  }));

  if (!plannedRoom.isSequential) {
    return entries;
  }

  const activeIndex = entries.findIndex(({ obstacle }) => !solvedSet.has(obstacle.id));

  if (activeIndex === -1) {
    return entries;
  }

  return entries.filter(({ index }) => index <= activeIndex);
}

function getObstacleSlot(plannedRoom: PlannedRoom, index: number) {
  const obstacle = plannedRoom.obstacles[index] ?? plannedRoom.finalObstacle;
  const directionSlots = immersiveObstacleSlots[obstacle.zoneDirection] ??
    immersiveObstacleSlots.center;
  const slots = directionSlots.length > 0
    ? directionSlots
    : immersiveObstacleSlots.center;

  return slots[index % slots.length];
}

function scaleForInteraction(
  obstacle: PlannedObstacle,
  fallback: [number, number, number],
): [number, number, number] {
  if (obstacle.puzzleRole === "key") {
    return [fallback[0] * 1.05, fallback[1] * 1.08, fallback[2] * 1.05];
  }
  if (obstacle.interactionType === "dial" || obstacle.interactionType === "calibrate") {
    return [fallback[0] * 1.08, fallback[1], fallback[2]];
  }
  if (obstacle.interactionType === "mix" || obstacle.interactionType === "classify") {
    return [fallback[0], Math.max(0.42, fallback[1] * 0.62), fallback[2] * 1.12];
  }

  return fallback;
}

function colorRoleFromInteraction(obstacle: PlannedObstacle): SceneObject["colorRole"] {
  if (obstacle.puzzleRole === "key") {
    return "accentAlt";
  }
  if (obstacle.interactionType === "calibrate" || obstacle.interactionType === "lock") {
    return "accent";
  }
  if (obstacle.interactionType === "mix" || obstacle.interactionType === "classify") {
    return "glow";
  }
  if (obstacle.interactionType === "arrange") {
    return "furniture";
  }

  return "metal";
}

function getInspection(sceneObject: SceneObject): RoomSceneInspection {
  return {
    objectId: sceneObject.objectId,
    action: sceneObject.action,
    title: sceneObject.title,
    body: sceneObject.body,
    detail: sceneObject.detail,
    obstacleId: sceneObject.obstacle?.id,
    obstacle: sceneObject.obstacle,
    isSolved: sceneObject.isSolved,
    isFinalUnlocked: sceneObject.isFinalUnlocked,
  };
}

function getChemistryFeedbackType(
  obstacle: PlannedObstacle | undefined,
): "color-change" | "ph-update" | "cabinet-unlock" {
  const haystack = [
    obstacle?.interactionType,
    obstacle?.objectType,
    obstacle?.roomObjectLabel,
    obstacle?.clueText,
  ].join(" ").toLocaleLowerCase();

  if (
    haystack.includes("ph") ||
    haystack.includes("litmus") ||
    haystack.includes("indicator") ||
    haystack.includes("calibr")
  ) {
    return "ph-update";
  }
  if (
    haystack.includes("cabinet") ||
    haystack.includes("drawer") ||
    haystack.includes("lock") ||
    haystack.includes("door")
  ) {
    return "cabinet-unlock";
  }

  return "color-change";
}
