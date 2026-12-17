import { describe, expect, it } from 'vitest';
import type { SectionVersion } from '../api/types.ts';
import { groupSectionVersions } from './history.ts';

const older = '00000000-0000-4000-8000-0000000000c1';
const middle = '00000000-0000-4000-8000-0000000000c2';
const newer = '00000000-0000-4000-8000-0000000000c3';
const bare = '00000000-0000-4000-8000-0000000000c4';

function version(
  id: string,
  commitSha: string | null,
  createdAt: string,
  source: SectionVersion['source'],
): SectionVersion {
  return {
    id,
    slug: 'overview',
    title: 'Обзор',
    body_md: 'Текст',
    commit_sha: commitSha,
    source,
    created_at: createdAt,
  };
}

describe('groupSectionVersions', () => {
  it('группирует версии по commit_sha, новая группа сверху', () => {
    const groups = groupSectionVersions([
      version(older, 'aaa', '2026-12-01T00:00:00Z', 'init'),
      version(middle, 'bbb', '2026-12-02T00:00:00Z', 'update'),
      version(newer, 'aaa', '2026-12-03T00:00:00Z', 'update'),
      version(bare, null, '2026-12-04T00:00:00Z', 'diagnose'),
    ]);
    expect(groups.map((group) => group.commitSha)).toEqual([null, 'aaa', 'bbb']);
    expect(groups[1]?.versions.map((item) => item.id)).toEqual([newer, older]);
    expect(groups[0]?.versions.map((item) => item.source)).toEqual(['diagnose']);
  });
});
