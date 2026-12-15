export const CURRENT_WORKSPACE_CHANGED_EVENT =
  "signapse:current-workspace-changed"

export const WORKSPACE_CHANGE_REQUESTED_EVENT =
  "signapse:workspace-change-requested"

export interface WorkspaceChangeRequest {
  workspaceId: number
  proceed: () => void
}
