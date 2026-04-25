import React from 'react';
import { Play, Square, Download, Trash2, Activity, Timer } from 'lucide-react';
import { useApp } from '../store/AppContext';

export function MeasurementControl() {
  const { state, dispatch, startMeasurement, stopMeasurement, exportData, clearMeasurements } = useApp();
  const { measurementState, sweepProgress, config, measurements } = state;
  const isMeasuring = measurementState === 'measuring';
  const isBusy = measurementState === 'calibrating';

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex items-center gap-2 mb-3">
        <Activity className="w-4 h-4 text-green-400" />
        <h2 className="text-sm font-semibold text-gray-200">测量控制</h2>
        {isMeasuring && (
          <span className="ml-auto flex items-center gap-1 text-xs text-green-400">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            测量中
          </span>
        )}
      </div>

      {/* 参数配置 */}
      <div className="space-y-2 mb-3">
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: '起始频率', unit: 'MHz', key: 'startFreq', scale: 1e6, min: 0.05, max: 3000 },
            { label: '终止频率', unit: 'MHz', key: 'stopFreq', scale: 1e6, min: 1, max: 4400 },
          ].map(({ label, unit, key, scale, min, max }) => (
            <div key={key}>
              <label className="text-[10px] text-gray-500">{label} ({unit})</label>
              <input
                type="number"
                value={config[key as keyof typeof config] as number / scale}
                onChange={e => dispatch({
                  type: 'SET_CONFIG',
                  payload: { [key]: Number(e.target.value) * scale }
                })}
                min={min} max={max}
                disabled={isMeasuring || isBusy}
                className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200
                           focus:border-green-500 focus:outline-none disabled:opacity-50"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: '扫描点数', key: 'points', min: 11, max: 1024 },
            { label: '平均次数', key: 'averages', min: 1, max: 16 },
            { label: '间隔(s)', key: 'measureInterval', min: 1, max: 60 },
          ].map(({ label, key, min, max }) => (
            <div key={key}>
              <label className="text-[10px] text-gray-500">{label}</label>
              <input
                type="number"
                value={config[key as keyof typeof config] as number}
                onChange={e => dispatch({
                  type: 'SET_CONFIG',
                  payload: { [key]: Number(e.target.value) }
                })}
                min={min} max={max}
                disabled={isMeasuring || isBusy}
                className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200
                           focus:border-green-500 focus:outline-none disabled:opacity-50"
              />
            </div>
          ))}
        </div>

        {/* 含水率计算模型 */}
        <div>
          <label className="text-[10px] text-gray-500">含水率计算模型</label>
          <select
            value={config.calModel}
            onChange={e => dispatch({
              type: 'SET_CONFIG',
              payload: { calModel: e.target.value as 'CRIM' | 'LINEAR' | 'POLYNOMIAL' }
            })}
            disabled={isMeasuring || isBusy}
            className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200
                       focus:border-green-500 focus:outline-none disabled:opacity-50"
          >
            <option value="CRIM">CRIM模型（复折射率混合）</option>
            <option value="LINEAR">线性并联介电模型</option>
            <option value="POLYNOMIAL">多项式拟合模型</option>
          </select>
        </div>

        {/* 介电常数参数 */}
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: '油介电常数ε_oil', key: 'oilPermittivity', step: 0.1 },
            { label: '水介电常数ε_w', key: 'waterPermittivity', step: 1 },
          ].map(({ label, key, step }) => (
            <div key={key}>
              <label className="text-[10px] text-gray-500">{label}</label>
              <input
                type="number"
                value={config[key as keyof typeof config] as number}
                onChange={e => dispatch({
                  type: 'SET_CONFIG',
                  payload: { [key]: Number(e.target.value) }
                })}
                step={step} min={1} max={100}
                disabled={isMeasuring || isBusy}
                className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200
                           focus:border-green-500 focus:outline-none disabled:opacity-50"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 扫描进度 */}
      {isMeasuring && (
        <div className="mb-3">
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span>扫描进度</span>
            <span>{sweepProgress.toFixed(0)}%</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-1.5">
            <div
              className="bg-green-500 h-1.5 rounded-full transition-all duration-200"
              style={{ width: `${sweepProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* 控制按钮 */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={isMeasuring ? stopMeasurement : startMeasurement}
          disabled={isBusy}
          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium
                      transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isMeasuring
              ? 'bg-red-700 hover:bg-red-600 text-white'
              : 'bg-green-600 hover:bg-green-500 text-white'
          }`}
        >
          {isMeasuring
            ? <><Square className="w-3.5 h-3.5" />停止测量</>
            : <><Play className="w-3.5 h-3.5" />开始测量</>
          }
        </button>

        <button
          onClick={exportData}
          disabled={measurements.length === 0}
          className="flex items-center justify-center gap-1.5 bg-blue-700 hover:bg-blue-600
                     disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs
                     font-medium py-2 px-3 rounded-lg transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          导出CSV
        </button>
      </div>

      <div className="flex justify-between items-center mt-2">
        <button
          onClick={clearMeasurements}
          disabled={measurements.length === 0}
          className="flex items-center gap-1 text-xs text-gray-500 hover:text-red-400
                     disabled:opacity-30 transition-colors"
        >
          <Trash2 className="w-3 h-3" />
          清空记录
        </button>
        <div className="flex items-center gap-1 text-xs text-gray-500">
          <Timer className="w-3 h-3" />
          共{measurements.length}条记录
        </div>
      </div>
    </div>
  );
}
