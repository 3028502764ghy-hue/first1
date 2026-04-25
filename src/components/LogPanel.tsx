import React from 'react';
import { Terminal } from 'lucide-react';
import { useApp } from '../store/AppContext';

export function LogPanel() {
  const { state } = useApp();
  const { logs } = state;

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex items-center gap-2 mb-2">
        <Terminal className="w-4 h-4 text-gray-400" />
        <h2 className="text-sm font-semibold text-gray-200">系统日志</h2>
        <span className="ml-auto text-xs text-gray-600">{logs.length}条</span>
      </div>
      <div className="bg-gray-950 rounded-lg p-2 h-36 overflow-y-auto font-mono text-[10px] space-y-0.5
                      scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-transparent">
        {logs.map((log, i) => (
          <div key={i} className={`leading-relaxed ${
            log.includes('✅') || log.includes('成功') ? 'text-green-400' :
            log.includes('⚠️') || log.includes('错误') ? 'text-yellow-400' :
            log.includes('断开') ? 'text-red-400' :
            'text-gray-400'
          }`}>
            {log}
          </div>
        ))}
        {logs.length === 0 && (
          <div className="text-gray-600">无日志</div>
        )}
      </div>
    </div>
  );
}
