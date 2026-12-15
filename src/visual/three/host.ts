// One WebGL renderer per visual page. Scenes are swapped in and out and fully disposed.
// Stops rAF completely when hidden/offscreen to save Android battery and supports low-power degradation.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { disposeObject } from "./models.ts";

export interface HostLabel {
  object: THREE.Object3D;
  text: string;
  className?: string;
  /** Height offset above the object's bounding box. */
  lift?: number;
}

export interface HostContent {
  root: THREE.Object3D;
  update?: (t: number, dt: number) => void;
  labels: HostLabel[];
  /** Objects that can be clicked; userData.pick holds the payload. */
  pickables: THREE.Object3D[];
  focus: Record<string, THREE.Object3D>;
  ground?: string | null;
  sky?: string;
  /** Distance multiplier for the overview camera. */
  zoom?: number;
  /** Direction from the target to the overview camera. */
  view?: [number, number, number];
}

export function detectLowPowerDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  return cores <= 4 || (typeof memory === "number" && memory <= 4);
}

export function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    const ok = Boolean(gl);
    (gl as WebGLRenderingContext | null)
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

export class ThreeHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  readonly controls: OrbitControls;
  private content: HostContent | undefined;
  private ground: THREE.Mesh;
  private sun: THREE.DirectionalLight;
  private labelLayer: HTMLDivElement;
  private labelNodes: { node: HTMLDivElement; label: HostLabel }[] = [];
  private frame = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastRenderTime = 0;
  private goalPos = new THREE.Vector3(6, 5, 8);
  private goalTarget = new THREE.Vector3(0, 1, 0);
  private tweening = 0;
  private resize: ResizeObserver;
  private visible = true;
  private disposed = false;
  private lowPower: boolean;
  private observer: IntersectionObserver | undefined;
  private highlighted: THREE.Object3D | undefined;
  auto = true;
  onPick: (payload: unknown) => void = () => {};
  onContextLost: () => void = () => {};

  constructor(
    private container: HTMLElement,
    options?: { lowPower?: boolean },
  ) {
    this.lowPower = options?.lowPower ?? detectLowPowerDevice();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.lowPower,
      alpha: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(
      this.lowPower ? 1 : Math.min(1.75, window.devicePixelRatio || 1),
    );
    this.renderer.shadowMap.enabled = !this.lowPower;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = "visual-webgl";
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.setAttribute(
      "aria-label",
      "3D 场景：单指拖动旋转、双指缩放、点击物体查看说明",
    );
    container.appendChild(this.renderer.domElement);

    this.labelLayer = document.createElement("div");
    this.labelLayer.className = "visual-labels";
    container.appendChild(this.labelLayer);

    this.scene.add(new THREE.HemisphereLight("#ffffff", "#7a6a55", 1.6));
    this.sun = new THREE.DirectionalLight("#ffffff", 2.2);
    this.sun.position.set(5, 9, 6);
    this.sun.castShadow = !this.lowPower;
    this.sun.shadow.mapSize.set(this.lowPower ? 512 : 1024, this.lowPower ? 512 : 1024);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -8;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 8;
    this.scene.add(this.sun);

    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(9, this.lowPower ? 24 : 48),
      new THREE.MeshStandardMaterial({ color: "#cfd8c4", roughness: 1 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = !this.lowPower;
    this.scene.add(this.ground);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = true;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 30;
    this.controls.autoRotateSpeed = 0.5;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.addEventListener("start", () => (this.tweening = 0));
    this.camera.position.copy(this.goalPos);

    this.renderer.domElement.addEventListener("pointerdown", this.down);
    this.renderer.domElement.addEventListener("pointerup", this.up);
    this.renderer.domElement.addEventListener(
      "webglcontextlost",
      this.handleContextLost,
    );
    document.addEventListener("visibilitychange", this.handleVisibility);

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(container);
    if ("IntersectionObserver" in window) {
      this.observer = new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting;
        this.syncLoopState();
      });
      this.observer.observe(container);
    }
    this.fit();
    this.syncLoopState();
  }

  setLowPower(enabled: boolean) {
    if (this.lowPower === enabled) return;
    this.lowPower = enabled;
    this.renderer.setPixelRatio(
      enabled ? 1 : Math.min(1.75, window.devicePixelRatio || 1),
    );
    this.renderer.shadowMap.enabled = !enabled;
    this.sun.castShadow = !enabled;
    this.ground.receiveShadow = !enabled;
    this.fit();
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.stopLoop();
    this.onContextLost();
  };

  private handleVisibility = () => {
    this.syncLoopState();
  };

  private syncLoopState() {
    if (this.disposed) return;
    if (this.visible && !document.hidden) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
  }

  private startLoop() {
    if (this.frame || this.disposed) return;
    this.clock.getDelta();
    this.frame = requestAnimationFrame(this.loop);
  }

  private stopLoop() {
    if (!this.frame) return;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private pressAt = { x: 0, y: 0 };
  private down = (event: PointerEvent) =>
    (this.pressAt = { x: event.clientX, y: event.clientY });
  private up = (event: PointerEvent) => {
    if (
      Math.hypot(
        event.clientX - this.pressAt.x,
        event.clientY - this.pressAt.y,
      ) > 8 ||
      !this.content
    )
      return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(pointer, this.camera);
    const hit = ray.intersectObjects(this.content.pickables, true)[0];
    let node: THREE.Object3D | null = hit?.object ?? null;
    while (node && node.userData.pick === undefined) node = node.parent;
    if (node) {
      this.highlight(node);
      this.onPick(node.userData.pick);
    }
  };

  private fit() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = width + "px";
    this.renderer.domElement.style.height = height + "px";
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Replace the scene; the previous content's GPU resources are released immediately. */
  setContent(content: HostContent) {
    this.clearContent();
    this.content = content;
    this.scene.add(content.root);
    this.scene.background = new THREE.Color(content.sky ?? "#dfe9f3");
    this.ground.visible = content.ground !== null;
    (this.ground.material as THREE.MeshStandardMaterial).color.set(
      content.ground ?? "#cfd8c4",
    );
    for (const label of content.labels) {
      if (!label.text) continue;
      const node = document.createElement("div");
      node.className = "visual-label " + (label.className ?? "");
      node.textContent = label.text;
      this.labelLayer.appendChild(node);
      this.labelNodes.push({ node, label });
    }
    this.elapsed = 0;
    this.focus(null, true, content.zoom);
  }

  clearContent() {
    if (!this.content) return;
    this.scene.remove(this.content.root);
    disposeObject(this.content.root);
    this.content = undefined;
    this.highlighted = undefined;
    this.labelNodes.forEach(({ node }) => node.remove());
    this.labelNodes = [];
  }

  /** Move the camera to frame one object, or the whole scene when id is null. */
  focus(id: string | null, immediate = false, zoom = 1) {
    if (!this.content) return;
    const target = id ? this.content.focus[id] : this.content.root;
    if (!target) return;
    const box = new THREE.Box3().setFromObject(target);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    const distance = Math.max(3, size * (id ? 1.5 : 1.15) * zoom);
    this.goalTarget.copy(center);
    this.goalPos.copy(center).add(
      new THREE.Vector3(
        ...(id ? [0.55, 0.45, 1] : (this.content.view ?? [0.55, 0.45, 1])),
      )
        .normalize()
        .multiplyScalar(distance),
    );
    this.highlight(id ? target : undefined);
    if (immediate) {
      this.camera.position.copy(this.goalPos);
      this.controls.target.copy(this.goalTarget);
      this.tweening = 0;
    } else if (this.auto) this.tweening = 1;
  }

  private highlight(object: THREE.Object3D | undefined) {
    const paint = (root: THREE.Object3D | undefined, on: boolean) =>
      root?.traverse((node) => {
        const material = (node as THREE.Mesh)
          .material as THREE.MeshStandardMaterial | undefined;
        if (material && "emissive" in material) {
          if (material.userData.baseEmissive === undefined)
            material.userData.baseEmissive = material.emissive.getHex();
          material.emissive.setHex(
            on ? 0x2a3550 : material.userData.baseEmissive,
          );
        }
      });
    paint(this.highlighted, false);
    this.highlighted = object;
    paint(object, true);
  }

  /** auto: the camera follows the narration; rotate: slow orbit while narrating. */
  setAuto(auto: boolean, rotate = auto) {
    this.auto = auto;
    this.controls.autoRotate = auto && rotate;
    if (!auto) this.tweening = 0;
  }

  private loop = (now: number) => {
    if (this.disposed || !this.visible || document.hidden) {
      this.frame = 0;
      return;
    }
    this.frame = requestAnimationFrame(this.loop);
    if (this.lowPower && now - this.lastRenderTime < 32) {
      return; // ~30 FPS cap in low-power mode to protect battery & thermals.
    }
    this.lastRenderTime = now;
    const dt = Math.min(0.1, this.clock.getDelta());
    this.elapsed += dt;
    if (this.tweening > 0) {
      const k = 1 - Math.pow(0.02, dt);
      this.camera.position.lerp(this.goalPos, k);
      this.controls.target.lerp(this.goalTarget, k);
      if (this.camera.position.distanceTo(this.goalPos) < 0.02)
        this.tweening = 0;
    }
    this.content?.update?.(this.elapsed, dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  };

  private placeLabels() {
    const width = this.container.clientWidth,
      height = this.container.clientHeight;
    const v = new THREE.Vector3();
    for (const { node, label } of this.labelNodes) {
      const box = new THREE.Box3().setFromObject(label.object);
      if (box.isEmpty() || !label.object.visible) {
        node.style.display = "none";
        continue;
      }
      v.set(
        (box.min.x + box.max.x) / 2,
        box.max.y + (label.lift ?? 0.25),
        (box.min.z + box.max.z) / 2,
      ).project(this.camera);
      const hidden = v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1;
      node.style.display = hidden ? "none" : "";
      node.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * width}px, ${((1 - v.y) / 2) * height}px)`;
    }
  }

  dispose() {
    this.disposed = true;
    this.stopLoop();
    this.clearContent();
    document.removeEventListener("visibilitychange", this.handleVisibility);
    this.resize.disconnect();
    this.observer?.disconnect();
    this.controls.dispose();
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    this.renderer.domElement.removeEventListener("pointerdown", this.down);
    this.renderer.domElement.removeEventListener("pointerup", this.up);
    this.renderer.domElement.removeEventListener(
      "webglcontextlost",
      this.handleContextLost,
    );
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }
}
