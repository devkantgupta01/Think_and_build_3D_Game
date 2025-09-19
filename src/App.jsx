// src/App.jsx
import React, { useState, useRef, useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import { Physics, useBox, usePlane } from "@react-three/cannon";
import * as THREE from "three";

/* ---------- Physics-aware Shape component (improved with material) ---------- */
function ShapePhysics({
  type,
  color,
  position,
  id,
  onClick,
  isSelected,
  materialType,
  onPointerDown, // new: forward pointer-down for placement logic
}) {
  const argsMap = {
    box: [1.5, 1.5, 1.5],
    sphere: [0.9],
    cone: [1, 2, 32],
    cylinder: [1, 1, 2, 32],
    pyramid: [1.5, 1.5, 4],
    rectangular: [2, 1, 1],
  };
  const args = argsMap[type];

  // useBox for physics bodies (keeps previous behavior)
  const [ref, api] = useBox(() => ({
    mass: 0,
    position,
    args: type === "sphere" ? [args[0], args[0], args[0]] : args,
    linearDamping: 0.5,
    angularDamping: 0.5,
  }));

  // Material selection based on type
  const materialOptions = {
    basic: new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.7 }),
    metallic: new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.2 }),
    glassy: new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0, transmission: 0.9, transparent: true }),
    wooden: new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.8 }),
  };
  const material = materialOptions[materialType] ? materialOptions[materialType].clone() : materialOptions["basic"].clone();

  return (
    <>
      <mesh
        ref={ref}
        castShadow
        // attach pointer-down so parent placement logic can run (we don't stop propagation here)
        onPointerDown={(e) => {
          // forward the same event to App-level placement handler (if provided)
          if (onPointerDown) onPointerDown(e);
        }}
        // selection handled on click (click occurs after pointerdown)
        onClick={(e) => {
          e.stopPropagation();
          if (onClick) onClick(id);
        }}
        // store shapeType/id in userData so placement logic can read it
        userData={{ id, shapeType: type }}
        material={material}
      >
        {type === "box" && <boxGeometry args={args} />}
        {type === "sphere" && <sphereGeometry args={[args[0], 32, 32]} />}
        {type === "cone" && <coneGeometry args={args} />}
        {type === "cylinder" && <cylinderGeometry args={args} />}
        {type === "pyramid" && <coneGeometry args={args} />}
        {type === "rectangular" && <boxGeometry args={args} />}
      </mesh>

      {/* Outline for selected */}
      {isSelected && (
        <mesh position={position} scale={1.05} material={new THREE.MeshBasicMaterial({ color: "hotpink", side: THREE.BackSide })}>
          {type === "box" && <boxGeometry args={args} />}
          {type === "sphere" && <sphereGeometry args={[args[0], 32, 32]} />}
          {type === "cone" && <coneGeometry args={args} />}
          {type === "cylinder" && <cylinderGeometry args={args} />}
          {type === "pyramid" && <coneGeometry args={args} />}
          {type === "rectangular" && <boxGeometry args={args} />}
        </mesh>
      )}
    </>
  );
}

/* ---------- Visual shape for table children (no physics, rotates with table) ---------- */
function VisualShape({ type, color, localPosition, onClick, isSelected, materialType, onPointerDown }) {
  const materialOptions = {
    basic: new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.7 }),
    metallic: new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.2 }),
    glassy: new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0, transmission: 0.9, transparent: true }),
    wooden: new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.8 }),
  };
  const material = materialOptions[materialType] ? materialOptions[materialType].clone() : materialOptions["basic"].clone();
  return (
    <>
      <mesh
        position={localPosition}
        castShadow
        onPointerDown={(e) => {
          if (onPointerDown) onPointerDown(e);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (onClick) onClick();
        }}
        userData={{ shapeType: type }}
        material={material}
      >
        {type === "box" && <boxGeometry args={[1.5, 1.5, 1.5]} />}
        {type === "sphere" && <sphereGeometry args={[0.9, 32, 32]} />}
        {type === "cone" && <coneGeometry args={[1, 2, 32]} />}
        {type === "cylinder" && <cylinderGeometry args={[1, 1, 2, 32]} />}
        {type === "pyramid" && <coneGeometry args={[1.5, 1.5, 4]} />}
        {type === "rectangular" && <boxGeometry args={[2, 1, 1]} />}
      </mesh>
      {isSelected && (
        <mesh position={localPosition} scale={1.05} material={new THREE.MeshBasicMaterial({ color: "hotpink", side: THREE.BackSide })}>
          {type === "box" && <boxGeometry args={[1.5, 1.5, 1.5]} />}
          {type === "sphere" && <sphereGeometry args={[0.9, 32, 32]} />}
          {type === "cone" && <coneGeometry args={[1, 2, 32]} />}
          {type === "cylinder" && <cylinderGeometry args={[1, 1, 2, 32]} />}
          {type === "pyramid" && <coneGeometry args={[1.5, 1.5, 4]} />}
          {type === "rectangular" && <boxGeometry args={[2, 1, 1]} />}
        </mesh>
      )}
    </>
  );
}

/* ---------- Ground plane (unchanged) ---------- */
function GroundPhysics() {
  const [ref] = usePlane(() => ({
    rotation: [-Math.PI / 2, 0, 0],
    position: [0, 0, 0],
  }));
  return (
    <mesh ref={ref} receiveShadow>
      <planeGeometry args={[12, 12]} />
      <meshStandardMaterial color="#222222" />
    </mesh>
  );
}

/* ---------- Table (mesa) WITHOUT the round disk ---------- */
function Table({
  position = [0, 0, 0],
  rotationEnabled,
  speed = 0.6,
  childrenAttached = [],
  onTableClick,
  onSelectAttached,
  selectedAttachedId,
  onPointerDownAttached, // forward pointerdown from attached shapes
}) {
  const groupRef = useRef();

  // rotate group when enabled
  useEffect(() => {
    let raf;
    const tick = () => {
      if (rotationEnabled && groupRef.current) {
        groupRef.current.rotation.y += speed * 0.01;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [rotationEnabled, speed]);

  // Table top plane for clicking
  const tableTopRef = useRef();

  return (
    <group ref={groupRef} position={position}>
      {/* Invisible plane for clicks on table top */}
      <mesh
        ref={tableTopRef}
        position={[0, 0.75, 0]} // table top at y=0.75
        onPointerDown={(e) => onTableClick(e, tableTopRef.current)}
        material={new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 })}
      >
        <planeGeometry args={[6, 6]} />
      </mesh>

      {/* Render attached shapes as children (they rotate with group) */}
      {childrenAttached.map((s) => (
        <VisualShape
          key={s.id}
          type={s.type}
          color={s.color}
          localPosition={s.localPosition}
          onClick={() => onSelectAttached && onSelectAttached(s.id)}
          isSelected={selectedAttachedId === s.id}
          materialType={s.materialType}
          onPointerDown={onPointerDownAttached}
        />
      ))}
    </group>
  );
}

/* ---------- Main App (UI repositioned) ---------- */
export default function App() {
  const [color, setColor] = useState("#00ff99");
  const [materialType, setMaterialType] = useState("basic");
  const [shape, setShape] = useState("box");
  const [shapes, setShapes] = useState([]); // shapes list (both world and attached)
  const [selectedId, setSelectedId] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [tableRotationOn, setTableRotationOn] = useState(true);
  const [tableSpeed, setTableSpeed] = useState(6);

  // GRID_SIZE constant
  const GRID_SIZE = 1;

  // history helper
  const saveToHistory = (newShapes) => {
    const trimmed = history.slice(0, historyIndex + 1);
    trimmed.push(JSON.stringify(newShapes));
    setHistory(trimmed);
    setHistoryIndex(trimmed.length - 1);
  };

  // snap helper
  function snapToGrid(value) {
    return Math.round(value / GRID_SIZE) * GRID_SIZE;
  }

  // half-height / radius per shape type (center offset when resting on surface)
  const getHalfHeight = (type) => {
    switch (type) {
      case "box":
        return 1.5 / 2; // 0.75
      case "sphere":
        return 0.9; // radius
      case "cone":
        return 2 / 2; // 1
      case "cylinder":
        return 2 / 2; // 1
      case "pyramid":
        return 1.5 / 2; // 0.75
      case "rectangular":
        return 1 / 2; // 0.5
      default:
        return 0.75;
    }
  };

  // --- NEW: get half extents for placement along faces (halfX, halfY, halfZ)
  const getHalfExtents = (type) => {
    switch (type) {
      case "box":
        return { halfX: 1.5 / 2, halfY: 1.5 / 2, halfZ: 1.5 / 2 };
      case "sphere":
        return { halfX: 0.9, halfY: 0.9, halfZ: 0.9 };
      case "cone":
        // cone args [radius, height, segments]
        return { halfX: 1, halfY: 2 / 2, halfZ: 1 };
      case "cylinder":
        // cylinder args [radiusTop, radiusBottom, height, segments]
        return { halfX: 1, halfY: 2 / 2, halfZ: 1 };
      case "pyramid":
        // pyramid modeled with cone args [radius, height, seg]
        return { halfX: 1.5, halfY: 1.5 / 2, halfZ: 1.5 };
      case "rectangular":
        return { halfX: 2 / 2, halfY: 1 / 2, halfZ: 1 / 2 };
      default:
        return { halfX: 0.75, halfY: 0.75, halfZ: 0.75 };
    }
  };

  // find highest top (world physics shapes) at snapped grid cell (x,z)
  const getTopWorldAt = (x, z) => {
    // x,z expected to be integers (snap)
    let top = 0; // ground level top = 0 (so new center = halfHeight)
    shapes
      .filter((s) => !s.attached)
      .forEach((s) => {
        if (!s.position) return;
        const sx = Math.round(s.position[0]);
        const sz = Math.round(s.position[2]);
        if (sx === x && sz === z) {
          const half = getHalfHeight(s.type);
          const shapeTop = s.position[1] + half;
          if (shapeTop > top) top = shapeTop;
        }
      });
    return top;
  };

  // find highest top (attached shapes on table) at snapped local cell (localX, localZ)
  const getTopAttachedAt = (localX, localZ) => {
    let top = 0.75; // table top baseline
    shapes
      .filter((s) => s.attached)
      .forEach((s) => {
        if (!s.localPosition) return;
        const sx = Math.round(s.localPosition[0]);
        const sz = Math.round(s.localPosition[2]);
        if (sx === localX && sz === localZ) {
          const half = getHalfHeight(s.type);
          const shapeTop = s.localPosition[1] + half;
          if (shapeTop > top) top = shapeTop;
        }
      });
    return top;
  };

  // add random shape (unchanged)
  const addShape = () => {
    const randomX = (Math.random() - 0.5) * 6;
    const randomZ = (Math.random() - 0.5) * 6;
    const snappedX = snapToGrid(randomX);
    const snappedZ = snapToGrid(randomZ);
    const highestTop = getTopWorldAt(snappedX, snappedZ);
    const halfNew = getHalfHeight(shape);
    const centerY = highestTop + halfNew;
    const newShape = {
      id: Date.now(),
      type: shape,
      color,
      position: [snappedX, centerY, snappedZ],
      attached: null,
      materialType: materialType,
    };
    const next = [...shapes, newShape];
    setShapes(next);
    saveToHistory(next);
  };

  // ------ UPDATED handleWorldClick: uses face normal to place on top OR side ------
  const handleWorldClick = (e) => {
    e.stopPropagation();
    const clicked = e.object;
    const halfNew = getHalfHeight(shape); // half-height of new block

    // prepared x,y,z default
    let x = 0;
    let y = 0;
    let z = 0;

    if (clicked && clicked.geometry && clicked.geometry.type !== "PlaneGeometry") {
      // Compute face normal (in object space)
      const normalLocal = e.face && e.face.normal ? e.face.normal.clone() : null;
      // figure out the clicked object's shape type (from userData), fallback to null
      const clickedShapeType = clicked.userData?.shapeType ?? null;

      // convert local normal to world normal in case the object is transformed
      let worldNormal = null;
      if (normalLocal) {
        worldNormal = normalLocal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(clicked.matrixWorld)).normalize();
      }

      // Determine placement by normal
      if (worldNormal && Math.abs(worldNormal.y) > 0.5) {
        // Top face was clicked: stack on top (original behavior)
        const bbox = new THREE.Box3().setFromObject(clicked);
        const topY = bbox.max.y;

        // Use clicked center X/Z (rounded)
        const center = bbox.getCenter(new THREE.Vector3());
        x = Math.round(center.x);
        z = Math.round(center.z);
        y = topY + halfNew;
      } else {
        // Side face was clicked: place to the side
        // Determine half sizes (extents) for clicked and new shape
        const clickedExt = getHalfExtents(clickedShapeType || "box");
        const newExt = getHalfExtents(shape);

        // use bounding box center for clicked position
        const bbox = new THREE.Box3().setFromObject(clicked);
        const clickedCenter = bbox.getCenter(new THREE.Vector3());

        if (worldNormal && Math.abs(worldNormal.x) > Math.abs(worldNormal.z)) {
          // X-axis face
          const dir = worldNormal.x > 0 ? 1 : -1;
          x = clickedCenter.x + dir * (clickedExt.halfX + newExt.halfX);
          z = Math.round(clickedCenter.z);
        } else {
          // Z-axis face
          const dir = worldNormal ? (worldNormal.z > 0 ? 1 : -1) : 1;
          z = clickedCenter.z + dir * (clickedExt.halfZ + newExt.halfZ);
          x = Math.round(clickedCenter.x);
        }
        // Align bases on Y so new block sits beside with matching base level
        const clickedBottomY = clickedCenter.y - clickedExt.halfY;
        y = clickedBottomY + newExt.halfY;
      }
    } else {
      // Clicked on ground: use original ground placement
      x = Math.round(e.point.x);
      z = Math.round(e.point.z);
      y = getTopWorldAt(x, z) + halfNew;
    }

    // Snap to grid for X/Z
    x = snapToGrid(x);
    z = snapToGrid(z);

    // Limit placement area if needed
    if (Math.abs(x) > 6 || Math.abs(z) > 6) return;

    // create and add the new shape
    const newShape = {
      id: Date.now(),
      type: shape,
      color,
      position: [x, y, z],
      attached: null,
      materialType: materialType,
    };

    const next = [...shapes, newShape];
    setShapes(next);
    saveToHistory(next);
  };

  // table click: place attached shape stacking on attached shapes at local cell
  const handleTableClick = (e, tableGroup) => {
    e.stopPropagation();
    // world -> local
    const worldPoint = e.point.clone ? e.point.clone() : new THREE.Vector3(e.point.x, e.point.y, e.point.z);
    const localPoint = worldPoint.applyMatrix4(new THREE.Matrix4().getInverse(tableGroup.matrixWorld));

    const localX = snapToGrid(localPoint.x);
    const localZ = snapToGrid(localPoint.z);

    // limit placed region to table radius
    if (Math.abs(localX) > 3 || Math.abs(localZ) > 3) return;

    // highest attached top at that local cell
    const highestLocalTop = getTopAttachedAt(localX, localZ);

    const halfNew = getHalfHeight(shape);
    const centerLocalY = highestLocalTop + halfNew;

    const newShape = {
      id: Date.now(),
      type: shape,
      color,
      attached: "table",
      localPosition: [localX, centerLocalY, localZ],
      materialType: materialType,
    };
    const next = [...shapes, newShape];
    setShapes(next);
    saveToHistory(next);
  };

  const handleSelect = (id) => {
    setSelectedId(id);
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    const next = shapes.filter((s) => s.id !== selectedId);
    setShapes(next);
    setSelectedId(null);
    saveToHistory(next);
  };

  const handleUndo = () => {
    if (historyIndex <= 0) return;
    const newIndex = historyIndex - 1;
    setHistoryIndex(newIndex);
    setShapes(JSON.parse(history[newIndex]));
    setSelectedId(null);
  };
  const handleRedo = () => {
    if (historyIndex >= history.length - 1) return;
    const newIndex = historyIndex + 1;
    setHistoryIndex(newIndex);
    setShapes(JSON.parse(history[newIndex]));
    setSelectedId(null);
  };

  const resetScene = () => {
    setShapes([]);
    setSelectedId(null);
    setHistory([]);
    setHistoryIndex(-1);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Delete") deleteSelected();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") handleUndo();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") handleRedo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, historyIndex, history, shapes]);

  const attachedShapes = shapes.filter((s) => s.attached === "table");
  const worldShapes = shapes.filter((s) => !s.attached);

  /* ---------- UI layout styles (kept inline for easy copy/paste) ---------- */
  const leftPanelStyle = {
    position: "absolute",
    top: 80,
    left: 8,
    zIndex: 20,
    display: "flex",
    flexDirection: "column",
    gap: 8,
    background: "rgba(0,0,0,0.5)",
    padding: 8,
    borderRadius: 8,
    pointerEvents: "auto",
  };

  const colorPickerStyle = {
    position: "absolute",
    top: 18,
    right: 18,
    zIndex: 20,
    background: "rgba(0,0,0,0.5)",
    padding: 8,
    borderRadius: 10,
    pointerEvents: "auto",
    display: "flex",
    gap: 8,
    alignItems: "center",
  };

  const guideStyle = {
    position: "absolute",
    left: 200,
    bottom: 24,
    zIndex: 20,
    background: "rgba(0,0,0,0.6)",
    padding: 10,
    borderRadius: 8,
    pointerEvents: "auto",
    color: "#ddd",
    maxWidth: 300,
  };

  return (
    <div style={{ width: "100vw", height: "100vh", overflow: "hidden" }}>
      {/* Left vertical control panel (shape + actions) */}
      <div style={leftPanelStyle}>
        <div style={{ color: "#9ef", fontWeight: "700" }}>Controls</div>
        <select value={shape} onChange={(e) => setShape(e.target.value)}>
          <option value="box">Cube</option>
          <option value="sphere">Sphere</option>
          <option value="cone">Cone</option>
          <option value="pyramid">Pyramid</option>
          <option value="rectangular">Rectangular Prism</option>
          <option value="cylinder">Cylinder</option>
        </select>
        <select value={materialType} onChange={(e) => setMaterialType(e.target.value)}>
          <option value="basic">Basic</option>
          <option value="metallic">Metallic</option>
          <option value="glassy">Glassy</option>
          <option value="wooden">Wooden</option>
        </select>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={addShape} style={{ padding: "6px 8px" }}>Add</button>
          <button onClick={() => setSelectedId(null)} style={{ padding: "6px 8px" }}>Deselect</button>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={deleteSelected} disabled={!selectedId}>Delete</button>
          <button onClick={handleUndo} disabled={historyIndex <= 0}>Undo</button>
          <button onClick={handleRedo} disabled={historyIndex >= history.length - 1}>Redo</button>
        </div>
        <button onClick={resetScene} style={{ padding: "6px 8px" }}>Reset Scene</button>
      </div>

      {/* Top-right: color picker */}
      <div style={colorPickerStyle}>
        <div style={{ marginRight: 6, color: "#fff", fontWeight: 600 }}>Color</div>
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
      </div>

      {/* Bottom: guide */}
      <div style={guideStyle}>
        <p>Click/Tap grid or shapes to place. Click any face of a shape to add a block on that face's side or on top. Shapes snap to grid and stack.</p>
      </div>

      {/* 3D Canvas */}
      <Canvas camera={{ position: [6, 6, 6], fov: 60 }} shadows>
        <ambientLight intensity={0.35} />
        <hemisphereLight skyColor="#444444" groundColor="#000000" intensity={0.7} />
        <directionalLight position={[5, 10, 5]} intensity={0.8} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
        <ContactShadows position={[0, -0.01, 0]} opacity={0.4} scale={5} blur={1.5} far={2} />
        <OrbitControls enableDamping dampingFactor={0.1} />

        {/* grid + invisible ground plane to accept clicks */}
        <gridHelper args={[12, 20, "#444444", "#222222"]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} onPointerDown={handleWorldClick}>
          <planeGeometry args={[12, 12]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>

        {/* Physics world for world shapes (gravity disabled) */}
        <Physics gravity={[0, 0, 0]}>
          <GroundPhysics />
          {worldShapes.map((s) => (
            <ShapePhysics
              key={s.id}
              id={s.id}
              type={s.type}
              color={s.color}
              position={s.position}
              onClick={handleSelect}
              isSelected={selectedId === s.id}
              materialType={s.materialType}
              onPointerDown={handleWorldClick} // forward placement handler
            />
          ))}
        </Physics>

        {/* Table (non-physics) */}
        <Table
          position={[0, 0, 0]}
          rotationEnabled={tableRotationOn}
          speed={tableSpeed}
          childrenAttached={attachedShapes.map((s) => ({ ...s, localPosition: s.localPosition || [0, 1, 0] }))}
          onTableClick={handleTableClick}
          onSelectAttached={(id) => handleSelect(id)}
          selectedAttachedId={selectedId}
          onPointerDownAttached={handleWorldClick}
        />
      </Canvas>
    </div>
  );
}
