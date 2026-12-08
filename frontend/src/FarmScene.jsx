
import React, { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  ContactShadows,
  Float,
  Html,
  useGLTF
} from '@react-three/drei';
import * as THREE from 'three';

function Model({ source, position, scale = 4, rotation = [0, 0, 0] }) {
  const object = useMemo(() => {
    if (!source) return null;

    const clone = source.clone(true);
    const bounds = new THREE.Box3().setFromObject(clone);

    if (!bounds.isEmpty()) {
      const center = new THREE.Vector3();
      bounds.getCenter(center);

      clone.position.x -= center.x;
      clone.position.y -= bounds.min.y;
      clone.position.z -= center.z;
    }

    return clone;
  }, [source]);

  if (!object) return null;

  return (
    <group position={position} scale={scale} rotation={rotation}>
      <primitive object={object} />
    </group>
  );
}

function WoodenCrate() {
  return (
    <group position={[0, -0.35, 0]}>
      <mesh position={[0, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.16, 2.2]} />
        <meshStandardMaterial color="#754728" roughness={0.85} />
      </mesh>

      {[-0.55, -0.12, 0.31, 0.74].map((y, i) => (
        <group key={i}>
          <mesh position={[0, y, 1.05]} castShadow>
            <boxGeometry args={[3.4, 0.12, 0.12]} />
            <meshStandardMaterial color="#b27b45" roughness={0.8} />
          </mesh>

          <mesh position={[0, y, -1.05]} castShadow>
            <boxGeometry args={[3.4, 0.12, 0.12]} />
            <meshStandardMaterial color="#946039" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {[-1.62, 1.62].map((x) => (
        <mesh key={x} position={[x, 0.12, 0]} castShadow>
          <boxGeometry args={[0.16, 1.2, 2.2]} />
          <meshStandardMaterial color="#80502e" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

function ProduceDisplay() {
  const vegetables = useGLTF('/models/vegetables.glb');
  const fruits = useGLTF('/models/fruits.glb');

  const v = vegetables.nodes ?? {};
  const f = fruits.nodes ?? {};

  return (
    <group>
      <WoodenCrate />

      {/* Vegetables */}
      <Model source={v.VG_Tomato} position={[-0.85, 0.35, 0.15]} scale={5} />
      <Model source={v.VG_Tomato} position={[0.05, 0.35, 0.3]} scale={5} rotation={[0, 0.5, 0]} />
      <Model source={v.VG_Onion} position={[1.05, 0.35, -0.25]} scale={5} />
      <Model source={v.VG_Cabbage} position={[-1.15, 0.35, -0.55]} scale={4} />
      <Model source={v.VG_Broccoli} position={[0.25, 0.35, -0.65]} scale={5} />
      <Model source={v.VG_Carrot} position={[0.9, 0.55, 0.55]} scale={5} rotation={[0, 0, -0.8]} />

      {/* Fruits */}
      <Model source={f.FR_Banana} position={[0, 1.05, -0.25]} scale={5} rotation={[0.2, 0.2, 0]} />
      <Model source={f.FR_Apple} position={[-0.45, 0.75, 0.8]} scale={5} />
      <Model source={f.FR_Strawberry} position={[0.65, 0.65, 0.75]} scale={7} />
    </group>
  );
}

function SceneLoader() {
  return (
    <Html center>
      <div className="farm-scene-loading">
        <span>🌱</span>
        <strong>Preparing the harvest</strong>
      </div>
    </Html>
  );
}

function SceneContent() {
  const display = useRef();

  useFrame((state, delta) => {
    if (display.current) {
      display.current.rotation.y +=
        (Math.sin(state.clock.elapsedTime * 0.35) * 0.045 -
          display.current.rotation.y) * delta * 0.5;
    }
  });

  return (
    <>
      <color attach="background" args={['#173b2b']} />

      <ambientLight intensity={1.5} />

      <directionalLight
        position={[4, 7, 5]}
        intensity={2.5}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      <pointLight
        position={[-4, 3, -3]}
        intensity={1.3}
        color="#d5edb8"
      />

      <pointLight
        position={[4, 2, 4]}
        intensity={1.1}
        color="#ffd59a"
      />

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.72, 0]}
        receiveShadow
      >
        <planeGeometry args={[100, 100]} />
        <meshStandardMaterial color="#102d20" roughness={0.95} />
      </mesh>

      <group ref={display} position={[0, 0.05, 0]} scale={1.12}>
        <Suspense fallback={<SceneLoader />}>
          <ProduceDisplay />
        </Suspense>
      </group>

      <ContactShadows
        position={[0, -0.7, 0]}
        opacity={0.55}
        scale={7}
        blur={2.5}
        far={4}
        resolution={256}
      />
    </>
  );
}

export default function FarmScene() {
  return (
    <div className="farm-scene">
      <Canvas
        shadows
        dpr={[1, 1.25]}
        camera={{
          position: [4.7, 3.5, 5.8],
          fov: 35
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance'
        }}
      >
        <SceneContent />
      </Canvas>

      <div className="farm-price-card">
        <span className="farm-price-label">AGRIFAIR MARKET INSIGHT</span>
        <strong>₹25 <small>/ kg</small></strong>
        <span className="farm-price-status">
          <span className="status-dot" />
          Transparent pricing
        </span>
      </div>

      <div className="farm-scene-label">
        <span className="farm-scene-label-icon">✳</span>
        <div>
          <strong>Fresh from local farms</strong>
          <small>Good food. Fair prices.</small>
        </div>
      </div>

      <div className="farm-scene-caption">
        GROWN WITH CARE · SHARED WITH TRUST
      </div>
    </div>
  );
}

useGLTF.preload('/models/vegetables.glb');
useGLTF.preload('/models/fruits.glb');
