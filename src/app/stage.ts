import type { OutfitId, SceneState } from '../contracts';

/** New install seed: 16 random bytes as lowercase hex (ARCHITECTURE §4). */
export function generateInstallSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** True when the stage must be redrawn: scene, location, lighting or pose changed (ARCHITECTURE §4). */
export function sceneChanged(previous: SceneState | null, next: SceneState): boolean {
  return (
    previous === null ||
    previous.scene !== next.scene ||
    previous.location !== next.location ||
    previous.lighting !== next.lighting ||
    previous.pose !== next.pose
  );
}

/** Keeps the stage test hooks current (ARCHITECTURE §5.1). */
export function setStageHooks(stage: HTMLElement, state: SceneState, outfit: OutfitId): void {
  stage.dataset.scene = state.scene;
  stage.dataset.location = state.location;
  stage.dataset.lighting = state.lighting;
  stage.dataset.pose = state.pose;
  stage.dataset.outfit = outfit;
}
