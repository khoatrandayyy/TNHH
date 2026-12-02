import { $Enums } from '@prisma/client';
import { BorrowRequestStatus, CopyStatus, LoanStatus, UserRole } from '@dt06/shared';

// Enum trong schema.prisma phải trùng khớp enum dùng chung của web/API.
describe('Prisma enums match @dt06/shared', () => {
  it.each([
    ['CopyStatus', $Enums.CopyStatus, CopyStatus],
    ['BorrowRequestStatus', $Enums.BorrowRequestStatus, BorrowRequestStatus],
    ['LoanStatus', $Enums.LoanStatus, LoanStatus],
    ['UserRole', $Enums.UserRole, UserRole],
  ])('%s', (_name, prismaEnum, sharedEnum) => {
    expect(Object.values(prismaEnum).sort()).toEqual(Object.values(sharedEnum).sort());
  });
});
