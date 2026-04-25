import React, { createContext, useContext, useReducer, useCallback, useRef } from 'react';
import {
  DeviceStatus, MeasurementResult, CalibrationData, SystemConfig,
  MeasurementState, S11DataPoint
} from '../types';
import {
  generateSimulatedS11, extractDielectricSpectrum,
  averageWaterCut, s11ToMagdB
} from '../utils/physics';

// ─── State ───────────────────────────────────────────────────────────────────
interface AppState {
  deviceStatus: DeviceStatus;
  config: SystemConfig;
  calibration: CalibrationData;
  measurementState: MeasurementState;
  currentCalStep: string;
  calProgress: number;
  sweepProgress: number;
  liveS11: S11DataPoint[];
  measurements: MeasurementResult[];
  currentResult: MeasurementResult | null;
  errorMsg: string;
  simulationMode: boolean;
  simWaterCut: number;
  logs: string[];
}

// ─── Actions ─────────────────────────────────────────────────────────────────
type Action =
  | { type: 'SET_DEVICE_STATUS'; payload: Partial<DeviceStatus> }
  | { type: 'SET_CONFIG'; payload: Partial<SystemConfig> }
  | { type: 'SET_STATE'; payload: MeasurementState }
  | { type: 'SET_CAL_STEP'; payload: string }
  | { type: 'SET_CAL_PROGRESS'; payload: number }
  | { type: 'SET_SWEEP_PROGRESS'; payload: number }
  | { type: 'SET_LIVE_S11'; payload: S11DataPoint[] }
  | { type: 'SET_CALIBRATION'; payload: Partial<CalibrationData> }
  | { type: 'ADD_MEASUREMENT'; payload: MeasurementResult }
  | { type: 'SET_CURRENT_RESULT'; payload: MeasurementResult | null }
  | { type: 'SET_ERROR'; payload: string }
  | { type: 'SET_SIMULATION'; payload: boolean }
  | { type: 'SET_SIM_WATERCUT'; payload: number }
  | { type: 'ADD_LOG'; payload: string }
  | { type: 'CLEAR_MEASUREMENTS' };

// ─── Reducer ─────────────────────────────────────────────────────────────────
const initialState: AppState = {
  deviceStatus: {
    connected: false,
    port: '/dev/ttyACM0',
    firmwareVersion: '--',
    hardwareRevision: '--',
    variant: '--',
  },
  config: {
    port: '/dev/ttyACM0',
    startFreq: 50e6,
    stopFreq: 3000e6,
    points: 101,
    averages: 3,
    probeType: '同轴SMA开路探头',
    oilPermittivity: 2.2,
    waterPermittivity: 78.5,
    calModel: 'CRIM',
    autoSave: true,
    measureInterval: 5,
  } as SystemConfig,
  calibration: {
    open: [], short: [], load: [], isCalibrated: false, timestamp: '',
  },
  measurementState: 'idle',
  currentCalStep: '',
  calProgress: 0,
  sweepProgress: 0,
  liveS11: [],
  measurements: [],
  currentResult: null,
  errorMsg: '',
  simulationMode: true,
  simWaterCut: 30,
  logs: ['系统初始化完成', '当前运行在演示模式（仿真数据）'],
};

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_DEVICE_STATUS':
      return { ...state, deviceStatus: { ...state.deviceStatus, ...action.payload } };
    case 'SET_CONFIG':
      return { ...state, config: { ...state.config, ...action.payload } };
    case 'SET_STATE':
      return { ...state, measurementState: action.payload, errorMsg: action.payload === 'error' ? state.errorMsg : '' };
    case 'SET_CAL_STEP':
      return { ...state, currentCalStep: action.payload };
    case 'SET_CAL_PROGRESS':
      return { ...state, calProgress: action.payload };
    case 'SET_SWEEP_PROGRESS':
      return { ...state, sweepProgress: action.payload };
    case 'SET_LIVE_S11':
      return { ...state, liveS11: action.payload };
    case 'SET_CALIBRATION':
      return { ...state, calibration: { ...state.calibration, ...action.payload } };
    case 'ADD_MEASUREMENT':
      return {
        ...state,
        measurements: [action.payload, ...state.measurements].slice(0, 100),
        currentResult: action.payload,
      };
    case 'SET_CURRENT_RESULT':
      return { ...state, currentResult: action.payload };
    case 'SET_ERROR':
      return { ...state, errorMsg: action.payload, measurementState: 'error' };
    case 'SET_SIMULATION':
      return { ...state, simulationMode: action.payload };
    case 'SET_SIM_WATERCUT':
      return { ...state, simWaterCut: action.payload };
    case 'ADD_LOG':
      return {
        ...state,
        logs: [
          `[${new Date().toLocaleTimeString('zh-CN')}] ${action.payload}`,
          ...state.logs
        ].slice(0, 200),
      };
    case 'CLEAR_MEASUREMENTS':
      return { ...state, measurements: [], currentResult: null };
    default:
      return state;
  }
}

// ─── Context ─────────────────────────────────────────────────────────────────
interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  connectDevice: () => Promise<void>;
  disconnectDevice: () => void;
  startCalibration: (step: 'open' | 'short' | 'load') => Promise<void>;
  startMeasurement: () => Promise<void>;
  stopMeasurement: () => void;
  exportData: () => void;
  clearMeasurements: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

// ─── Provider ────────────────────────────────────────────────────────────────
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const measureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRunningRef = useRef(false);

  const addLog = useCallback((msg: string) => dispatch({ type: 'ADD_LOG', payload: msg }), []);

  // ── Connect/Disconnect ────────────────────────────────────────────────────
  const connectDevice = useCallback(async () => {
    addLog(`尝试连接设备: ${state.config.port}`);
    dispatch({ type: 'SET_STATE', payload: 'measuring' });
    await new Promise(r => setTimeout(r, 1200));

    if (state.simulationMode) {
      dispatch({
        type: 'SET_DEVICE_STATUS', payload: {
          connected: true,
          port: state.config.port,
          firmwareVersion: 'v2.1.0-sim',
          hardwareRevision: 'V2 Plus4',
          variant: '0x02 (NanoVNA V2)',
        }
      });
      addLog('✅ 设备连接成功（仿真模式）');
      addLog(`设备信息: NanoVNA V2 Plus4, FW v2.1.0`);
    } else {
      // 实际连接逻辑占位 - 在树莓派上通过 /api/connect 调用后端
      addLog('⚠️ 硬件模式需要后端服务运行，切换至仿真模式');
      dispatch({ type: 'SET_SIMULATION', payload: true });
    }
    dispatch({ type: 'SET_STATE', payload: 'idle' });
  }, [state.config.port, state.simulationMode, addLog]);

  const disconnectDevice = useCallback(() => {
    dispatch({ type: 'SET_DEVICE_STATUS', payload: { connected: false } });
    isRunningRef.current = false;
    if (measureTimerRef.current) clearTimeout(measureTimerRef.current);
    dispatch({ type: 'SET_STATE', payload: 'idle' });
    addLog('设备已断开连接');
  }, [addLog]);

  // ── Calibration ───────────────────────────────────────────────────────────
  const startCalibration = useCallback(async (step: 'open' | 'short' | 'load') => {
    const labels: Record<string, string> = { open: '开路(OPEN)', short: '短路(SHORT)', load: '负载(LOAD)' };
    addLog(`开始${labels[step]}校准...`);
    dispatch({ type: 'SET_STATE', payload: 'calibrating' });
    dispatch({ type: 'SET_CAL_STEP', payload: step });
    dispatch({ type: 'SET_CAL_PROGRESS', payload: 0 });

    const totalSteps = 20;
    for (let i = 0; i <= totalSteps; i++) {
      await new Promise(r => setTimeout(r, 80));
      dispatch({ type: 'SET_CAL_PROGRESS', payload: (i / totalSteps) * 100 });
    }

    // 生成对应标准的S11数据
    const { startFreq, stopFreq, points } = state.config;
    const s11Data = generateSimulatedS11(startFreq, stopFreq, points, 0, 0.005).map(p => {
      if (step === 'open') return { ...p, real: 0.98 + (Math.random() - 0.5) * 0.01, imag: (Math.random() - 0.5) * 0.01 };
      if (step === 'short') return { ...p, real: -0.97 + (Math.random() - 0.5) * 0.01, imag: (Math.random() - 0.5) * 0.01 };
      return { ...p, real: 0.02 + (Math.random() - 0.5) * 0.005, imag: (Math.random() - 0.5) * 0.005 };
    });

    const now = new Date().toISOString();
    const calUpdate: Partial<CalibrationData> = { timestamp: now };
    if (step === 'open') calUpdate.open = s11Data;
    if (step === 'short') calUpdate.short = s11Data;
    if (step === 'load') {
      calUpdate.load = s11Data;
      calUpdate.isCalibrated = true;
    }
    dispatch({ type: 'SET_CALIBRATION', payload: calUpdate });
    dispatch({ type: 'SET_STATE', payload: 'idle' });
    addLog(`✅ ${labels[step]}校准完成，数据点: ${points}`);
  }, [state.config, addLog]);

  // ── Measurement ───────────────────────────────────────────────────────────
  const doSingleMeasurement = useCallback(async (): Promise<MeasurementResult | null> => {
    const { startFreq, stopFreq, points, averages, oilPermittivity, waterPermittivity } = state.config;
    const wc = state.simWaterCut + (Math.random() - 0.5) * 2; // 添加±1%随机波动

    dispatch({ type: 'SET_SWEEP_PROGRESS', payload: 0 });

    let accumulatedS11: S11DataPoint[] | null = null;

    for (let avg = 0; avg < averages; avg++) {
      const sweep = generateSimulatedS11(startFreq, stopFreq, points, wc, 0.012);
      // 平均
      if (!accumulatedS11) {
        accumulatedS11 = sweep;
      } else {
        accumulatedS11 = accumulatedS11.map((p, i) => ({
          ...p,
          real: (p.real * avg + sweep[i].real) / (avg + 1),
          imag: (p.imag * avg + sweep[i].imag) / (avg + 1),
          magnitude: s11ToMagdB(
            (p.real * avg + sweep[i].real) / (avg + 1),
            (p.imag * avg + sweep[i].imag) / (avg + 1)
          ),
          phase: 0, // 重算
        }));
      }
      dispatch({ type: 'SET_SWEEP_PROGRESS', payload: ((avg + 1) / averages) * 100 });
      dispatch({ type: 'SET_LIVE_S11', payload: accumulatedS11 });
      await new Promise(r => setTimeout(r, 200));
    }

    if (!accumulatedS11) return null;

    // 更新幅度和相位
    const finalS11 = accumulatedS11.map(p => ({
      ...p,
      magnitude: s11ToMagdB(p.real, p.imag),
      phase: (Math.atan2(p.imag, p.real) * 180) / Math.PI,
      reflCoeff: Math.sqrt(p.real ** 2 + p.imag ** 2),
    }));

    const dielectricData = extractDielectricSpectrum(finalS11);
    const waterCut = averageWaterCut(dielectricData, waterPermittivity, oilPermittivity);

    const avgEpReal = dielectricData.reduce((s, d) => s + d.epsilonReal, 0) / dielectricData.length;
    const avgEpImag = dielectricData.reduce((s, d) => s + d.epsilonImag, 0) / dielectricData.length;

    const result: MeasurementResult = {
      id: `M${Date.now()}`,
      timestamp: new Date().toISOString(),
      waterCut: Math.round(waterCut * 10) / 10,
      permittivityReal: Math.round(avgEpReal * 100) / 100,
      permittivityImag: Math.round(avgEpImag * 100) / 100,
      s11Data: finalS11,
      dielectricData,
      confidence: 92 + Math.random() * 6,
      temperature: 20 + Math.random() * 5,
      flowRegime: waterCut > 60 ? '水连续流' : waterCut < 30 ? '油连续流' : '混合流',
    };

    return result;
  }, [state.config, state.simWaterCut]);

  const startMeasurement = useCallback(async () => {
    if (state.measurementState === 'measuring') return;
    addLog('开始连续测量...');
    isRunningRef.current = true;
    dispatch({ type: 'SET_STATE', payload: 'measuring' });

    const run = async () => {
      if (!isRunningRef.current) return;
      try {
        const result = await doSingleMeasurement();
        if (result) {
          dispatch({ type: 'ADD_MEASUREMENT', payload: result });
          addLog(`测量完成: 含水率=${result.waterCut.toFixed(1)}%, ε'=${result.permittivityReal.toFixed(2)}`);
        }
      } catch (e) {
        addLog(`⚠️ 测量错误: ${e}`);
      }
      if (isRunningRef.current) {
        measureTimerRef.current = setTimeout(run, state.config.measureInterval * 1000);
      }
    };
    run();
  }, [state.measurementState, state.config.measureInterval, doSingleMeasurement, addLog]);

  const stopMeasurement = useCallback(() => {
    isRunningRef.current = false;
    if (measureTimerRef.current) clearTimeout(measureTimerRef.current);
    dispatch({ type: 'SET_STATE', payload: 'idle' });
    addLog('测量已停止');
  }, [addLog]);

  // ── Export ────────────────────────────────────────────────────────────────
  const exportData = useCallback(() => {
    const csv = [
      '时间戳,含水率(%),介电常数实部ε\',介电常数虚部ε\'\',置信度(%),温度(℃),流态',
      ...state.measurements.map(m =>
        `${m.timestamp},${m.waterCut},${m.permittivityReal},${m.permittivityImag},${m.confidence.toFixed(1)},${m.temperature?.toFixed(1) ?? ''},${m.flowRegime ?? ''}`
      )
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `water_cut_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addLog(`数据已导出，共 ${state.measurements.length} 条记录`);
  }, [state.measurements, addLog]);

  const clearMeasurements = useCallback(() => {
    dispatch({ type: 'CLEAR_MEASUREMENTS' });
    addLog('测量记录已清空');
  }, [addLog]);

  return (
    <AppContext.Provider value={{
      state, dispatch,
      connectDevice, disconnectDevice,
      startCalibration, startMeasurement, stopMeasurement,
      exportData, clearMeasurements,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
