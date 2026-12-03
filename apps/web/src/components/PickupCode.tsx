import { useEffect, useRef } from 'react';
import { Typography } from 'antd';
import JsBarcode from 'jsbarcode';
import { color } from '../theme/tokens';

/** Mã nhận sách (NV-02): số 4 chữ số + mã vạch Code 128 để thủ thư quét. */
export function PickupCode({ code, expired = false }: { code: string; expired?: boolean }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (expired || !svgRef.current) return;
    try {
      JsBarcode(svgRef.current, code, { format: 'CODE128', displayValue: false, height: 48, width: 2, margin: 0, lineColor: color.navy });
    } catch {
      // Không vẽ được mã vạch thì số mã bên dưới vẫn đủ để NV gõ tay.
    }
  }, [code, expired]);

  if (expired) {
    return <Typography.Text type="secondary">Mã {code} đã hết hiệu lực</Typography.Text>;
  }
  return (
    <div role="group" aria-label={`Mã nhận sách ${code}`} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <svg ref={svgRef} aria-hidden="true" />
      <span className="num" style={{ fontSize: 22, fontWeight: 700, letterSpacing: 6, color: color.navy }}>
        {code}
      </span>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        Đưa mã này cho thủ thư quét
      </Typography.Text>
    </div>
  );
}
