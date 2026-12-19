import React, { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GestureResponderEvent, LayoutChangeEvent, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { ExpoWebGLRenderingContext, GLView } from "expo-gl";
import * as THREE from "three";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { SegmentedControl } from "@/components/SegmentedControl";
import { useBodyGestureLock } from "./useBodyGestureLock";
import { useBodyVariant } from "./useBodyVariant";
import {
  BodyVariant,
  BODY_COLOR,
  BODY_MESH_KEY,
  clampPitch,
  clampTargetY,
  clampZoom,
  decodeMesh,
  isTap,
  MIN_ZOOM,
  MODEL_HEIGHT,
  MODEL_MUSCLE_CODES,
  MUSCLE_COLOR,
} from "./bodyModel";

// GYM-189: three.js emissive color meaning "no glow" (black adds no light), not a theme color.
const NO_GLOW = "#000000";

// Interactive 3D muscle model (tools/body-model/v2, built in Blender). One finger rotates the
// body, two fingers pinch to zoom and drag to move the view, a tap selects the whole muscle group
// under the finger (both sides, the entire zone). Rendering is on demand (after a gesture or a
// color change), never a continuous loop, so it costs almost no battery while nothing moves.

export type Facing = "front" | "back";

interface SceneState {
  gl: ExpoWebGLRenderingContext;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  root: THREE.Group;
  meshes: Record<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>;
  baseDistance: number;
}

const FOV = 28;
const PIVOT_Y = MODEL_HEIGHT / 2;

interface GestureState {
  mode: "idle" | "rotate" | "pinch";
  multiTouch: boolean;
  startYaw: number;
  startPitch: number;
  startDistance: number;
  startZoom: number;
  startMid: { x: number; y: number };
  startTarget: { x: number; y: number };
}

function touchPair(event: GestureResponderEvent) {
  const [a, b] = event.nativeEvent.touches;
  return {
    distance: Math.max(1, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)),
    mid: { x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2 },
  };
}

export function Body3DView({
  colors,
  selectedCode,
  onSelect,
  onPressMuscle,
  height = 380,
  facing: facingProp,
  onFacingChange,
  showFacingControl = true,
  showHint = true,
  zoomable = true,
  overlay,
  neutralColor,
  bodyColor,
  selectionColor,
  variant: variantProp,
}: {
  /** Fill color per muscle code; muscles not listed use neutralColor. */
  colors: Record<string, string>;
  /** Highlighted muscle (glow), for screens that show one muscle's details. */
  selectedCode?: string | null;
  /** Toggle-style selection: tapping the selected muscle again sends null. */
  onSelect?: (code: string | null) => void;
  /** Raw tap: the muscle zone under the finger (null on the neutral body or empty space). */
  onPressMuscle?: (code: string | null) => void;
  height?: number;
  /** Controlled facing (front/back). Without it the view keeps its own. */
  facing?: Facing;
  onFacingChange?: (facing: Facing) => void;
  showFacingControl?: boolean;
  showHint?: boolean;
  zoomable?: boolean;
  /** Drawn over the canvas (legend...), never intercepts touches. */
  overlay?: ReactNode;
  neutralColor?: string;
  bodyColor?: string;
  selectionColor?: string;
  /** Mannequin to draw. Without it, the one of the signed-in person (sex answer, then choice in Profil). */
  variant?: BodyVariant;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const autoVariant = useBodyVariant();
  const variant = variantProp ?? autoVariant;
  const sceneRef = useRef<SceneState | null>(null);
  const yaw = useRef(facingProp === "back" ? Math.PI : 0);
  const pitch = useRef(0);
  const zoom = useRef(MIN_ZOOM);
  const target = useRef({ x: 0, y: PIVOT_Y });
  const gesture = useRef<GestureState>({
    mode: "idle",
    multiTouch: false,
    startYaw: 0,
    startPitch: 0,
    startDistance: 1,
    startZoom: MIN_ZOOM,
    startMid: { x: 0, y: 0 },
    startTarget: { x: 0, y: PIVOT_Y },
  });
  const layout = useRef({ width: 1, height: 1 });
  const [ownFacing, setOwnFacing] = useState<Facing>(facingProp ?? "front");
  const [zoomed, setZoomed] = useState(false);
  const [glError, setGlError] = useState(false);
  const facing = facingProp ?? ownFacing;
  const lockGestures = useBodyGestureLock((state) => state.lock);
  const unlockGestures = useBodyGestureLock((state) => state.unlock);

  // Never leave the screen's scroll and tab swipe disabled if the view goes away mid-touch.
  useEffect(() => () => unlockGestures(), [unlockGestures]);

  const neutral = neutralColor ?? MUSCLE_COLOR;
  const body = bodyColor ?? BODY_COLOR;
  const selection = selectionColor ?? tokens.accent;

  const render = useCallback(() => {
    const state = sceneRef.current;
    if (!state) return;
    state.root.rotation.set(pitch.current, yaw.current, 0);
    const distance = state.baseDistance / zoom.current;
    state.camera.position.set(target.current.x, target.current.y, distance);
    state.camera.lookAt(target.current.x, target.current.y, 0);
    state.renderer.render(state.scene, state.camera);
    state.gl.endFrameEXP();
  }, []);

  const applyColors = useCallback(() => {
    const state = sceneRef.current;
    if (!state) return;
    for (const [code, mesh] of Object.entries(state.meshes)) {
      if (code === BODY_MESH_KEY) {
        mesh.material.color.set(body);
        continue;
      }
      mesh.material.color.set(colors[code] ?? neutral);
      mesh.material.emissive.set(code === selectedCode ? selection : NO_GLOW);
      mesh.material.emissiveIntensity = code === selectedCode ? 0.25 : 0;
    }
  }, [body, colors, neutral, selectedCode, selection]);

  useEffect(() => {
    applyColors();
    render();
  }, [applyColors, render]);

  // Controlled facing: the segmented control (or a parent) turns the body.
  useEffect(() => {
    if (!facingProp) return;
    const wanted = facingProp === "front" ? 0 : Math.PI;
    const normalized = ((yaw.current % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const current: Facing = normalized > Math.PI / 2 && normalized < (3 * Math.PI) / 2 ? "back" : "front";
    if (current !== facingProp) {
      yaw.current = wanted;
      pitch.current = 0;
      render();
    }
  }, [facingProp, render]);

  useEffect(
    () => () => {
      const state = sceneRef.current;
      if (!state) return;
      for (const mesh of Object.values(state.meshes)) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      state.renderer.dispose();
      sceneRef.current = null;
    },
    [],
  );

  // Ensure the body is visible immediately after the GL context is ready,
  // instead of waiting for the first user interaction.
  useEffect(() => {
    if (sceneRef.current) {
      applyColors();
      render();
    }
  }, [applyColors, render]);

  const onContextCreate = useCallback(
    (gl: ExpoWebGLRenderingContext) => {
      const width = gl.drawingBufferWidth;
      const heightPx = gl.drawingBufferHeight;
      // three.js only needs a canvas-like object here: expo-gl gives the context directly.
      const canvas = {
        width,
        height: heightPx,
        style: {},
        clientHeight: heightPx,
        addEventListener: () => {},
        removeEventListener: () => {},
        getContext: () => gl,
      } as unknown as HTMLCanvasElement;
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = createRenderer(canvas, gl);
      } catch (error) {
        console.warn("[Body3DView] WebGL renderer could not be created", error);
        setGlError(true);
        return;
      }
      renderer.setSize(width, heightPx, false);
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.5));
      const key = new THREE.DirectionalLight(0xffffff, 1.3);
      key.position.set(1.5, 2.5, 3);
      scene.add(key);
      const back = new THREE.DirectionalLight(0xffffff, 0.9);
      back.position.set(-1.5, 2.2, -3);
      scene.add(back);

      const aspect = width / heightPx;
      const halfFov = THREE.MathUtils.degToRad(FOV / 2);
      // Whole body in frame at zoom 1: height of the model, or the arm span on a narrow view.
      const baseDistance = Math.max((MODEL_HEIGHT * 0.56) / Math.tan(halfFov), 0.62 / (Math.tan(halfFov) * aspect));
      const camera = new THREE.PerspectiveCamera(FOV, aspect, 0.05, 20);

      // The model's feet sit at y = 0: pivot around the hips so it turns on itself.
      const root = new THREE.Group();
      root.position.set(0, PIVOT_Y, 0);
      const pivot = new THREE.Group();
      pivot.position.set(0, -PIVOT_Y, 0);
      root.add(pivot);
      scene.add(root);

      const meshes: SceneState["meshes"] = {};
      for (const code of [BODY_MESH_KEY, ...MODEL_MUSCLE_CODES]) {
        const decoded = decodeMesh(code, variant);
        if (!decoded) continue;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(decoded.positions, 3));
        geometry.setAttribute("normal", new THREE.BufferAttribute(decoded.normals, 3));
        geometry.setAttribute("color", new THREE.BufferAttribute(decoded.shade, 3));
        geometry.setIndex(new THREE.BufferAttribute(decoded.indices, 1));
        geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
        mesh.name = code;
        pivot.add(mesh);
        meshes[code] = mesh;
      }

      sceneRef.current = { gl, renderer, scene, camera, root, meshes, baseDistance };
      applyColors();
      render();
    },
    [applyColors, render, variant],
  );

  const pickMuscle = useCallback((x: number, y: number): string | null => {
    const state = sceneRef.current;
    if (!state) return null;
    const pointer = new THREE.Vector2((x / layout.current.width) * 2 - 1, -(y / layout.current.height) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, state.camera);
    const hit = raycaster.intersectObjects(Object.values(state.meshes), false)[0];
    if (!hit || hit.object.name === BODY_MESH_KEY) return null;
    return hit.object.name;
  }, []);

  const updateFacing = useCallback(() => {
    const normalized = ((yaw.current % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const next: Facing = normalized > Math.PI / 2 && normalized < (3 * Math.PI) / 2 ? "back" : "front";
    setOwnFacing(next);
    if (next !== facing) onFacingChange?.(next);
  }, [facing, onFacingChange]);

  /** Meters of the scene covered by one screen point, at the current zoom. */
  const metersPerPoint = () => {
    const state = sceneRef.current;
    if (!state) return 0;
    const distance = state.baseDistance / zoom.current;
    return (2 * distance * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / layout.current.height;
  };

  const startPinch = (event: GestureResponderEvent) => {
    const { distance, mid } = touchPair(event);
    const g = gesture.current;
    g.mode = "pinch";
    g.multiTouch = true;
    g.startDistance = distance;
    g.startZoom = zoom.current;
    g.startMid = mid;
    g.startTarget = { ...target.current };
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Keep the gesture: a parent ScrollView must not steal a rotation or a pinch.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const g = gesture.current;
          g.mode = "rotate";
          g.multiTouch = false;
          g.startYaw = yaw.current;
          g.startPitch = pitch.current;
          if (zoomable && event.nativeEvent.touches.length >= 2) startPinch(event);
        },
        onPanResponderMove: (event, state) => {
          const g = gesture.current;
          const touches = event.nativeEvent.touches.length;
          if (zoomable && touches >= 2) {
            if (g.mode !== "pinch") startPinch(event);
            const { distance, mid } = touchPair(event);
            zoom.current = clampZoom((g.startZoom * distance) / g.startDistance);
            const scale = metersPerPoint();
            target.current = {
              x: Math.max(-0.7, Math.min(0.7, g.startTarget.x - (mid.x - g.startMid.x) * scale)),
              y: clampTargetY(g.startTarget.y + (mid.y - g.startMid.y) * scale, zoom.current),
            };
            if (zoom.current <= MIN_ZOOM + 1e-3) target.current.x = 0;
            render();
          } else if (g.mode === "rotate") {
            yaw.current = g.startYaw + state.dx * 0.012;
            pitch.current = clampPitch(g.startPitch + state.dy * 0.006);
            render();
          }
          // After a pinch, the finger left on screen does nothing until release (no jump).
        },
        onPanResponderRelease: (event, state) => {
          const g = gesture.current;
          if (!g.multiTouch && isTap(state.dx, state.dy)) {
            const code = pickMuscle(event.nativeEvent.locationX, event.nativeEvent.locationY);
            onPressMuscle?.(code);
            if (onSelect && code) onSelect(code === selectedCode ? null : code);
          } else if (g.mode === "rotate") {
            updateFacing();
          }
          g.mode = "idle";
          setZoomed(zoom.current > MIN_ZOOM + 0.02);
          unlockGestures();
        },
        onPanResponderTerminate: () => {
          gesture.current.mode = "idle";
          unlockGestures();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onPressMuscle, onSelect, pickMuscle, render, selectedCode, unlockGestures, updateFacing, zoomable],
  );

  const resetView = () => {
    zoom.current = MIN_ZOOM;
    target.current = { x: 0, y: PIVOT_Y };
    pitch.current = 0;
    setZoomed(false);
    render();
  };

  const turnTo = (next: Facing) => {
    setOwnFacing(next);
    onFacingChange?.(next);
    yaw.current = next === "front" ? 0 : Math.PI;
    pitch.current = 0;
    render();
  };

  const onLayout = (event: LayoutChangeEvent) => {
    layout.current = { width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height };
  };

  return (
    <View>
      {showFacingControl && (
        <SegmentedControl
          options={[
            { value: "front" as Facing, label: t("exercises.bodyMapFront") },
            { value: "back" as Facing, label: t("exercises.bodyMapBack") },
          ]}
          value={facing}
          onChange={turnTo}
        />
      )}
      <View
        style={[styles.canvas, { height, backgroundColor: tokens.surface, marginTop: showFacingControl ? spacing.sm : 0 }]}
        onLayout={onLayout}
        // Lock as soon as the finger lands, before the parent ScrollView or the tab pager
        // recognizes a pan; release when the last finger leaves.
        onTouchStart={lockGestures}
        onTouchEnd={(event) => {
          if (event.nativeEvent.touches.length === 0) unlockGestures();
        }}
        onTouchCancel={unlockGestures}
        {...panResponder.panHandlers}>
        {/* A new GL context per mannequin: switching rebuilds the scene with the other model. */}
        <GLView key={variant} style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
        {overlay && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {overlay}
          </View>
        )}
        {zoomed && (
          <Pressable
            onPress={resetView}
            accessibilityRole="button"
            accessibilityLabel={t("body3d.resetView")}
            hitSlop={8}
            style={[styles.resetButton, { backgroundColor: tokens.surfaceSecondary }]}>
            <Ionicons name="scan-outline" size={18} color={tokens.textPrimary} />
          </Pressable>
        )}
        {glError && (
          <View style={styles.errorBox}>
            <Text style={[styles.hint, { color: tokens.textSecondary }]}>{t("body3d.unavailable")}</Text>
          </View>
        )}
      </View>
      {showHint && (
        <Text style={[styles.hint, { color: tokens.textTertiary }]}>{t(zoomable ? "body3d.hintZoom" : "body3d.hint")}</Text>
      )}
    </View>
  );
}

/**
 * expo-gl makes WebGL2RenderingContext extend WebGLRenderingContext (like the browser spec), so
 * three.js r163+ sees `gl instanceof WebGLRenderingContext` as true and throws "WebGL 1 is not
 * supported", leaving the GLView empty. The context really is WebGL2 (GLES3), so the global is
 * hidden only for the duration of the constructor, the one place three.js runs that check.
 */
function createRenderer(canvas: HTMLCanvasElement, gl: ExpoWebGLRenderingContext): THREE.WebGLRenderer {
  const scope = globalThis as { WebGLRenderingContext?: unknown };
  const saved = scope.WebGLRenderingContext;
  scope.WebGLRenderingContext = undefined;
  try {
    return new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true });
  } finally {
    scope.WebGLRenderingContext = saved;
  }
}

const styles = StyleSheet.create({
  canvas: { borderRadius: radius.md, overflow: "hidden" },
  errorBox: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", padding: spacing.lg },
  hint: { ...typography.caption, textAlign: "center", marginTop: spacing.sm },
  resetButton: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
