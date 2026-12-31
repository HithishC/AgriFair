import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function makeCloud(x, y, z, scale) {
  const cloud = new THREE.Group();
  cloud.position.set(x, y, z);
  cloud.scale.setScalar(scale);
  const material = new THREE.MeshBasicMaterial({ color: '#fff5d9', transparent: true, opacity: 0.74 });
  for (const [cx, cy, radius] of [[-0.55, 0, 0.5], [0, 0.12, 0.65], [0.58, 0, 0.42]]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), material);
    puff.position.set(cx, cy, 0);
    cloud.add(puff);
  }
  return cloud;
}

function makeLandscape() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d5d7ae');
  scene.fog = new THREE.Fog('#d5d7ae', 17, 36);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 5.8, 13);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.AmbientLight('#ffffff', 1.45));
  const sunlight = new THREE.DirectionalLight('#ffe9b3', 2.05);
  sunlight.position.set(-5, 10, 5);
  scene.add(sunlight);

  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(1.8, 24, 16),
    new THREE.MeshBasicMaterial({ color: '#f7cd78' }),
  );
  sun.position.set(6, 8, -20);
  scene.add(sun);

  const hillGeometry = new THREE.SphereGeometry(1, 20, 12);
  for (const [position, scale, color] of [
    [[-7, 1.4, -13], [8, 3.3, 4], '#728557'],
    [[4, 1.1, -15], [9, 3.9, 4.4], '#8c9560'],
    [[13, 0.6, -12], [7, 3, 4], '#8b9562'],
  ]) {
    const hill = new THREE.Mesh(hillGeometry, new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    hill.position.set(...position);
    hill.scale.set(...scale);
    scene.add(hill);
  }

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 24),
    new THREE.MeshStandardMaterial({ color: '#526b36', roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.06, -7);
  scene.add(ground);

  const rowMaterials = [new THREE.MeshBasicMaterial({ color: '#788343' }), new THREE.MeshBasicMaterial({ color: '#bb9b55' })];
  for (let row = 0; row < 11; row += 1) {
    const fieldRow = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.18), rowMaterials[row % 2]);
    fieldRow.rotation.x = -Math.PI / 2;
    fieldRow.position.set(0, -0.025, -1.6 - row * 1.04);
    scene.add(fieldRow);
  }

  const plantGeometry = new THREE.SphereGeometry(1, 5, 4);
  const plantMaterial = new THREE.MeshStandardMaterial({ color: '#557638', roughness: 0.9 });
  const leafInstances = new THREE.InstancedMesh(plantGeometry, plantMaterial, 11 * 15 * 2);
  const dummy = new THREE.Object3D();
  let leafIndex = 0;
  for (let row = 0; row < 11; row += 1) {
    for (let plant = 0; plant < 15; plant += 1) {
      const x = -9.2 + plant * 1.32 + (row % 2) * 0.15;
      const z = -1.5 - row * 1.05;
      const scale = 0.62 + ((plant * 13 + row * 7) % 6) * 0.055;
      dummy.position.set(x, 0.12, z);
      dummy.rotation.set(-0.2, ((plant + row) % 5) * 0.23, 0.22);
      dummy.scale.set(0.24 * scale, 0.62 * scale, 0.18 * scale);
      dummy.updateMatrix();
      leafInstances.setMatrixAt(leafIndex++, dummy.matrix);
      dummy.rotation.y += Math.PI * 0.72;
      dummy.rotation.z = -0.24;
      dummy.updateMatrix();
      leafInstances.setMatrixAt(leafIndex++, dummy.matrix);
    }
  }
  scene.add(leafInstances);

  const clouds = [
    { mesh: makeCloud(-5.5, 6.4, -12, 1.3), speed: 0.7 },
    { mesh: makeCloud(3, 7.1, -18, 0.9), speed: 1.1 },
    { mesh: makeCloud(9, 5.8, -10, 0.72), speed: 0.5 },
  ];
  clouds.forEach(({ mesh }) => scene.add(mesh));

  return { scene, camera, clouds };
}

export default function FarmScene() {
  const host = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = host.current;
    if (!element) return undefined;

    let renderer;
    let frameId = 0;
    let resizeObserver;
    let disposed = false;
    let landscape;
    let timer;

    try {
      landscape = makeLandscape();
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power', alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
      renderer.setSize(element.clientWidth, element.clientHeight, false);
      element.appendChild(renderer.domElement);

      timer = new THREE.Timer();
      timer.connect(document);

      const resize = () => {
        if (!renderer || !element.clientWidth || !element.clientHeight) return;
        landscape.camera.aspect = element.clientWidth / element.clientHeight;
        landscape.camera.updateProjectionMatrix();
        renderer.setSize(element.clientWidth, element.clientHeight, false);
      };
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(element);

      const animate = (timestamp) => {
        if (disposed) return;
        timer.update(timestamp);
        const elapsed = timer.getElapsed();
        for (const { mesh, speed } of landscape.clouds) {
          mesh.position.x = mesh.userData.baseX + Math.sin(elapsed * 0.035 * speed) * 0.7;
        }
        renderer.render(landscape.scene, landscape.camera);
        frameId = window.requestAnimationFrame(animate);
      };
      landscape.clouds.forEach(({ mesh }) => { mesh.userData.baseX = mesh.position.x; });
      frameId = window.requestAnimationFrame(animate);
    } catch {
      setFailed(true);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      timer?.dispose();
      landscape?.scene.traverse((object) => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material?.dispose();
      });
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, []);

  return <div ref={host} className="farm-scene" aria-label="Animated 3D agricultural fields">{failed && <div className="farm-scene-fallback"/>}</div>;
}
