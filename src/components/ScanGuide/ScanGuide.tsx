import { useState, useCallback, useEffect, useRef } from 'react';
import { useCamera } from '../../hooks/useCamera';
import {
  useCubeStore,
  FACE_SCAN_ORDER,
  type FaceGrid,
  type FaceColor,
} from '../../stores/cubeStore';
import { useTranslation } from '../../hooks/useTranslation';
import {
  detectFaceColors,
  FACE_COLOR_HEX,
  FACE_COLOR_LABEL,
  type ColorDetectionResult,
} from '../../utils/colorDetector';
import { useSolver } from '../../hooks/useSolver';

// ─── 颜色常量 ─────────────────────────────────────────────────────

/** 识别到的颜色 → CSS 颜色 */
function detectedColorHex(color: FaceColor): string {
  return FACE_COLOR_HEX[color];
}

// ═══════════════════════════════════════════════════════════════════
// 子组件：检测结果 3×3 网格预览
// ═══════════════════════════════════════════════════════════════════

function DetectionPreview({
  results,
}: {
  results: ColorDetectionResult[];
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5 w-40 h-40 mx-auto">
      {results.map((r, i) => (
        <div
          key={i}
          className="rounded-lg border-2 border-slate-600 flex flex-col items-center justify-center
                     transition-colors duration-150 relative overflow-hidden"
          style={{ backgroundColor: detectedColorHex(r.color) }}
          title={`${FACE_COLOR_LABEL[r.color]} (${Math.round(r.confidence * 100)}%)`}
        >
          {/* 白色面需要边框区分 */}
          {r.color === 'W' && (
            <div className="absolute inset-0 border border-slate-400/50 rounded-lg" />
          )}
          <span
            className="text-[10px] font-bold drop-shadow-md"
            style={{ color: ['W', 'Y'].includes(r.color) ? '#334155' : '#fff' }}
          >
            {FACE_COLOR_LABEL[r.color]}
          </span>
          <span
            className="text-[9px] opacity-75 drop-shadow-md"
            style={{ color: ['W', 'Y'].includes(r.color) ? '#475569' : '#e2e8f0' }}
          >
            {Math.round(r.confidence * 100)}%
          </span>
        </div>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// 主组件：ScanGuide
// ═══════════════════════════════════════════════════════════════════

export default function ScanGuide() {
  // ── 摄像头 ──
  const {
    videoRef,
    overlayCanvasRef,
    isActive: cameraActive,
    error: cameraError,
    startCamera,
    stopCamera,
    getLatestFrame,
    gridRegion,
    setGridX,
    setGridY,
    setGridSize,
    videoWidth,
    videoHeight,
    devices,
    enumerateDevices,
    switchToDevice,
  } = useCamera({
    width: 1280,
    height: 720,
    facingMode: 'environment',
  });

  // ── Store ──
  const currentScanFace = useCubeStore((s) => s.currentScanFace);
  const setCurrentScanFace = useCubeStore((s) => s.setCurrentScanFace);
  const scannedFaces = useCubeStore((s) => s.scannedFaces);
  const setScannedFace = useCubeStore((s) => s.setScannedFace);
  const setScanPhase = useCubeStore((s) => s.setScanPhase);

  // ── Solver ──
  const { solve } = useSolver();

  // ── i18n ──
  const { t } = useTranslation();

  // ── 本地状态 ──
  const [detectionResults, setDetectionResults] = useState<ColorDetectionResult[]>(
    Array.from({ length: 9 }, () => ({
      color: 'W' as FaceColor,
      confidence: 0,
      hsv: { h: 0, s: 0, v: 0 },
    }))
  );
  const [statusMsg, setStatusMsg] = useState<string>('');

  // 动画帧 ref
  const detectRafRef = useRef<number>(0);

  const currentFace = FACE_SCAN_ORDER[currentScanFace];

  // ── 自动检测摄像头，优先选 Osmo Action ──
  useEffect(() => {
    enumerateDevices().then((list) => {
      if (list.length > 0) {
        const osmo = list.find((d) =>
          d.label.toLowerCase().includes('osmo') ||
          d.label.toLowerCase().includes('action')
        );
        if (osmo) {
          switchToDevice(osmo.deviceId);
        }
      }
    });
  }, []); // 只在挂载时执行一次

  // ── 实时颜色检测循环 ──
  useEffect(() => {
    if (!cameraActive) return;

    let running = true;

    const detectLoop = () => {
      if (!running) return;

      const frame = getLatestFrame();
      if (frame) {
        try {
          const results = detectFaceColors(frame, gridRegion);
          if (running) {
            setDetectionResults(results);
          }
        } catch {
          // 静默处理帧读取错误
        }
      }

      detectRafRef.current = requestAnimationFrame(detectLoop);
    };

    detectRafRef.current = requestAnimationFrame(detectLoop);

    return () => {
      running = false;
      cancelAnimationFrame(detectRafRef.current);
    };
  }, [cameraActive, getLatestFrame, gridRegion]);

  // ── 启动/停止摄像头 ──
  const handleStartCamera = useCallback(async () => {
    setStatusMsg(t('scan.adjustGrid'));
    await startCamera();
    setScanPhase('scanning');
    setStatusMsg(`${t('scan.scanning')}: ${currentFace.label} — ${t('scan.adjustGrid')}`);
  }, [startCamera, setScanPhase, currentFace]);

  const handleStopCamera = useCallback(() => {
    stopCamera();
    setScanPhase('idle');
    setStatusMsg('');
  }, [stopCamera, setScanPhase]);

  // ── 确认当前面 ──
  const handleConfirmFace = useCallback(() => {
    const colors = detectionResults.map((r) => r.color) as FaceGrid;
    setScannedFace(currentFace.name, colors);
    setStatusMsg(`✅ ${currentFace.label} 已记录！`);

    // 自动前进到下一面
    if (currentScanFace < FACE_SCAN_ORDER.length - 1) {
      setTimeout(() => {
        setCurrentScanFace(currentScanFace + 1);
        setStatusMsg(
          `请将魔方的 **${FACE_SCAN_ORDER[currentScanFace + 1].label}** 正对摄像头`
        );
      }, 600);
    } else {
      // 六面全部完成
      setTimeout(() => {
        setScanPhase('complete');
        setStatusMsg(t('scan.allDone'));
        // 延迟触发求解，让用户看到完成状态
        setTimeout(() => {
          solve();
          stopCamera();
        }, 800);
      }, 600);
    }
  }, [
    detectionResults,
    currentFace,
    currentScanFace,
    setScannedFace,
    setCurrentScanFace,
    setScanPhase,
    solve,
    stopCamera,
  ]);

  // ── 跳过当前面（保留旧数据或留空） ──
  const handleSkipFace = useCallback(() => {
    if (currentScanFace < FACE_SCAN_ORDER.length - 1) {
      setCurrentScanFace(currentScanFace + 1);
      setStatusMsg(
        `请将魔方的 **${FACE_SCAN_ORDER[currentScanFace + 1].label}** 正对摄像头`
      );
    }
  }, [currentScanFace, setCurrentScanFace]);

  // ── 判断是否所有面已扫描 ──
  const allScanned =
    Object.keys(scannedFaces).length === FACE_SCAN_ORDER.length;

  // ── 摄像头关闭时切换到手动模式的面选择 ──
  const handleFaceTabClick = useCallback(
    (index: number) => {
      setCurrentScanFace(index);
      if (cameraActive) {
        setStatusMsg(`请将魔方的 **${FACE_SCAN_ORDER[index].label}** 正对摄像头`);
      }
    },
    [setCurrentScanFace, cameraActive]
  );

  // ── 计算滑块范围 ──
  const sliderMaxX = Math.max(0, videoWidth - gridRegion.size);
  const sliderMaxY = Math.max(0, videoHeight - gridRegion.size);
  const sliderMaxSize = Math.min(videoWidth, videoHeight);

  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 p-5">
      <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
        <span>📷</span> {t('scan.title')}
      </h2>

      {/* ── 摄像头选择器 ── */}
      {devices.length > 1 && (
        <div className="mb-3">
          <select
            onChange={(e) => switchToDevice(e.target.value)}
            className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg
                       text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
          >
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* ── 面选择标签 ── */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {FACE_SCAN_ORDER.map((face, i) => {
          const isScanned = scannedFaces[face.name] !== undefined;
          const isCurrent = i === currentScanFace;

          return (
            <button
              key={face.name}
              onClick={() => handleFaceTabClick(i)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-200
                ${isCurrent
                  ? 'ring-2 ring-offset-1 ring-offset-slate-800 text-white shadow-lg'
                  : isScanned
                    ? 'text-slate-300'
                    : 'text-slate-500'
                }`}
              style={{
                backgroundColor: isCurrent
                  ? face.color + '30'
                  : isScanned
                    ? face.color + '15'
                    : 'rgb(51, 65, 85)',
                ...(isCurrent ? { ringColor: face.color } : {}),
              }}
            >
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-block w-3 h-3 rounded-full border border-white/30"
                  style={{ backgroundColor: face.color }}
                />
                {face.label}
                {isScanned && <span className="text-green-400 text-xs">✓</span>}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── 摄像头画面区 ── */}
      <div className="relative bg-black rounded-lg overflow-hidden mb-4 aspect-video">
        {/* video 元素：必须可见（不能 display:none），否则浏览器不解码帧 */}
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-contain"
          autoPlay
          muted
          playsInline
        />

        {/* overlay canvas：叠加在 video 上方，绘制 3x3 网格 */}
        <canvas
          ref={overlayCanvasRef}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />

        {/* 未启动时的占位 */}
        {!cameraActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-slate-600">
            <div className="text-center">
              <div className="text-5xl mb-3">📷</div>
              <div className="text-sm">{t('scan.adjustGrid')}</div>
            </div>
          </div>
        )}
      </div>

      {/* ── 状态消息 ── */}
      {statusMsg && (
        <div className="mb-4 p-3 bg-slate-700/50 border border-slate-600 rounded-lg text-sm text-slate-200">
          {statusMsg}
        </div>
      )}

      {/* ── 错误提示 ── */}
      {cameraError && (
        <div className="mb-4 p-3 bg-red-900/40 border border-red-700/50 rounded-lg text-red-300 text-sm">
          {cameraError}
        </div>
      )}

      {/* ── 当前面标签 ── */}
      {cameraActive && (
        <div
          className="mb-3 px-3 py-1.5 rounded-full text-sm font-medium text-center"
          style={{
            backgroundColor: currentFace.color + '20',
            color: currentFace.color,
            border: `1px solid ${currentFace.color}40`,
          }}
        >
          {t('scan.faceIndicator')}：{currentFace.label}
        </div>
      )}

      {/* ── 实时检测结果 + 网格调整滑块（并排） ── */}
      {cameraActive && (
        <div className="flex gap-4 mb-4 flex-wrap lg:flex-nowrap">
          {/* 左侧：3×3 检测结果预览 */}
          <div className="flex-shrink-0">
            <div className="text-xs text-slate-400 mb-2 text-center">
              {t('scan.realtimeResult')}
            </div>
            <DetectionPreview results={detectionResults} />
            {/* 置信度警告 */}
            {detectionResults.some(r => r.confidence < 0.5) && (
              <div className="mt-2 text-[11px] text-yellow-400 text-center animate-pulse">
                {t('scan.lowConfidence')}
              </div>
            )}
          </div>

          {/* 右侧：滑块 */}
          <div className="flex-1 space-y-3 min-w-0">
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>{t('scan.gridX')}</span>
                <span>{gridRegion.x}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={sliderMaxX || 640}
                value={gridRegion.x}
                onChange={(e) => setGridX(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-700 rounded-full appearance-none cursor-pointer
                           accent-green-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>上边距 Y</span>
                <span>{gridRegion.y}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={sliderMaxY || 480}
                value={gridRegion.y}
                onChange={(e) => setGridY(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-700 rounded-full appearance-none cursor-pointer
                           accent-green-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>网格大小</span>
                <span>{gridRegion.size}px</span>
              </div>
              <input
                type="range"
                min={80}
                max={sliderMaxSize || 720}
                value={gridRegion.size}
                onChange={(e) => setGridSize(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-700 rounded-full appearance-none cursor-pointer
                           accent-green-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* ── 控制按钮 ── */}
      <div className="flex gap-2 flex-wrap">
        {!cameraActive ? (
          <button
            onClick={handleStartCamera}
            className="flex-1 px-4 py-2.5 bg-green-600 hover:bg-green-500 text-white
                       rounded-lg font-medium text-sm transition-colors duration-200"
          >
            {t('scan.startCamera')}
          </button>
        ) : (
          <>
            <button
              onClick={handleConfirmFace}
              className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white
                         rounded-lg font-medium text-sm transition-colors duration-200"
            >
              {t('scan.confirmFace')}
            </button>
            <button
              onClick={handleSkipFace}
              className="px-3 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-300
                         rounded-lg text-sm transition-colors duration-200"
            >
              {t('scan.skipFace')}
            </button>
            <button
              onClick={handleStopCamera}
              className="px-3 py-2.5 bg-red-700/60 hover:bg-red-700 text-red-200
                         rounded-lg text-sm transition-colors duration-200"
            >
              {t('scan.stopCamera')}
            </button>
          </>
        )}
      </div>

      {/* ── 扫描进度 ── */}
      <div className="mt-5 pt-4 border-t border-slate-700">
        <div className="flex justify-between text-sm text-slate-400 mb-2">
          <span>{t('scan.progress')}</span>
          <span>
            {Object.keys(scannedFaces).length} / {FACE_SCAN_ORDER.length} {t('scan.faces')}
          </span>
        </div>
        <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-green-500 rounded-full
                       transition-all duration-300"
            style={{
              width: `${(Object.keys(scannedFaces).length / FACE_SCAN_ORDER.length) * 100}%`,
            }}
          />
        </div>

        {/* 每个面的指示器 */}
        <div className="flex gap-1 justify-center mt-3">
          {FACE_SCAN_ORDER.map((face, i) => (
            <div
              key={face.name}
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold
                         transition-all duration-200 border-2 cursor-pointer
                ${
                  scannedFaces[face.name]
                    ? 'bg-green-600 border-green-400 text-white'
                    : i === currentScanFace && cameraActive
                      ? 'border-blue-400 text-blue-400 animate-pulse'
                      : 'border-slate-600 text-slate-600'
                }`}
              onClick={() => handleFaceTabClick(i)}
              title={face.label}
            >
              {scannedFaces[face.name] ? '✓' : face.name}
            </div>
          ))}
        </div>

        {allScanned && (
          <div className="mt-3 text-center text-green-400 text-sm font-medium animate-pulse">
            {t('scan.allDone')}
          </div>
        )}
      </div>
    </div>
  );
}
