import { useRef, useState, useCallback, useEffect } from 'react';
import type { GridRegion } from '../utils/colorDetector';

// ─── 类型定义 ─────────────────────────────────────────────────────

export interface CameraDevice {
  deviceId: string;
  label: string;
}

interface UseCameraOptions {
  width?: number;
  height?: number;
  facingMode?: 'user' | 'environment';
  /** 指定摄像头 deviceId，不传则用默认（facingMode） */
  deviceId?: string;
}

export interface UseCameraReturn {
  /** 隐藏的 <video> 元素 ref（播放摄像头流） */
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** 可见的覆盖层 <canvas> ref（绘制视频 + 3×3 网格） */
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  /** 摄像头是否已激活 */
  isActive: boolean;
  /** 错误消息 */
  error: string | null;
  /** 可用摄像头列表 */
  devices: CameraDevice[];
  /** 当前选中的摄像头 ID */
  selectedDeviceId: string | undefined;
  /** 枚举所有摄像头 */
  enumerateDevices: () => Promise<CameraDevice[]>;
  /** 启动摄像头 */
  startCamera: () => Promise<void>;
  /** 切换到指定摄像头（先停当前再启新的） */
  switchToDevice: (deviceId: string) => Promise<void>;
  /** 停止摄像头 */
  stopCamera: () => void;
  /** 获取当前帧的 ImageData（从隐藏 capture canvas 读取） */
  getLatestFrame: () => ImageData | null;
  /** 3×3 采样网格在当前视频帧中的像素区域 */
  gridRegion: GridRegion;
  /** 设置采样区域左边距 */
  setGridX: (x: number) => void;
  /** 设置采样区域上边距 */
  setGridY: (y: number) => void;
  /** 设置采样区域边长 */
  setGridSize: (size: number) => void;
  /** 视频实际宽度（摄像头启动后可用） */
  videoWidth: number;
  /** 视频实际高度（摄像头启动后可用） */
  videoHeight: number;
}

// ─── Hook 实现 ────────────────────────────────────────────────────

export function useCamera(options: UseCameraOptions = {}): UseCameraReturn {
  const { width = 640, height = 480, facingMode = 'environment' } = options;

  // ── refs ──
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  /** 隐藏的 capture canvas —— 用于采样像素，不显示 */
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number>(0);
  const latestFrameRef = useRef<ImageData | null>(null);
  const deviceIdRef = useRef<string | undefined>(options.deviceId);

  // ── 状态 ──
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoWidth, setVideoWidth] = useState(0);
  const [videoHeight, setVideoHeight] = useState(0);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(options.deviceId);

  // ── 枚举摄像头 ──
  const enumerateDevices = useCallback(async (): Promise<CameraDevice[]> => {
    try {
      // 先请求一次权限以获取完整设备标签
      const tempStream = await navigator.mediaDevices.getUserMedia({ video: true });
      tempStream.getTracks().forEach((t) => t.stop());

      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const cameras = allDevices
        .filter((d) => d.kind === 'videoinput')
        .map((d) => ({ deviceId: d.deviceId, label: d.label || `摄像头 ${d.deviceId.slice(0, 8)}` }));

      setDevices(cameras);
      return cameras;
    } catch {
      return [];
    }
  }, []);

  // 采样网格区域（像素坐标，相对于视频帧）
  const [gridRegion, setGridRegion] = useState<GridRegion>({
    x: 60,
    y: 60,
    size: 360,
  });

  const setGridX = useCallback((x: number) => setGridRegion((g) => ({ ...g, x })), []);
  const setGridY = useCallback((y: number) => setGridRegion((g) => ({ ...g, y })), []);
  const setGridSize = useCallback((size: number) => setGridRegion((g) => ({ ...g, size })), []);

  // ── 绘制 3×3 网格叠加层 ──
  const drawGridOverlay = useCallback(
    (ctx: CanvasRenderingContext2D, region: GridRegion) => {
      const cellSize = region.size / 3;

      // 半透明遮罩（网格外部）
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

      // 挖空采样区域
      ctx.clearRect(region.x, region.y, region.size, region.size);

      // 采样区域半透明背景
      ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
      ctx.fillRect(region.x, region.y, region.size, region.size);
      ctx.restore();

      // 网格线
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 255, 100, 0.7)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 3; i++) {
        const offset = i * cellSize;
        // 竖线
        ctx.beginPath();
        ctx.moveTo(region.x + offset, region.y);
        ctx.lineTo(region.x + offset, region.y + region.size);
        ctx.stroke();
        // 横线
        ctx.beginPath();
        ctx.moveTo(region.x, region.y + offset);
        ctx.lineTo(region.x + region.size, region.y + offset);
        ctx.stroke();
      }
      ctx.restore();

      // 采样点标记
      ctx.save();
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const cx = region.x + cellSize * (col + 0.5);
          const cy = region.y + cellSize * (row + 0.5);

          // 外圈
          ctx.beginPath();
          ctx.arc(cx, cy, 8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // 内圈
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 255, 100, 0.8)';
          ctx.fill();
        }
      }
      ctx.restore();

      // 边角标记
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 3;
      const corners = [
        [region.x, region.y],
        [region.x + region.size, region.y],
        [region.x, region.y + region.size],
        [region.x + region.size, region.y + region.size],
      ];
      for (const [cx, cy] of corners) {
        const l = 15;
        // 左上 / 右上 / 左下 / 右下 L 形
        const dirX = cx === region.x ? 1 : -1;
        const dirY = cy === region.y ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(cx, cy + l * dirY);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + l * dirX, cy);
        ctx.stroke();
      }
      ctx.restore();
    },
    []
  );

  // ── requestAnimationFrame 循环 ──
  const tick = useCallback(() => {
    const video = videoRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    const captureCanvas = captureCanvasRef.current;

    if (!video || !overlayCanvas || !captureCanvas) {
      animFrameRef.current = requestAnimationFrame(tick);
      return;
    }

    if (video.readyState >= video.HAVE_CURRENT_DATA && !video.paused) {
      // 同步 canvas 尺寸到视频实际分辨率
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (captureCanvas.width !== vw || captureCanvas.height !== vh) {
        captureCanvas.width = vw;
        captureCanvas.height = vh;
        overlayCanvas.width = vw;
        overlayCanvas.height = vh;
        setVideoWidth(vw);
        setVideoHeight(vh);
      }

      // 1) 绘制到隐藏 capture canvas（采样用）
      const capCtx = captureCanvas.getContext('2d', { willReadFrequently: true });
      if (capCtx) {
        capCtx.drawImage(video, 0, 0);
        // 缓存最新帧
        latestFrameRef.current = capCtx.getImageData(0, 0, vw, vh);
      }

      // 2) 绘制到可见 overlay canvas（显示用）
      const overlayCtx = overlayCanvas.getContext('2d');
      if (overlayCtx) {
        overlayCtx.drawImage(video, 0, 0);
        // 3) 叠加 3×3 网格
        drawGridOverlay(overlayCtx, gridRegion);
      }
    }

    animFrameRef.current = requestAnimationFrame(tick);
  }, [gridRegion, drawGridOverlay]);

  // ── 启动摄像头 ──
  const startCamera = useCallback(async () => {
    try {
      setError(null);

      const constraints: MediaStreamConstraints = {
        video: {
          width: { ideal: width },
          height: { ideal: height },
          ...(deviceIdRef.current
            ? { deviceId: { exact: deviceIdRef.current } }
            : { facingMode: facingMode }),
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        const video = videoRef.current;

        // 重置 video 元素状态，避免 "play() was interrupted" 错误
        video.pause();
        video.load();

        video.srcObject = stream;
        video.setAttribute('autoplay', '');
        video.setAttribute('playsinline', '');
        video.setAttribute('muted', '');

        // 等待 video 元数据加载完毕后再 play，确保 srcObject 已稳定
        await new Promise<void>((resolve, reject) => {
          video.onloadedmetadata = () => {
            video.play()
              .then(() => {
                setIsActive(true);
                resolve();
              })
              .catch((err) => {
                console.warn('video play error:', err);
                reject(err);
              });
          };
        });

        // 启动动画循环
        animFrameRef.current = requestAnimationFrame(tick);
      }
    } catch (err) {
      const message =
        err instanceof DOMException
          ? err.name === 'NotAllowedError'
            ? '摄像头权限被拒绝，请在浏览器设置中允许摄像头访问'
            : err.name === 'NotFoundError'
              ? '未找到摄像头设备'
              : `摄像头错误: ${err.message}`
          : '无法启动摄像头';
      setError(message);
      setIsActive(false);
    }
  }, [width, height, facingMode, tick]);

  // ── 停止摄像头 ──
  const stopCamera = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    latestFrameRef.current = null;
    setIsActive(false);
  }, []);

  // ── 切换摄像头 ──
  const switchToDevice = useCallback(async (deviceId: string) => {
    stopCamera();
    await new Promise((r) => setTimeout(r, 200));
    deviceIdRef.current = deviceId;
    setSelectedDeviceId(deviceId);
    await startCamera();
  }, [stopCamera, startCamera]);

  // ── 获取最新帧 ──
  const getLatestFrame = useCallback((): ImageData | null => {
    return latestFrameRef.current;
  }, []);

  // ── 组件卸载时清理 ──
  useEffect(() => {
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  return {
    videoRef,
    overlayCanvasRef,
    isActive,
    error,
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
    selectedDeviceId,
    enumerateDevices,
    switchToDevice,
  };
}
