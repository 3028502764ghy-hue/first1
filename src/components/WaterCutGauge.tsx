import React from 'react';
import { useApp } from '../store/AppContext';
import { Droplets, Thermometer, Gauge, TrendingUp } from 'lucide-react';

function GaugeArc({ value, max = 100, color, size = 160 }: { value: number; max?: number; color: string; size?: number }) {
  const cx = size / 2, cy = size / 2, r = size * 0.38;
  const startAngle = -220, endAngle = 40;
  const totalAngle = endAngle - startAngle;
  const pct = Math.max(0, Math.min(1, value / max));

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const arcPath = (startDeg: number, endDeg: number) => {
    const x1 = cx + r * Math.cos(toRad(startDeg));
    const y1 = cy + r * Math.sin(toRad(startDeg));
    const x2 = cx + r * Math.cos(toRad(endDeg));
    const y2 = cy + r * Math.sin(toRad(endDeg));
    const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
  };

  const valueAngle = startAngle + totalAngle * pct;
  const needleX = cx + (r * 0.85) * Math.cos(toRad(valueAngle));
  const needleY = cy + (r * 0.85) * Math.sin(toRad(valueAngle));

  return (
    <svg width={size} height={size * 0.78} viewBox={`0 0 ${size} ${size * 0.78}`}>
      {/* 背景弧 */}
      <path d={arcPath(startAngle, endAngle)} fill="none" stroke="#1f2937" strokeWidth={size * 0.07} strokeLinecap="round" />
      {/* 低-中-高 颜色段（仅视觉参考） */}
      <path d={arcPath(startAngle, startAngle + totalAngle * 0.3)} fill="none" stroke="#1d4ed8" strokeWidth={size * 0.07} strokeLinecap="round" opacity={0.4} />
      <path d={arcPath(startAngle + totalAngle * 0.3, startAngle + totalAngle * 0.7)} fill="none" stroke="#059669" strokeWidth={size * 0.07} strokeLinecap="round" opacity={0.4} />
      <path d={arcPath(startAngle + totalAngle * 0.7, endAngle)} fill="none" stroke="#dc2626" strokeWidth={size * 0.07} strokeLinecap="round" opacity={0.4} />
      {/* 数值弧 */}
      {pct > 0 && (
        <path d={arcPath(startAngle, valueAngle)} fill="none" stroke={color} strokeWidth={size * 0.07} strokeLinecap="round" />
      )}
      {/* 指针 */}
      <line x1={cx} y1={cy} x2={needleX} y2={needleY} stroke="#e5e7eb" strokeWidth={size * 0.015} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={size * 0.04} fill={color} />
      {/* 刻度标注 */}
      {[0, 25, 50, 75, 100].map(tick => {
        const a = startAngle + (tick / 100) * totalAngle;
        const tx = cx + (r + size * 0.08) * Math.cos(toRad(a));
        const ty = cy + (r + size * 0.08) * Math.sin(toRad(a));
        return <text key={tick} x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fill="#4b5563" fontSize={size * 0.07}>{tick}</text>;
      })}
    </svg>
  );
}

function StatCard({ icon: Icon, label, value, unit, color = 'text-gray-200' }: {
  icon: React.ElementType; label: string; value: string | number; unit?: string; color?: string;
}) {
  return (
    <div className="bg-gray-900/60 border border-gray-700 rounded-lg p-3 flex items-center gap-3">
      <div className="p-2 bg-gray-800 rounded-lg">
        <Icon className={`w-4 h-4 ${color}`} />
      </div>
      <div>
        <p className="text-[10px] text-gray-500">{label}</p>
        <p className={`text-sm font-bold ${color}`}>
          {value}<span className="text-xs font-normal text-gray-500 ml-0.5">{unit}</span>
        </p>
      </div>
    </div>
  );
}

export function WaterCutGauge() {
  const { state } = useApp();
  const { currentResult, measurements } = state;

  const wc = currentResult?.waterCut ?? 0;
  const epR = currentResult?.permittivityReal ?? 0;
  const epI = currentResult?.permittivityImag ?? 0;
  const temp = currentResult?.temperature ?? 0;
  const confidence = currentResult?.confidence ?? 0;
  const flowRegime = currentResult?.flowRegime ?? '--';

  // 趋势：最近10次测量
  const recent = measurements.slice(0, 10).map(m => m.waterCut);
  const trend = recent.length >= 2
    ? recent[0] - recent[Math.min(4, recent.length - 1)]
    : 0;

  // 根据含水率选颜色
  const gaugeColor = wc < 30 ? '#3b82f6' : wc < 60 ? '#10b981' : '#ef4444';

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex items-center gap-2 mb-4">
        <Droplets className="w-4 h-4 text-blue-400" />
        <h2 className="text-sm font-semibold text-gray-200">含水率结果</h2>
        {currentResult && (
          <span className="ml-auto text-[10px] text-gray-500">
            {new Date(currentResult.timestamp).toLocaleTimeString('zh-CN')}
          </span>
        )}
      </div>

      {/* 仪表盘 */}
      <div className="flex flex-col items-center mb-4">
        <GaugeArc value={wc} color={gaugeColor} size={180} />
        <div className="text-center -mt-2">
          <div className="text-4xl font-bold" style={{ color: gaugeColor }}>
            {wc > 0 ? wc.toFixed(1) : '--'}
          </div>
          <div className="text-gray-400 text-sm font-medium mt-0.5">含水率 (%)</div>
          <div className="flex items-center justify-center gap-2 mt-1">
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              flowRegime === '水连续流' ? 'bg-red-900/50 text-red-400' :
              flowRegime === '油连续流' ? 'bg-blue-900/50 text-blue-400' :
              'bg-green-900/50 text-green-400'
            }`}>
              {flowRegime}
            </span>
            {trend !== 0 && (
              <span className={`text-xs flex items-center gap-0.5 ${trend > 0 ? 'text-red-400' : 'text-blue-400'}`}>
                <TrendingUp className={`w-3 h-3 ${trend < 0 ? 'rotate-180' : ''}`} />
                {Math.abs(trend).toFixed(1)}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 辅助参数 */}
      <div className="grid grid-cols-2 gap-2">
        <StatCard icon={Gauge} label="介电常数 ε'" value={epR > 0 ? epR.toFixed(2) : '--'} color="text-green-400" />
        <StatCard icon={Gauge} label="损耗因子 ε''" value={epI > 0 ? epI.toFixed(3) : '--'} color="text-yellow-400" />
        <StatCard icon={Thermometer} label="温度" value={temp > 0 ? temp.toFixed(1) : '--'} unit="°C" color="text-orange-400" />
        <StatCard icon={Droplets} label="置信度" value={confidence > 0 ? confidence.toFixed(1) : '--'} unit="%" color="text-purple-400" />
      </div>

      {/* 量程说明 */}
      <div className="flex justify-between mt-3 px-1">
        {[
          { color: 'bg-blue-500', label: '低含水' },
          { color: 'bg-green-500', label: '中等' },
          { color: 'bg-red-500', label: '高含水' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1">
            <span className={`w-2 h-2 rounded-full ${color}`} />
            <span className="text-[10px] text-gray-500">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
