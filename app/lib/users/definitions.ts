import type { KeywordPageQuery, Page } from "@/app/lib/definitions"
import type { LanguageResponse } from "@/app/lib/languages/definitions"

export interface UserQuery extends KeywordPageQuery {
  email?: string
  roleId?: number
  active?: boolean
}

export interface UserRoleOption {
  id: number
  name: string
}

export interface BackendWorkspaceSummary {
  id: number
  name: string
}

export interface BackendMediaResponse {
  id: number
  name: string
  altText?: string
  urlOriginal: string
  urlLarge?: string
  urlMedium?: string
  urlThumbnail?: string
  size?: number
}

export interface UpdateUserProfileRequest {
  firstName: string
  lastName: string
  birthday: string
  phone: string
}

export interface UserIdentity {
  id: number
  email: string
  firstName: string | null
  lastName: string | null
  phone: string | number | null
  birthday: string | number | null
  role_name: string | null
  active: boolean
}

export interface UserListItem extends UserIdentity {
  roleId: number | null
}

export interface UserResponse extends UserIdentity {
  preferredLanguage: LanguageResponse | null
  mainImage: BackendMediaResponse | null
  permissions: string[]
}

export type UserSearchResponse = Page<UserListItem>

export interface UpdateManagedUserRequest {
  firstName?: string
  lastName?: string
  phone?: string
  birthday?: string
}

export interface AssignManagedUserRoleRequest {
  roleId: number
}

export interface BackendMeResponse {
  id: number
  email: string
  firstName: string | null
  lastName: string | null
  birthday?: string | null
  birthDay?: string | null
  dateOfBirth?: string | null
  phone?: string | number | null
  phoneNumber?: string | number | null
  mobilePhone?: string | number | null
  role_name: string | null
  currentWorkspace: BackendWorkspaceSummary | null
  preferredLanguage: LanguageResponse | null
  mainImage: BackendMediaResponse | null
  permissions: string[]
}
