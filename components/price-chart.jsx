'use client';

import { useId, useEffect, useRef, useState } from 'react';
import { monthly, money } from '../lib/shared/trades.mjs';

export default function PriceChart({ trades, months }) {
  const id = useId().replaceAll(':', '');
  const container = useRef(null);
  const [width, setWidth] = useState(680);
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) => setWidth(Math.max(290, Math.min(680, entry.contentRect.width))));
    resize.observe(container.current);
    return () => resize.disconnect();
  }, []);
  const points = monthly(trades, months);
  const values = points.filter(point => point.average !== null).map(point => point.average);
  if (!values.length) return <div ref={container} className="chart"><div className="chart-no-data">표시할 거래 자료가 없어요.</div></div>;
  const height = 180, left = width < 450 ? 43 : 61, right = 18, top = 17, bottom = 29;
  const min = Math.min(...values), max = Math.max(...values);
  const pad = Math.max((max - min) * .35, max * .035, 500);
  const low = Math.max(0, min - pad), high = max + pad;
  const x = index => left + (months.length === 1 ? (width - left - right) / 2 : index * (width - left - right) / (months.length - 1));
  const y = price => top + (high - price) / (high - low) * (height - top - bottom);
  const segments = [];
  let segment = [];
  for (let i = 0; i < points.length; i++) {
    if (points[i].average === null) { if (segment.length) segments.push(segment); segment = []; }
    else segment.push({ x: x(i), y: y(points[i].average) });
  }
  if (segment.length) segments.push(segment);
  const description = points.filter(point => point.count).map(point => `${point.month.slice(0, 4)}년 ${point.month.slice(4)}월 ${money(point.average)}, ${point.count}건`).join('. ');
  return <div ref={container} className="chart"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title ${id}-description`}>
    <title id={`${id}-title`}>월별 평균 거래가</title><desc id={`${id}-description`}>{description}</desc>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#88a67a" stopOpacity=".2" /><stop offset="100%" stopColor="#88a67a" stopOpacity=".01" /></linearGradient></defs>
    {Array.from({ length: 4 }, (_, index) => {
      const value = low + (high - low) * index / 3;
      return <g key={index}><line x1={left} x2={width - right} y1={y(value)} y2={y(value)} /><text x={left - 11} y={y(value) + 3} textAnchor="end">{(value / 10000).toFixed(1)}억</text></g>;
    })}
    {segments.filter(part => part.length > 1).map((part, index) => {
      const line = part.map((point, i) => `${i ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
      return <g key={index}><path d={`${line} L${part.at(-1).x},${height - bottom} L${part[0].x},${height - bottom} Z`} fill={`url(#${id})`} /><path className="trend-line" d={line} /></g>;
    })}
    {points.map((point, index) => <g key={point.month}>{point.average !== null && <circle cx={x(index)} cy={y(point.average)} r="3.8"><title>{`${point.month.slice(0, 4)}년 ${point.month.slice(4)}월: ${money(point.average)}, ${point.count}건`}</title></circle>}<text x={x(index)} y={height - 7} textAnchor="middle">{months.length > 6 && index % 2 ? '' : `${Number(point.month.slice(4))}월`}</text></g>)}
  </svg></div>;
}
