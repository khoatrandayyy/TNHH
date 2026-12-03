import { useEffect, useState } from 'react';
import { HourglassOutlined, ReadOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import type { CreateRequestResult, RequestQuota, TitleSearchItem } from '@dt06/shared';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { StatusTag } from '../../components/StatusTag';
import { NextTermBlock } from '../../components/student/NextTermBlock';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { SearchPage } from './SearchPage';

const hasFreeCopy = (item: TitleSearchItem) => item.availableCopies > item.waitingCount;

/** SV-01 + SV-02: tìm học liệu và gửi yêu cầu / xếp hàng chờ ngay trên kết quả. */
export function StudentSearchPage() {
  const notify = useNotify();
  const navigate = useNavigate();
  const [reloadKey, setReloadKey] = useState(0);
  const [quota, setQuota] = useState<RequestQuota | null>(null);
  const [pending, setPending] = useState<TitleSearchItem | null>(null);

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
      setPending(null);
      setReloadKey((k) => k + 1);
    }
  };

  const renderAction = (item: TitleSearchItem) => {
    const mine = item.mine;
    let primary;
    if (mine?.borrowing) primary = <StatusTag kind="neutral">Bạn đang mượn</StatusTag>;
    else if (mine?.request?.status === 'DuocGiu') primary = <StatusTag kind="info">Đã có bản giữ cho bạn</StatusTag>;
    else if (mine?.request) primary = <StatusTag kind="info">Bạn đang chờ · vị trí {mine.request.position}</StatusTag>;
    else if (hasFreeCopy(item)) {
      primary = (
        <Button className="btn-navy" shape="round" onClick={() => setPending(item)}>
          Gửi yêu cầu
        </Button>
      );
    } else {
      primary = (
        <Button shape="round" onClick={() => setPending(item)}>
          Xếp hàng chờ
        </Button>
      );
    }

    if (item.availableCopies === 0 && item.softCopyUrl) {
      return (
        <Flex gap={8} wrap align="center">
          {primary}
          <Button
            shape="round"
            icon={<ReadOutlined />}
            href={item.softCopyUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Đọc bản mềm
          </Button>
        </Flex>
      );
    }
    return primary;
  };

  const aside = quota && (
    <span className="quota-pill">
      Hạn mức:{' '}
      <span className="num">
        {quota.activeHoldsAndLoans}/{quota.maxActiveHoldsAndLoans}
      </span>{' '}
      đang giữ hoặc mượn ·{' '}
      <span className="num">
        {quota.waiting}/{quota.maxWaitingRequests}
      </span>{' '}
      đang chờ
    </span>
  );

  const free = pending ? hasFreeCopy(pending) : false;
  const position = pending ? pending.waitingCount + 1 : 0;

  return (
    <>
      <SearchPage
        renderAction={renderAction}
        aside={aside}
        reloadKey={reloadKey}
        intro={<NextTermBlock reloadKey={reloadKey} renderAction={renderAction} />}
      />
      <ConfirmSheet
        open={pending !== null}
        tone="primary"
        title={pending ? (free ? `Gửi yêu cầu “${pending.name}”?` : `Xếp hàng chờ “${pending.name}”?`) : ''}
        okText={free ? 'Gửi yêu cầu' : 'Xếp hàng chờ'}
        cancelText="Để sau"
        onCancel={() => setPending(null)}
        onOk={() => (pending ? submit(pending) : undefined)}
      >
        {pending && (
          <Flex vertical gap={16} style={{ marginTop: 8 }}>
            <Flex gap={16} align="flex-start">
              {!free && (
                <span className="queue-chip num" aria-hidden="true">
                  #{position}
                </span>
              )}
              <Typography.Paragraph style={{ margin: 0 }}>
                {free
                  ? 'Thư viện sẽ chọn một bản để giữ cho bạn và báo qua ứng dụng và email khi xong.'
                  : `Hiện chưa có bản rảnh. Bạn sẽ đứng ở vị trí ${position}. Khi có bản, thư viện giữ cho bạn và báo qua ứng dụng và email.`}
              </Typography.Paragraph>
            </Flex>
            {quota && (
              <dl className="confirm-facts">
                <div>
                  <dt>
                    <HourglassOutlined aria-hidden /> Đang chờ sau khi gửi
                  </dt>
                  <dd className="num">
                    {quota.waiting + 1}/{quota.maxWaitingRequests}
                  </dd>
                </div>
              </dl>
            )}
          </Flex>
        )}
      </ConfirmSheet>
    </>
  );
}
