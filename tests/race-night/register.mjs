// Lets `node --test` load the app's TypeScript, whose imports leave out ".ts".
// Run from the repo root (Node 22.18 or later):
//   node --import ./tests/race-night/register.mjs --test tests/race-night/*.test.ts
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.{1,2}\//.test(specifier) && !/\.[a-z]+$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context)
    }
    return nextResolve(specifier, context)
  },
})
