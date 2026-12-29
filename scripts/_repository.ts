// Checks that the `repository` field of the packages being released points
// at the repository running the workflow. npm requires the two to match for
// trusted publishing.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveWorkspaces } from './_workspaces.ts'

type PackageManifest = Record<string, unknown>

const GITHUB_REPOSITORY_RE = /^(?:github:|git@github\.com:|(?:git\+)?(?:https?|ssh|git):\/\/(?:[^@/]+@)?(?:www\.)?github\.com(?::\d+)?[/:])?([\w.-]+\/[\w.-]+?)(?:\.git)?(?:[/#].*)?$/
const SCHEME_AND_HOST_RE = /^[a-z+]+:\/\/[^/:]+/i

/** `owner/repo` for any GitHub form of `repository` that npm accepts, else `null`. */
export function parseGitHubRepository (repository: string): string | null {
  const url = repository.replace(SCHEME_AND_HOST_RE, prefix => prefix.toLowerCase())
  return GITHUB_REPOSITORY_RE.exec(url)?.[1] ?? null
}

/** Manifests a lockstep release publishes: the listed workspaces, or the root package unless it is private. */
export function readReleasedManifests (rootDir: string, packagesInput: string): PackageManifest[] {
  if (packagesInput) return resolveWorkspaces(rootDir, packagesInput).map(ws => ws.pkg)

  const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8')) as PackageManifest
  return pkg.private === true ? [] : [pkg]
}

/** Describe the manifests whose `repository` is not `repo` (`owner/repo`), or `null` when all of them match. */
export function describeRepositoryMismatch (manifests: PackageManifest[], repo: string): string | null {
  const mismatches: string[] = []
  for (const { name, repository } of manifests) {
    const url = repositoryUrl(repository)
    if (url && parseGitHubRepository(url) === repo) continue
    mismatches.push(`  - ${name}: ${url ?? '<missing>'}`)
  }
  if (!mismatches.length) return null

  return [
    `The \`repository\` field in package.json must point to ${repo}, otherwise npm rejects the publish:`,
    ...mismatches,
    `Set it to "git+https://github.com/${repo}.git". If the repository was renamed or transferred, the trusted publisher on npmjs.com needs updating too.`,
  ].join('\n')
}

function repositoryUrl (repository: unknown): string | null {
  const url = typeof repository === 'object' && repository ? (repository as { url?: unknown }).url : repository
  return typeof url === 'string' ? url : null
}
