import {
  createSignal,
  createEffect,
  onCleanup,
  type Accessor,
  type JSX,
} from "solid-js";

export interface PanZoomTransform {
  x: number;
  y: number;
  scale: number;
}

export interface CreatePanZoomOptions {
  /** Minimum zoom scale multiplier. Default: 0.1 (10%) */
  minScale?: number;
  /** Maximum zoom scale multiplier. Default: 5.0 (500%) */
  maxScale?: number;
  /** Initial zoom scale. Default: 1.0 (100%) */
  initialScale?: number;
  /** Initial X translation offset in pixels. Default: 0 */
  initialX?: number;
  /** Initial Y translation offset in pixels. Default: 0 */
  initialY?: number;
  /** Transform origin style: "center" (default, ideal for canvas artboards) or "top-left" */
  origin?: "center" | "top-left";
  /** Zoom step multiplier for zoomIn / zoomOut actions. Default: 1.2 */
  zoomStep?: number;
  /**
   * Modifier key required for mouse wheel zoom.
   * - "ctrl": Zoom on Ctrl+Wheel / Cmd+Wheel / Trackpad pinch; two-finger drag pans canvas (Figma default).
   * - "alt": Zoom on Alt+Wheel.
   * - "none": Wheel always zooms without requiring any modifier key.
   * Default: "ctrl"
   */
  wheelModifier?: "ctrl" | "alt" | "none";
  /** Whether panning is enabled. Default: true */
  enablePan?: boolean | Accessor<boolean>;
  /** Whether zooming is enabled. Default: true */
  enableZoom?: boolean | Accessor<boolean>;
  /** Callback fired whenever translation or scale changes */
  onTransformChange?: (transform: PanZoomTransform) => void;
}

export interface CreatePanZoomReturn {
  /** Reactive accessor for horizontal translation in pixels */
  x: Accessor<number>;
  /** Reactive accessor for vertical translation in pixels */
  y: Accessor<number>;
  /** Reactive accessor for zoom scale multiplier */
  scale: Accessor<number>;
  /** Percentage zoom level (e.g. 100 for 1.0, 50 for 0.5) */
  zoomPercent: Accessor<number>;
  /** Reactive accessor indicating if user is currently dragging/panning */
  isPanning: Accessor<boolean>;
  /** Reactive accessor indicating if Space key is currently held down for panning */
  isSpacePressed: Accessor<boolean>;
  /** Combined CSS transform style ready to apply to content */
  transformStyle: Accessor<JSX.CSSProperties>;
  /** Setter for container element to attach listeners to */
  setContainerRef: (el: HTMLElement | null | undefined) => void;
  /** Zoom in by one step towards center of the container */
  zoomIn: (factor?: number) => void;
  /** Zoom out by one step from center of the container */
  zoomOut: (factor?: number) => void;
  /** Set explicit scale level, optionally zooming toward a specific point (clientX, clientY) */
  setScale: (newScale: number, point?: { x: number; y: number }) => void;
  /** Set explicit zoom percentage (e.g. 100, 50, 200) */
  setZoomPercent: (percent: number) => void;
  /** Pan by delta in pixels */
  panBy: (dx: number, dy: number) => void;
  /** Set explicit pan position (x, y) */
  panTo: (x: number, y: number) => void;
  /** Reset transform back to initialScale, initialX, and initialY */
  reset: () => void;
  /** Fit given content dimensions into container viewport with optional padding */
  fitToView: (
    contentDimensions: { width: number; height: number },
    padding?: number
  ) => void;
}

/**
 * SolidJS fine-grained reactive primitive for infinite canvas pan and zoom.
 * Supports Figma-like trackpad gestures (two-finger pan, pinch zoom), mouse drag,
 * spacebar pan, wheel zoom, and coordinate transform calculations.
 */
export function createPanZoom(
  options: CreatePanZoomOptions = {}
): CreatePanZoomReturn {
  const minScale = options.minScale ?? 0.1;
  const maxScale = options.maxScale ?? 5.0;
  const initialScale = options.initialScale ?? 1.0;
  const initialX = options.initialX ?? 0;
  const initialY = options.initialY ?? 0;
  const origin = options.origin ?? "center";
  const zoomStep = options.zoomStep ?? 1.2;
  const wheelModifier = options.wheelModifier ?? "ctrl";

  const isPanEnabled = () =>
    typeof options.enablePan === "function"
      ? options.enablePan()
      : options.enablePan ?? true;

  const isZoomEnabled = () =>
    typeof options.enableZoom === "function"
      ? options.enableZoom()
      : options.enableZoom ?? true;

  const [x, setX] = createSignal(initialX);
  const [y, setY] = createSignal(initialY);
  const [scale, setScaleSignal] = createSignal(
    Math.min(Math.max(initialScale, minScale), maxScale)
  );
  const [isPanning, setIsPanning] = createSignal(false);
  const [isSpacePressed, setIsSpacePressed] = createSignal(false);
  const [containerEl, setContainerEl] = createSignal<HTMLElement | null>(null);

  // Track active pointer drag state
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let startPanX = 0;
  let startPanY = 0;
  let activePointerId: number | null = null;

  const clampScale = (val: number) => Math.min(Math.max(val, minScale), maxScale);

  const notifyChange = (newX: number, newY: number, newScale: number) => {
    options.onTransformChange?.({ x: newX, y: newY, scale: newScale });
  };

  /** Set scale focusing on a given viewport coordinate (or container center by default) */
  const setScaleAtPoint = (
    newRawScale: number,
    point?: { x: number; y: number }
  ) => {
    if (!isZoomEnabled()) return;
    const nextScale = clampScale(newRawScale);
    const currScale = scale();
    if (nextScale === currScale) return;

    const el = containerEl();
    const currX = x();
    const currY = y();

    if (origin === "center") {
      let cx = 0;
      let cy = 0;

      if (point && el) {
        const rect = el.getBoundingClientRect();
        cx = point.x - rect.width / 2;
        cy = point.y - rect.height / 2;
      }

      const worldX = (cx - currX) / currScale;
      const worldY = (cy - currY) / currScale;

      const nextX = cx - worldX * nextScale;
      const nextY = cy - worldY * nextScale;

      setScaleSignal(nextScale);
      setX(nextX);
      setY(nextY);
      notifyChange(nextX, nextY, nextScale);
    } else {
      let cx = 0;
      let cy = 0;

      if (point) {
        cx = point.x;
        cy = point.y;
      } else if (el) {
        const rect = el.getBoundingClientRect();
        cx = rect.width / 2;
        cy = rect.height / 2;
      }

      const worldX = (cx - currX) / currScale;
      const worldY = (cy - currY) / currScale;

      const nextX = cx - worldX * nextScale;
      const nextY = cy - worldY * nextScale;

      setScaleSignal(nextScale);
      setX(nextX);
      setY(nextY);
      notifyChange(nextX, nextY, nextScale);
    }
  };

  const zoomIn = (factor = zoomStep) => {
    setScaleAtPoint(scale() * factor);
  };

  const zoomOut = (factor = zoomStep) => {
    setScaleAtPoint(scale() / factor);
  };

  const setZoomPercent = (percent: number) => {
    setScaleAtPoint(percent / 100);
  };

  const panBy = (dx: number, dy: number) => {
    if (!isPanEnabled()) return;
    const nextX = x() + dx;
    const nextY = y() + dy;
    setX(nextX);
    setY(nextY);
    notifyChange(nextX, nextY, scale());
  };

  const panTo = (newX: number, newY: number) => {
    if (!isPanEnabled()) return;
    setX(newX);
    setY(newY);
    notifyChange(newX, newY, scale());
  };

  const reset = () => {
    setScaleSignal(initialScale);
    setX(initialX);
    setY(initialY);
    notifyChange(initialX, initialY, initialScale);
  };

  const fitToView = (
    contentDimensions: { width: number; height: number },
    padding = 40
  ) => {
    const el = containerEl();
    if (!el) return;

    const containerRect = el.getBoundingClientRect();
    const availableWidth = Math.max(containerRect.width - padding * 2, 100);
    const availableHeight = Math.max(containerRect.height - padding * 2, 100);

    const scaleX = availableWidth / contentDimensions.width;
    const scaleY = availableHeight / contentDimensions.height;
    const nextScale = clampScale(Math.min(scaleX, scaleY, 1.0));

    setScaleSignal(nextScale);
    setX(origin === "center" ? 0 : (containerRect.width - contentDimensions.width * nextScale) / 2);
    setY(origin === "center" ? 0 : (containerRect.height - contentDimensions.height * nextScale) / 2);
    notifyChange(x(), y(), nextScale);
  };

  // Wheel listener: handles trackpad pinch (ctrlKey wheel) or wheel zoom / two-finger pan
  const handleWheel = (e: WheelEvent) => {
    const el = containerEl();
    if (!el) return;

    const isModifierActive =
      wheelModifier === "none" ||
      (wheelModifier === "ctrl" && (e.ctrlKey || e.metaKey)) ||
      (wheelModifier === "alt" && e.altKey);

    if (isModifierActive && isZoomEnabled()) {
      e.preventDefault();

      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      // Normalize wheel delta across browsers / trackpads
      const delta = -e.deltaY;
      const zoomFactor = delta > 0 ? 1.08 : 0.92;

      setScaleAtPoint(scale() * zoomFactor, { x: cursorX, y: cursorY });
    } else if (isPanEnabled()) {
      // Two-finger trackpad or standard wheel panning
      e.preventDefault();
      panBy(-e.deltaX, -e.deltaY);
    }
  };

  // Pointer drag listeners for panning
  const handlePointerDown = (e: PointerEvent) => {
    if (!isPanEnabled()) return;

    // Pan with middle click (button 1), spacebar + left click, or left click on container canvas background
    const isMiddleClick = e.button === 1;
    const isSpaceLeftClick = isSpacePressed() && e.button === 0;
    const target = e.target as HTMLElement | null;
    // Right click and Ctrl+click open context menus, Shift+drag is left to selection tools
    const isPrimaryClick = e.button === 0 && !e.ctrlKey && !e.shiftKey;
    const isCanvasBackground =
      isPrimaryClick && (target === containerEl() || target?.hasAttribute("data-pan-surface"));

    if (isMiddleClick || isSpaceLeftClick || isCanvasBackground) {
      e.preventDefault();
      isDragging = true;
      activePointerId = e.pointerId;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      startPanX = x();
      startPanY = y();
      setIsPanning(true);

      try {
        containerEl()?.setPointerCapture(e.pointerId);
      } catch {
        // Ignored if capture fails
      }
    }
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!isDragging || activePointerId !== e.pointerId) return;
    e.preventDefault();

    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;

    const nextX = startPanX + dx;
    const nextY = startPanY + dy;

    setX(nextX);
    setY(nextY);
    notifyChange(nextX, nextY, scale());
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (activePointerId === e.pointerId) {
      isDragging = false;
      activePointerId = null;
      setIsPanning(false);

      try {
        containerEl()?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignored
      }
    }
  };

  // Spacebar tracking
  let isHovered = false;

  createEffect(() => {
    if (typeof window === "undefined") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger when user is typing in inputs or textareas
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }

      if (e.code === "Space") {
        // Prevent default browser page-scroll whenever pointer is over canvas
        if (isHovered) {
          e.preventDefault();
          if (!e.repeat) {
            setIsSpacePressed(true);
          }
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        if (isHovered) {
          e.preventDefault();
        }
        setIsSpacePressed(false);
      }
    };

    const handleWindowBlur = () => {
      setIsSpacePressed(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleWindowBlur);

    onCleanup(() => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleWindowBlur);
    });
  });

  // Attach DOM listeners to container element with non-passive wheel
  createEffect(() => {
    const el = containerEl();
    if (!el || typeof window === "undefined") return;

    const onEnter = () => {
      isHovered = true;
    };

    const onLeave = () => {
      isHovered = false;
      setIsSpacePressed(false);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    el.addEventListener("pointerdown", handlePointerDown);
    el.addEventListener("pointermove", handlePointerMove);
    el.addEventListener("pointerup", handlePointerUp);
    el.addEventListener("pointercancel", handlePointerUp);
    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointerleave", onLeave);

    onCleanup(() => {
      el.removeEventListener("wheel", handleWheel);
      el.removeEventListener("pointerdown", handlePointerDown);
      el.removeEventListener("pointermove", handlePointerMove);
      el.removeEventListener("pointerup", handlePointerUp);
      el.removeEventListener("pointercancel", handlePointerUp);
      el.removeEventListener("pointerenter", onEnter);
      el.removeEventListener("pointerleave", onLeave);
    });
  });

  const zoomPercent = () => Math.round(scale() * 100);

  const transformStyle = (): JSX.CSSProperties => {
    if (origin === "center") {
      return {
        transform: `translate3d(calc(-50% + ${x()}px), calc(-50% + ${y()}px), 0) scale(${scale()})`,
        "transform-origin": "center center",
      };
    }
    return {
      transform: `translate3d(${x()}px, ${y()}px, 0) scale(${scale()})`,
      "transform-origin": "0 0",
    };
  };

  return {
    x,
    y,
    scale,
    zoomPercent,
    isPanning,
    isSpacePressed,
    transformStyle,
    setContainerRef: (el) => setContainerEl(el ?? null),
    zoomIn,
    zoomOut,
    setScale: (newScale, point) => setScaleAtPoint(newScale, point),
    setZoomPercent,
    panBy,
    panTo,
    reset,
    fitToView,
  };
}
