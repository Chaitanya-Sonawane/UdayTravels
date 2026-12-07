import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

function walkApiRouteFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkApiRouteFiles(full))
    } else if (entry.name === 'route.ts' || entry.name === 'route.tsx') {
      results.push(full)
    }
  }
  return results.sort()
}

describe('API Gateway 100% Route Coverage Policy', () => {
  const apiRoot = path.join(process.cwd(), 'app', 'api')
  const routeFiles = walkApiRouteFiles(apiRoot)

  it('finds all API route files under app/api', () => {
    expect(routeFiles.length).toBeGreaterThanOrEqual(50)
  })

  it('ensures every HTTP handler in every app/api route is wrapped in withApiGateway', () => {
    const violations: string[] = []

    for (const file of routeFiles) {
      const rel = path.relative(process.cwd(), file)
      const content = fs.readFileSync(file, 'utf8')

      if (!content.includes('withApiGateway')) {
        violations.push(`${rel}: missing withApiGateway import/usage`)
      }

      const rawFnMatch = content.match(
        /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g
      )
      if (rawFnMatch && rawFnMatch.length > 0) {
        violations.push(`${rel}: raw unwrapped handler (${rawFnMatch.join(', ')})`)
      }

      const exportedMethods = [
        ...content.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\s*=/g),
      ].map((m) => m[1])
      if (exportedMethods.length === 0) {
        violations.push(`${rel}: no gateway-wrapped HTTP method exports found`)
      }
      for (const method of exportedMethods) {
        const pattern = new RegExp(
          `export\\s+const\\s+${method}\\s*=\\s*withApiGateway(?:<[^>]*>)?\\(`
        )
        if (!pattern.test(content)) {
          violations.push(`${rel}: export const ${method} must be wrapped with withApiGateway(...)`)
        }
      }
    }

    expect(violations).toEqual([])
  })
})
