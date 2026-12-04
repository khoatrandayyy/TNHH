import type { UserRole } from '@dt06/shared';

/** Trang chủ theo vai trò: SV → /student, NV → /staff, AD → /admin. */
export function homePathFor(role: UserRole): string {
  if (role === 'AD') return '/admin';
  return role === 'NV' ? '/staff' : '/student';
}
