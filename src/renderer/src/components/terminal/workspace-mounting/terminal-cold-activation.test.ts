import { afterEach, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { makeTab } from '@/store/terminals/testing/terminal-tab.test-fixture'
import {
  makeStructuredChatTab,
  makeTabGroup,
  makeUnifiedTab
} from '@/store/slices/tabs/tab-group.test-fixture'
import { registerRuntimeTerminalTab } from '@/runtime/hosted-terminals/mounted-surfaces/mounted-terminal-tab-registry'
import { applyTerminalColdActivation } from './terminal-cold-activation'
import type { TerminalParkingFoundation } from './use-terminal-parking-foundation'

afterEach(() => useAppStore.setState(useAppStore.getInitialState(), true))

it('holds unselected restored grid tabs across chat focus changes without narrowing admitted sessions', () => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.setState({
    tabsByWorktree: {
      a: [makeTab({ id: 'remembered', worktreeId: 'a', restoredFromSession: true })],
      b: [
        makeTab({ id: 'remembered', worktreeId: 'b', restoredFromSession: true }),
        makeTab({ id: 'hidden-agent', worktreeId: 'b', launchAgent: 'codex' }),
        makeTab({ id: 'bound', worktreeId: 'b', ptyId: 'pty-bound' }),
        makeTab({ id: 'registered', worktreeId: 'b', restoredFromSession: true }),
        makeTab({ id: 'admitted', worktreeId: 'b', restoredFromSession: true })
      ]
    },
    unifiedTabsByWorktree: {
      a: [
        makeUnifiedTab({ id: 'shown-a', entityId: 'remembered', groupId: 'ga', worktreeId: 'a' })
      ],
      b: [
        makeStructuredChatTab({
          id: 'chat-b',
          entityId: 'session-b',
          groupId: 'gb',
          worktreeId: 'b'
        }),
        makeUnifiedTab({ id: 'terminal-b', entityId: 'remembered', groupId: 'gb', worktreeId: 'b' })
      ]
    },
    groupsByWorktree: {
      a: [
        makeTabGroup({ id: 'ga', worktreeId: 'a', activeTabId: 'shown-a', tabOrder: ['shown-a'] })
      ],
      b: [
        makeTabGroup({
          id: 'gb',
          worktreeId: 'b',
          activeTabId: 'chat-b',
          tabOrder: ['chat-b', 'terminal-b']
        })
      ]
    },
    activeTabId: 'remembered',
    activeTabIdByWorktree: { a: 'remembered', b: 'remembered' },
    activeGroupIdByWorktree: { a: 'ga', b: 'gb' },
    layoutByWorktree: { a: { type: 'leaf', groupId: 'ga' }, b: { type: 'leaf', groupId: 'gb' } },
    workspaceSessionReady: true
  })
  const unregister = registerRuntimeTerminalTab({
    tabId: 'registered',
    worktreeId: 'b',
    getManager: () => null,
    getContainer: () => null,
    getPtyIdForPane: () => null,
    getTabWideAgentHintLeafId: () => null
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: this state-machine entry reads only the store fields and explicit controller refs below.
  const controller = {
    ...useAppStore.getState(),
    activationDeferralPlanRevisionRef: { current: 0 },
    activationDeferredMountTabIdsByWorktreeRef: { current: new Map() },
    activeWorktreeDeferralHostId: 'local',
    activityTerminalPortals: [],
    backgroundMountTabIdsByWorktreeRef: { current: new Map([['b', new Set(['admitted'])]]) },
    hydrationSucceeded: true,
    lastActivationWorktreeIdRef: { current: null },
    mountedWorktreeIdsRef: { current: new Set() },
    pairedRuntimeParkingEnvironmentIds: new Set(),
    renderedActiveWorktreeId: 'a',
    startupTerminalTabHoldRef: { current: null },
    startupWorktreeRefreshCompleted: true,
    terminalParkingEnabled: false,
    terminalTitleSnapshotAuthorityEnabled: false,
    visibleWorkspaceIds: ['a', 'b'],
    workspaceSurfaceIds: ['a', 'b'],
    workspaceSurfaceIdSet: new Set(['a', 'b'])
  } as unknown as TerminalParkingFoundation
  const allowed = () =>
    [...(controller.backgroundMountTabIdsByWorktreeRef.current.get('b') ?? [])].sort()
  try {
    applyTerminalColdActivation(controller)
    expect(allowed()).toEqual(['admitted', 'bound', 'registered'])
    expect(
      [...controller.activationDeferredMountTabIdsByWorktreeRef.current.get('b')!].sort()
    ).toEqual(['hidden-agent', 'remembered'])

    controller.renderedActiveWorktreeId = 'b'
    applyTerminalColdActivation(controller)
    expect(allowed()).toEqual(['admitted', 'bound', 'registered'])

    controller.renderedActiveWorktreeId = 'a'
    controller.tabsByWorktree.b.push(
      makeTab({ id: 'late', worktreeId: 'b', restoredFromSession: true })
    )
    applyTerminalColdActivation(controller)
    expect(
      [...controller.activationDeferredMountTabIdsByWorktreeRef.current.get('b')!].sort()
    ).toEqual(['hidden-agent', 'late', 'remembered'])

    controller.groupsByWorktree.b[0].activeTabId = 'terminal-b'
    applyTerminalColdActivation(controller)
    expect(allowed()).toEqual(['admitted', 'bound', 'registered', 'remembered'])
    expect(
      [...controller.activationDeferredMountTabIdsByWorktreeRef.current.get('b')!].sort()
    ).toEqual(['hidden-agent', 'late'])
  } finally {
    unregister()
  }
})
