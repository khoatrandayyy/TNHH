import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type Graph from 'graphology';
import Sigma from 'sigma';
import { ErrorBanner } from '../../components/ErrorBanner';
import { color, font } from '../../theme/tokens';
import type { MapNodeAttributes } from './knowledge-map-graph';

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

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** ≤ 300ms; tắt khi người dùng bật giảm chuyển động. */
const duration = () => (reducedMotion() ? 0 : 250);

/** TM-03: vẽ đồ thị bằng Sigma.js (WebGL) – thu phóng bằng cuộn / chụm, kéo để di chuyển. */
export const KnowledgeGraph = forwardRef<KnowledgeGraphHandle, Props>(function KnowledgeGraph({ graph, selected, onClickNode, label }, ref) {
  const container = useRef<HTMLDivElement>(null);
  const sigma = useRef<Sigma<MapNodeAttributes> | null>(null);
  const clickRef = useRef(onClickNode);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    clickRef.current = onClickNode;
  }, [onClickNode]);

  useEffect(() => {
    if (!container.current) return;
    let renderer: Sigma<MapNodeAttributes>;
    try {
      renderer = new Sigma(graph, container.current, {
        defaultEdgeType: 'arrow',
        renderEdgeLabels: false,
        labelFont: font,
        labelSize: 13,
        labelWeight: '500',
        labelColor: { color: color.text },
        labelRenderedSizeThreshold: 0,
        zIndex: true,
        minCameraRatio: 0.08,
        maxCameraRatio: 4,
      });
    } catch {
      setFailed(true);
      return;
    }
    renderer.on('clickNode', ({ node }) => clickRef.current(node, graph.getNodeAttributes(node)));
    renderer.on('enterNode', () => container.current && (container.current.style.cursor = 'pointer'));
    renderer.on('leaveNode', () => container.current && (container.current.style.cursor = 'grab'));
    sigma.current = renderer;
    return () => {
      renderer.kill();
      sigma.current = null;
    };
  }, [graph]);

  // Nút đang chọn: to hơn và luôn có khung nhãn.
  useEffect(() => {
    const s = sigma.current;
    if (!s) return;
    s.setSetting('nodeReducer', (node, data) => (node === selected ? { ...data, size: (data.size ?? 9) * 1.4, highlighted: true, zIndex: 2 } : data));
  }, [selected, graph]);

  useImperativeHandle(ref, () => ({
    zoomIn: () => sigma.current?.getCamera().animatedZoom({ duration: duration() }),
    zoomOut: () => sigma.current?.getCamera().animatedUnzoom({ duration: duration() }),
    reset: () => sigma.current?.getCamera().animatedReset({ duration: duration() }),
    focus: (nodeKey) => {
      const s = sigma.current;
      const pos = s?.getNodeDisplayData(nodeKey);
      if (s && pos) s.getCamera().animate({ x: pos.x, y: pos.y, ratio: 0.5 }, { duration: duration() });
    },
  }));

  if (failed) return <ErrorBanner message="Trình duyệt không vẽ được bản đồ. Bạn vẫn có thể tìm môn ở ô phía trên." />;
  return <div ref={container} className="kmap-canvas" role="img" aria-label={label} />;
});
