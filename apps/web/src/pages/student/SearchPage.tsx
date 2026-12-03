import { useEffect, useState, type ReactNode } from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { Alert, Card, Flex, Grid, Input, Skeleton, Table, Typography } from 'antd';
import { useSearchParams } from 'react-router-dom';
import type { TitleSearchItem, TitleSearchResult } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';
import { useDebouncedValue } from '../../lib/useDebouncedValue';

export interface SearchPageProps {
  /** Hành động cho từng đầu sách (SV-02 gắn nút gửi yêu cầu). */
  renderAction?: (item: TitleSearchItem) => ReactNode;
  /** Thông tin thêm dưới ô tìm (VD hạn mức BR-08). */
  aside?: ReactNode;
  /** Đổi giá trị này để tải lại kết quả (VD sau khi gửi yêu cầu). */
  reloadKey?: number;
  /** Nội dung hiện giữa ô tìm kiếm và danh sách khi chưa gõ từ khóa (VD gợi ý trước kỳ – TM-02). */
  intro?: ReactNode;
}

/** SV-01: tìm học liệu theo một phần tên, có dấu hay không dấu. */
export function SearchPage({ renderAction, aside, intro, reloadKey = 0 }: SearchPageProps) {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(() => params.get('q') ?? '');
  const query = useDebouncedValue(text.trim(), 300);
  const [result, setResult] = useState<TitleSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Khóa của lần tải đã xong; khác khóa hiện tại nghĩa là đang tải.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const requestKey = `${query}|${reloadKey}`;
  const loading = loadedKey !== requestKey;
  const isPhone = Grid.useBreakpoint().sm === false;

  useEffect(() => {
    setParams(query ? { q: query } : {}, { replace: true });
    let active = true;
    api
      .get<TitleSearchResult>('/catalog/titles', { params: { q: query } })
      .then((res) => {
        if (!active) return;
        setResult(res.data);
        setError(null);
      })
      .catch((err) => active && setError(getErrorMessage(err)))
      .finally(() => active && setLoadedKey(requestKey));
    return () => {
      active = false;
    };
  }, [query, reloadKey, requestKey, setParams]);

  const items = result?.items ?? [];

  return (
    <>
      <PageHeader title="Tìm học liệu" description="Gõ một phần tên sách, có dấu hay không dấu đều được." />
      <Input
        size="large"
        allowClear
        autoFocus
        prefix={<SearchOutlined aria-hidden />}
        placeholder="Ví dụ: giai tich"
        aria-label="Tên học liệu"
        value={text}
        onChange={(e) => setText(e.target.value)}
        style={{ marginBottom: 12 }}
      />
      <Flex justify="space-between" gap={12} wrap style={{ marginBottom: 16, fontSize: 14 }}>
        <Typography.Text type="secondary" aria-live="polite">
          {result && !loading ? `${result.total} kết quả${result.total > items.length ? ` · hiện ${items.length} đầu tiên` : ''}` : ' '}
        </Typography.Text>
        {aside}
      </Flex>

      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      {!query && intro}

      {loading && !result ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : items.length === 0 && !error ? (
        <Card>
          <EmptyState
            icon={<SearchOutlined />}
            title={query ? `Không tìm thấy “${query}”` : 'Không tìm thấy'}
            hint={query ? 'Thử một phần tên ngắn hơn, ví dụ “giai tich”.' : 'Thư viện chưa có học liệu nào.'}
          />
        </Card>
      ) : isPhone ? (
        <Flex vertical gap={12}>
          {items.map((item) => (
            <Card key={item.id} size="small" styles={{ body: { padding: 16 } }}>
              <Typography.Text strong style={{ fontSize: 16 }}>
                {item.name}
              </Typography.Text>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 14 }}>
                  {item.author ?? 'Không rõ tác giả'} · {item.code}
                </Typography.Text>
              </div>
              <div style={{ margin: '8px 0 12px' }}>
                Sẵn sàng{' '}
                <b className="num">
                  {item.availableCopies}/{item.totalCopies}
                </b>{' '}
                · Người chờ <b className="num">{item.waitingCount}</b>
              </div>
              {renderAction?.(item)}
            </Card>
          ))}
        </Flex>
      ) : (
        <Table<TitleSearchItem>
          rowKey="id"
          loading={loading}
          dataSource={items}
          pagination={false}
          columns={[
            {
              title: 'Đầu sách',
              key: 'name',
              render: (_, item) => (
                <>
                  <Typography.Text strong>{item.name}</Typography.Text>
                  <br />
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {item.code}
                  </Typography.Text>
                </>
              ),
            },
            { title: 'Tác giả', dataIndex: 'author', render: (author: string | null) => author ?? '—' },
            {
              title: 'Sẵn sàng / Tổng',
              key: 'copies',
              align: 'right',
              render: (_, item) => (
                <span className="num">
                  {item.availableCopies} / {item.totalCopies}
                </span>
              ),
            },
            { title: 'Người chờ', dataIndex: 'waitingCount', align: 'right', render: (n: number) => <span className="num">{n}</span> },
            ...(renderAction ? [{ title: '', key: 'action', align: 'right' as const, render: (_: unknown, item: TitleSearchItem) => renderAction(item) }] : []),
          ]}
        />
      )}
    </>
  );
}
