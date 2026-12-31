"use client"

import { useRef } from "react"
import { Hash, Plus, Sparkles, Split, X } from "lucide-react"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandItem,
  CommandEmpty,
} from "@/components/ui/command"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
  PopoverClose,
} from "@/components/ui/popover"
import {
  frequentVariables,
  otherVariables,
  isAiVariable,
  isVariableId,
  matchesVariable,
  type VariableId,
} from "./catalog"

type Props = {
  dictionary: Pick<Dictionary, "telegramCatalog">
  open: boolean
  onOpenChange: (open: boolean) => void
  onInsert: (id: VariableId) => void
  disabled?: boolean
  returnFocus?: () => void
  onCustomAI?: () => void
  onCondition?: () => void
}

export function InsertMenu({
  dictionary,
  open,
  onOpenChange,
  onInsert,
  disabled,
  returnFocus,
  onCustomAI,
  onCondition,
}: Props) {
  const t = dictionary.telegramCatalog
  const input = useRef<HTMLInputElement>(null)
  function choose(action: () => void) {
    if (disabled) return
    action()
    onOpenChange(false)
  }
  function item(id: VariableId) {
    const Icon = isAiVariable(id) ? Sparkles : Hash
    return (
      <CommandItem
        key={id}
        value={id}
        onSelect={() => choose(() => onInsert(id))}
      >
        <Icon aria-hidden="true" className="text-(color:--badge-info-fg)" />
        {t.names[id]}
      </CommandItem>
    )
  }
  return (
    <Popover open={open && !disabled} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={<Button type="button" variant="outline" disabled={disabled} />}
      >
        <Plus aria-hidden="true" />
        {t.insert}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        initialFocus={input}
        finalFocus={
          returnFocus
            ? () => {
                returnFocus()
                return false
              }
            : undefined
        }
        className="max-h-[min(90dvh,var(--available-height))] w-[min(21rem,calc(100vw-2rem))] gap-2 p-3"
      >
        <div className="flex items-center justify-between px-1">
          <PopoverTitle className="text-base font-semibold">
            {t.insert}
          </PopoverTitle>
          <PopoverClose
            render={
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label={t.close}
              />
            }
          >
            <X aria-hidden="true" />
          </PopoverClose>
        </div>
        <Command
          label={t.search}
          loop
          filter={(value, search) =>
            isVariableId(value) && matchesVariable(value, search) ? 1 : 0
          }
          className="min-h-0 gap-2 p-0"
        >
          <CommandInput ref={input} placeholder={t.search} />
          <CommandList className="min-h-0 overscroll-contain">
            <CommandEmpty>{t.empty}</CommandEmpty>
            <CommandGroup heading={t.frequent}>
              {frequentVariables.map(item)}
            </CommandGroup>
            <CommandGroup heading={t.more}>
              {otherVariables.map(item)}
            </CommandGroup>
          </CommandList>
        </Command>
        {(onCustomAI || onCondition) && (
          <div className="flex flex-wrap gap-2 p-1">
            {onCustomAI && (
              <Button
                type="button"
                variant="outline"
                onClick={() => choose(onCustomAI)}
              >
                <Sparkles aria-hidden="true" />
                {t.ai}
              </Button>
            )}
            {onCondition && (
              <Button
                type="button"
                variant="outline"
                onClick={() => choose(onCondition)}
              >
                <Split aria-hidden="true" />
                {t.condition}
              </Button>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
