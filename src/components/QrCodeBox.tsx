import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  fallbackSvg?: string;
  label?: string;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({ value, fallbackSvg, label = 'QR Code' }) => {
  const [svg, setSvg] = useState<string>(fallbackSvg ?? '');

  useEffect(() => {
    let cancelled = false;
    if (!value) return;

    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      width: 180,
      color: { dark: '#0b2d22', light: '#ffffff' },
    })
      .then((rendered) => {
        if (!cancelled) setSvg(rendered);
      })
      .catch(() => {
        if (!cancelled && fallbackSvg) setSvg(fallbackSvg);
      });

    return () => {
      cancelled = true;
    };
  }, [value, fallbackSvg]);

  if (!svg) return null;

  return (
    <div
      className="qr-box"
      dangerouslySetInnerHTML={{ __html: svg }}
      aria-label={label}
    />
  );
};
