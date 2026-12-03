import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AimOutlined, ApartmentOutlined, MinusOutlined, PlusOutlined, ReadOutlined } from '@ant-design/icons';
import { Button, Flex, Select, Skeleton, Typography, Switch } from 'antd';
import { useNavigate } from 'react-router-dom';
import type { KnowledgeMap } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { PageHeader } from '../../components/PageHeader';
import { StatusTag } from '../../components/StatusTag';
import { stockText } from '../../components/student/NextTermBlock';
import { api, getErrorMessage } from '../../lib/api';
import { KnowledgeGraph, type KnowledgeGraphHandle } from './KnowledgeGraph';
import { createCourseGraph, formatScore, isHiddenByDefault, MAP_STATE, MAP_STATE_ORDER, normalize, showMaterials, type MapNodeAttributes } from './knowledge-map-graph';
import './knowledge-map.css';

const detailPath = (name: string) => `/student?q=${encodeURIComponent(name)}`;

/** TM-03 (BR-16): lộ trình học của SV dưới dạng đồ thị – môn là nút, mũi tên là quan hệ tiên quyết. */
export function KnowledgeMapPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<KnowledgeMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [showUnplanned, setShowUnplanned] = useState(false);
  const graphRef = useRef<KnowledgeGraphHandle>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    api
      .get<KnowledgeMap>('/recommendations/knowledge-map')
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setError(null);
      })
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [retry]);

  const hiddenCount = useMemo(() => data?.nodes.filter(isHiddenByDefault).length ?? 0, [data]);
  // Lộ trình trống hoàn toàn thì luôn vẽ mọi môn, nếu không bản đồ sẽ trắng.
  const onlyUnplanned = !!data && data.nodes.every((n) => !n.term);
  const graph = useMemo(() => (data ? createCourseGraph(data, { showUnplanned: showUnplanned || onlyUnplanned }) : null), [data, showUnplanned, onlyUnplanned]);

  // Bấm môn → mở rộng nút học liệu của môn đó ngay trên đồ thị.
  useEffect(() => {
    if (graph && data) showMaterials(graph, data, selected ? [selected] : []);
  }, [graph, data, selected]);

  // Khung học liệu nằm dưới bản đồ: chọn môn thì cuộn cho thấy, kẻo tưởng bấm không có gì.
  useEffect(() => {
    if (!selected) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    panelRef.current?.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }, [selected]);

  const onClickNode = useCallback(
    (_key: string, attrs: MapNodeAttributes) => {
      if (attrs.kind === 'header') return;
      if (attrs.kind === 'material' && attrs.titleName) navigate(detailPath(attrs.titleName));
      else if (selected === attrs.courseId) setSelected(null);
      else {
        setSelected(attrs.courseId);
        graphRef.current?.focus(attrs.courseId);
      }
    },
    [navigate, selected],
  );

  const courseOptions = useMemo(
    () =>
      (data?.nodes ?? [])
        .map((n) => ({ value: n.id, label: n.name, search: normalize(`${n.name} ${n.code}`) }))
        .sort((a, b) => a.label.localeCompare(b.label, 'vi')),
    [data],
  );

  const pick = (courseId: string) => {
    const picked = data?.nodes.find((n) => n.id === courseId);
    if (picked && isHiddenByDefault(picked)) setShowUnplanned(true);
    setSelected(courseId);
    graphRef.current?.focus(courseId);
  };

  const major = data?.major;
  const columnsText = major
    ? data.hasProgress
      ? `Khung chương trình ngành ${major.code} – ${major.name}. Mỗi cột là một học kỳ`
      : `Khung chương trình ngành ${major.code} – ${major.name}: mỗi cột là một kỳ trong khung`
    : 'Mỗi cột là một học kỳ trong lộ trình của bạn';
  const header = <PageHeader title="Bản đồ kiến thức" description={`${columnsText}, mũi tên chỉ từ môn cần học trước. Bấm vào môn để xem học liệu.`} />;

  if (error && !data) {
    return (
      <>
        {header}
        <ErrorBanner message={`Không tải được bản đồ: ${error}`} onRetry={() => setRetry((n) => n + 1)} />
      </>
    );
  }
  if (!data || !graph) {
    return (
      <>
        {header}
        <div className="kmap-skeleton" aria-busy="true" aria-live="polite" aria-label="Đang tải bản đồ">
          <Skeleton.Node active>
            <span />
          </Skeleton.Node>
        </div>
      </>
    );
  }
  // Có ngành thì vẫn vẽ được khung chương trình dù chưa có lộ trình riêng.
  if ((!data.hasProgress && !data.major) || data.nodes.length === 0) {
    return (
      <>
        {header}
        <EmptyState icon={<ApartmentOutlined />} title="Chưa có lộ trình học" hint="Thư viện chưa có lộ trình và bảng điểm của bạn nên chưa vẽ được bản đồ." />
      </>
    );
  }

  const course = selected ? data.nodes.find((n) => n.id === selected) : undefined;
  const materials = course ? (data.materialsByCourse[course.id] ?? []) : [];
  const threshold = formatScore(data.reviewThreshold);
  const legendLabel = (state: keyof typeof MAP_STATE) =>
    state === 'Dat' ? `Đạt (≥ ${threshold})` : state === 'ChuaDat' ? `Dưới ${threshold} / trượt` : MAP_STATE[state].label;

  return (
    <>
      {header}
      <Flex className="kmap-toolbar" gap={12} align="flex-end" justify="space-between" wrap>
        <label className="kmap-search">
          <span className="kmap-search__label">Tìm môn</span>
          <Select
            showSearch
            allowClear
            placeholder="Gõ tên môn"
            value={selected ?? undefined}
            options={courseOptions}
            filterOption={(input, option) => (option?.search ?? '').includes(normalize(input))}
            onChange={(v?: string) => (v ? pick(v) : setSelected(null))}
            notFoundContent="Không có môn nào khớp"
            style={{ width: '100%' }}
          />
        </label>
        <Flex gap={8}>
          <Button shape="circle" icon={<PlusOutlined />} aria-label="Phóng to" onClick={() => graphRef.current?.zoomIn()} />
          <Button shape="circle" icon={<MinusOutlined />} aria-label="Thu nhỏ" onClick={() => graphRef.current?.zoomOut()} />
          <Button shape="circle" icon={<AimOutlined />} aria-label="Về toàn cảnh" onClick={() => graphRef.current?.reset()} />
        </Flex>
      </Flex>

      {hiddenCount > 0 && !onlyUnplanned && (
        <label className="kmap-toggle">
          <Switch checked={showUnplanned} onChange={setShowUnplanned} />
          <span>{data.major ? `Hiện thêm ${hiddenCount} môn trong khung ngành ${data.major.code}` : `Hiện ${hiddenCount} môn ngoài lộ trình`}</span>
        </label>
      )}

      <ul className="kmap-legend" aria-label="Chú thích màu">
        {MAP_STATE_ORDER.map((state) => (
          <li key={state}>
            <span className="kmap-legend__dot" style={{ background: MAP_STATE[state].color }} aria-hidden="true" />
            {legendLabel(state)}
          </li>
        ))}
        <li>
          <span className="kmap-legend__dot kmap-legend__dot--focus" aria-hidden="true" />
          Nút to: môn kỳ tới / nên ôn
        </li>
        <li>Nhãn môn: còn bao nhiêu bản giữ được ngay, hoặc hết bản và số người chờ</li>
      </ul>

      <KnowledgeGraph
        ref={graphRef}
        graph={graph}
        selected={selected}
        onClickNode={onClickNode}
        label={`Bản đồ kiến thức gồm ${data.nodes.length} môn. Dùng ô Tìm môn để chọn môn bằng bàn phím.`}
      />

      <section ref={panelRef} className="kmap-panel" aria-live="polite" aria-label={course ? `Học liệu môn ${course.name}` : 'Học liệu'}>
        {!course ? (
          <Typography.Text style={{ color: 'inherit' }}>Bấm vào một môn trên bản đồ hoặc tìm môn để xem học liệu.</Typography.Text>
        ) : (
          <>
            <Flex gap={8} align="center" wrap style={{ marginBottom: 12 }}>
              <Typography.Title level={2} style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
                {course.name}
              </Typography.Title>
              <span className="num kmap-panel__code">{course.code}</span>
              <StatusTag kind={MAP_STATE[course.state].kind}>{legendLabel(course.state)}</StatusTag>
              {course.score !== null && <span className="num">Điểm {formatScore(course.score)}</span>}
              {course.isReview && <StatusTag kind="warning">Nên ôn</StatusTag>}
            </Flex>
            {materials.length === 0 ? (
              <Typography.Text>Môn này chưa có học liệu trong thư viện.</Typography.Text>
            ) : (
              <ul className="kmap-materials">
                {materials.map((m) => (
                  <li key={m.title.id} className="kmap-material">
                    <div className="kmap-material__info">
                      <Flex gap={8} align="center" wrap>
                        <ReadOutlined aria-hidden="true" className="kmap-material__icon" />
                        <Typography.Text strong>{m.title.name}</Typography.Text>
                        <StatusTag kind="neutral">{m.kind === 'GiaoTrinhChinh' ? 'Giáo trình chính' : 'Tham khảo'}</StatusTag>
                      </Flex>
                      <Typography.Text className="num kmap-material__stock">{stockText(m)}</Typography.Text>
                    </div>
                    <Flex gap={8} wrap>
                      {m.availableCopies === 0 && m.softCopyUrl && (
                        <Button shape="round" href={m.softCopyUrl} target="_blank" rel="noopener noreferrer">
                          Đọc bản mềm
                        </Button>
                      )}
                      <Button className="btn-navy" shape="round" onClick={() => navigate(detailPath(m.title.name))}>
                        Xem chi tiết
                      </Button>
                    </Flex>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </>
  );
}
