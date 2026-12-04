import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type Graph from 'graphology';
import type Sigma from 'sigma';
import type { Settings } from 'sigma/settings';
import { ErrorBanner } from '../../components/ErrorBanner';
import { color, font, status } from '../../theme/tokens';
import { labelLines, type MapNodeAttributes } from './knowledge-map-graph';

export interface KnowledgeGraphHandle {
  zoomIn(): void;
  zoomOut(): void;
  reset(): void;
  /** Đưa camera tới một nút (sau khi tìm môn theo tên). */
  focus(nodeKey: string): void;
}

interface Props {
  graph: Graph<MapNodeAttributes>;
  selected: string | null;
  onClickNode: (nodeKey: string, attrs: MapNodeAttributes) => void;
  label: string;
}

/** Toàn cảnh: cả đồ thị nằm giữa khung. */
const HOME_VIEW = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
/** Bề ngang tối thiểu một cột học kỳ để nhãn đọc được; khung hẹp hơn thì mở sẵn ở mức phóng to. */
const COLUMN_PX = 140;
const LINE_PX = 15;

type DrawLabel = Settings<MapNodeAttributes>['defaultDrawNodeLabel'];

/** Nhãn môn và tiêu đề cột vẽ giữa, ngay dưới nút; nhãn học liệu giữ bên phải. */
const drawLabel: DrawLabel = (context, data) => {
  if (!data.label) return;
  const attrs = data as typeof data & { kind?: MapNodeAttributes['kind'] };
  context.fillStyle = color.text;
  if (attrs.kind === 'material') {
    context.textAlign = 'left';
    context.font = `500 12px ${font}`;
    context.fillText(data.label, data.x + data.size + 4, data.y + 4);
    return;
  }
  context.textAlign = 'center';
  if (attrs.kind === 'header') {
    context.font = `700 13px ${font}`;
    context.fillText(data.label, data.x, data.y - data.size - 6);
    return;
  }
  const { name, meta } = labelLines(data.label);
  const lines = [...name.map((text) => ({ text, weight: 600 })), ...(meta ? [{ text: meta, weight: 400 }] : [])];
  const top = data.y + data.size + 4;
  const widths = lines.map((l) => {
    context.font = `${l.weight} 12px ${font}`;
    return context.measureText(l.text).width;
  });
  const width = Math.max(...widths) + 8;
  context.fillStyle = 'rgba(255, 255, 255, 0.9)';
  context.fillRect(data.x - width / 2, top, width, lines.length * LINE_PX + 2);
  context.fillStyle = color.text;
  lines.forEach((l, i) => {
    context.font = `${l.weight} 12px ${font}`;
    context.fillText(l.text, data.x, top + 12 + i * LINE_PX);
  });
};

/** Nút nổi bật (đang chọn, kỳ tới, nên ôn): thêm vòng viền, nhãn vẫn ở dưới nút. */
const drawHover: DrawLabel = (context, data, settings) => {
  context.beginPath();
  context.arc(data.x, data.y, data.size + 3, 0, Math.PI * 2);
  context.strokeStyle = color.text;
  context.lineWidth = 2;
  context.stroke();
  drawLabel(context, data, settings);
};

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** ≤ 300ms; tắt khi người dùng bật giảm chuyển động. */
const duration = () => (reducedMotion() ? 0 : 250);

/** Khoảng cách hai cột đầu trên màn hình ở mức toàn cảnh; null nếu chỉ có một cột. */
function columnGapPx(s: Sigma<MapNodeAttributes>, graph: Graph<MapNodeAttributes>): number | null {
  const byX = new Map<number, string>();
  graph.forEachNode((key, a) => byX.set(a.x, key));
  const [first, second] = [...byX.keys()].sort((a, b) => a - b);
  if (second === undefined) return null;
  const screenX = (x: number) => s.framedGraphToViewport(s.getNodeDisplayData(byX.get(x)!)!).x;
  return Math.abs(screenX(second) - screenX(first));
}

/**
 * Khung đủ rộng thì thấy toàn cảnh; không đủ thì phóng vào môn kỳ tới để chữ không đè nhau,
 * chưa có môn kỳ tới (xem khung chương trình) thì bắt đầu từ cột đầu bên trái.
 */
function initialView(s: Sigma<MapNodeAttributes>, graph: Graph<MapNodeAttributes>) {
  const gap = columnGapPx(s, graph);
  const ratio = gap ? Math.min(1, gap / COLUMN_PX) : 1;
  if (ratio >= 1) return HOME_VIEW;
  const next = graph.findNode((_, a) => a.kind === 'course' && a.color === status.warning.fg);
  const pos = next ? s.getNodeDisplayData(next) : undefined;
  // Giữ giữa khung theo chiều dọc để tiêu đề cột không bị đẩy ra ngoài.
  if (pos) return { ...HOME_VIEW, ratio, x: pos.x };
  const left = Math.min(...graph.mapNodes((key) => s.getNodeDisplayData(key)?.x ?? 0));
  return { ...HOME_VIEW, ratio, x: left + ratio * 0.4 };
}

/** TM-03: vẽ đồ thị bằng Sigma.js (WebGL) – thu phóng bằng cuộn / chụm, kéo để di chuyển. */
export const KnowledgeGraph = forwardRef<KnowledgeGraphHandle, Props>(function KnowledgeGraph({ graph, selected, onClickNode, label }, ref) {
  const container = useRef<HTMLDivElement>(null);
  const sigma = useRef<Sigma<MapNodeAttributes> | null>(null);
  const clickRef = useRef(onClickNode);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    clickRef.current = onClickNode;
  }, [onClickNode]);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let renderer: Sigma<MapNodeAttributes> | null = null;
    let cancelled = false;
    // Nạp Sigma (WebGL) khi cần: tách khỏi bundle chính, trình duyệt không có WebGL chỉ hỏng ô bản đồ.
    import('sigma')
      .then(({ default: SigmaCtor }) => {
        if (cancelled) return;
        renderer = new SigmaCtor(graph, el, {
          defaultEdgeType: 'arrow',
          renderEdgeLabels: false,
          defaultDrawNodeLabel: drawLabel,
          defaultDrawNodeHover: drawHover,
          labelRenderedSizeThreshold: 0,
          stagePadding: 80,
          // Phóng to chỉ giãn khoảng cách; nút giữ nguyên cỡ để không che nhãn.
          zoomToSizeRatioFunction: () => 1,
          zIndex: true,
          minCameraRatio: 0.08,
          maxCameraRatio: 4,
        });
        renderer.getCamera().setState(initialView(renderer, graph));
        renderer.on('clickNode', ({ node }) => clickRef.current(node, graph.getNodeAttributes(node)));
        renderer.on('enterNode', ({ node }) => (el.style.cursor = graph.getNodeAttribute(node, 'kind') === 'header' ? 'grab' : 'pointer'));
        renderer.on('leaveNode', () => (el.style.cursor = 'grab'));
        sigma.current = renderer;
        setReady((n) => n + 1);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      renderer?.kill();
      sigma.current = null;
    };
  }, [graph]);

  // Nút đang chọn: to hơn và luôn có khung nhãn.
  useEffect(() => {
    const s = sigma.current;
    if (!s) return;
    s.setSetting('nodeReducer', (node, data) => (node === selected ? { ...data, size: (data.size ?? 9) * 1.4, highlighted: true, zIndex: 2 } : data));
  }, [selected, graph, ready]);

  useImperativeHandle(ref, () => ({
    zoomIn: () => sigma.current?.getCamera().animatedZoom({ duration: duration() }),
    zoomOut: () => sigma.current?.getCamera().animatedUnzoom({ duration: duration() }),
    reset: () => sigma.current?.getCamera().animate(HOME_VIEW, { duration: duration() }),
    focus: (nodeKey) => {
      const s = sigma.current;
      const pos = s?.getNodeDisplayData(nodeKey);
      if (s && pos) s.getCamera().animate({ x: pos.x, y: pos.y, ratio: 0.6 }, { duration: duration() });
    },
  }));

  if (failed) return <ErrorBanner message="Trình duyệt không vẽ được bản đồ. Bạn vẫn có thể tìm môn ở ô phía trên." />;
  return <div ref={container} className="kmap-canvas" role="img" aria-label={label} />;
});
