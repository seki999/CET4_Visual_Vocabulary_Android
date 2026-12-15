// Template registry: maps every TemplateId to its renderer type and display name.
import type { ComponentType } from "react";
import { Abstract, Collocation, Flow, Homophone, Morph, Polysemy, Relations, type TemplateProps } from "./templates.tsx";
import type { SceneSpec, TemplateId } from "./types.ts";

export interface TemplateEntry {
  id: TemplateId;
  zh: string;
  /** "three" scenes are drawn by the shared WebGL host; "dom" ones by a React component. */
  renderer: "three" | "dom" | "page";
  component?: ComponentType<TemplateProps<any>>;
}

const registry = new Map<TemplateId, TemplateEntry>();
export function registerTemplate(entry: TemplateEntry) {
  registry.set(entry.id, entry);
}
export function templateFor(id: TemplateId) {
  const entry = registry.get(id);
  if (!entry) throw new Error("Template not registered: " + id);
  return entry;
}
export function registeredTemplates() {
  return [...registry.values()];
}
export const isThree = (scene: SceneSpec) => templateFor(scene.template).renderer === "three";

registerTemplate({ id: "morph", zh: "构词拆解与重组", renderer: "dom", component: Morph });
registerTemplate({ id: "tree3d", zh: "3D 词根生长树", renderer: "three" });
registerTemplate({ id: "flow", zh: "拼写与词形变化流程", renderer: "dom", component: Flow });
registerTemplate({ id: "polysemy", zh: "多义词分支", renderer: "dom", component: Polysemy });
registerTemplate({ id: "homophone", zh: "同音与读音对比", renderer: "dom", component: Homophone });
// Drawn in 3D around the word's own object; the D3 graph is the fallback without WebGL.
registerTemplate({ id: "relations", zh: "近反义 3D 关系图", renderer: "three", component: Relations });
registerTemplate({ id: "object3d", zh: "3D 实体场景", renderer: "three" });
registerTemplate({ id: "action3d", zh: "3D 动作场景", renderer: "three" });
registerTemplate({ id: "abstract", zh: "抽象概念动画", renderer: "dom", component: Abstract });
registerTemplate({ id: "collocation", zh: "搭配与例句情景", renderer: "dom", component: Collocation });
registerTemplate({ id: "palace", zh: "3D 记忆宫殿", renderer: "page" });
registerTemplate({ id: "quiz", zh: "记忆测试", renderer: "page" });
