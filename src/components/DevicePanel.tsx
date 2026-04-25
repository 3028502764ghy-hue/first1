import { Wifi, WifiOff, Cpu, RefreshCw } from 'lucide-react';
import { useApp } from '../store/AppContext';

export function DevicePanel() {
  const { state, dispatch, connectDevice, disconnectDevice } = useApp();
  const { deviceStatus, config, measurementState } = state;
  const isBusy = measurementState === 'calibrating' || measurementState === 'measuring';

  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
      <div className="flex items-center gap-2 mb-3">
        <Cpu className="w-4 h-4 text-cyan-400" />
        <h2 className="text-sm font-semibold text-gray-200">设备连接</h2>
        <div className={`ml-auto flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${
          deviceStatus.connected ? 'bg-green-900/50 text-green-400' : 'bg-gray-700 text-gray-400'
        }`}>
          {deviceStatus.connected
            ? <><span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />已连接</>
            : <><span className="w-1.5 h-1.5 rounded-full bg-gray-500" />未连接</>
          }
        </div>
      </div>

      <div className="space-y-2 mb-3">
        <div className="flex gap-2 items-center">
          <label className="text-xs text-gray-400 w-16 shrink-0">串口</label>
          <input
            type="text"
            value={config.port}
            onChange={e => dispatch({ type: 'SET_CONFIG', payload: { port: e.target.value } })}
            disabled={deviceStatus.connected || isBusy}
            className="flex-1 bg-gray-900 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200
                       focus:border-cyan-500 focus:outline-none disabled:opacity-50"
            placeholder="/dev/ttyACM0"
          />
        </div>

        {deviceStatus.connected && (
          <div className="bg-gray-900 rounded-lg p-2 space-y-1">
            {[
              ['固件版本', deviceStatus.firmwareVersion],
              ['硬件版本', deviceStatus.hardwareRevision],
              ['设备类型', deviceStatus.variant],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between text-xs">
                <span className="text-gray-500">{k}</span>
                <span className="text-gray-300 font-mono">{v}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 仿真模式切换 */}
      <div className="flex items-center gap-2 mb-3 bg-amber-900/20 border border-amber-700/40 rounded-lg px-3 py-2">
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={state.simulationMode}
            onChange={e => dispatch({ type: 'SET_SIMULATION', payload: e.target.checked })}
            className="sr-only peer"
          />
          <div className="w-8 h-4 bg-gray-600 peer-checked:bg-amber-500 rounded-full transition-colors relative
                          after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-3 after:h-3
                          after:bg-white after:rounded-full after:transition-all peer-checked:after:translate-x-4" />
        </label>
        <span className="text-xs text-amber-300">仿真模式</span>
        {state.simulationMode && (
          <span className="text-xs text-amber-400/70 ml-auto">（无需硬件）</span>
        )}
      </div>

      {state.simulationMode && (
        <div className="mb-3">
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span>仿真含水率</span>
            <span className="text-cyan-400 font-bold">{state.simWaterCut}%</span>
          </div>
          <input
            type="range" min="0" max="100" step="1"
            value={state.simWaterCut}
            onChange={e => dispatch({ type: 'SET_SIM_WATERCUT', payload: Number(e.target.value) })}
            className="w-full h-2 bg-gray-700 rounded-full appearance-none cursor-pointer
                       [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4
                       [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full
                       [&::-webkit-slider-thumb]:bg-cyan-500"
          />
        </div>
      )}

      <div className="flex gap-2">
        {!deviceStatus.connected ? (
          <button
            onClick={connectDevice}
            disabled={isBusy}
            className="flex-1 flex items-center justify-center gap-1.5 bg-cyan-600 hover:bg-cyan-500
                       disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium
                       py-2 px-3 rounded-lg transition-colors"
          >
            <Wifi className="w-3.5 h-3.5" />
            连接设备
          </button>
        ) : (
          <button
            onClick={disconnectDevice}
            disabled={isBusy}
            className="flex-1 flex items-center justify-center gap-1.5 bg-red-700 hover:bg-red-600
                       disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium
                       py-2 px-3 rounded-lg transition-colors"
          >
            <WifiOff className="w-3.5 h-3.5" />
            断开连接
          </button>
        )}
        <button
          onClick={connectDevice}
          disabled={isBusy}
          className="flex items-center justify-center gap-1 bg-gray-700 hover:bg-gray-600
                     disabled:opacity-50 text-gray-200 text-xs py-2 px-3 rounded-lg transition-colors"
          title="刷新/重连"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
