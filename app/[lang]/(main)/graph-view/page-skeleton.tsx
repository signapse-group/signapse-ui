import { Skeleton } from "@/components/ui/skeleton"

export function SigmaGraphViewSkeleton() {
  return (
    <div
      data-full-canvas=""
      className="relative -mx-5 -mt-5 min-h-[24rem] w-[calc(100%+2.5rem)] flex-1 overflow-hidden bg-card min-[1440px]:m-0 min-[1440px]:min-h-[36rem] min-[1440px]:w-full min-[1440px]:rounded-xl min-[1440px]:border min-[1440px]:shadow-sm"
    >
      <Skeleton className="absolute inset-6 rounded-xl" />
    </div>
  )
}
