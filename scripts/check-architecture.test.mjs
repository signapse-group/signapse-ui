import assert from "node:assert/strict"
import { existsSync, globSync } from "node:fs"
import { sep } from "node:path"
import { test } from "node:test"

import { ESLint } from "eslint"

const eslint = new ESLint()

async function expectRule(filePath, code, ruleId, count) {
  const [result] = await eslint.lintText(code, { filePath })
  assert.equal(result.fatalErrorCount, 0)
  assert.equal(result.messages.filter((message) => message.ruleId === ruleId).length, count)
}

test("UI pages live under the localized App Router segment", () => {
  const pages = globSync("**/page.{js,jsx,ts,tsx}", { cwd: new URL("../app/", import.meta.url) })
  assert.ok(pages.length > 0)
  const nonLocalizedPages = pages.filter((entry) => entry.split(sep)[0] !== "[lang]")
  assert.deepEqual(nonLocalizedPages, [])
})

test("quick detail has no global parallel route", () => {
  const slot = new URL("../app/[lang]/(main)/@quickDetail", import.meta.url)
  assert.equal(existsSync(slot), false)
})

test("feature actions require a server directive and the shared transport", async () => {
  const example = "app/api/example/action.ts"
  const code = 'export const read = async () => globalThis.fetch("https://example.invalid")'
  await expectRule(example, code, "no-restricted-syntax", 1)
  await expectRule(example, '"use server";\n' + code, "no-restricted-syntax", 0)
  await expectRule(example, '"use server";\n' + code, "no-restricted-globals", 1)
  await expectRule("app/api/auth/action.ts", '"use server";\n' + code, "no-restricted-globals", 0)
})

test("app UI imports primitives only through wrappers and permission modules stay client-safe", async () => {
  const primitive = 'import { Dialog } from "@base-ui/react/dialog"; export { Dialog }'
  await expectRule("components/example.tsx", primitive, "no-restricted-imports", 1)
  await expectRule("components/ui/example.tsx", primitive, "no-restricted-imports", 0)
  await expectRule("app/lib/example/permissions.ts", primitive, "no-restricted-imports", 1)

  const lookup = 'import { auth } from "@clerk/nextjs/server"; export { auth }'
  await expectRule("app/lib/example/permissions.ts", lookup, "no-restricted-imports", 1)
  await expectRule("app/lib/example/permissions-server.ts", lookup, "no-restricted-imports", 0)
})

test("UI routes and rendered numbers respect the active locale", async () => {
  const rule = "no-restricted-syntax"
  await expectRule("components/localized-link.tsx", 'import Link from "next/link"; export { Link }', "no-restricted-imports", 0)
  for (const file of ["components/Example.tsx", "app/[lang]/(main)/events/page.tsx"]) {
    await expectRule(file, 'import Link from "next/link"; export { Link }', "no-restricted-imports", 1)
    await expectRule(file, 'export const Bad = () => <Link href="/vi/events" />', rule, 1)
    await expectRule(file, 'export const go = id => router.push(`/en/events/${id}`)', rule, 1)
    await expectRule(file, 'export const Price = ({ value }) => <span>{value.toLocaleString()}</span>', rule, 1)
    await expectRule(file, 'export const Good = ({ locale, value }) => <LocalizedLink href="/events">{formatNumber(value, locale)}</LocalizedLink>', rule, 0)
    await expectRule(file, 'export const valid = ["/enquiry", "/video", "https://example.org/en/events"]', rule, 0)
  }
})
