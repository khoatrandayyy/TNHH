import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { APP_TIMEZONE } from '@dt06/shared';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.locale('vi');
dayjs.tz.setDefault(APP_TIMEZONE);

export { dayjs };

/** Hiển thị thời điểm theo giờ Việt Nam (NFR-05), VD "02/12/2026 08:30". */
export function formatDateTime(value: string | number | Date): string {
  return dayjs(value).tz(APP_TIMEZONE).format('DD/MM/YYYY HH:mm');
}
