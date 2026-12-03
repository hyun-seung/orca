import { Columns2, Rows2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { Button } from '../ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import { WORKSPACE_GRID_VIEW_CELL_ACTION_ATTR } from './workspace-grid-view-cell-frame'

export function WorkspaceGridViewPairDirectionButton(): React.JSX.Element {
  const t = useTranslate()
  const direction = useAppStore((state) => state.workspaceGridViewPairDirection)
  const setDirection = useAppStore((state) => state.setWorkspaceGridViewPairDirection)
  const isStacked = direction === 'vertical'
  const label = isStacked
    ? t(
        'auto.components.workspace-grid-view.WorkspaceGridViewPairDirectionButton.sideBySide',
        'Arrange workspaces side by side'
      )
    : t(
        'auto.components.workspace-grid-view.WorkspaceGridViewPairDirectionButton.stacked',
        'Stack workspaces vertically'
      )
  const Icon = isStacked ? Columns2 : Rows2

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          className="shrink-0"
          aria-label={label}
          {...{ [WORKSPACE_GRID_VIEW_CELL_ACTION_ATTR]: 'layout' }}
          onClick={() => setDirection(isStacked ? 'horizontal' : 'vertical')}
        >
          <Icon className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
