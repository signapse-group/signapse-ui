"use client"

import * as React from "react"

import { Toggle } from "@base-ui/react/toggle"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import { type VariantProps, cva } from "class-variance-authority"
import { ChevronDown } from "lucide-react"

import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { useEditorMode } from "@/components/editor/editor-mode"
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip"
import { TooltipContentInOverlay } from "@/components/ui/tooltip-content-in-overlay"
import { cn } from "@/lib/utils"

export function Toolbar({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive.Root>) {
  return (
    <ToolbarPrimitive.Root
      className={cn("relative flex items-center select-none", className)}
      {...props}
    />
  )
}

export function ToolbarLink({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive.Link>) {
  return (
    <ToolbarPrimitive.Link
      className={cn("font-medium underline underline-offset-4", className)}
      {...props}
    />
  )
}

export function ToolbarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive.Separator>) {
  return (
    <ToolbarPrimitive.Separator
      className={cn("mx-2 my-1 w-px shrink-0 bg-border", className)}
      {...props}
    />
  )
}

// From toggleVariants
const toolbarButtonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,box-shadow] outline-none hover:bg-muted hover:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-pressed:bg-accent data-pressed:text-accent-foreground aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default: "h-9 min-w-9 px-2",
        lg: "h-10 min-w-10 px-2.5",
        sm: "h-8 min-w-8 px-1.5",
      },
      variant: {
        default: "bg-transparent",
        outline:
          "border border-input bg-transparent shadow-xs hover:bg-accent hover:text-accent-foreground",
      },
    },
  }
)

const dropdownArrowVariants = cva(
  cn(
    "inline-flex items-center justify-center rounded-r-md text-sm font-medium text-foreground transition-colors disabled:pointer-events-none disabled:opacity-50"
  ),
  {
    defaultVariants: {
      size: "sm",
      variant: "default",
    },
    variants: {
      size: {
        default: "h-9 w-6",
        lg: "h-10 w-8",
        sm: "h-8 w-4",
      },
      variant: {
        default:
          "bg-transparent hover:bg-muted hover:text-muted-foreground data-pressed:bg-accent data-pressed:text-accent-foreground",
        outline:
          "border border-l-0 border-input bg-transparent hover:bg-accent hover:text-accent-foreground",
      },
    },
  }
)

type ToolbarButtonProps = {
  isDropdown?: boolean
  pressed?: boolean
} & Omit<
  React.ComponentPropsWithoutRef<typeof ToolbarPrimitive.Button>,
  "asChild"
> &
  VariantProps<typeof toolbarButtonVariants>

export const ToolbarButton = withTooltip(function ToolbarButton({
  children,
  className,
  isDropdown,
  pressed,
  render,
  size = "sm",
  variant,
  ...props
}: ToolbarButtonProps) {
  const compactPersonalNote = useEditorMode() === "personal-notes"
  const content = isDropdown ? (
    <>
      <div className="flex flex-1 items-center gap-2 whitespace-nowrap">
        {children}
      </div>
      <div>
        <ChevronDown
          className="size-3.5 text-muted-foreground"
          data-icon
        />
      </div>
    </>
  ) : (
    children
  )

  return (
    <ToolbarPrimitive.Button
      {...props}
      aria-pressed={typeof pressed === "boolean" ? pressed : undefined}
      className={cn(
        toolbarButtonVariants({
          size,
          variant,
        }),
        compactPersonalNote &&
          size === "sm" &&
          "max-md:h-6 max-md:min-w-6 max-md:px-0.5",
        isDropdown && "justify-between gap-1 pr-1",
        className
      )}
      data-pressed={pressed ? "" : undefined}
      focusableWhenDisabled={false}
      render={
        render ??
        (typeof pressed === "boolean" ? <Toggle pressed={pressed} /> : undefined)
      }
    >
      {content}
    </ToolbarPrimitive.Button>
  )
})

export function ToolbarSplitButton({
  children,
  className,
  pressed,
  ...props
}: React.ComponentProps<"div"> & { pressed?: boolean }) {
  return (
    <div
      {...props}
      className={cn("group flex gap-0 px-0 hover:bg-transparent", className)}
      data-pressed={pressed ? "" : undefined}
    >
      {children}
    </div>
  )
}

type ToolbarSplitButtonPrimaryProps = Omit<
  React.ComponentPropsWithoutRef<typeof ToolbarButton>,
  "isDropdown"
> & VariantProps<typeof toolbarButtonVariants>

export function ToolbarSplitButtonPrimary({
  children,
  className,
  pressed,
  size = "sm",
  variant,
  ...props
}: ToolbarSplitButtonPrimaryProps) {
  return (
    <ToolbarButton
      {...props}
      className={cn(
        toolbarButtonVariants({
          size,
          variant,
        }),
        "rounded-r-none",
        "group-data-pressed:bg-accent group-data-pressed:text-accent-foreground",
        className
      )}
      pressed={pressed}
      size={size}
      variant={variant}
    >
      {children}
    </ToolbarButton>
  )
}

export function ToolbarSplitButtonSecondary({
  className,
  pressed,
  size,
  variant,
  ...props
}: React.ComponentPropsWithoutRef<typeof ToolbarButton> &
  VariantProps<typeof dropdownArrowVariants>) {
  return (
    <ToolbarButton
      {...props}
      className={cn(
        dropdownArrowVariants({
          size,
          variant,
        }),
        "group-data-pressed:bg-accent group-data-pressed:text-accent-foreground",
        className
      )}
      pressed={pressed}
      size={size}
      variant={variant}
    >
      <ChevronDown className="size-3.5 text-muted-foreground" data-icon />
    </ToolbarButton>
  )
}

export function ToolbarGroup({
  children,
  className,
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive.Group>) {
  return (
    <ToolbarPrimitive.Group
      {...props}
      className={cn(
        "group/toolbar-group",
        "relative hidden has-[button]:flex",
        className
      )}
    >
      <div className="flex items-center">{children}</div>
    </ToolbarPrimitive.Group>
  )
}

type TooltipProps<T extends React.ElementType> = {
  tooltip?: React.ReactNode
  tooltipContentProps?: Omit<
    React.ComponentPropsWithoutRef<typeof TooltipContentInOverlay>,
    "children"
  >
  tooltipProps?: Omit<
    React.ComponentPropsWithoutRef<typeof Tooltip>,
    "children"
  >
  tooltipTriggerProps?: React.ComponentPropsWithoutRef<typeof TooltipTrigger>
} & React.ComponentProps<T>

function withTooltip<T extends React.ElementType>(Component: T) {
  return function ExtendComponent({
    tooltip,
    tooltipContentProps,
    tooltipProps,
    tooltipTriggerProps,
    ...props
  }: TooltipProps<T>) {
    const [mounted, setMounted] = React.useState(false)

    React.useEffect(() => {
      setMounted(true)
    }, [])

    const component = <Component {...(props as React.ComponentProps<T>)} />

    if (tooltip && mounted) {
      return (
        <Tooltip {...tooltipProps}>
          <TooltipTrigger render={component} {...tooltipTriggerProps} />

          <TooltipContentInOverlay sideOffset={4} {...tooltipContentProps}>
            {tooltip}
          </TooltipContentInOverlay>
        </Tooltip>
      )
    }

    return component
  }
}

export function ToolbarMenuGroup({
  children,
  className,
  label,
  ...props
}: React.ComponentProps<typeof DropdownMenuRadioGroup> & { label?: string }) {
  return (
    <>
      <DropdownMenuSeparator
        className={cn(
          "hidden",
          "mb-0 shrink-0 peer-has-[[role=menuitem]]/menu-group:block peer-has-[[role=menuitemradio]]/menu-group:block peer-has-[[role=option]]/menu-group:block"
        )}
      />

      <DropdownMenuRadioGroup
        {...props}
        className={cn(
          "hidden",
          "peer/menu-group group/menu-group my-1.5 has-[[role=menuitem]]:block has-[[role=menuitemradio]]:block has-[[role=option]]:block",
          className
        )}
      >
        {label && (
          <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground select-none">
            {label}
          </DropdownMenuLabel>
        )}
        {children}
      </DropdownMenuRadioGroup>
    </>
  )
}
