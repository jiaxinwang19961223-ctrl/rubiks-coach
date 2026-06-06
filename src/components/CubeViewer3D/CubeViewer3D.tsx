import {
  useRef,
  useEffect,
  useCallback,
  forwardRef,
  useImperativeHandle,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useCubeStore, type FaceName, type FaceColor } from '../../stores/cubeStore';

// ═══════════════════════════════════════════════════════════════════
// 常量
// ═══════════════════════════════════════════════════════════════════

const HEX_COLORS: Record<string, number> = {
  W: 0xffffff,
  Y: 0xffd500,
  R: 0xb71234,
  O: 0xff5800,
  B: 0x0046ad,
  G: 0x009b48,
};

const BODY_COLOR = 0x111111;
const CUBIE_SIZE = 0.85;
const STICKER_INSET = 0.08; // 贴纸比 cubie 面小多少
const GAP = 0.06; // cubie 之间的间距
const SPACING = CUBIE_SIZE + GAP; // 0.91

const ANIM_SPEED = 400; // ms for 90°
const ANIM_SPEED_DOUBLE = 550; // ms for 180°
const QUEUE_GAP = 100; // ms between queued moves

// 面的旋转信息
interface FaceInfo {
  axis: THREE.Vector3;
  layerFn: (p: THREE.Vector3) => boolean;
}

const FACE_INFO: Record<string, FaceInfo> = {
  U: { axis: new THREE.Vector3(0, 1, 0), layerFn: (p) => p.y > 0.5 },
  D: { axis: new THREE.Vector3(0, -1, 0), layerFn: (p) => p.y < -0.5 },
  R: { axis: new THREE.Vector3(1, 0, 0), layerFn: (p) => p.x > 0.5 },
  L: { axis: new THREE.Vector3(-1, 0, 0), layerFn: (p) => p.x < -0.5 },
  F: { axis: new THREE.Vector3(0, 0, 1), layerFn: (p) => p.z > 0.5 },
  B: { axis: new THREE.Vector3(0, 0, -1), layerFn: (p) => p.z < -0.5 },
};

// 暴露给父组件的接口
export interface CubeViewerHandle {
  animateMove: (move: string) => Promise<void>;
  highlightNextMove: (move: string) => void;
  clearHighlight: () => void;
}

interface CubeViewer3DProps {
  size?: number;
}

// ═══════════════════════════════════════════════════════════════════
// 工具函数
// ═══════════════════════════════════════════════════════════════════

/** ease-in-out cubic */
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** 解析转动字符串 → { face, angle } */
function parseMove(move: string): { face: string; angle: number } {
  const m = move.trim();
  const face = m[0].toUpperCase();
  const suffix = m.slice(1);

  let angle = Math.PI / 2; // 90° clockwise
  if (suffix === "'") angle = -Math.PI / 2;
  else if (suffix === '2') angle = Math.PI;

  return { face, angle };
}

/** 3×3 网格位置 → 格子坐标 key */
function posKey(x: number, y: number, z: number): string {
  return `${Math.round(x)},${Math.round(y)},${Math.round(z)}`;
}

// ═══════════════════════════════════════════════════════════════════
// 贴纸颜色查询
// ═══════════════════════════════════════════════════════════════════

function getStickerColors(
  gx: number,
  gy: number,
  gz: number,
  state: Record<FaceName, FaceColor[]>
): Partial<Record<FaceName, FaceColor>> {
  const c: Partial<Record<FaceName, FaceColor>> = {};

  if (gy === 1) c.U = state.U[(1 - gz) * 3 + (gx + 1)];
  if (gy === -1) c.D = state.D[(1 + gz) * 3 + (gx + 1)];
  if (gz === 1) c.F = state.F[(1 - gy) * 3 + (gx + 1)];
  if (gz === -1) c.B = state.B[(1 - gy) * 3 + (1 - gx)];
  if (gx === -1) c.L = state.L[(1 - gy) * 3 + (1 - gz)];
  if (gx === 1) c.R = state.R[(1 - gy) * 3 + (gz + 1)];

  return c;
}

// ═══════════════════════════════════════════════════════════════════
// 创建单个 cubie
// ═══════════════════════════════════════════════════════════════════

const FACE_DIRS: { dir: [number, number, number]; key: FaceName }[] = [
  { dir: [0, 1, 0], key: 'U' },
  { dir: [0, -1, 0], key: 'D' },
  { dir: [0, 0, 1], key: 'F' },
  { dir: [0, 0, -1], key: 'B' },
  { dir: [-1, 0, 0], key: 'L' },
  { dir: [1, 0, 0], key: 'R' },
];

function createCubie(
  gx: number,
  gy: number,
  gz: number,
  colors: Partial<Record<FaceName, FaceColor>>
): THREE.Group {
  const group = new THREE.Group();
  const half = CUBIE_SIZE / 2;
  const stickerSize = CUBIE_SIZE - STICKER_INSET * 2;

  // ── 黑色主体 ──
  const bodyGeo = new THREE.BoxGeometry(CUBIE_SIZE, CUBIE_SIZE, CUBIE_SIZE);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: BODY_COLOR,
    roughness: 0.5,
    metalness: 0.15,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.name = 'body';
  group.add(body);

  // ── 贴纸 ──
  for (const { dir, key } of FACE_DIRS) {
    const colorCode = colors[key];
    if (!colorCode) continue;

    const hex = HEX_COLORS[colorCode] ?? 0x888888;

    // 圆角贴纸：用 RoundedRectShape → ExtrudeGeometry（极薄）→ 效果更好
    const shape = roundedRectShape(stickerSize, stickerSize, 0.06);
    const stickerGeo = new THREE.ShapeGeometry(shape);
    const stickerMat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.35,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const sticker = new THREE.Mesh(stickerGeo, stickerMat);
    sticker.name = `sticker-${key}`;

    // 贴纸位置（在 cubie 表面外 0.002）
    sticker.position.set(
      dir[0] * (half + 0.002),
      dir[1] * (half + 0.002),
      dir[2] * (half + 0.002)
    );

    // 贴纸朝向
    if (dir[0] !== 0) {
      sticker.rotation.y = (Math.PI / 2) * (dir[0] > 0 ? 1 : -1);
    } else if (dir[2] !== 0) {
      sticker.rotation.x = (Math.PI / 2) * (dir[2] < 0 ? 1 : -1);
      if (dir[2] > 0) sticker.rotation.y = Math.PI;
    } else if (dir[1] < 0) {
      sticker.rotation.x = Math.PI;
    }

    group.add(sticker);
  }

  // 在本地坐标中，cubie 在 (gx*SPACING, gy*SPACING, gz*SPACING)
  group.position.set(gx * SPACING, gy * SPACING, gz * SPACING);
  group.userData = { gx, gy, gz };
  return group;
}

/** 生成圆角矩形 Shape（用于贴纸） */
function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

// ═══════════════════════════════════════════════════════════════════
// 主组件
// ═══════════════════════════════════════════════════════════════════

const CubeViewer3D = forwardRef<CubeViewerHandle, CubeViewer3DProps>(
  function CubeViewer3D({ size = 380 }, ref) {
    // ── Refs ──
    const containerRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const mainGroupRef = useRef<THREE.Group | null>(null); // 魔方主体
    const cubiesMapRef = useRef<Map<string, THREE.Group>>(new Map()); // "x,y,z" → group
    const isAnimatingRef = useRef(false);
    const suppressRebuildRef = useRef(false);
    const animQueueRef = useRef<string[]>([]);
    const highlightGroupRef = useRef<THREE.Group | null>(null);
    const rafRef = useRef(0);

    // ── 选中的移动（hover 高亮） ──
    const [highlightMove, setHighlightMove] = useState<string | null>(null);

    // ── Store ──
    const cubeState = useCubeStore((s) => s.cubeState);
    const applyMove = useCubeStore((s) => s.applyMove);

    // ═════════════════════════════════════════════════════════════
    // 构建/重建魔方
    // ═════════════════════════════════════════════════════════════

    const rebuildCube = useCallback(() => {
      const mainGroup = mainGroupRef.current;
      if (!mainGroup) return;

      // 清空旧 cubie
      while (mainGroup.children.length > 0) {
        mainGroup.remove(mainGroup.children[0]);
      }
      cubiesMapRef.current.clear();

      const state = useCubeStore.getState().cubeState;

      for (let gx = -1; gx <= 1; gx++) {
        for (let gy = -1; gy <= 1; gy++) {
          for (let gz = -1; gz <= 1; gz++) {
            if (gx === 0 && gy === 0 && gz === 0) continue;
            const colors = getStickerColors(gx, gy, gz, state);
            const cubie = createCubie(gx, gy, gz, colors);
            mainGroup.add(cubie);
            cubiesMapRef.current.set(posKey(gx, gy, gz), cubie);
          }
        }
      }
    }, []);

    // ═════════════════════════════════════════════════════════════
    // 初始化 Three.js 场景（仅一次）
    // ═════════════════════════════════════════════════════════════

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      // Scene
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1e293b);
      sceneRef.current = scene;

      // Camera
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(5.5, 4.2, 6.5);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      // Renderer
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setSize(size, size);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      // OrbitControls
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = 3.5;
      controls.maxDistance = 14;
      controls.target.set(0, 0, 0);
      controlsRef.current = controls;

      // ── 光照 ──
      const ambient = new THREE.AmbientLight(0x8899bb, 1.8);
      scene.add(ambient);

      const key = new THREE.DirectionalLight(0xffffff, 2.5);
      key.position.set(8, 14, 6);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 50;
      scene.add(key);

      const fill = new THREE.DirectionalLight(0xaaccff, 1.0);
      fill.position.set(-5, 1, -4);
      scene.add(fill);

      const rim = new THREE.DirectionalLight(0xffffff, 0.6);
      rim.position.set(0, -2, 8);
      scene.add(rim);

      // ── 魔方主体组 ──
      const mainGroup = new THREE.Group();
      scene.add(mainGroup);
      mainGroupRef.current = mainGroup;

      // ── 高亮指示组 ──
      const hlGroup = new THREE.Group();
      scene.add(hlGroup);
      highlightGroupRef.current = hlGroup;

      // ── 初始构建 ──
      rebuildCube();

      // ── 渲染循环 ──
      const animate = () => {
        rafRef.current = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      return () => {
        cancelAnimationFrame(rafRef.current);
        renderer.dispose();
        if (container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      };
    }, [size, rebuildCube]);

    // ═════════════════════════════════════════════════════════════
    // Store → 3D 同步（外部状态变化时重建）
    // ═════════════════════════════════════════════════════════════

    useEffect(() => {
      if (isAnimatingRef.current) return;
      if (suppressRebuildRef.current) {
        suppressRebuildRef.current = false;
        return;
      }
      rebuildCube();
    }, [cubeState, rebuildCube]);

    // ═════════════════════════════════════════════════════════════
    // 图层高亮（半透明覆盖 + 发光 cubie）
    // ═════════════════════════════════════════════════════════════

    const clearHighlight = useCallback(() => {
      const hl = highlightGroupRef.current;
      if (hl) {
        while (hl.children.length > 0) hl.remove(hl.children[0]);
      }
      // 恢复所有 cubie body 的 emissive
      cubiesMapRef.current.forEach((cubie) => {
        const body = cubie.getObjectByName('body') as THREE.Mesh;
        if (body && body.material && 'emissive' in body.material) {
          (body.material as THREE.MeshStandardMaterial).emissive.set(0x000000);
        }
      });
      setHighlightMove(null);
    }, []);

    const highlightNextMove = useCallback(
      (move: string) => {
        clearHighlight();
        const { face } = parseMove(move);
        const info = FACE_INFO[face];
        if (!info) return;

        setHighlightMove(move);

        // 高亮 cubie 发光
        cubiesMapRef.current.forEach((cubie) => {
          const pos = cubie.userData as { gx: number; gy: number; gz: number };
          const p = new THREE.Vector3(pos.gx, pos.gy, pos.gz);
          if (!info.layerFn(p)) return;

          const body = cubie.getObjectByName('body') as THREE.Mesh;
          if (body && body.material && 'emissive' in body.material) {
            (body.material as THREE.MeshStandardMaterial).emissive.set(0x334466);
            (body.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7;
          }
        });

        // 半透明面覆盖层
        const hlGroup = highlightGroupRef.current;
        if (!hlGroup) return;

        const coverGeo = new THREE.PlaneGeometry(SPACING * 3.2, SPACING * 3.2);
        const coverMat = new THREE.MeshBasicMaterial({
          color: 0x4488ff,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
        });
        const cover = new THREE.Mesh(coverGeo, coverMat);

        // 放置覆盖层在对应面外侧
        const offset = CUBIE_SIZE / 2 + 0.05;
        cover.position.set(
          info.axis.x * (SPACING + offset),
          info.axis.y * (SPACING + offset),
          info.axis.z * (SPACING + offset)
        );
        if (info.axis.x !== 0) cover.rotation.y = (Math.PI / 2) * (info.axis.x > 0 ? 1 : -1);
        else if (info.axis.z !== 0)
          cover.rotation.x = (Math.PI / 2) * (info.axis.z < 0 ? 1 : -1);
        else if (info.axis.y < 0) cover.rotation.x = Math.PI;

        hlGroup.add(cover);

        // 方向箭头
        const arrowLen = SPACING * 2.2;
        const arrowOrigin = new THREE.Vector3().copy(info.axis).multiplyScalar(SPACING * 0.6);
        const arrowDir = new THREE.Vector3()
          .crossVectors(
            info.axis,
            new THREE.Vector3(
              info.axis.x === 0 ? 1 : 0,
              info.axis.y === 0 ? 1 : 0,
              info.axis.z === 0 ? 1 : 0
            )
          )
          .normalize();

        // 根据方向决定箭头的正负
        const angle = parseMove(move).angle;
        if (angle < 0) arrowDir.negate();

        const arrow = new THREE.ArrowHelper(
          arrowDir,
          arrowOrigin,
          arrowLen,
          0x44aaff,
          SPACING * 0.4,
          SPACING * 0.2
        );
        hlGroup.add(arrow);
      },
      [clearHighlight]
    );

    // ═════════════════════════════════════════════════════════════
    // 旋转动画
    // ═════════════════════════════════════════════════════════════

    const animateMoveInternal = useCallback(
      (move: string): Promise<void> => {
        return new Promise((resolve) => {
          const scene = sceneRef.current;
          const mainGroup = mainGroupRef.current;
          if (!scene || !mainGroup) {
            resolve();
            return;
          }

          const { face, angle } = parseMove(move);
          const info = FACE_INFO[face];
          if (!info) {
            resolve();
            return;
          }

          // 找到该层的 cubie
          const layerCubies: THREE.Group[] = [];
          const layerKeys: string[] = [];

          cubiesMapRef.current.forEach((cubie, k) => {
            const pos = cubie.userData as { gx: number; gy: number; gz: number };
            const p = new THREE.Vector3(pos.gx, pos.gy, pos.gz);
            if (info.layerFn(p)) {
              layerCubies.push(cubie);
              layerKeys.push(k);
            }
          });

          if (layerCubies.length === 0) {
            resolve();
            return;
          }

          isAnimatingRef.current = true;
          clearHighlight();

          // 创建 pivot
          const pivot = new THREE.Group();
          scene.add(pivot);

          // 高亮正在旋转的 cubie
          layerCubies.forEach((c) => {
            const body = c.getObjectByName('body') as THREE.Mesh;
            if (body && body.material && 'emissive' in body.material) {
              (body.material as THREE.MeshStandardMaterial).emissive.set(0x446688);
              (body.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.9;
            }
          });

          // 使用 worldToLocal / attach 来保持 world position
          layerCubies.forEach((c) => {
            pivot.attach(c);
          });

          const startTime = performance.now();
          const duration = Math.abs(angle) > Math.PI / 2 + 0.1 ? ANIM_SPEED_DOUBLE : ANIM_SPEED;

          let lastT = 0;

          const tick = () => {
            const elapsed = performance.now() - startTime;
            const rawT = Math.min(elapsed / duration, 1);
            const t = easeInOutCubic(rawT);

            // 增量旋转（避免帧间跳变）
            const dt = t - lastT;
            const incrementalAngle = angle * dt;

            pivot.rotateOnWorldAxis(
              new THREE.Vector3(info.axis.x, info.axis.y, info.axis.z).normalize(),
              incrementalAngle
            );

            lastT = t;

            if (rawT < 1) {
              requestAnimationFrame(tick);
            } else {
              // 动画完成：移回 cubie
              layerCubies.forEach((c) => {
                mainGroup.attach(c);
              });

              // 恢复发光
              layerCubies.forEach((c) => {
                const body = c.getObjectByName('body') as THREE.Mesh;
                if (body && body.material && 'emissive' in body.material) {
                  (body.material as THREE.MeshStandardMaterial).emissive.set(0x000000);
                  (body.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
                }
              });

              scene.remove(pivot);

              // 更新 cubie 的 grid 位置
              layerCubies.forEach((c) => {
                const worldPos = new THREE.Vector3();
                c.getWorldPosition(worldPos);
                // 转换到 mainGroup 的 local 坐标
                mainGroup.worldToLocal(worldPos);

                // 对齐到最近的格点
                const gx = Math.round(worldPos.x / SPACING);
                const gy = Math.round(worldPos.y / SPACING);
                const gz = Math.round(worldPos.z / SPACING);

                c.userData = { gx, gy, gz };
                c.position.set(gx * SPACING, gy * SPACING, gz * SPACING);
              });

              // 更新 cubiesMap
              layerKeys.forEach((k) => cubiesMapRef.current.delete(k));
              layerCubies.forEach((c) => {
                const { gx, gy, gz } = c.userData as { gx: number; gy: number; gz: number };
                cubiesMapRef.current.set(posKey(gx, gy, gz), c);
              });

              // 同步 store（标记跳过下次 rebuild，cubie 位置已由动画更新）
              suppressRebuildRef.current = true;
              isAnimatingRef.current = false;
              applyMove(move);

              resolve();
            }
          };

          requestAnimationFrame(tick);
        });
      },
      [clearHighlight, applyMove]
    );

    // ═════════════════════════════════════════════════════════════
    // 动画队列
    // ═════════════════════════════════════════════════════════════

    const processQueue = useCallback(async () => {
      while (animQueueRef.current.length > 0) {
        const move = animQueueRef.current.shift()!;
        await animateMoveInternal(move);
        await new Promise((r) => setTimeout(r, QUEUE_GAP));
      }
    }, [animateMoveInternal]);

    const animateMove = useCallback(
      async (move: string) => {
        // 如果正在播放动画，加入队列
        if (isAnimatingRef.current) {
          animQueueRef.current.push(move);
          return;
        }

        animQueueRef.current.push(move);
        await processQueue();
      },
      [processQueue]
    );

    // ═════════════════════════════════════════════════════════════
    // 暴露方法
    // ═════════════════════════════════════════════════════════════

    useImperativeHandle(
      ref,
      () => ({
        animateMove,
        highlightNextMove,
        clearHighlight,
      }),
      [animateMove, highlightNextMove, clearHighlight]
    );

    // ═════════════════════════════════════════════════════════════
    // 渲染
    // ═════════════════════════════════════════════════════════════

    return (
      <div className="relative">
        <div
          ref={containerRef}
          className="rounded-xl overflow-hidden shadow-2xl border border-slate-700"
          style={{ width: size, height: size }}
        />
        <div className="mt-3 flex items-center justify-center gap-4 text-xs text-slate-400">
          <span>🖱 拖拽旋转</span>
          <span>🔍 滚轮缩放</span>
          {highlightMove && (
            <span className="text-blue-400 animate-pulse">
              下一步: {highlightMove}
            </span>
          )}
        </div>
      </div>
    );
  }
);

export default CubeViewer3D;
