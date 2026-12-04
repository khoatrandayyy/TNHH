import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../auth/auth.types';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAuthUser(id: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      studentCode: user.studentCode,
      disabled: Boolean(user.disabledAt),
    };
  }

  async findStudentProfile(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, include: { major: { select: { code: true, name: true } } } });
    if (!user || user.role !== 'SV') return null;
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      studentCode: user.studentCode,
      missedCount: user.missedCount,
      major: user.major ?? null,
      currentSemester: user.major ? (user.currentSemester ?? null) : null,
    };
  }
}
