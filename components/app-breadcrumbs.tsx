"use client"

import React from "react"
import { LocalizedLink as Link } from "@/components/localized-link"
import { usePathname } from "next/navigation"

import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { useLocalization } from "@/app/lib/i18n/provider"
import { stripLocaleFromPathname } from "@/app/lib/i18n/routing"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./ui/breadcrumb"

function getFriendlySegmentNames(
  dictionary: Dictionary,
  isRoleCreateRoute: boolean
): Record<string, string> {
  return {
    account: dictionary.accountProfile.title,
    categories: dictionary.navigation.categories,
    "contact-requests": dictionary.navigation.contactRequests,
    create: isRoleCreateRoute
      ? dictionary.roles.createTitle
      : dictionary.common.create,
    "ai-provider-configs": dictionary.navigation.aiProviders,
    "ai-task-configurations": dictionary.navigation.aiTaskConfigurations,
    blogs: dictionary.navigation.blogs,
    cronjobs: dictionary.navigation.cronjobs,
    dashboard: dictionary.navigation.overview,
    "economic-calendar": dictionary.navigation.economicCalendar,
    "email-delivery": dictionary.navigation.emailDelivery,
    events: dictionary.navigation.events,
    feedback: dictionary.feedback.pageTitle,
    "feedback-submissions": dictionary.feedback.moderationTitle,
    "graph-view": dictionary.navigation.knowledgeGraph,
    "market-charts": dictionary.navigation.marketCharts,
    "news-articles": dictionary.navigation.newsArticles,
    "news-outlets": dictionary.navigation.newsOutlets,
    roles: isRoleCreateRoute
      ? dictionary.roles.pageTitle
      : dictionary.navigation.roles,
    "source-documents": dictionary.navigation.sourceDocuments,
    "system-prompts": dictionary.navigation.systemPrompts,
    users: dictionary.navigation.users,
  }
}

function formatSegment(
  segment: string,
  index: number,
  dictionary: Dictionary,
  isRoleCreateRoute: boolean
) {
  const decodedSegment = decodeURIComponent(segment)
  const friendlySegmentNames = getFriendlySegmentNames(
    dictionary,
    isRoleCreateRoute
  )

  if (friendlySegmentNames[decodedSegment]) {
    return friendlySegmentNames[decodedSegment]
  }

  if (index > 0) {
    return dictionary.common.detail
  }

  return decodedSegment
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

export function AppBreadcrumb() {
  const pathname = usePathname()
  const { dictionary } = useLocalization()
  const segments = stripLocaleFromPathname(pathname).split("/").filter(Boolean)
  const isRoleCreateRoute =
    segments.length === 2 &&
    segments[0] === "roles" &&
    segments[1] === "create"
  const overviewLabel = dictionary.navigation.overview
  const isDashboardRoute = segments.length === 1 && segments[0] === "dashboard"
  const isEmailDeliveryRoute =
    segments.length === 1 && segments[0] === "email-delivery"
  const isSystemPromptDetailRoute =
    segments[0] === "system-prompts" && segments.length === 2
  const isAiProviderConfigDetailRoute =
    segments.length === 2 &&
    segments[0] === "ai-provider-configs" &&
    /^\d+$/.test(segments[1])
  const isSystemPromptViewRoute =
    segments.length === 3 &&
    segments[0] === "system-prompts" &&
    segments[2] === "view"
  const showOverviewCrumb = !(
    segments.length === 1 &&
    (segments[0] === "graph-view" || segments[0] === "email-delivery")
  )
  const visibleSegments = isDashboardRoute
    ? []
    : isSystemPromptDetailRoute
      ? segments.slice(0, 1)
      : isSystemPromptViewRoute
        ? segments.filter((_, index) => index !== 1)
        : segments

  return (
    <Breadcrumb
      className="min-w-0"
      aria-label={dictionary.navigation.breadcrumb}
    >
      <BreadcrumbList className="flex-nowrap">
        {isEmailDeliveryRoute ? (
          <>
            <BreadcrumbItem>
              <span className="text-muted-foreground">
                {dictionary.navigation.systemConfiguration}
              </span>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </>
        ) : null}
        {showOverviewCrumb ? (
          <BreadcrumbItem className="hidden md:block">
            {segments.length === 0 || isDashboardRoute ? (
              <BreadcrumbPage>{overviewLabel}</BreadcrumbPage>
            ) : (
              <BreadcrumbLink render={<Link href="/dashboard" />}>
                {overviewLabel}
              </BreadcrumbLink>
            )}
          </BreadcrumbItem>
        ) : null}

        {visibleSegments.map((segment, index) => {
          const href = `/${visibleSegments.slice(0, index + 1).join("/")}`
          const isLast = index === visibleSegments.length - 1
          const showAiProviderParentOnMobile =
            isAiProviderConfigDetailRoute && index === 0
          const showAiProviderSeparatorOnMobile =
            isAiProviderConfigDetailRoute && index === 1
          const title =
            isSystemPromptViewRoute && segment === "view"
              ? dictionary.aiTaskConfigurations.promptViewTitle
              : isAiProviderConfigDetailRoute && index === 1
                ? dictionary.common.edit
                : formatSegment(segment, index, dictionary, isRoleCreateRoute)
          const showSeparator = showOverviewCrumb || index > 0

          return (
            <React.Fragment key={href}>
              {showSeparator ? (
                <BreadcrumbSeparator
                  className={
                    showAiProviderSeparatorOnMobile
                      ? undefined
                      : "hidden md:block"
                  }
                />
              ) : null}
              <BreadcrumbItem
                className={
                  !isLast && !showAiProviderParentOnMobile
                    ? "hidden md:block"
                    : "min-w-0"
                }
              >
                {isLast ? (
                  <BreadcrumbPage className="max-w-[45vw] truncate md:max-w-[36rem]">
                    {title}
                  </BreadcrumbPage>
                ) : (
                  <BreadcrumbLink render={<Link href={href} />}>
                    {title}
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
