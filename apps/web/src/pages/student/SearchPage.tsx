import { useEffect, useState, type ReactNode } from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { Card, Flex, Input, Typography } from 'antd';
import { useSearchParams } from 'react-router-dom';
import type { TitleSearchItem, TitleSearchResult } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { PageHeader } from '../../components/PageHeader';
import { StatusTag } from '../../components/StatusTag';
import { api, getErrorMessage } from '../../lib/api';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import './search.css';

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

/** SV-01: tìm học liệu theo một phần tên, có dấu hay không dấu. Kết quả là danh sách thẻ ở mọi cỡ màn. */
export function SearchPage({ renderAction, aside, intro, reloadKey = 0 }: SearchPageProps) {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(() => params.get('q') ?? '');
  const query = useDebouncedValue(text.trim(), 300);
  const [result, setResult] = useState<TitleSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  // Khóa của lần tải đã xong; khác khóa hiện tại nghĩa là đang tải.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const requestKey = `${query}|${reloadKey}|${retryKey}`;
  const loading = loadedKey !== requestKey;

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
  }, [query, reloadKey, retryKey, requestKey, setParams]);

  const items = result?.items ?? [];

  return (
    <>
      <PageHeader title="Tìm học liệu" description="Gõ một phần tên sách, có dấu hay không dấu đều được." />
      <div className="search-band">
        <Input
          size="large"
          allowClear
          autoFocus
          prefix={<SearchOutlined aria-hidden className="search-band__icon" />}
          placeholder="Ví dụ: giai tich"
          aria-label="Tên học liệu"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="search-band__input"
        />
      </div>
      <Flex justify="space-between" align="center" gap={12} wrap className="search-summary">
        <Typography.Text className="search-summary__count" aria-live="polite">
          {result && !loading ? `${result.total} kết quả${result.total > items.length ? ` · hiện ${items.length} đầu tiên` : ''}` : ' '}
        </Typography.Text>
        {aside}
      </Flex>

      {error && <ErrorBanner message={error} onRetry={() => setRetryKey((k) => k + 1)} />}
      {!query && intro}

      {loading && !result ? (
        <ListSkeleton variant="card" />
      ) : items.length === 0 && !error ? (
        <Card>
          <EmptyState
            icon={<SearchOutlined />}
            title={query ? `Không tìm thấy “${query}”` : 'Không tìm thấy'}
            hint={query ? 'Thử một phần tên ngắn hơn, ví dụ “giai tich”.' : 'Thư viện chưa có học liệu nào.'}
          />
        </Card>
      ) : (
        <ul className="title-list" aria-busy={loading}>
          {items.map((item) => (
            <li key={item.id} className="title-card">
              <div className="title-card__main">
                <span className="title-card__name">{item.name}</span>
                <span className="title-card__meta">
                  {item.author ?? 'Không rõ tác giả'} · {item.code}
                </span>
                <Flex gap={8} wrap className="title-card__tags">
                  <StatusTag kind={item.availableCopies > 0 ? 'success' : 'warning'}>
                    Sẵn sàng{' '}
                    <span className="num">
                      {item.availableCopies} / {item.totalCopies}
                    </span>
                  </StatusTag>
                  <StatusTag kind="neutral">
                    <span className="num">{item.waitingCount}</span> người chờ
                  </StatusTag>
                </Flex>
              </div>
              {renderAction && <div className="title-card__action">{renderAction(item)}</div>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
