// ============================================================
// 油水混合物含水率测量系统 - 物理计算模块
// 实现同轴开路探头法测量介电常数及含水率计算
// ============================================================

import { S11DataPoint, DielectricResult } from '../types';

// 参考阻抗
const Z0 = 50;

/**
 * 复数运算辅助函数
 */
const cmul = (a: [number, number], b: [number, number]): [number, number] =>
  [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cadd = (a: [number, number], b: [number, number]): [number, number] =>
  [a[0] + b[0], a[1] + b[1]];
const csub = (a: [number, number], b: [number, number]): [number, number] =>
  [a[0] - b[0], a[1] - b[1]];
const cdiv = (a: [number, number], b: [number, number]): [number, number] => {
  const denom = b[0] ** 2 + b[1] ** 2;
  if (denom < 1e-30) return [0, 0];
  return [(a[0] * b[0] + a[1] * b[1]) / denom, (a[1] * b[0] - a[0] * b[1]) / denom];
};

/**
 * 由校准数据（SOL）对S11进行误差修正
 * 使用3项误差模型（Ed, Es, Er）
 * 开路Go=1, 短路Gs=-1, 负载Gl=0（理想标准）
 */
export function applySOLCorrection(
  raw: [number, number],
  openS11: [number, number],
  shortS11: [number, number],
  loadS11: [number, number],
): [number, number] {
  const Mo = openS11;
  const Ms = shortS11;
  const Ml = loadS11;

  // 利用理想标准 Go=1, Gs=-1, Gl=0 的简化解析解：
  // Ed = Ml (负载测量值直接给出方向误差)
  const Ed: [number, number] = [...Ml];
  // Es = (2*Ml - Mo - Ms) / (Ms - Mo)
  const Es = cdiv(
    csub(cmul([2, 0], Ml), cadd(Mo, Ms)),
    csub(Ms, Mo)
  );
  // Er = (Mo - Ml) * (1 - Es)
  const Er = cmul(csub(Mo, Ml), csub([1, 0], Es));

  // 应用校准: Γ_actual = (M - Ed) / (Er + Es*(M - Ed))
  const MminusEd = csub(raw, Ed);
  const denom_corr = cadd(Er, cmul(Es, MminusEd));
  const corrected = cdiv(MminusEd, denom_corr);

  return corrected;
}

/**
 * 开路同轴探头导纳模型
 * 由反射系数 Γ 计算复介电常数 ε* = ε' - jε''
 *
 * Y_probe = jωC0ε* + jωCf
 * Γ = (1 - Z0·Y) / (1 + Z0·Y)  =>  Y = (1-Γ) / (Z0(1+Γ))
 */
export function gammaToPermittivity(
  gamma_r: number,
  gamma_i: number,
  frequency: number,
  probeC0: number = 0.5e-12,
  probeCf: number = 0.1e-12,
): [number, number] {
  const omega = 2 * Math.PI * frequency;

  // Y = (1 - Γ) / (Z0 * (1 + Γ))
  const numerR = 1 - gamma_r;
  const numerI = -gamma_i;
  const denomR = 1 + gamma_r;
  const denomI = gamma_i;
  const denomMag2 = denomR ** 2 + denomI ** 2;
  if (denomMag2 < 1e-20) return [1, 0];

  const YR = (numerR * denomR + numerI * denomI) / (Z0 * denomMag2);
  const YI = (numerI * denomR - numerR * denomI) / (Z0 * denomMag2);

  // 去除边缘电容贡献: Y_sample = Y - jωCf
  const Ysamp_R = YR;
  const Ysamp_I = YI - omega * probeCf;

  // Y_sample = jωC0(ε' - jε'') = ωC0ε'' + jωC0ε'
  const denomC = omega * probeC0;
  if (Math.abs(denomC) < 1e-30) return [1, 0];

  const eps_prime = Ysamp_I / denomC;   // 实部
  const eps_dprime = Ysamp_R / denomC;  // 虚部（损耗）

  return [Math.max(1.0, eps_prime), Math.max(0.0, eps_dprime)];
}

/**
 * 含水率计算 - CRIM模型（复折射率混合模型）
 * ε_mix^α = Φ_w·ε_w^α + (1-Φ_w)·ε_o^α
 * Φ_w = (ε_mix^α - ε_o^α) / (ε_w^α - ε_o^α)
 */
export function calcWaterCutCRIM(
  epsilonMix: number,
  epsilonWater: number = 78.5,
  epsilonOil: number = 2.2,
  alpha: number = 0.5
): number {
  const mix_a = Math.pow(Math.max(epsilonMix, 1), alpha);
  const water_a = Math.pow(epsilonWater, alpha);
  const oil_a = Math.pow(epsilonOil, alpha);
  if (Math.abs(water_a - oil_a) < 1e-6) return 0;
  return Math.max(0, Math.min(100, ((mix_a - oil_a) / (water_a - oil_a)) * 100));
}

/**
 * 含水率计算 - 线性并联介电模型
 * Φ_w = (ε_mix - ε_o) / (ε_w - ε_o)
 */
export function calcWaterCutLinear(
  epsilonMix: number,
  epsilonWater: number = 78.5,
  epsilonOil: number = 2.2
): number {
  if (Math.abs(epsilonWater - epsilonOil) < 1e-6) return 0;
  return Math.max(0, Math.min(100,
    ((epsilonMix - epsilonOil) / (epsilonWater - epsilonOil)) * 100
  ));
}

/**
 * 含水率计算 - 多项式拟合模型（基于标定曲线）
 * 使用典型标定多项式: WC = a0 + a1*ε + a2*ε^2
 */
export function calcWaterCutPolynomial(
  epsilonMix: number,
  coeffs: number[] = [-2.8, 1.52, -0.003]
): number {
  const wc = coeffs[0] + coeffs[1] * epsilonMix + (coeffs[2] || 0) * epsilonMix ** 2;
  return Math.max(0, Math.min(100, wc));
}

/**
 * 频率平均含水率（多频点加权平均，IQR去除离群值）
 */
export function averageWaterCut(
  dielectricData: DielectricResult[],
  epsilonWater: number,
  epsilonOil: number
): number {
  if (dielectricData.length === 0) return 0;
  const start = Math.floor(dielectricData.length * 0.15);
  const end = Math.ceil(dielectricData.length * 0.85);
  const subset = dielectricData.slice(start, end);

  const wcs = subset.map(d =>
    calcWaterCutCRIM(d.epsilonReal, epsilonWater, epsilonOil)
  ).sort((a, b) => a - b);

  const q1 = wcs[Math.floor(wcs.length * 0.25)];
  const q3 = wcs[Math.floor(wcs.length * 0.75)];
  const iqr = q3 - q1;
  const filtered = wcs.filter(v => v >= q1 - 1.5 * iqr && v <= q3 + 1.5 * iqr);

  if (filtered.length === 0) return 0;
  return filtered.reduce((a, b) => a + b, 0) / filtered.length;
}

/**
 * 温度补偿水的介电常数（Debye模型近似，频率相关简化版）
 */
export function waterPermittivityAtTemp(tempC: number, freqGHz: number = 1): number {
  const eps_s = 87.9 - 0.404 * tempC;
  const eps_inf = 4.22;
  const tau = (17.7 + 0.0627 * (25 - tempC)) * 1e-12;  // s
  const omega = 2 * Math.PI * freqGHz * 1e9;
  const denom = 1 + (omega * tau) ** 2;
  return eps_inf + (eps_s - eps_inf) / denom;
}

/**
 * S11幅度 (dB) 计算
 */
export function s11ToMagdB(real: number, imag: number): number {
  const mag = Math.sqrt(real ** 2 + imag ** 2);
  if (mag <= 0) return -100;
  return 20 * Math.log10(mag);
}

/**
 * S11相位 (degrees) 计算
 */
export function s11ToPhase(real: number, imag: number): number {
  return (Math.atan2(imag, real) * 180) / Math.PI;
}

/**
 * 生成模拟S11数据（演示/离线模式）
 */
export function generateSimulatedS11(
  startFreq: number,
  stopFreq: number,
  points: number,
  waterCutPercent: number,
  noiseLevel: number = 0.015
): S11DataPoint[] {
  const data: S11DataPoint[] = [];
  const step = (stopFreq - startFreq) / Math.max(points - 1, 1);

  const epWater = 78.5;
  const epOil = 2.2;
  const alpha = 0.5;
  const wc = waterCutPercent / 100;
  const epMix = Math.pow(
    wc * Math.pow(epWater, alpha) + (1 - wc) * Math.pow(epOil, alpha),
    1 / alpha
  );

  for (let i = 0; i < points; i++) {
    const freq = startFreq + i * step;
    const omega = 2 * Math.PI * freq;
    const probeC0 = 0.5e-12;
    const probeCf = 0.1e-12;

    const lossFactor = epMix * 0.008;
    const Ysamp_real = lossFactor * omega * probeC0;
    const Ysamp_imag = epMix * omega * probeC0 + omega * probeCf;

    const YR = Ysamp_real;
    const YI = Ysamp_imag;
    const a = 1 - Z0 * YR;
    const b = -Z0 * YI;
    const c = 1 + Z0 * YR;
    const d = Z0 * YI;
    const denom = c ** 2 + d ** 2;

    let gr = (a * c + b * d) / denom;
    let gi = (b * c - a * d) / denom;

    gr += (Math.random() - 0.5) * noiseLevel;
    gi += (Math.random() - 0.5) * noiseLevel;

    const mag = Math.sqrt(gr ** 2 + gi ** 2);
    data.push({
      frequency: freq,
      real: gr,
      imag: gi,
      magnitude: 20 * Math.log10(Math.max(mag, 1e-10)),
      phase: (Math.atan2(gi, gr) * 180) / Math.PI,
      reflCoeff: mag,
    });
  }
  return data;
}

/**
 * 由S11数据提取介电常数谱
 */
export function extractDielectricSpectrum(
  s11Data: S11DataPoint[],
  probeC0: number = 0.5e-12,
  probeCf: number = 0.1e-12
): DielectricResult[] {
  return s11Data.map(pt => {
    const [epR, epI] = gammaToPermittivity(
      pt.real, pt.imag, pt.frequency, probeC0, probeCf
    );
    return { frequency: pt.frequency, epsilonReal: epR, epsilonImag: epI };
  });
}
