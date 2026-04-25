import { ShieldCheck, CircleDashed, Loader2 } from 'lucide-react';
import { useApp } from '../store/AppContext';

export function CalibrationPanel() {
  const { state, startCalibration } = useApp();
  const { calibration, measurementState, calProgress, currentCalStep } = state;
  const isCalibrating = measurementState === 'calibrating';
  const isBusy = measurementState === 'measuring' || isCalibrating;

  const steps = [
    { key: 'open' as const, label: '开路 (OPEN)', desc: '探头悬空，不接触任何介质', done: calibration.open.length > 0 },
    { key: 'short' as const, label: '短路 (SHORT)', desc: '探头端面接触金属板', done: calibration.short.length > 0 },
    { key: 'load' as const, label: '负载 (LOAD)', desc: '探头浸入纯水或标准介质', done: calibration.load.length > 0 },
  ];

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex items-center gap-2 mb-3">
        <ShieldCheck className="w-4 h-4 text-purple-400" />
        <h2 className="text-sm font-semibold text-gray-200">SOL校准</h2>
        {calibration.isCalibrated && (
          <span className="ml-auto text-xs bg-green-900/50 text-green-400 px-2 py-0.5 rounded-full">已校准</span>
        )}
      </div>

      <div className="space-y-2 mb-3">
        {steps.map(step => (
          <div key={step.key}
            className={`flex items-center gap-3 p-2 rounded-lg border transition-colors ${
              isCalibrating && currentCalStep === step.key
                ? 'border-purple-500 bg-purple-900/20'
                : step.done ? 'border-green-700/50 bg-green-900/10' : 'border-gray-700 bg-gray-900/50'
            }`}
          >
            <div className="w-5 h-5 flex items-center justify-center shrink-0">
              {isCalibrating && currentCalStep === step.key ? (
                <Loader2 className="w-4 h-4 text-purple-400 animate-spin" />
              ) : step.done ? (
                <span className="text-green-400 text-sm">✓</span>
              ) : (
                <CircleDashed className="w-4 h-4 text-gray-500" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-gray-200">{step.label}</div>
              <div className="text-[10px] text-gray-500 truncate">{step.desc}</div>
            </div>
            <button
              onClick={() => startCalibration(step.key)}
              disabled={isBusy}
              className={`text-xs px-2 py-1 rounded font-medium transition-colors ${
                step.done
                  ? 'bg-gray-700 hover:bg-gray-600 text-gray-300'
                  : 'bg-purple-700 hover:bg-purple-600 text-white'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {step.done ? '重测' : '测量'}
            </button>
          </div>
        ))}
      </div>

      {isCalibrating && (
        <div className="mb-3">
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span>校准进度</span>
            <span>{calProgress.toFixed(0)}%</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-1.5">
            <div
              className="bg-purple-500 h-1.5 rounded-full transition-all duration-200"
              style={{ width: `${calProgress}%` }}
            />
          </div>
        </div>
      )}

      {calibration.isCalibrated && calibration.timestamp && (
        <div className="text-xs text-gray-500 border-t border-gray-700 pt-2 mt-2">
          校准时间: {new Date(calibration.timestamp).toLocaleString('zh-CN')}
        </div>
      )}

      {/* 校准说明 */}
      <div className="mt-3 bg-blue-900/20 border border-blue-700/30 rounded-lg p-2">
        <p className="text-[10px] text-blue-300 leading-relaxed">
          <span className="font-semibold">SOL三步校准法</span>：消除同轴电缆、连接器引入的系统误差。
          校准后测量精度可达 ±2% 含水率（CRIM模型，ε'测量误差&lt;5%）。
        </p>
      </div>
    </div>
  );
}
