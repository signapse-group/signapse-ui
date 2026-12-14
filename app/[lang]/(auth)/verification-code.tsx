"use client"

import { REGEXP_ONLY_DIGITS } from "input-otp"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp"

export function VerificationCode({
  invalid,
  placeholder,
}: {
  invalid: boolean
  placeholder: string
}) {
  function group(start: number) {
    return (
      <InputOTPGroup className="min-w-0 flex-1">
        {[start, start + 1, start + 2].map((index) => (
          <InputOTPSlot
            key={index}
            index={index}
            aria-invalid={invalid}
            className="h-9 min-w-0 flex-1 font-mono max-sm:min-h-11 pointer-coarse:min-h-11"
          />
        ))}
      </InputOTPGroup>
    )
  }
  return (
    <InputOTP
      id="code"
      name="code"
      required
      autoComplete="one-time-code"
      inputMode="numeric"
      minLength={6}
      maxLength={6}
      pattern={REGEXP_ONLY_DIGITS}
      pasteTransformer={(text) => text.replace(/[\s-]/g, "")}
      placeholder={placeholder}
      aria-invalid={invalid}
      aria-describedby={invalid ? "auth-error" : undefined}
      containerClassName="w-full"
    >
      {group(0)}
      <InputOTPSeparator aria-hidden />
      {group(3)}
    </InputOTP>
  )
}
