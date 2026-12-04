import { deleteProject, exportProject, listProjects, parseProject, saveProject, type ProjectData } from './projectStore';
import type { Scene } from './playtest/stageProject';
import type { AssetItem, AssetSubFolder, MediaAssetEntry } from './asset-library/assetLibraryModel';
import type { StateVariable } from './properties/stateModel';
import type { BoardComboFrame, BoardEdge, BoardNode } from './design-board/studioModel';
import type { VisualEffectType } from './asset-library/effects/visualEffectsModel';
import type { GuidanceProgressState } from './guidance/FloatingGuidance';

export interface SavedGameProject {
  id: string;
  name: string;
  updatedAt: number;
  nodes: BoardNode[];
  edges: BoardEdge[];
  comboFrames: BoardComboFrame[];
  assetFolders: AssetSubFolder[];
  assetItems: AssetItem[];
  mediaAssets?: MediaAssetEntry[];
  globalVariables: StateVariable[];
  unlockedVisualEffects: VisualEffectType[];
  /** Optional player-authored "North Star" game feeling / experience goal */
  gameFeeling?: string;
  /** Saved step-by-step interactive tutorial progress */
  guidanceProgress?: GuidanceProgressState;
  scenes?: Scene[];
}

const STORAGE_PROJECTS_KEY = 'tinker550_saved_projects_v1';
const STORAGE_ACTIVE_ID_KEY = 'tinker550_active_project_id_v1';

export function createNewProjectId(): string {
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function readLegacyProjects(): SavedGameProject[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p): p is SavedGameProject => Boolean(p && typeof p.id === 'string'))
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  } catch {
    return [];
  }
}


const storedProjects = new Map<string, SavedGameProject>();
const removedProjects = new Set<string>();
let writes = Promise.resolve();

export function toProjectData(project: SavedGameProject): ProjectData {
  const { assetItems, assetFolders, globalVariables, ...rest } = project;
  return { ...rest, version: 1, assets: assetItems, folders: assetFolders, variables: globalVariables };
}

export function toSavedProject(project: ProjectData): SavedGameProject {
  const { assets, folders, variables, version: _version, ...rest } = project;
  return { ...rest, assetItems: assets, assetFolders: folders, globalVariables: variables,
    unlockedVisualEffects: project.unlockedVisualEffects ?? [] };
}

export function loadSavedProjects(): SavedGameProject[] {
  const entries = new Map(readLegacyProjects().map(project => [project.id, project]));
  for (const [id, project] of storedProjects) entries.set(id, project);
  return [...entries.values()].filter(project => !removedProjects.has(project.id))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function refreshSavedProjects() {
  const read = writes.then(async () => {
    const projects = await listProjects();
    storedProjects.clear();
    for (const project of projects) storedProjects.set(project.id, toSavedProject(project));
    return loadSavedProjects();
  });
  writes = read.then(() => {}, () => {});
  return read;
}

export async function saveGameProject(project: SavedGameProject): Promise<SavedGameProject[]> {
  const saved = { ...project, updatedAt: Date.now() };
  const change = writes.then(async () => {
    await saveProject(toProjectData(saved));
    removedProjects.delete(project.id);
    storedProjects.set(project.id, saved);
    return loadSavedProjects();
  });
  writes = change.then(() => {}, () => {});
  return change;
}

export async function deleteSavedProject(id: string): Promise<SavedGameProject[]> {
  const change = writes.then(async () => {
    const legacy = readLegacyProjects();
    if (legacy.some(project => project.id === id)) {
      window.localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(legacy.filter(project => project.id !== id)));
    }
    await deleteProject(id);
    storedProjects.delete(id);
    removedProjects.add(id);
    if (loadActiveProjectId() === id) setActiveProjectId(null);
    return loadSavedProjects();
  });
  writes = change.then(() => {}, () => {});
  return change;
}

export async function importSavedProject(file: File) {
  const project = toSavedProject(parseProject(await file.text()));
  await saveGameProject(project);
  return project;
}

export function exportSavedProject(project: SavedGameProject) {
  exportProject(toProjectData(project));
}

export function loadActiveProjectId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function setActiveProjectId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) {
      window.localStorage.setItem(STORAGE_ACTIVE_ID_KEY, id);
    } else {
      window.localStorage.removeItem(STORAGE_ACTIVE_ID_KEY);
    }
  } catch {
    // ignore
  }
}
