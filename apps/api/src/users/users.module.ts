import { Module } from '@nestjs/common';
import { StaffController } from './staff.controller';
import { StudentsController } from './students.controller';
import { UsersService } from './users.service';

@Module({
  controllers: [StudentsController, StaffController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
