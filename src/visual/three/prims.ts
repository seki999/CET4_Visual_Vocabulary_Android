// Shared primitives for the procedural model builders.
import * as THREE from "three";

export interface ModelState {
  /** Action of the current beat when it applies to this model, else undefined. */
  action?: string;
  /** Seconds since the beat started. */
  bt: number;
  /** Seconds since the scene started. */
  t: number;
  focused: boolean;
}
export interface Model {
  object: THREE.Object3D;
  update?: (state: ModelState) => void;
}
export type Options = Record<string, string | number | boolean>;
export type Builder = (options: Options) => Model;

export const std = (color: string | number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...extra });
export const metal = (color: string | number) => std(color, { metalness: 0.85, roughness: 0.25 });
export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
export const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
export const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 16) =>
  mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
export const ball = (r: number, mat: THREE.Material, x = 0, y = 0, z = 0) => mesh(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z);
export const cone = (r: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 14) => mesh(new THREE.ConeGeometry(r, h, seg), mat, x, y, z);
export const group = (...children: THREE.Object3D[]) => {
  const g = new THREE.Group();
  children.forEach((c) => g.add(c));
  return g;
};
/** Deterministic pseudo random so scenes look the same each time. */
export function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
export const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export function count(options: Options, fallback: number) {
  return Math.max(1, Math.min(60, Number(options.count ?? fallback)));
}
/** Simple particle cloud used for steam, scent, sparks and seeds. */
export function particles(n: number, color: string, size = 0.08) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.9, depthWrite: false }));
  points.frustumCulled = false;
  return points;
}
export function setParticles(points: THREE.Points, fn: (i: number) => [number, number, number]) {
  const attr = points.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < attr.count; i++) attr.setXYZ(i, ...fn(i));
  attr.needsUpdate = true;
}

