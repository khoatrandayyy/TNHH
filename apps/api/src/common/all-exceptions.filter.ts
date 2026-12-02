import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErrorCode, type ApiErrorBody } from '@dt06/shared';
import { AppException } from './app.exception';

const DEFAULT_ERRORS: Record<number, { code: string; message: string }> = {
  400: { code: ErrorCode.BAD_REQUEST, message: 'Dữ liệu gửi lên không hợp lệ' },
  401: { code: ErrorCode.AUTH_UNAUTHORIZED, message: 'Bạn cần đăng nhập để tiếp tục' },
  403: { code: ErrorCode.AUTH_FORBIDDEN_ROLE, message: 'Bạn không có quyền thực hiện thao tác này' },
  404: { code: ErrorCode.NOT_FOUND, message: 'Không tìm thấy' },
};
const INTERNAL: { code: string; message: string } = { code: ErrorCode.INTERNAL_ERROR, message: 'Lỗi hệ thống, vui lòng thử lại sau' };

/** Đưa mọi lỗi về một định dạng chung (ApiErrorBody) với thông điệp tiếng Việt. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let { code, message } = INTERNAL;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      const body = exception.getResponse() as { code: string; message: string };
      ({ code, message } = body);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      ({ code, message } = DEFAULT_ERRORS[status] ?? (status >= 500 ? INTERNAL : { code: `HTTP_${status}`, message: exception.message }));
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    const body: ApiErrorBody = {
      statusCode: status,
      code,
      message,
      path: req.originalUrl ?? req.url,
      timestamp: new Date().toISOString(),
    };
    res.status(status).json(body);
  }
}
