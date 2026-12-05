export interface WorkspaceCreateRequest {
  name: string
}

export interface InitialWorkspaceCreateRequest {
  name: string
  assetIds: number[]
  requestId: string
}

export interface WorkspaceUpdateRequest {
  name?: string
}

export interface WorkspaceResponse {
  id: number
  name: string
  currentWorkspace: boolean
  createdDate: string
  lastModifiedDate: string
}

export type InitialWorkspaceCreateResult =
  | { status: "created"; workspace: WorkspaceResponse }
  | { status: "failed"; error: string }
  | { status: "uncertain" }
  | { status: "workspace-exists"; error: string }
