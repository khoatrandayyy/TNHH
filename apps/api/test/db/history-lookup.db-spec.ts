import type { AuthUser } from '../../src/auth/auth.types';
import { HistoryLookupService } from '../../src/history-lookup/history-lookup.service';
import { HoldExpiryService } from '../../src/holds/hold-expiry.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('NV-05 – tra trạng thái đầu sách & dòng thời gian lịch sử (CSDL thật)', () => {
  let prisma: PrismaService;
  let lookup: HistoryLookupService;
  let requests: RequestsService;
  let holdExpiry: HoldExpiryService;
  let a: AuthUser, b: AuthUser, c: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    const config = new SystemConfigService(prisma);
    const noopPort = { notify: async () => undefined };
    lookup = new HistoryLookupService(prisma);
    requests = new RequestsService(prisma, config, noopPort);
    holdExpiry = new HoldExpiryService(prisma, config, noopPort);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    [a, b, c] = [await createStudent(prisma, 'Nguyễn Văn A'), await createStudent(prisma, 'Trần Thị B'), await createStudent(prisma, 'Lê Văn C')];
  });

  afterAll(() => prisma.$disconnect());

  it('returns copies with current holder (DuocGiu/DangMuon) and ordered FIFO waitlist', async () => {
    const gt = await createTitle(prisma, 'GT2', 'Giải tích 2', 3);
    const copies = await prisma.copy.findMany({ where: { titleId: gt.id }, orderBy: { barcode: 'asc' } });

    // Bản 1: A đang giữ; Bản 2: B đang mượn quá hạn; Bản 3: Sẵn sàng; C đang chờ ở hàng chờ
    const reqA = (await requests.create(a, gt.id)).request;
    await prisma.copy.update({ where: { id: copies[0].id }, data: { status: 'DangGiu' } });
    await prisma.borrowRequest.update({
      where: { id: reqA.id },
      data: { status: 'DuocGiu', copyId: copies[0].id, holdStartedAt: new Date(), holdExpiresAt: new Date(Date.now() + 3600e3) },
    });

    const reqB = await prisma.borrowRequest.create({ data: { userId: b.id, titleId: gt.id, status: 'DaNhan', copyId: copies[1].id } });
    await prisma.copy.update({ where: { id: copies[1].id }, data: { status: 'DangMuon' } });
    await prisma.loan.create({
      data: { requestId: reqB.id, copyId: copies[1].id, userId: b.id, dueAt: new Date(Date.now() - 3600e3) },
    });

    const reqC = (await requests.create(c, gt.id)).request;

    const detail = await lookup.getTitleDetail(gt.id);
    expect(detail.title).toMatchObject({ code: 'GT2', name: 'Giải tích 2' });
    expect(detail.copies).toHaveLength(3);
    expect(detail.copies[0]).toMatchObject({
      barcode: 'GT2-001',
      status: 'DangGiu',
      holder: { kind: 'HOLD', user: { id: a.id, studentCode: a.studentCode } },
    });
    expect(detail.copies[1]).toMatchObject({
      barcode: 'GT2-002',
      status: 'DangMuon',
      holder: { kind: 'LOAN', isOverdue: true, user: { id: b.id, studentCode: b.studentCode } },
    });
    expect(detail.copies[2]).toMatchObject({ barcode: 'GT2-003', status: 'SanSang', holder: null });
    expect(detail.waitlist).toEqual([
      expect.objectContaining({
        position: 1,
        requestId: reqC.id,
        user: expect.objectContaining({ id: c.id }),
      }),
    ]);
  });

  it('builds chronological timeline (newest first) by copy barcode and by student code', async () => {
    const gt = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: gt.id } });

    const reqA = (await requests.create(a, gt.id)).request;
    await prisma.copy.update({ where: { id: copy.id }, data: { status: 'DangGiu' } });
    await prisma.borrowRequest.update({
      where: { id: reqA.id },
      data: { status: 'DuocGiu', copyId: copy.id, holdStartedAt: new Date('2026-12-03T01:00:00Z'), holdExpiresAt: new Date('2026-12-03T01:05:00Z') },
    });
    await requests.create(b, gt.id);

    // Hết hạn giữ của A → tự chuyển sang B
    await holdExpiry.processExpiredHolds(new Date('2026-12-03T01:10:00Z'));

    const byCopy = await lookup.getTimeline('copy', 'gt1-001');
    expect(byCopy.mode).toBe('copy');
    expect(byCopy.subjectLabel).toBe('GT1-001');
    expect(byCopy.events.map((e) => e.action)).toEqual(
      expect.arrayContaining(['HOLD_EXPIRED', 'HOLD_ASSIGNED', 'COPY_HOLD_REASSIGNED', 'REQUEST_CREATED']),
    );
    // Mới nhất ở trên
    expect(new Date(byCopy.events[0].createdAt).getTime()).toBeGreaterThanOrEqual(
      new Date(byCopy.events[byCopy.events.length - 1].createdAt).getTime(),
    );

    const byStudent = await lookup.getTimeline('student', a.studentCode!);
    expect(byStudent.mode).toBe('student');
    expect(byStudent.events.map((e) => e.action)).toEqual(expect.arrayContaining(['HOLD_EXPIRED', 'REQUEST_CREATED']));
  });

  it('flags waiters currently studying a related course without changing FIFO order (TM-05, BR-19)', async () => {
    const gt = await createTitle(prisma, 'GT2', 'Giải tích 2', 0);
    const other = await createTitle(prisma, 'OT1', 'Môn khác', 0);

    const cGt = await prisma.course.create({ data: { code: 'MI1121', name: 'Giải tích II' } });
    const cOther = await prisma.course.create({ data: { code: 'IT3011', name: 'Cấu trúc dữ liệu' } });
    await prisma.courseMaterial.createMany({
      data: [
        { courseId: cGt.id, titleId: gt.id, kind: 'GiaoTrinhChinh' },
        { courseId: cOther.id, titleId: other.id, kind: 'GiaoTrinhChinh' },
      ],
    });

    // A vào hàng trước (không học môn GT2); B vào hàng sau (đang học GT2); C vào cuối (đã học xong GT2)
    await requests.create(a, gt.id);
    await requests.create(b, gt.id);
    await requests.create(c, gt.id);
    await prisma.studentCourseProgress.createMany({
      data: [
        { userId: a.id, courseId: cOther.id, term: '2026-1', status: 'DangHoc' },
        { userId: b.id, courseId: cGt.id, term: '2026-1', status: 'DangHoc' },
        { userId: c.id, courseId: cGt.id, term: '2025-2', status: 'DaHoc', score: 8.5 },
      ],
    });

    const detail = await lookup.getTitleDetail(gt.id);
    expect(detail.waitlist.map((w) => [w.position, w.user.id, w.isStudyingRelatedCourse])).toEqual([
      [1, a.id, false],
      [2, b.id, true],
      [3, c.id, false],
    ]);
  });
});
