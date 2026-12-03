import type { Tab, TabGroup } from '../../../../../../shared/workspace-layout/tab-groups/tab-types'
import type { useAppStore } from '@/store'
import type { WorktreeRuntimeOwnerState } from '@/lib/workspace/ownership/worktree-runtime-owner-state'
import {
  sameStructuredAgentSessionOwnerInputs,
  snapshotStructuredAgentSessionOwnerInputs,
  structuredAgentSessionOwnerForTab
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { isStructuredTab } from '../../../../../../shared/agent-session/view/structured-agent-session-tab'
import type {
  ShownNativeChatSurfaceEntry,
  StructuredAgentSessionTab
} from './native-chat-surface-slots'

const EMPTY_UNIFIED_TABS: readonly Tab[] = []
const EMPTY_GROUPS: readonly TabGroup[] = []

function isStructuredAgentSessionTab(tab: Tab): tab is StructuredAgentSessionTab {
  return isStructuredTab(tab) && Boolean(tab.agentSessionAgent)
}

function resolveShownEntries(
  state: ReturnType<typeof useAppStore.getState>,
  worktreeId: string,
  unifiedTabs: readonly Tab[],
  groups: readonly TabGroup[],
  activeGroupId: string | undefined,
  options: {
    isActive: boolean
    isWorktreeFocused: boolean
    preparingHandoff: boolean
    handoffId: string | null
  },
  hintIndexes?: ReadonlyMap<string, number>
): {
  entries: ShownNativeChatSurfaceEntry[]
  needsOwnerInputs: boolean
  tabIndexes: Map<string, number>
} {
  const tabIndexes = new Map<string, number>()
  if (unifiedTabs.length === 0 || groups.length === 0) {
    return { entries: [], needsOwnerInputs: false, tabIndexes }
  }
  const wantedTabIds = new Set<string>()
  for (const group of groups) {
    if (group.activeTabId) {
      wantedTabIds.add(group.activeTabId)
    }
  }
  if (wantedTabIds.size === 0) {
    return { entries: [], needsOwnerInputs: false, tabIndexes }
  }
  const tabById = new Map<string, StructuredAgentSessionTab>()
  if (hintIndexes && hintIndexes.size > 0) {
    for (const tabId of wantedTabIds) {
      const hint = hintIndexes.get(tabId)
      if (hint === undefined || hint >= unifiedTabs.length) {
        continue
      }
      const candidate = unifiedTabs[hint]
      if (candidate?.id !== tabId) {
        continue
      }
      tabIndexes.set(tabId, hint)
      if (isStructuredAgentSessionTab(candidate)) {
        tabById.set(tabId, candidate)
      }
      wantedTabIds.delete(tabId)
    }
  }
  if (wantedTabIds.size > 0) {
    for (let index = 0; index < unifiedTabs.length; index += 1) {
      const tab = unifiedTabs[index]!
      if (!wantedTabIds.has(tab.id)) {
        continue
      }
      tabIndexes.set(tab.id, index)
      if (isStructuredAgentSessionTab(tab)) {
        tabById.set(tab.id, tab)
      }
      wantedTabIds.delete(tab.id)
      if (wantedTabIds.size === 0) {
        break
      }
    }
  }
  if (tabById.size === 0) {
    return { entries: [], needsOwnerInputs: false, tabIndexes }
  }
  const entries: ShownNativeChatSurfaceEntry[] = []
  const hasSplitGroups = groups.length > 1
  let needsOwnerInputs = false
  for (const group of groups) {
    if (!group.activeTabId) {
      continue
    }
    const tab = tabById.get(group.activeTabId)
    if (!tab) {
      continue
    }
    if (!tab.executionHostId) {
      needsOwnerInputs = true
    }
    const owner = structuredAgentSessionOwnerForTab(state, tab)
    if (!owner) {
      continue
    }
    entries.push({
      worktreeId,
      tab,
      groupId: group.id,
      owner,
      isActive: options.isActive,
      isWorktreeFocused: options.isWorktreeFocused,
      isFocusedGroup: options.isActive && group.id === activeGroupId,
      preparingHandoff: options.preparingHandoff,
      hasSplitGroups,
      handoffId: options.handoffId
    })
  }
  return { entries, needsOwnerInputs, tabIndexes }
}

function sameEntry(a: ShownNativeChatSurfaceEntry, b: ShownNativeChatSurfaceEntry): boolean {
  return (
    a.worktreeId === b.worktreeId &&
    a.tab === b.tab &&
    a.groupId === b.groupId &&
    a.owner === b.owner &&
    a.isActive === b.isActive &&
    a.isWorktreeFocused === b.isWorktreeFocused &&
    a.isFocusedGroup === b.isFocusedGroup &&
    a.preparingHandoff === b.preparingHandoff &&
    a.hasSplitGroups === b.hasSplitGroups &&
    a.handoffId === b.handoffId
  )
}

export function sameNativeChatSurfaceEntries(
  a: readonly ShownNativeChatSurfaceEntry[],
  b: readonly ShownNativeChatSurfaceEntry[]
): boolean {
  return a.length === b.length && a.every((entry, index) => sameEntry(entry, b[index]!))
}

const EMPTY_ENTRIES: readonly ShownNativeChatSurfaceEntry[] = []

type WorkspaceSurfaceInputs = {
  worktreeId: string
  tabs: readonly Tab[]
  groups: readonly TabGroup[]
  activeGroupId: string | undefined
  isActive: boolean
  isWorktreeFocused: boolean
  preparingHandoff: boolean
  handoffId: string | null
}

type CachedWorkspaceSurfaceInputs = WorkspaceSurfaceInputs & {
  tabIndexes: ReadonlyMap<string, number>
}

function sameWorkspaceInputs(a: WorkspaceSurfaceInputs, b: WorkspaceSurfaceInputs): boolean {
  return (
    a.worktreeId === b.worktreeId &&
    a.tabs === b.tabs &&
    a.groups === b.groups &&
    a.activeGroupId === b.activeGroupId &&
    a.isActive === b.isActive &&
    a.isWorktreeFocused === b.isWorktreeFocused &&
    a.preparingHandoff === b.preparingHandoff &&
    a.handoffId === b.handoffId
  )
}

/** Keyed slice references keep unrelated store writes from traversing workspace tabs. */
export function createNativeChatSurfaceEntriesSelector(): (
  state: ReturnType<typeof useAppStore.getState>,
  activeWorktreeId: string | null,
  isTerminalViewActive: boolean,
  visibleWorktreeIds?: readonly string[]
) => readonly ShownNativeChatSurfaceEntry[] {
  let cached: {
    workspaces: readonly CachedWorkspaceSurfaceInputs[]
    needsOwnerInputs: boolean
    ownerInputs: WorktreeRuntimeOwnerState | null
    entries: readonly ShownNativeChatSurfaceEntry[]
  } | null = null

  return (state, activeWorktreeId, isTerminalViewActive, visibleWorktreeIds) => {
    if (!isTerminalViewActive) {
      cached = null
      return EMPTY_ENTRIES
    }
    const visibleIds = new Set(visibleWorktreeIds ?? (activeWorktreeId ? [activeWorktreeId] : []))
    const pendingId = state.activePendingCreationId ?? null
    const pending = pendingId ? state.pendingWorktreeCreations[pendingId] : undefined
    const handoffWorktreeId =
      pending?.chatInputHandedOff && pending.worktreeId ? pending.worktreeId : null
    const worktreeIds = [...visibleIds]
    if (handoffWorktreeId && !visibleIds.has(handoffWorktreeId)) {
      worktreeIds.push(handoffWorktreeId)
    }
    const workspaces: WorkspaceSurfaceInputs[] = worktreeIds.map((worktreeId) => ({
      worktreeId,
      tabs: state.unifiedTabsByWorktree[worktreeId] ?? EMPTY_UNIFIED_TABS,
      groups: state.groupsByWorktree[worktreeId] ?? EMPTY_GROUPS,
      activeGroupId: state.activeGroupIdByWorktree[worktreeId],
      isActive: visibleIds.has(worktreeId),
      isWorktreeFocused: worktreeId === activeWorktreeId,
      preparingHandoff: worktreeId === handoffWorktreeId,
      handoffId: worktreeId === handoffWorktreeId ? pendingId : null
    }))
    if (
      cached &&
      cached.workspaces.length === workspaces.length &&
      workspaces.every((inputs, index) =>
        sameWorkspaceInputs(inputs, cached!.workspaces[index]!)
      ) &&
      (!cached.needsOwnerInputs ||
        (cached.ownerInputs !== null &&
          sameStructuredAgentSessionOwnerInputs(cached.ownerInputs, state)))
    ) {
      return cached.entries
    }

    const nextEntries: ShownNativeChatSurfaceEntry[] = []
    let needsOwnerInputs = false
    const nextWorkspaces = workspaces.map((inputs): CachedWorkspaceSurfaceInputs => {
      const previous = cached?.workspaces.find((entry) => entry.worktreeId === inputs.worktreeId)
      const resolved = resolveShownEntries(
        state,
        inputs.worktreeId,
        inputs.tabs,
        inputs.groups,
        inputs.activeGroupId,
        inputs,
        previous?.tabIndexes
      )
      nextEntries.push(...resolved.entries)
      needsOwnerInputs ||= resolved.needsOwnerInputs
      return { ...inputs, tabIndexes: resolved.tabIndexes }
    })
    const entries =
      cached && sameNativeChatSurfaceEntries(cached.entries, nextEntries)
        ? cached.entries
        : nextEntries
    cached = {
      workspaces: nextWorkspaces,
      needsOwnerInputs,
      ownerInputs: needsOwnerInputs ? snapshotStructuredAgentSessionOwnerInputs(state) : null,
      entries
    }
    return entries
  }
}
