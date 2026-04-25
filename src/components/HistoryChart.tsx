import React from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine
} from 'recharts';
import { useApp } from '../store/AppContext';
import { BarChart2 } from 'lucide-react';

export function HistoryChart() {
  const { state } = useApp();
  const { measurements } = state;

  const data = measurements
    .slice(0, 50)
    .reverse()
    .map((m, i) => ({
      idx: i + 1,
      time: new Date(m.timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      wc: parseFloat(m.waterCut.toFixed(1)),
      epR: parseFloat(m.permittivityReal.toFixed(2)),
    }));

  const avg = data.length > 0 ? data.reduce((s, d) => s + d.wc, 0) / data.length : 0;
  const min = data.length > 0 ? Math.min(...data.map(d => d.wc)) : 0;
  const max = data.length > 0 ? Math.max(...data.map(d => d.wc)) : 0;
  const std = data.length > 1
    ? Math.sqrt(data.reduce((s, d) => s + (d.wc - avg) ** 2, 0) / data.length)
    : 0;

  const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number; name: string; color: string }>; label?: string }) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="bg-gray-900 border border-gray-600 rounded-lg p-2 text-xs shadow-xl">
        <p className="text-gray-400 mb-1">{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color }}>
            {p.name}: <span className="font-mono font-bold">{p.value}%</span>
          </p>
        ))}
      </div>
    );
  };

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex items-center gap-2 mb-3">
        <BarChart2 className="w-4 h-4 text-indigo-400" />
        <h2 className="text-sm font-semibold text-gray-200">含水率趋势</h2>
        <span className="ml-auto text-xs text-gray-500">{data.length}个数据点</span>
      </div>

      {/* 统计信息 */}
      <div className="grid grid-cols-4 gap-2 mb-3">
        {[
          { label: '均值', value: avg.toFixed(1), unit: '%', color: 'text-cyan-400' },
          { label: '最小', value: min.toFixed(1), unit: '%', color: 'text-blue-400' },
          { label: '最大', value: max.toFixed(1), unit: '%', color: 'text-red-400' },
          { label: '标准差', value: std.toFixed(2), unit: '%', color: 'text-yellow-400' },
        ].map(({ label, value, unit, color }) => (
          <div key={label} className="bg-gray-900/60 border border-gray-700 rounded-lg p-2 text-center">
            <p className="text-[10px] text-gray-500 mb-0.5">{label}</p>
            <p className={`text-sm font-bold ${color}`}>{data.length > 0 ? value : '--'}<span className="text-xs text-gray-500">{unit}</span></p>
          </div>
        ))}
      </div>

      <div style={{ height: 180 }}>
        {data.length === 0 ? (
          <div className="h-full flex items-center justify-center text-gray-600 text-sm">
            <div className="text-center">
              <div className="text-2xl mb-1">📊</div>
              <p>暂无历史数据</p>
            </div>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: -15 }}>
              <defs>
                <linearGradient id="wcGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#6b7280' }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 10, fill: '#6b7280' }} domain={[0, 100]} />
              <Tooltip content={<CustomTooltip />} />
              {avg > 0 && (
                <ReferenceLine
                  y={avg} stroke="#4b5563" strokeDasharray="4 4"
                  label={{ value: `均值 ${avg.toFixed(1)}%`, fill: '#6b7280', fontSize: 9, position: 'right' }}
                />
              )}
              <Area
                type="monotone" dataKey="wc" name="含水率"
                stroke="#06b6d4" fill="url(#wcGrad)"
                strokeWidth={2} dot={false} isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
