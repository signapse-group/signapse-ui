import { zxcvbn, zxcvbnOptions } from "@zxcvbn-ts/core"
import { adjacencyGraphs, dictionary } from "@zxcvbn-ts/language-common"

zxcvbnOptions.setOptions({ dictionary, graphs: adjacencyGraphs })

export function passwordScore(password: string) {
  return password.length < 8
    ? 0
    : zxcvbn(password.slice(0, 100), ["Signapse"]).score
}
