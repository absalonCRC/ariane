export const narrowWorkspaceQuery = '(max-width: 760px)';

export function isWorkspaceNarrow() {
  return window.matchMedia?.(narrowWorkspaceQuery).matches ?? false;
}
