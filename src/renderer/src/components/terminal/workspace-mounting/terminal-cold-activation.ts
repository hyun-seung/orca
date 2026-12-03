import { useAppStore } from '../../../store/index'
import {
  canAdmitTerminalTabsForStartup,
  canDeferColdActivationTabsForHost,
  planColdActivationTabDeferral,
  pruneClosedBackgroundMountTabs,
  revealActivationDeferredTabs
} from './background-terminal-worktree-mount'
import {
  holdTerminalTabsForStartup,
  releaseStartupTerminalTabHold
} from './startup-terminal-tab-hold'
import { hasRegisteredRuntimeTerminalTab } from '../../../runtime/hosted-terminals/mounted-surfaces/mounted-terminal-tab-registry'
import { anyMountedWorktreeHasLayout as computeAnyMountedWorktreeHasLayout } from './split-group-mount'
import { isParkRestorableTerminalPty } from '../../terminal-pane/parking/retention/terminal-hidden-view-parking'
import '../../terminal-pane/parking/output-watchers/terminal-parked-tab-watchers'
import { canWatcherCoverParkedTerminalTab } from '../../terminal-pane/parking/output-watchers/parked-terminal-tab-coverage'
import { isRemoteRuntimePtyId } from '../../../../../shared/remote-runtime/remote-runtime-pty-id'
import { terminalProviderAllowsParking } from '../provider-snapshots/terminal-provider-snapshot-capability'
import type { TerminalParkingFoundation } from './use-terminal-parking-foundation'
import { isUnboundRestoredTerminalTab } from './unbound-restored-terminal-tab'

export function applyTerminalColdActivation(controller: TerminalParkingFoundation) {
  const {
    activationDeferralPlanRevisionRef,
    activationDeferredMountTabIdsByWorktreeRef,
    activeGroupIdByWorktree,
    activeWorktreeDeferralHostId,
    backgroundMountTabIdsByWorktreeRef,
    groupsByWorktree,
    hydrationSucceeded,
    lastActivationWorktreeIdRef,
    layoutByWorktree,
    mountedWorktreeIdsRef,
    pairedRuntimeParkingEnvironmentIds,
    renderedActiveWorktreeId,
    startupTerminalTabHoldRef,
    startupWorktreeRefreshCompleted,
    tabsByWorktree,
    terminalParkingEnabled,
    terminalTitleSnapshotAuthorityEnabled,
    visibleWorkspaceIds,
    workspaceSessionReady,
    workspaceSurfaceIds,
    workspaceSurfaceIdSet
  } = controller
  // Mount hydrated non-terminal surfaces immediately; hold only terminals until startup publishes PTY ownership.
  const startupHeldWorktreeId =
    renderedActiveWorktreeId &&
    !canAdmitTerminalTabsForStartup({
      workspaceSessionReady,
      hydrationSucceeded,
      startupWorktreeRefreshCompleted
    })
      ? renderedActiveWorktreeId
      : null
  releaseStartupTerminalTabHold(
    startupTerminalTabHoldRef,
    backgroundMountTabIdsByWorktreeRef.current,
    mountedWorktreeIdsRef.current,
    startupHeldWorktreeId
  )
  if (renderedActiveWorktreeId && !startupHeldWorktreeId) {
    const worktreeTabs = tabsByWorktree[renderedActiveWorktreeId] ?? []
    const coldActivationDeferralEnabled =
      terminalParkingEnabled && terminalTitleSnapshotAuthorityEnabled
    const storeState = useAppStore.getState()
    const immediateTabIds = collectImmediateColdActivationTabIds(
      controller,
      renderedActiveWorktreeId,
      storeState
    )
    const activationHostSupportsDeferral = canDeferColdActivationTabsForHost({
      executionHostId: activeWorktreeDeferralHostId,
      pairedRuntimeParkingEnvironmentIds
    })
    // Unbound saved tabs have no output to watch, so they wait regardless of parking support (#39166).
    const heldUnboundTabIds = new Set(
      worktreeTabs
        .filter(
          (tab) => !immediateTabIds.has(tab.id) && isUnboundRestoredTerminalTab(tab, storeState)
        )
        .map((tab) => tab.id)
    )
    const isColdActivationPtyEligible = (ptyId: string): boolean =>
      isRemoteRuntimePtyId(ptyId)
        ? isParkRestorableTerminalPty(ptyId, renderedActiveWorktreeId, {
            pairedRuntimeParkingEnvironmentIds
          })
        : terminalProviderAllowsParking(ptyId)
    if (lastActivationWorktreeIdRef.current !== renderedActiveWorktreeId) {
      lastActivationWorktreeIdRef.current = renderedActiveWorktreeId
      const tabById = new Map(worktreeTabs.map((tab) => [tab.id, tab]))
      const installedDeferralPlan = planColdActivationTabDeferral({
        restrictions: backgroundMountTabIdsByWorktreeRef.current,
        deferredMountTabIdsByWorktree: activationDeferredMountTabIdsByWorktreeRef.current,
        worktreeId: renderedActiveWorktreeId,
        allTabIds: worktreeTabs.map((tab) => tab.id),
        isTabLive: (tabId, worktreeId) => hasRegisteredRuntimeTerminalTab(tabId, worktreeId),
        // Why the coverage gate: parked byte watchers own an unmounted tab's bells/titles/completions, so a tab they can't cover must mount immediately.
        isTabDeferrable: (tabId) => {
          if (heldUnboundTabIds.has(tabId)) {
            return true
          }
          const tab = tabById.get(tabId)
          return (
            coldActivationDeferralEnabled &&
            activationHostSupportsDeferral &&
            tab !== undefined &&
            canWatcherCoverParkedTerminalTab(
              renderedActiveWorktreeId,
              tab,
              isColdActivationPtyEligible
            )
          )
        },
        immediateTabIds
      })
      // Installing mutates refs only; advance a revision so the admission effect can drain the plan.
      if (installedDeferralPlan) {
        activationDeferralPlanRevisionRef.current += 1
      }
    } else if (
      (!coldActivationDeferralEnabled || !activationHostSupportsDeferral) &&
      heldUnboundTabIds.size === 0
    ) {
      backgroundMountTabIdsByWorktreeRef.current.delete(renderedActiveWorktreeId)
      activationDeferredMountTabIdsByWorktreeRef.current.delete(renderedActiveWorktreeId)
    } else {
      const parkingDeferralEnabled = coldActivationDeferralEnabled && activationHostSupportsDeferral
      for (const tab of worktreeTabs) {
        if (heldUnboundTabIds.has(tab.id)) {
          continue
        }
        if (
          !parkingDeferralEnabled ||
          !canWatcherCoverParkedTerminalTab(
            renderedActiveWorktreeId,
            tab,
            isColdActivationPtyEligible
          )
        ) {
          immediateTabIds.add(tab.id)
        }
      }
      revealActivationDeferredTabs({
        restrictions: backgroundMountTabIdsByWorktreeRef.current,
        deferredMountTabIdsByWorktree: activationDeferredMountTabIdsByWorktreeRef.current,
        worktreeId: renderedActiveWorktreeId,
        allTabIds: worktreeTabs.map((tab) => tab.id),
        immediateTabIds
      })
    }
    mountedWorktreeIdsRef.current.add(renderedActiveWorktreeId)
    // Visible workspaces still hold hidden restored tabs until they are shown or explicitly started.
    for (const workspaceId of visibleWorkspaceIds) {
      if (workspaceId === renderedActiveWorktreeId) {
        continue
      }
      const visibleTabs = tabsByWorktree[workspaceId] ?? []
      const visibleTabById = new Map(visibleTabs.map((tab) => [tab.id, tab]))
      planColdActivationTabDeferral({
        restrictions: backgroundMountTabIdsByWorktreeRef.current,
        deferredMountTabIdsByWorktree: activationDeferredMountTabIdsByWorktreeRef.current,
        worktreeId: workspaceId,
        allTabIds: visibleTabs.map((tab) => tab.id),
        isTabLive: (tabId, worktreeId) => hasRegisteredRuntimeTerminalTab(tabId, worktreeId),
        isTabDeferrable: (tabId) => {
          const tab = visibleTabById.get(tabId)
          return tab !== undefined && isUnboundRestoredTerminalTab(tab, storeState)
        },
        immediateTabIds: collectImmediateColdActivationTabIds(controller, workspaceId, storeState)
      })
      mountedWorktreeIdsRef.current.add(workspaceId)
    }
  } else {
    lastActivationWorktreeIdRef.current = null
  }
  pruneClosedBackgroundMountTabs(
    backgroundMountTabIdsByWorktreeRef.current,
    mountedWorktreeIdsRef.current,
    tabsByWorktree,
    activationDeferredMountTabIdsByWorktreeRef.current
  )
  if (startupHeldWorktreeId) {
    holdTerminalTabsForStartup(
      startupTerminalTabHoldRef,
      backgroundMountTabIdsByWorktreeRef.current,
      mountedWorktreeIdsRef.current,
      startupHeldWorktreeId,
      (tabsByWorktree[startupHeldWorktreeId] ?? []).map((tab) => tab.id)
    )
  }
  for (const id of mountedWorktreeIdsRef.current) {
    if (!workspaceSurfaceIdSet.has(id)) {
      mountedWorktreeIdsRef.current.delete(id)
      backgroundMountTabIdsByWorktreeRef.current.delete(id)
      activationDeferredMountTabIdsByWorktreeRef.current.delete(id)
    }
  }
  const anyMountedWorktreeHasLayout = computeAnyMountedWorktreeHasLayout(
    workspaceSurfaceIds,
    mountedWorktreeIdsRef.current,
    layoutByWorktree,
    groupsByWorktree,
    activeGroupIdByWorktree
  )
  return {
    anyMountedWorktreeHasLayout,
    activationDeferralPlanRevision: activationDeferralPlanRevisionRef.current,
    startupTerminalTabHold: startupTerminalTabHoldRef.current
  }
}

export type TerminalColdActivationController = TerminalParkingFoundation &
  ReturnType<typeof applyTerminalColdActivation>

function collectImmediateColdActivationTabIds(
  controller: TerminalParkingFoundation,
  worktreeId: string,
  storeState: ReturnType<typeof useAppStore.getState>
): Set<string> {
  const {
    activeTabId,
    activeTabIdByWorktree,
    activityTerminalPortals,
    groupsByWorktree,
    pendingStartupByTabId,
    tabsByWorktree
  } = controller
  const groups = groupsByWorktree[worktreeId] ?? []
  const immediateTabIds = new Set<string>()
  // Group selection is authoritative; legacy terminal selection can remain remembered under chat.
  if (groups.length === 0) {
    if (worktreeId === controller.renderedActiveWorktreeId && activeTabId) {
      immediateTabIds.add(activeTabId)
    }
    const rememberedActiveTabId = activeTabIdByWorktree[worktreeId]
    if (rememberedActiveTabId) {
      immediateTabIds.add(rememberedActiveTabId)
    }
  }
  const unifiedTabById = new Map(
    (storeState.unifiedTabsByWorktree[worktreeId] ?? []).map((unifiedTab) => [
      unifiedTab.id,
      unifiedTab
    ])
  )
  for (const group of groups) {
    if (!group.activeTabId) {
      continue
    }
    const activeUnifiedTab = unifiedTabById.get(group.activeTabId)
    if (activeUnifiedTab?.contentType === 'terminal') {
      immediateTabIds.add(activeUnifiedTab.entityId)
    } else if (!activeUnifiedTab) {
      immediateTabIds.add(group.activeTabId)
    }
  }
  for (const portal of activityTerminalPortals) {
    if (portal.worktreeId === worktreeId) {
      immediateTabIds.add(portal.tabId)
    }
  }
  for (const tab of tabsByWorktree[worktreeId] ?? []) {
    if (pendingStartupByTabId[tab.id] !== undefined) {
      immediateTabIds.add(tab.id)
    }
  }
  return immediateTabIds
}
