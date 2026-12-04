import { useEffect, useState, type ReactNode } from 'react';
import { Button, Card, Flex, Skeleton, Tag, Typography } from 'antd';
import type { NextTermItem, NextTermRecommendations, TitleSearchItem } from '@dt06/shared';
import { api, getErrorMessage } from '../../lib/api';
import { color, radius } from '../../theme/tokens';

export interface NextTermBlockProps {
  /** Đổi giá trị để tải lại (sau khi SV gửi yêu cầu). */
  reloadKey: number;
  /** Nút hành động giống kết quả tìm kiếm (gửi yêu cầu / xếp hàng chờ). */
  renderAction: (item: TitleSearchItem) => ReactNode;
}

const toSearchItem = (i: NextTermItem): TitleSearchItem => ({
  ...i.title,
  availableCopies: i.availableCopies,
  totalCopies: i.totalCopies,
  waitingCount: i.waitingCount,
  softCopyUrl: i.softCopyUrl,
});

/** Tình trạng bản cứng / bản mềm của một học liệu (dùng chung với bản đồ kiến thức – TM-03). */
export function stockText(i: Pick<NextTermItem, 'availableCopies' | 'totalCopies' | 'waitingCount' | 'softCopyUrl'>): string {
  const parts = [i.availableCopies > 0 ? `Còn ${i.availableCopies}/${i.totalCopies} bản` : 'Hết bản cứng'];
  if (i.waitingCount > 0) parts.push(`${i.waitingCount} người đang chờ`);
  if (i.softCopyUrl) parts.push('Có bản mềm');
  return parts.join(' · ');
}

/** TM-02 (BR-15): "Chuẩn bị cho kỳ tới" trên trang chủ SV. */
export function NextTermBlock({ reloadKey, renderAction }: NextTermBlockProps) {
  const [data, setData] = useState<NextTermRecommendations | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get<NextTermRecommendations>('/recommendations/next-term')
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setError(null);
      })
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [reloadKey, retry]);

  const card = (children: ReactNode) => (
    <Card style={{ borderRadius: radius.card, borderColor: color.border, marginBottom: 24 }} styles={{ body: { padding: 20 } }}>
      <Typography.Title level={2} style={{ fontSize: 18, marginTop: 0 }}>
        Chuẩn bị cho kỳ tới
      </Typography.Title>
      {children}
    </Card>
  );

  if (error && !data) {
    return card(
      <Flex gap={12} align="center" wrap>
        <Typography.Text type="secondary">Không tải được gợi ý: {error}</Typography.Text>
        <Button size="small" onClick={() => setRetry((n) => n + 1)}>
          Thử lại
        </Button>
      </Flex>,
    );
  }
  if (!data) return card(<Skeleton active paragraph={{ rows: 3 }} />);
  if (!data.hasUpcoming) return card(<Typography.Text type="secondary">Chưa có lộ trình kỳ tới</Typography.Text>);
  if (data.groups.length === 0) {
    return card(<Typography.Text type="secondary">Bạn đã có yêu cầu cho mọi học liệu gợi ý của kỳ tới.</Typography.Text>);
  }

  return card(
    <Flex vertical gap={20}>
      {data.groups.map((g) => (
        <section key={g.course.id} aria-label={g.course.name}>
          <Typography.Text strong style={{ fontSize: 15 }}>
            {g.course.name}
          </Typography.Text>
          <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
            {g.items.map((i) => (
              <li key={i.title.id} style={{ padding: '10px 0', borderTop: `1px solid ${color.border}` }}>
                <Flex gap={12} align="center" justify="space-between" wrap>
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <Flex gap={8} align="center" wrap>
                      <Typography.Text strong>{i.title.name}</Typography.Text>
                      <Tag>{i.kind === 'GiaoTrinhChinh' ? 'Giáo trình chính' : 'Tham khảo'}</Tag>
                      {i.isReview && <Tag color="volcano">Nên ôn</Tag>}
                    </Flex>
                    <Typography.Text type="secondary" style={{ display: 'block' }}>
                      {i.reason}
                    </Typography.Text>
                    <Typography.Text type="secondary" className="num" style={{ fontSize: 13 }}>
                      {stockText(i)}
                    </Typography.Text>
                  </div>
                  {renderAction(toSearchItem(i))}
                </Flex>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Flex>,
  );
}
