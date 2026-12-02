import { Global, Module } from '@nestjs/common';
import { DevMailController } from './dev-mail.controller';
import { MailService } from './mail.service';

@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
  controllers: process.env.NODE_ENV === 'production' ? [] : [DevMailController],
})
export class MailModule {}
