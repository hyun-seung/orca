import { Activity, memo, Suspense, useCallback, useMemo, useState } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useAppStore } from '@/store'
import { useWindowBackdropActive } from '@/app-shell/appearance/window-backdrop'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { ActivityPortalContainer } from '@/components/ui/activity-portal-container'
import { takePendingChatPaneFlash } from '@/components/terminal-pane/input/focus/focused-pane-rim-flash'
import { RetainedPaneHost } from '../../../tab-group/retained-pane/RetainedPaneHost'
import { NativeChatComposerEditorOwner } from '../../composer/editor/native-chat-composer-editor-owner'
import { NativeChatHostOutageOwner } from '../../host-access/native-chat-host-outage-owner'
import { NativeChatPaneLifetime } from '../ownership/native-chat-pane-lifetime'
import { NativeChatViewTabContext } from '../ownership/native-chat-view-memory'
import {
  assignNativeChatSurfaceSlots,
  EMPTY_NATIVE_CHAT_SURFACE_SLOT_STATE,
  type NativeChatSurfaceSlotState,
  type ShownNativeChatSurfaceEntry
} from './native-chat-surface-slots'

import { focusWorkspaceGridViewMember } from '@/lib/workspace/grid-view/workspace-grid-view-actions'
import {
  createNativeChatSurfaceEntriesSelector,
  sameNativeChatSurfaceEntries
} from './native-chat-surface-entries'

export { createNativeChatSurfaceEntriesSelector } from './native-chat-surface-entries'

const NativeChatView = lazy(() => import('../../NativeChatView'))

const NativeChatSurfaceSlot = memo(function NativeChatSurfaceSlot({
  entry
}: {
  entry: ShownNativeChatSurfaceEntry
}): React.JSX.Element | null {
  const { tab, groupId, owner, worktreeId, isActive, isFocusedGroup, preparingHandoff } = entry
  const focusGroup = useAppStore((state) => state.focusGroup)
  const focusOwningGroup = useCallback(
    (targetGroupId: string) => {
      if (entry.isWorktreeFocused === false) {
        focusWorkspaceGridViewMember(worktreeId)
      }
      focusGroup(worktreeId, targetGroupId)
    },
    [focusGroup, worktreeId, entry.isWorktreeFocused]
  )
  const target = useMemo(() => structuredAgentSessionTargetForHost(owner), [owner])
  const effectsConnected = isActive || preparingHandoff
  const conversationKey = `${owner}:${tab.entityId}`
  const viewTab = useMemo(
    () => ({ tabId: tab.id, worktreeId: tab.worktreeId, conversation: conversationKey }),
    [tab.id, tab.worktreeId, conversationKey]
  )
  const backdropActive = useWindowBackdropActive()
  const takeChatPaneFlash = useCallback(
    (pane: HTMLElement) => takePendingChatPaneFlash(tab.id, pane),
    [tab.id]
  )
  if (!target) {
    return null
  }
  return (
    <RetainedPaneHost
      groupId={groupId}
      isVisible={isActive}
      // Why not over a backdrop: dimming the translucent chat also dims its text.
      dimmed={entry.hasSplitGroups && !isFocusedGroup && !backdropActive}
      data-structured-agent-session-overlay-tab-id={tab.id}
      onFocusOwningGroup={focusOwningGroup}
      onShown={takeChatPaneFlash}
    >
      <NativeChatViewTabContext value={viewTab}>
        <NativeChatPaneLifetime isVisible={effectsConnected} conversationKey={conversationKey}>
          <NativeChatHostOutageOwner target={target}>
            <NativeChatComposerEditorOwner>
              <ActivityPortalContainer visible={isActive}>
                <Activity mode={effectsConnected ? 'visible' : 'hidden'}>
                  <Suspense fallback={null}>
                    <NativeChatView
                      mode="structured"
                      tabId={tab.id}
                      groupId={groupId}
                      sessionId={tab.entityId}
                      agent={tab.agentSessionAgent}
                      isVisible={isActive}
                      isFocusedGroup={isFocusedGroup && entry.isWorktreeFocused !== false}
                      target={target}
                    />
                  </Suspense>
                </Activity>
              </ActivityPortalContainer>
            </NativeChatComposerEditorOwner>
          </NativeChatHostOutageOwner>
        </NativeChatPaneLifetime>
      </NativeChatViewTabContext>
    </RetainedPaneHost>
  )
})

/**
 * Window-level owner of visible structured chat surfaces.
 * Keeps one mounted chat surface per visible chat pane slot and swaps props across switches
 * (including cross-workspace and bot-to-bot switches), while hidden chats render nothing.
 */
export const NativeChatSurfaceHost = memo(function NativeChatSurfaceHost({
  activeWorktreeId,
  visibleWorktreeIds,
  isTerminalViewActive
}: {
  activeWorktreeId: string | null
  visibleWorktreeIds?: readonly string[]
  isTerminalViewActive: boolean
}): React.JSX.Element {
  const selectEntries = useMemo(() => createNativeChatSurfaceEntriesSelector(), [])
  const shownEntries = useAppStore((state) =>
    selectEntries(state, activeWorktreeId, isTerminalViewActive, visibleWorktreeIds)
  )

  const [heldSlots, setHeldSlots] = useState<{
    entries: readonly ShownNativeChatSurfaceEntry[]
    slotState: NativeChatSurfaceSlotState
  }>(() => ({
    entries: shownEntries,
    slotState: assignNativeChatSurfaceSlots(EMPTY_NATIVE_CHAT_SURFACE_SLOT_STATE, shownEntries)
  }))
  const unchanged =
    heldSlots.entries === shownEntries ||
    sameNativeChatSurfaceEntries(heldSlots.entries, shownEntries)
  let slotState = heldSlots.slotState
  if (!unchanged) {
    slotState = assignNativeChatSurfaceSlots(heldSlots.slotState, shownEntries)
    setHeldSlots({ entries: shownEntries, slotState })
  }

  return (
    <>
      {slotState.slots.map((slot) => (
        <NativeChatSurfaceSlot key={slot.slotId} entry={slot.entry} />
      ))}
    </>
  )
})
