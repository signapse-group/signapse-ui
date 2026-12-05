import { getAssets } from "@/app/api/assets/action"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import type { Page } from "@/app/lib/definitions"
import { buildFilterQuery } from "@/app/lib/utils"

const PAGE_SIZE = 2000
const NO_STORE = { "Cache-Control": "no-store" }

function getHttpStatus(error: unknown): number | undefined {
  if (
    typeof error !== "object" ||
    error === null ||
    !("status" in error) ||
    typeof error.status !== "number"
  ) {
    return undefined
  }

  return error.status
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("query")?.trim()
  if (!query) return new Response(null, { status: 400, headers: NO_STORE })

  try {
    const page: Page<AssetListResponse> = await getAssets({
      filter: buildFilterQuery({
        "name[containsIgnoreCase],symbol[containsIgnoreCase]": query,
      }),
      page: 0,
      size: PAGE_SIZE,
      sort: [{ field: "name", direction: "asc" }],
    })

    return Response.json(page, { headers: NO_STORE })
  } catch (error) {
    const status = getHttpStatus(error)
    return new Response(null, {
      status: status && status >= 400 && status <= 599 ? status : 500,
      headers: NO_STORE,
    })
  }
}
