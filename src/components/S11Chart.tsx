import React, { useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';
import { useApp } from '../store/AppContext';

type DisplayMode = 'magnitude' | 'phase' | 'smith' | 'dielectric';

function formatFreq(hz: number): string {
  if (hz >= 1e9) return `${(hz / 1e9).toFixed(2)}GHz`;
  if (hz >= 1e6) return `${(hz / 1e6).toFixed(0)}MHz`;
  return `${(hz / 1e3).toFixed(0)}kHz`;
}

export function S11Chart() {
  const { state } = useApp();
  const [mode, setMode] = useState<DisplayMode>('magnitude');

  const s11 = state.liveS11;
  const dielectric = state.currentResult?.dielectricData ?? [];

  // 对S11数据降采样以提高渲染性能
  const downsample = (arr: typeof s11, maxPts = 200) => {
    if (arr.length <= maxPts) return arr;
    const step = Math.ceil(arr.length / maxPts);
    return arr.filter((_, i) => i % step === 0);
  };

  const s11Data = downsample(s11).map(p => ({
    freq: p.frequency,
    mag: parseFloat(p.magnitude.toFixed(2)),
    phase: parseFloat(p.phase.toFixed(2)),
    real: parseFloat(p.real.toFixed(4)),
    imag: parseFloat(p.imag.toFixed(4)),
  }));

  const dielectricDataMapped = dielectric.map(p => ({
    freq: p.frequency,
    epReal: parseFloat(p.epsilonReal.toFixed(3)),
    epImag: parseFloat(p.epsilonImag.toFixed(3)),
  }));
  // downsample dielectric
  const maxPts = 200;
  const step2 = Math.ceil(dielectricDataMapped.length / maxPts);
  const dielectricData = dielectricDataMapped.filter((_, i) => i % Math.max(step2, 1) === 0);

  const tabs: { key: DisplayMode; label: string }[] = [
    { key: 'magnitude', label: '|S11| (dB)' },
    { key: 'phase', label: '相位 (°)' },
    { key: 'smith', label: 'Smith图' },
    { key: 'dielectric', label: '介电常数' },
  ];

  const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: number }) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="bg-gray-900 border border-gray-600 rounded-lg p-2 text-xs shadow-xl">
        <p className="text-gray-400 mb-1">{formatFreq(label ?? 0)}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color }}>
            {p.name}: <span className="font-mono font-bold">{p.value}</span>
          </p>
        ))}
      </div>
    );
  };

  // Smith Chart (SVG-based, simplified)
  const SmithChart = () => {
    const cx = 150, cy = 150, r = 130;
    const toSVG = (re: number, im: number) => {
      const x = cx + re * r;
      const y = cy - im * r;
      return [x, y];
    };

    const points = downsample(s11, 300);
    const pathD = points.map((p, i) => {
      const [x, y] = toSVG(p.real, p.imag);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

    return (
      <svg viewBox="0 0 300 300" className="w-full h-full max-h-56">
        {/* 外圆 */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#374151" strokeWidth="1.5" />
        {/* 实轴 */}
        <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke="#374151" strokeWidth="0.8" strokeDasharray="3,3" />
        {/* 虚轴 */}
        <line x1={cx} y1={cy - r} x2={cx} y2={cy + r} stroke="#374151" strokeWidth="0.8" strokeDasharray="3,3" />
        {/* r=0 圆（单位圆） */}
        <circle cx={cx} cy={cy} r={r * 0.5} fill="none" stroke="#1f2937" strokeWidth="0.8" strokeDasharray="2,4" />
        {/* 标注 */}
        <text x={cx + r + 4} y={cy + 4} fill="#6b7280" fontSize="8">+1</text>
        <text x={cx - r - 16} y={cy + 4} fill="#6b7280" fontSize="8">-1</text>
        <text x={cx - 3} y={cy - r - 4} fill="#6b7280" fontSize="8">+j</text>
        <text x={cx - 3} y={cy + r + 12} fill="#6b7280" fontSize="8">-j</text>
        <text x={cx - 2} y={cy - 2} fill="#4b5563" fontSize="7">0</text>
        {/* 轨迹 */}
        {points.length > 1 && (
          <path d={pathD} fill="none" stroke="#06b6d4" strokeWidth="1.5" strokeLinecap="round" />
        )}
        {/* 端点 */}
        {points.length > 0 && (() => {
          const last = points[points.length - 1];
          const [lx, ly] = toSVG(last.real, last.imag);
          return <circle cx={lx} cy={ly} r={3} fill="#06b6d4" />;
        })()}
        <text x={8} y={16} fill="#6b7280" fontSize="9">Smith Chart (Γ 平面)</text>
      </svg>
    );
  };

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700 h-full flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold text-gray-200">频谱分析</h2>
        {s11.length > 0 && (
          <span className="text-xs text-gray-500 ml-auto">{s11.length} 频点</span>
        )}
      </div>

      {/* Tab选择 */}
      <div className="flex gap-1 mb-3 bg-gray-900 rounded-lg p-1">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setMode(tab.key)}
            className={`flex-1 text-xs py-1 px-2 rounded-md font-medium transition-colors ${
              mode === tab.key
                ? 'bg-gray-700 text-cyan-400'
                : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0" style={{ minHeight: 200 }}>
        {s11Data.length === 0 && mode !== 'smith' ? (
          <div className="h-full flex items-center justify-center text-gray-600 text-sm">
            <div className="text-center">
              <div className="text-3xl mb-2">📡</div>
              <p>等待测量数据...</p>
              <p className="text-xs text-gray-700 mt-1">点击"开始测量"采集S11数据</p>
            </div>
          </div>
        ) : mode === 'smith' ? (
          <div className="h-full flex items-center justify-center">
            <SmithChart />
          </div>
        ) : mode === 'magnitude' ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={s11Data} margin={{ top: 5, right: 5, bottom: 5, left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis
                dataKey="freq"
                tickFormatter={formatFreq}
                tick={{ fontSize: 10, fill: '#6b7280' }}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fontSize: 10, fill: '#6b7280' }} domain={['auto', 0]} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={-10} stroke="#374151" strokeDasharray="3 3" label={{ value: '-10dB', fill: '#4b5563', fontSize: 10 }} />
              <Line
                type="monotone" dataKey="mag" name="|S11| (dB)"
                stroke="#06b6d4" dot={false} strokeWidth={1.5} isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : mode === 'phase' ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={s11Data} margin={{ top: 5, right: 5, bottom: 5, left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis
                dataKey="freq"
                tickFormatter={formatFreq}
                tick={{ fontSize: 10, fill: '#6b7280' }}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fontSize: 10, fill: '#6b7280' }} domain={[-180, 180]} />
              <Tooltip content={<CustomTooltip />} />
              <Line
                type="monotone" dataKey="phase" name="相位 (°)"
                stroke="#a78bfa" dot={false} strokeWidth={1.5} isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          /* Dielectric */
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dielectricData} margin={{ top: 5, right: 5, bottom: 5, left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis
                dataKey="freq"
                tickFormatter={formatFreq}
                tick={{ fontSize: 10, fill: '#6b7280' }}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fontSize: 10, fill: '#6b7280' }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 10, color: '#9ca3af' }} />
              <Line
                type="monotone" dataKey="epReal" name="ε' (实部)"
                stroke="#34d399" dot={false} strokeWidth={1.5} isAnimationActive={false}
              />
              <Line
                type="monotone" dataKey="epImag" name="ε'' (虚部)"
                stroke="#f59e0b" dot={false} strokeWidth={1.5} isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
