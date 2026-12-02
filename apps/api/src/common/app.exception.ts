import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '@dt06/shared';

/** Lỗi nghiệp vụ có mã lỗi riêng và thông điệp tiếng Việt. */
export class AppException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode | string,
    message: string,
  ) {
    super({ code, message }, status);
  }
}
