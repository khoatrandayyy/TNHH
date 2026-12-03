import { randomInt } from 'node:crypto';
import type { Prisma } from '@prisma/client';

/**
 * Mã nhận sách 4 số chưa thuộc lượt giữ nào (cột unique, lượt kết thúc thì về NULL).
 * Gọi trong transaction đang chuyển yêu cầu sang Được giữ.
 */
export async function newPickupCode(tx: Prisma.TransactionClient): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = String(randomInt(1000, 10_000));
    const taken = await tx.borrowRequest.findUnique({ where: { pickupCode: code }, select: { id: true } });
    if (!taken) return code;
  }
  throw new Error('Không sinh được mã nhận sách mới');
}
