import type { UserRole } from '@dt06/shared';

/** Trang chủ theo vai trò: SV → /student, NV → /staff. */
export function homePathFor(role: UserRole): string {
  return role === 'NV' ? '/staff' : '/student';
}
