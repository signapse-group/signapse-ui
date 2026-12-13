import { BLOG_POST_STATUSES } from "@/app/lib/blogs/definitions"
import { getBlogs } from "@/app/api/blogs/action"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { buildSortQuery, firstQueryValue } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"
import { Suspense } from "react"
import { BlogListPage } from "../blog-list"
import { BlogListSkeleton } from "./page-skeleton"

interface BlogPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function Page({ searchParams }: BlogPageProps) {
  const permissions = await getCurrentPermissions()
  const dictionary = await getServerDictionary()

  if (!hasPermission(permissions, "blog:read")) {
    return (
      <AccessDenied
        description={dictionary.blogs.readDenied}
        permission="blog:read"
      />
    )
  }

  return (
    <Suspense fallback={<BlogListSkeleton />}>
      <BlogListContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}

async function BlogListContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const resolvedParams = await searchParamsPromise
  const { page: pageParam, size: sizeParam, sort = "", q } = resolvedParams
  const { page, size } = parsePaginationQuery({
    page: pageParam,
    size: sizeParam,
  })

  const blogPage = await getBlogs({
    q: firstQueryValue(q),
    status: BLOG_POST_STATUSES.find(
      (status) => status === firstQueryValue(resolvedParams.status)
    ),
    page: page - 1,
    size,
    sort: buildSortQuery(sort),
  })

  return <BlogListPage blogPage={blogPage} />
}
