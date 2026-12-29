import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { describeRepositoryMismatch, parseGitHubRepository, readReleasedManifests } from '../scripts/_repository.ts'

function writePackage (dir: string, pkg: Record<string, unknown>) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(resolve(dir, 'package.json'), JSON.stringify(pkg))
}

describe('parseGitHubRepository', () => {
  it.each([
    'owner/repo.js',
    'github:owner/repo.js',
    'https://github.com/owner/repo.js',
    'https://github.com/owner/repo.js/',
    'https://github.com/owner/repo.js.git',
    'https://github.com/owner/repo.js#readme',
    'https://www.github.com/owner/repo.js',
    'https://GitHub.com/owner/repo.js',
    'https://github.com:443/owner/repo.js',
    'https://user@github.com/owner/repo.js',
    'git+https://github.com/owner/repo.js.git',
    'git://github.com/owner/repo.js.git',
    'git+ssh://git@github.com/owner/repo.js.git',
    'ssh://git@github.com:22/owner/repo.js.git',
    'ssh://git@github.com:owner/repo.js.git',
    'git@github.com:owner/repo.js.git',
  ])('reads %s', (repository) => {
    expect(parseGitHubRepository(repository)).toBe('owner/repo.js')
  })

  it('keeps the case of the owner and name', () => {
    expect(parseGitHubRepository('https://github.com/Owner/Repo')).toBe('Owner/Repo')
    expect(parseGitHubRepository('ssh://git@GitHub.com:Owner/Repo.git')).toBe('Owner/Repo')
  })

  it('strips only a lowercase .git suffix, like npm', () => {
    expect(parseGitHubRepository('https://github.com/owner/repo.GIT')).toBe('owner/repo.GIT')
    expect(parseGitHubRepository('https://github.com/owner/repo.Git')).toBe('owner/repo.Git')
  })

  it.each(['', 'repo', 'gitlab:owner/repo', 'https://gitlab.com/owner/repo.git', 'https://notgithub.com/owner/repo'])('returns null for %j', (repository) => {
    expect(parseGitHubRepository(repository)).toBeNull()
  })
})

describe('describeRepositoryMismatch', () => {
  it('accepts matching packages in string and object form', () => {
    expect(describeRepositoryMismatch([
      { name: 'a', repository: 'owner/repo' },
      { name: 'b', repository: { type: 'git', url: 'git+https://github.com/owner/repo.git', directory: 'packages/b' } },
    ], 'owner/repo')).toBeNull()
  })

  it('lists only the packages that do not match', () => {
    expect(describeRepositoryMismatch([
      { name: 'moved', repository: { url: 'git+https://github.com/old/repo.git' } },
      { name: 'ok', repository: 'owner/repo' },
      { name: 'cased', repository: 'Owner/repo' },
      { name: 'no-field' },
      { name: 'no-url', repository: { type: 'git' } },
      { name: 'null', repository: null },
    ], 'owner/repo')).toMatchInlineSnapshot(`
      "The \`repository\` field in package.json must point to owner/repo, otherwise npm rejects the publish:
        - moved: git+https://github.com/old/repo.git
        - cased: Owner/repo
        - no-field: <missing>
        - no-url: <missing>
        - null: <missing>
      Set it to "git+https://github.com/owner/repo.git". If the repository was renamed or transferred, the trusted publisher on npmjs.com needs updating too."
    `)
  })
})

describe('readReleasedManifests', () => {
  it('reads the root package', () => {
    const root = mkdtempSync(resolve(tmpdir(), 'uppt-repository-'))
    writePackage(root, { name: 'root-pkg' })
    expect(readReleasedManifests(root, '')).toEqual([{ name: 'root-pkg' }])
  })

  it('skips a private root package', () => {
    const root = mkdtempSync(resolve(tmpdir(), 'uppt-repository-'))
    writePackage(root, { name: 'root-pkg', private: true })
    expect(readReleasedManifests(root, '')).toEqual([])
  })

  it('reads the listed workspaces instead of the root', () => {
    const root = mkdtempSync(resolve(tmpdir(), 'uppt-repository-'))
    writePackage(root, { name: 'root-pkg' })
    writePackage(resolve(root, 'packages/a'), { name: 'a' })
    writePackage(resolve(root, 'packages/playground'), { name: 'playground', private: true })
    expect(readReleasedManifests(root, 'packages/*')).toEqual([{ name: 'a' }])
  })
})
