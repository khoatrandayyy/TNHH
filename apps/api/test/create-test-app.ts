import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { MailService } from '../src/mail/mail.service';

export type PrismaMock = {
  $queryRaw: jest.Mock;
  user: { findUnique: jest.Mock };
};

export function createPrismaMock(): PrismaMock {
  return {
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: { findUnique: jest.fn().mockResolvedValue(null) },
  };
}

/** Dựng app giống hệt main.ts nhưng thay Prisma và Mail bằng mock (không cần Supabase / Mailpit). */
export async function createTestApp(prisma: PrismaMock = createPrismaMock()) {
  const mail = { send: jest.fn().mockResolvedValue({ messageId: 'test-message-id' }) };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .overrideProvider(MailService)
    .useValue(mail)
    .compile();
  const app: INestApplication = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return { app, prisma, mail };
}
