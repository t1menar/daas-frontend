import type { SectionVersion } from '../api/types.ts';

export type VersionGroup = {
  commitSha: string | null;
  versions: SectionVersion[];
};

export function groupSectionVersions(items: readonly SectionVersion[]): VersionGroup[] {
  const sorted = [...items].sort((left, right) => right.created_at.localeCompare(left.created_at));
  const groups: VersionGroup[] = [];
  for (const item of sorted) {
    const current = groups.find((group) => group.commitSha === item.commit_sha);
    if (current === undefined) {
      groups.push({ commitSha: item.commit_sha, versions: [item] });
    } else {
      current.versions.push(item);
    }
  }
  return groups;
}
