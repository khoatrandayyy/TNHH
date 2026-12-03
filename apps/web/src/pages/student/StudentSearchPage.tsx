import { useEffect, useState } from 'react';
import { App, Button, Descriptions, Tag, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import type { CreateRequestResult, RequestQuota, TitleSearchItem } from '@dt06/shared';
import { NextTermBlock } from '../../components/student/NextTermBlock';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { SearchPage } from './SearchPage';

/** SV-01 + SV-02: tìm học liệu và gửi yêu cầu / xếp hàng chờ ngay trên kết quả. */
export function StudentSearchPage() {
  const { modal } = App.useApp();
  const notify = useNotify();
  const navigate = useNavigate();
  const [reloadKey, setReloadKey] = useState(0);
  const [quota, setQuota] = useState<RequestQuota | null>(null);

  useEffect(() => {
    api
      .get<RequestQuota>('/requests/quota')
      .then((res) => setQuota(res.data))
      .catch(() => setQuota(null));
  }, [reloadKey]);

  const viewRequests = (
    <Button size="small" onClick={() => navigate('/student/requests')}>
      Xem yêu cầu
    </Button>
  );

  const submit = async (item: TitleSearchItem) => {
    try {
      const { data } = await api.post<CreateRequestResult>('/requests', { titleId: item.id });
      const r = data.request;
      notify.info({
        title: r.awaitingHold ? 'Đã gửi yêu cầu · đang chờ thư viện giữ bản' : `Đã vào hàng chờ · vị trí ${r.position}`,
        description: item.name,
        action: viewRequests,
      });
    } catch (err) {
      notify.error({ title: 'Không gửi được yêu cầu', description: getErrorMessage(err) });
    } finally {
      setReloadKey((k) => k + 1);
    }
  };

  const confirm = (item: TitleSearchItem) => {
    const hasCopy = item.availableCopies > item.waitingCount;
    modal.confirm({
      icon: null,
      width: 460,
      title: hasCopy ? `Gửi yêu cầu “${item.name}”?` : `Xếp hàng chờ “${item.name}”?`,
      content: (
        <>
          <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
            {hasCopy
              ? 'Thư viện sẽ chọn một bản để giữ cho bạn và báo qua ứng dụng và email khi xong.'
              : `Hiện chưa có bản rảnh. Bạn sẽ đứng ở vị trí ${item.waitingCount + 1}. Khi có bản, thư viện giữ cho bạn và báo qua ứng dụng và email.`}
          </Typography.Paragraph>
          {quota && (
            <Descriptions column={1} size="small" styles={{ label: { width: 170 } }}>
              <Descriptions.Item label="Đang chờ sau khi gửi">
                <span className="num">
                  {quota.waiting + 1}/{quota.maxWaitingRequests}
                </span>
              </Descriptions.Item>
            </Descriptions>
          )}
        </>
      ),
      okText: hasCopy ? 'Gửi yêu cầu' : 'Xếp hàng chờ',
      cancelText: 'Để sau',
      onOk: () => submit(item),
    });
  };

  const renderAction = (item: TitleSearchItem) => {
    const mine = item.mine;
    if (mine?.borrowing) return <Tag>Bạn đang mượn</Tag>;
    if (mine?.request?.status === 'DuocGiu') return <Tag color="processing">Đã có bản giữ cho bạn</Tag>;
    if (mine?.request) return <Tag color="warning">Bạn đang chờ · vị trí {mine.request.position}</Tag>;
    const hasCopy = item.availableCopies > item.waitingCount;
    return (
      <Button type={hasCopy ? 'primary' : 'default'} size="small" onClick={() => confirm(item)}>
        {hasCopy ? 'Gửi yêu cầu' : 'Xếp hàng chờ'}
      </Button>
    );
  };

  const aside = quota && (
    <Typography.Text type="secondary">
      Hạn mức:{' '}
      <span className="num">
        {quota.activeHoldsAndLoans}/{quota.maxActiveHoldsAndLoans}
      </span>{' '}
      đang giữ hoặc mượn ·{' '}
      <span className="num">
        {quota.waiting}/{quota.maxWaitingRequests}
      </span>{' '}
      đang chờ
    </Typography.Text>
  );

  return (
    <SearchPage
      renderAction={renderAction}
      aside={aside}
      reloadKey={reloadKey}
      intro={<NextTermBlock reloadKey={reloadKey} renderAction={renderAction} />}
    />
  );
}
