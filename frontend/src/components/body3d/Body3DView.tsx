import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LayoutChangeEvent, PanResponder, StyleSheet, Text, View } from "react-native";
import { ExpoWebGLRenderingContext, GLView } from "expo-gl";
import * as THREE from "three";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { SegmentedControl } from "@/components/SegmentedControl";
import { BODY_MESH_KEY, clampPitch, decodeMesh, isTap, MODEL_MUSCLE_CODES } from "./bodyModel";

// KAN-71: interactive 3D muscle model (Blender model, see tools/body-model). Drag to rotate,
// tap a muscle to select it. Rendering is on demand (after a rotation or a color change), never
// a continuous loop, to keep the battery cost close to zero when nothing moves.

type Facing = "front" | "back";

interface SceneState {
  gl: ExpoWebGLRenderingContext;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  root: THREE.Group;
  meshes: Record<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>;
}

export function Body3DView({
  colors,
  selectedCode,
  onSelect,
  height = 380,
  neutralColor,
  bodyColor,
  selectionColor,
}: {
  /** Fill color per muscle code; muscles not listed use neutralColor. */
  colors: Record<string, string>;
  selectedCode?: string | null;
  onSelect?: (code: string | null) => void;
  height?: number;
  neutralColor?: string;
  bodyColor?: string;
  selectionColor?: string;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const sceneRef = useRef<SceneState | null>(null);
  const yaw = useRef(0);
  const pitch = useRef(0);
  const gestureStart = useRef({ yaw: 0, pitch: 0 });
  const layout = useRef({ width: 1, height: 1 });
  const [facing, setFacing] = useState<Facing>("front");

  const neutral = neutralColor ?? "#8e8e93";
  const body = bodyColor ?? "#4a4a4e";
  const selection = selectionColor ?? tokens.accent;

  const render = useCallback(() => {
    const state = sceneRef.current;
    if (!state) return;
    state.root.rotation.set(pitch.current, yaw.current, 0);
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
      mesh.material.color.set(code === selectedCode ? selection : colors[code] ?? neutral);
      mesh.material.emissive.set(code === selectedCode ? selection : "#000000");
      mesh.material.emissiveIntensity = code === selectedCode ? 0.25 : 0;
    }
  }, [body, colors, neutral, selectedCode, selection]);

  useEffect(() => {
    applyColors();
    render();
  }, [applyColors, render]);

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
      const renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGLRenderingContext, antialias: true });
      renderer.setSize(width, heightPx, false);
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.6));
      const key = new THREE.DirectionalLight(0xffffff, 1.4);
      key.position.set(1.5, 2.5, 3);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xffffff, 0.6);
      rim.position.set(-2, 1, -3);
      scene.add(rim);

      const camera = new THREE.PerspectiveCamera(28, width / heightPx, 0.1, 20);
      camera.position.set(0, 0.92, 4.1);
      camera.lookAt(0, 0.88, 0);

      // The model's feet sit at y = 0: pivot around the hips so it turns on itself.
      const root = new THREE.Group();
      root.position.set(0, 0.88, 0);
      const pivot = new THREE.Group();
      pivot.position.set(0, -0.88, 0);
      root.add(pivot);
      scene.add(root);

      const meshes: SceneState["meshes"] = {};
      for (const code of [BODY_MESH_KEY, ...MODEL_MUSCLE_CODES]) {
        const decoded = decodeMesh(code);
        if (!decoded) continue;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(decoded.positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(decoded.indices, 1));
        geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial());
        mesh.name = code;
        pivot.add(mesh);
        meshes[code] = mesh;
      }

      sceneRef.current = { gl, renderer, scene, camera, root, meshes };
      applyColors();
      render();
    },
    [applyColors, render],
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

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Keep the gesture: a parent ScrollView must not steal a horizontal rotation.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          gestureStart.current = { yaw: yaw.current, pitch: pitch.current };
        },
        onPanResponderMove: (_, gesture) => {
          yaw.current = gestureStart.current.yaw + gesture.dx * 0.012;
          pitch.current = clampPitch(gestureStart.current.pitch + gesture.dy * 0.006);
          render();
        },
        onPanResponderRelease: (event, gesture) => {
          if (isTap(gesture.dx, gesture.dy)) {
            const code = pickMuscle(event.nativeEvent.locationX, event.nativeEvent.locationY);
            onSelect?.(code === selectedCode ? null : code);
          } else {
            const normalized = ((yaw.current % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
            setFacing(normalized > Math.PI / 2 && normalized < (3 * Math.PI) / 2 ? "back" : "front");
          }
        },
      }),
    [onSelect, pickMuscle, render, selectedCode],
  );

  const turnTo = (next: Facing) => {
    setFacing(next);
    yaw.current = next === "front" ? 0 : Math.PI;
    pitch.current = 0;
    render();
  };

  const onLayout = (event: LayoutChangeEvent) => {
    layout.current = { width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height };
  };

  return (
    <View>
      <SegmentedControl
        options={[
          { value: "front" as Facing, label: t("exercises.bodyMapFront") },
          { value: "back" as Facing, label: t("exercises.bodyMapBack") },
        ]}
        value={facing}
        onChange={turnTo}
      />
      <View style={[styles.canvas, { height, backgroundColor: tokens.surface }]} onLayout={onLayout} {...panResponder.panHandlers}>
        <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
      </View>
      <Text style={[styles.hint, { color: tokens.textTertiary }]}>{t("body3d.hint")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { marginTop: spacing.sm, borderRadius: 16, overflow: "hidden" },
  hint: { ...typography.caption, textAlign: "center", marginTop: spacing.sm },
});
