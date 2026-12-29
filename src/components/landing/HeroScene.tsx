'use client';

import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, RoundedBox, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

/** Rotates the whole scene group slightly toward the pointer for a parallax feel. */
function Rig({ children }: { children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const k = Math.min(1, delta * 4.5);
    const px = state.pointer.x;
    const py = state.pointer.y;
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, px * 0.28, k);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, -py * 0.16, k);
    g.position.x = THREE.MathUtils.lerp(g.position.x, px * 0.5, k);
    g.position.y = THREE.MathUtils.lerp(g.position.y, py * 0.32, k);
  });
  return <group ref={group}>{children}</group>;
}

function Orbits() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z += delta * 0.22;
  });
  const items = [
    { angle: 0, color: '#60a5fa', r: 0.16 },
    { angle: 1.26, color: '#a78bfa', r: 0.13 },
    { angle: 2.51, color: '#fbbf24', r: 0.18 },
    { angle: 3.77, color: '#34d399', r: 0.12 },
    { angle: 5.03, color: '#f472b6', r: 0.15 },
  ];
  return (
    <group ref={ref} position={[0.1, 0.05, -0.4]} rotation={[0.42, 0, 0]}>
      {items.map((it, i) => (
        <mesh key={i} position={[Math.cos(it.angle) * 3.15, Math.sin(it.angle) * 3.15, 0]}>
          <sphereGeometry args={[it.r, 20, 20]} />
          <meshStandardMaterial color={it.color} roughness={0.25} metalness={0.25} />
        </mesh>
      ))}
    </group>
  );
}

function ToolTile() {
  return (
    <group rotation={[-0.32, 0.62, 0.08]}>
      <RoundedBox args={[2.25, 2.25, 0.5]} radius={0.3} smoothness={6}>
        <meshStandardMaterial color="#2563EB" metalness={0.35} roughness={0.22} emissive="#1d4ed8" emissiveIntensity={0.18} />
      </RoundedBox>
      <RoundedBox args={[1.55, 1.55, 0.1]} radius={0.2} smoothness={5} position={[0, 0, 0.31]}>
        <meshStandardMaterial color="#ffffff" roughness={0.35} metalness={0.05} />
      </RoundedBox>
      {/* Four "app" blocks on the tile face */}
      <RoundedBox args={[0.52, 0.52, 0.1]} radius={0.1} position={[-0.33, 0.33, 0.4]}>
        <meshStandardMaterial color="#60A5FA" roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.52, 0.52, 0.1]} radius={0.1} position={[0.33, 0.33, 0.4]}>
        <meshStandardMaterial color="#2563EB" roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.52, 0.52, 0.1]} radius={0.1} position={[-0.33, -0.33, 0.4]}>
        <meshStandardMaterial color="#93C5FD" roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.52, 0.52, 0.1]} radius={0.1} position={[0.33, -0.33, 0.4]}>
        <meshStandardMaterial color="#1D4ED8" roughness={0.3} />
      </RoundedBox>
    </group>
  );
}

function DocumentObject() {
  return (
    <group rotation={[0.1, 0.42, -0.14]}>
      <RoundedBox args={[1.45, 1.95, 0.07]} radius={0.08} smoothness={4}>
        <meshStandardMaterial color="#ffffff" roughness={0.4} metalness={0.02} />
      </RoundedBox>
      <mesh position={[0, 0.72, 0.05]}>
        <boxGeometry args={[1.45, 0.42, 0.09]} />
        <meshStandardMaterial color="#EF4444" roughness={0.35} />
      </mesh>
      {[0.28, 0.06, -0.16, -0.38, -0.6].map((y, i) => (
        <mesh key={i} position={[-0.12 + (i % 2) * 0.12, y, 0.05]}>
          <boxGeometry args={[i === 4 ? 0.6 : 0.98, 0.09, 0.03]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function ImageObject() {
  return (
    <group rotation={[0.16, -0.5, 0.12]}>
      <RoundedBox args={[1.75, 1.35, 0.12]} radius={0.16} smoothness={5}>
        <meshStandardMaterial color="#8B5CF6" metalness={0.25} roughness={0.28} />
      </RoundedBox>
      <mesh position={[-0.42, 0.24, 0.1]}>
        <circleGeometry args={[0.2, 28]} />
        <meshStandardMaterial color="#FDE68A" emissive="#fbbf24" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0.18, -0.28, 0.1]} rotation={[0, 0, 0]}>
        <coneGeometry args={[0.62, 0.82, 4]} />
        <meshStandardMaterial color="#EDE9FE" roughness={0.4} />
      </mesh>
      <mesh position={[-0.42, -0.3, 0.1]}>
        <coneGeometry args={[0.42, 0.64, 4]} />
        <meshStandardMaterial color="#C4B5FD" roughness={0.4} />
      </mesh>
    </group>
  );
}

function PlayObject() {
  return (
    <group rotation={[0.35, 0.3, -0.2]}>
      <mesh>
        <cylinderGeometry args={[0.78, 0.78, 0.26, 48]} />
        <meshStandardMaterial color="#0EA5E9" metalness={0.4} roughness={0.2} />
      </mesh>
      <mesh position={[0.06, 0, 0.22]} rotation={[Math.PI / 2, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.32, 0.56, 3]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </mesh>
    </group>
  );
}

function Ring() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z -= delta * 0.16;
  });
  return (
    <mesh ref={ref} position={[0.1, 0.05, -1.4]} rotation={[0.5, 0.25, 0]}>
      <torusGeometry args={[3.15, 0.035, 16, 120]} />
      <meshStandardMaterial color="#93C5FD" metalness={0.5} roughness={0.3} emissive="#60a5fa" emissiveIntensity={0.25} />
    </mesh>
  );
}

export default function HeroScene() {
  return (
    <Canvas
      camera={{ position: [0, 0, 9.4], fov: 42 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%', background: 'transparent' }}
      aria-hidden="true"
    >
      <ambientLight intensity={0.9} />
      <directionalLight position={[5, 7, 6]} intensity={1.9} color="#ffffff" />
      <directionalLight position={[-6, -3, 4]} intensity={0.7} color="#bfdbfe" />
      <pointLight position={[3, 2, 4]} intensity={18} color="#93c5fd" distance={14} />
      <Rig>
        <Float speed={1.5} rotationIntensity={0.4} floatIntensity={1.1} position={[0.25, 0.05, 0]}>
          <ToolTile />
        </Float>
        <Float speed={1.9} rotationIntensity={0.55} floatIntensity={1.4} position={[-3.15, 1.35, 0.3]}>
          <DocumentObject />
        </Float>
        <Float speed={1.6} rotationIntensity={0.5} floatIntensity={1.3} position={[3.05, -1.25, 0.4]}>
          <ImageObject />
        </Float>
        <Float speed={2.1} rotationIntensity={0.6} floatIntensity={1.5} position={[-2.65, -1.55, 0.7]}>
          <PlayObject />
        </Float>
        <Float speed={2.4} rotationIntensity={1.4} floatIntensity={1.6} position={[2.55, 1.75, -0.3]}>
          <mesh>
            <icosahedronGeometry args={[0.44, 0]} />
            <meshStandardMaterial color="#38BDF8" metalness={0.45} roughness={0.25} flatShading />
          </mesh>
        </Float>
        <Float speed={2.0} rotationIntensity={1.1} floatIntensity={1.4} position={[0.35, 2.35, -0.6]}>
          <mesh>
            <torusKnotGeometry args={[0.3, 0.1, 90, 14]} />
            <meshStandardMaterial color="#F59E0B" metalness={0.35} roughness={0.3} />
          </mesh>
        </Float>
        <Float speed={2.3} rotationIntensity={1.2} floatIntensity={1.5} position={[-0.5, -2.35, -0.2]}>
          <mesh>
            <octahedronGeometry args={[0.34, 0]} />
            <meshStandardMaterial color="#10B981" metalness={0.3} roughness={0.3} flatShading />
          </mesh>
        </Float>
        <Ring />
        <Orbits />
        <Sparkles count={80} scale={[10, 6.2, 5]} size={2.6} speed={0.32} opacity={0.75} color="#60a5fa" />
      </Rig>
    </Canvas>
  );
}
