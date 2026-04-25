import React from 'react';
import { Table, AlertCircle } from 'lucide-react';
import { useApp } from '../store/AppContext';

export function DataTable() {
  const { state } = useApp();
  const { measurements } = state;

  const recent = measurements.slice(0, 20);

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex items-center gap-2 mb-3">
        <Table className="w-4 h-4 text-teal-400" />
        <h2 className="text-sm font-semibold text-gray-200">测量记录</h2>
        <span className="ml-auto text-xs text-gray-500">最近20条</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-gray-700">
              {['时间', '含水率', "ε'", "ε''", '置信度', '流态'].map(h => (
                <th key={h} className="text-left py-1.5 px-2 text-gray-500 font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recent.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-8 text-gray-600">
                  <AlertCircle className="w-6 h-6 mx-auto mb-1 opacity-50" />
                  <p>暂无测量数据</p>
                </td>
              </tr>
            ) : (
              recent.map((m, i) => (
                <tr
                  key={m.id}
                  className={`border-b border-gray-700/50 hover:bg-gray-700/30 transition-colors ${
                    i === 0 ? 'bg-gray-700/20' : ''
                  }`}
                >
                  <td className="py-1.5 px-2 text-gray-400 font-mono">
                    {new Date(m.timestamp).toLocaleTimeString('zh-CN')}
                  </td>
                  <td className="py-1.5 px-2 font-bold font-mono" style={{
                    color: m.waterCut < 30 ? '#3b82f6' : m.waterCut < 60 ? '#10b981' : '#ef4444'
                  }}>
                    {m.waterCut.toFixed(1)}%
                  </td>
                  <td className="py-1.5 px-2 text-green-400 font-mono">{m.permittivityReal.toFixed(2)}</td>
                  <td className="py-1.5 px-2 text-yellow-400 font-mono">{m.permittivityImag.toFixed(3)}</td>
                  <td className="py-1.5 px-2 text-purple-400 font-mono">{m.confidence.toFixed(1)}%</td>
                  <td className="py-1.5 px-2">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                      m.flowRegime === '水连续流' ? 'bg-red-900/50 text-red-400' :
                      m.flowRegime === '油连续流' ? 'bg-blue-900/50 text-blue-400' :
                      'bg-green-900/50 text-green-400'
                    }`}>
                      {m.flowRegime}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
