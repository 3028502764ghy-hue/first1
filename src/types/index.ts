// ============================================================
// 油水混合物含水率测量系统 - 类型定义
// 平台: 树莓派5 + NanoVNA V2 + 同轴探头
// ============================================================

export interface SweepParams {
  startFreq: number;   // Hz
  stopFreq: number;    // Hz
  points: number;      // 扫描点数
  averages: number;    // 平均次数
}

export interface S11DataPoint {
  frequency: number;       // Hz
  real: number;            // 实部
  imag: number;            // 虚部
  magnitude: number;       // 幅度 (dB)
  phase: number;           // 相位 (degree)
  reflCoeff: number;       // 反射系数模
}

export interface DielectricResult {
  frequency: number;
  epsilonReal: number;     // 介电常数实部 ε'
  epsilonImag: number;     // 介电常数虚部 ε''
}

export interface CalibrationData {
  open: S11DataPoint[];
  short: S11DataPoint[];
  load: S11DataPoint[];
  isCalibrated: boolean;
  timestamp: string;
}

export interface MeasurementResult {
  id: string;
  timestamp: string;
  waterCut: number;         // 含水率 (%)
  permittivityReal: number; // 平均介电常数实部
  permittivityImag: number; // 平均介电常数虚部
  s11Data: S11DataPoint[];
  dielectricData: DielectricResult[];
  confidence: number;       // 置信度 (%)
  temperature?: number;     // 温度 (°C)
  flowRegime?: string;      // 流态
}

export interface DeviceStatus {
  connected: boolean;
  port: string;
  firmwareVersion: string;
  hardwareRevision: string;
  variant: string;
  sweepTime?: number;
}

export interface SystemConfig {
  port: string;
  startFreq: number;
  stopFreq: number;
  points: number;
  averages: number;
  probeType: string;
  oilPermittivity: number;
  waterPermittivity: number;
  calModel: 'BILINEAR' | 'NEWTON' | 'POLYNOMIAL' | 'CRIM' | 'LINEAR';
  autoSave: boolean;
  measureInterval: number;  // seconds
}

export type MeasurementState = 'idle' | 'calibrating' | 'measuring' | 'error';
export type CalStep = 'open' | 'short' | 'load' | 'done';
export type CalModel = 'BILINEAR' | 'NEWTON' | 'POLYNOMIAL' | 'CRIM' | 'LINEAR';
