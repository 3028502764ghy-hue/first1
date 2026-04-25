import React, { useState } from 'react';
import { Code, ChevronDown, ChevronRight, Copy, Check } from 'lucide-react';

const BACKEND_CODE = `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
油水混合物含水率测量系统 - 树莓派5后端程序
平台: 树莓派5 (Raspberry Pi 5) + NanoVNA V2
传感器: 同轴开路探头 (SMA Open-Ended Coaxial Probe)
作者: 自动生成
依赖: pip3 install pyserial numpy flask flask-cors scipy

使用方法:
  sudo python3 water_cut_system.py [--port /dev/ttyACM0] [--web-port 5000]

注意: 树莓派上运行需要串口权限:
  sudo usermod -a -G dialout $USER
  (重新登录后生效)
"""

import sys
import time
import struct
import argparse
import threading
import json
import math
import logging
from pathlib import Path
from datetime import datetime

import numpy as np
import serial
import serial.tools.list_ports

try:
    from flask import Flask, jsonify, request
    from flask_cors import CORS
    HAS_FLASK = True
except ImportError:
    HAS_FLASK = False
    print("[WARNING] Flask未安装，Web接口不可用。pip3 install flask flask-cors")

# ─── 日志配置 ────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler('/tmp/water_cut.log'),
    ]
)
logger = logging.getLogger(__name__)

# ─── NanoVNA V2 协议常量 ─────────────────────────────────────────────────────
CMD_NOP         = bytes([0x00])
CMD_INDICATE    = bytes([0x0D])
CMD_READ        = 0x10
CMD_READ2       = 0x11
CMD_READ4       = 0x12
CMD_READFIFO    = 0x18
CMD_WRITE       = 0x20
CMD_WRITE2      = 0x21
CMD_WRITE4      = 0x22
CMD_WRITE8      = 0x23
CMD_WRITEFIFO   = 0x28

REG_SWEEP_START   = 0x00   # uint64, 8 bytes
REG_SWEEP_STEP    = 0x10   # uint64, 8 bytes
REG_SWEEP_POINTS  = 0x20   # uint16
REG_VALUES_FREQ   = 0x22   # uint16, 每频点平均次数
REG_VALUES_FIFO   = 0x30   # 读数据FIFO
REG_DEV_VARIANT   = 0xF0
REG_PROTO_VER     = 0xF1
REG_HW_REV        = 0xF2
REG_FW_MAJOR      = 0xF3
REG_FW_MINOR      = 0xF4

BYTES_PER_POINT = 32   # 每个FIFO数据点32字节

# ─── NanoVNA V2 驱动 ─────────────────────────────────────────────────────────
class NanoVNAV2:
    """
    NanoVNA V2 USB串口通信驱动
    协议参考: https://nanorfe.com/nanovna-v2-user-manual.html
    """

    def __init__(self, port: str, timeout: float = 5.0):
        self.port = port
        self.timeout = timeout
        self.ser = None
        self._lock = threading.Lock()

    def connect(self) -> bool:
        """连接设备"""
        try:
            self.ser = serial.Serial(
                port=self.port,
                baudrate=115200,
                bytesize=serial.EIGHTBITS,
                parity=serial.PARITY_NONE,
                stopbits=serial.STOPBITS_ONE,
                timeout=self.timeout,
                xonxoff=False,
                rtscts=False,
                dsrdtr=False,
            )
            self.ser.reset_input_buffer()
            self.ser.reset_output_buffer()
            # 发送INDICATE命令验证连接
            self.ser.write(CMD_INDICATE)
            resp = self.ser.read(1)
            if resp == b'\\x32':  # '2'
                logger.info(f"NanoVNA V2 已连接: {self.port}")
                return True
            else:
                logger.warning(f"设备响应异常: {resp!r}")
                return False
        except serial.SerialException as e:
            logger.error(f"串口连接失败 {self.port}: {e}")
            return False

    def disconnect(self):
        """断开连接"""
        if self.ser and self.ser.is_open:
            self.ser.close()
        self.ser = None

    def is_connected(self) -> bool:
        return self.ser is not None and self.ser.is_open

    def _write(self, data: bytes):
        if not self.is_connected():
            raise RuntimeError("设备未连接")
        with self._lock:
            self.ser.write(data)

    def _read(self, n: int) -> bytes:
        data = self.ser.read(n)
        if len(data) != n:
            raise TimeoutError(f"读取超时: 期望{n}字节, 实际{len(data)}字节")
        return data

    def read_register(self, addr: int, size: int) -> int:
        """读寄存器（1/2/4字节）"""
        with self._lock:
            cmd_map = {1: CMD_READ, 2: CMD_READ2, 4: CMD_READ4}
            self.ser.write(bytes([cmd_map[size], addr]))
            data = self._read(size)
            return int.from_bytes(data, byteorder='little')

    def write_register(self, addr: int, value: int, size: int):
        """写寄存器"""
        with self._lock:
            data = value.to_bytes(size, byteorder='little')
            if size == 1:
                self.ser.write(bytes([CMD_WRITE, addr, value]))
            elif size == 2:
                self.ser.write(bytes([CMD_WRITE2, addr]) + data)
            elif size == 4:
                self.ser.write(bytes([CMD_WRITE4, addr]) + data)
            elif size == 8:
                self.ser.write(bytes([CMD_WRITE8, addr]) + data)

    def get_device_info(self) -> dict:
        """读取设备信息"""
        try:
            variant  = self.read_register(REG_DEV_VARIANT, 1)
            proto    = self.read_register(REG_PROTO_VER,   1)
            hw_rev   = self.read_register(REG_HW_REV,      1)
            fw_major = self.read_register(REG_FW_MAJOR,    1)
            fw_minor = self.read_register(REG_FW_MINOR,    1)
            return {
                'variant':  f'0x{variant:02X}',
                'protocol': proto,
                'hw_rev':   hw_rev,
                'firmware': f'v{fw_major}.{fw_minor}',
            }
        except Exception as e:
            logger.error(f"读取设备信息失败: {e}")
            return {}

    def configure_sweep(self, start_hz: int, stop_hz: int, points: int, averages: int = 1):
        """配置扫描参数"""
        step_hz = max(1, (stop_hz - start_hz) // (points - 1)) if points > 1 else 0
        # 写起始频率 (uint64, 8字节)
        with self._lock:
            self.ser.write(bytes([CMD_WRITE8, REG_SWEEP_START]) +
                           start_hz.to_bytes(8, 'little'))
            time.sleep(0.01)
            self.ser.write(bytes([CMD_WRITE8, REG_SWEEP_STEP]) +
                           step_hz.to_bytes(8, 'little'))
            time.sleep(0.01)
            self.ser.write(bytes([CMD_WRITE2, REG_SWEEP_POINTS]) +
                           points.to_bytes(2, 'little'))
            time.sleep(0.01)
            self.ser.write(bytes([CMD_WRITE2, REG_VALUES_FREQ]) +
                           averages.to_bytes(2, 'little'))
            time.sleep(0.05)
        logger.info(f"扫描配置: {start_hz/1e6:.1f}MHz - {stop_hz/1e6:.1f}MHz, "
                    f"{points}点, 步长{step_hz/1e3:.1f}kHz, 平均{averages}次")

    def read_sweep_data(self, points: int) -> list[dict]:
        """
        读取扫描数据（从FIFO）
        每点32字节: fwd0Re(4) fwd0Im(4) rev0Re(4) rev0Im(4)
                    rev1Re(4) rev1Im(4) freqIdx(2) reserved(6)
        S11 = (rev0 / fwd0) - complex division
        """
        with self._lock:
            # 清空FIFO
            self.ser.write(bytes([CMD_WRITE, REG_VALUES_FIFO, 0x00]))
            time.sleep(0.05)
            self.ser.reset_input_buffer()

            # 请求读取 points 个数据点
            self.ser.write(bytes([CMD_READFIFO, REG_VALUES_FIFO, points]))
            raw = self._read(BYTES_PER_POINT * points)

        results = []
        fmt = '<iiiiiiH6s'  # fwd0R,fwd0I,rev0R,rev0I,rev1R,rev1I,freqIdx,reserved
        for i in range(points):
            chunk = raw[i * BYTES_PER_POINT:(i + 1) * BYTES_PER_POINT]
            fwd0r, fwd0i, rev0r, rev0i, rev1r, rev1i, freq_idx, _ = struct.unpack(fmt, chunk)
            # 复数除法: S11 = rev0 / fwd0
            fwd = complex(fwd0r, fwd0i)
            rev = complex(rev0r, rev0i)
            if abs(fwd) < 1e-10:
                s11 = complex(0, 0)
            else:
                s11 = rev / fwd
            results.append({
                'freq_index': freq_idx,
                's11_real':   s11.real,
                's11_imag':   s11.imag,
                's11_mag_db': 20 * math.log10(abs(s11)) if abs(s11) > 0 else -100,
                's11_phase':  math.degrees(math.phase(s11)),
            })
        return results

# ─── 物理计算模块 ────────────────────────────────────────────────────────────
class DielectricCalculator:
    """
    开路同轴探头介电常数提取与含水率计算
    """
    Z0 = 50.0  # 参考阻抗

    def __init__(self, probe_c0: float = 0.5e-12, probe_cf: float = 0.1e-12):
        self.probe_c0 = probe_c0
        self.probe_cf = probe_cf
        self.cal_open  = None
        self.cal_short = None
        self.cal_load  = None

    def set_calibration(self, cal_open, cal_short, cal_load):
        """设置SOL校准数据"""
        self.cal_open  = np.array(cal_open,  dtype=complex)
        self.cal_short = np.array(cal_short, dtype=complex)
        self.cal_load  = np.array(cal_load,  dtype=complex)
        logger.info("SOL校准数据已加载")

    def apply_sol_correction(self, raw: np.ndarray) -> np.ndarray:
        """应用SOL误差校正"""
        if self.cal_open is None:
            return raw
        Mo, Ms, Ml = self.cal_open, self.cal_short, self.cal_load
        # 理想标准: Open=+1, Short=-1, Load=0
        Ed = Ml
        Es = (2 * Ml - Mo - Ms) / (Ms - Mo + 1e-30)
        Er = (Mo - Ml) * (1 - Es)
        corrected = (raw - Ed) / (Er + Es * (raw - Ed) + 1e-30)
        return corrected

    def gamma_to_permittivity(self, gamma: np.ndarray, freqs: np.ndarray) -> tuple:
        """
        由反射系数Γ计算复介电常数 ε* = ε' - jε''
        使用开路同轴探头导纳模型
        """
        omega = 2 * np.pi * freqs
        Z0 = self.Z0

        # 导纳 Y = (1-Γ) / (Z0*(1+Γ))
        Y = (1 - gamma) / (Z0 * (1 + gamma + 1e-30))

        # 去除边缘电容贡献
        Y_sample = Y - 1j * omega * self.probe_cf

        # 提取介电常数
        denom = omega * self.probe_c0
        eps_star = Y_sample / (1j * denom + 1e-30)
        eps_prime  = np.real(eps_star).clip(1.0, None)
        eps_dprime = np.imag(eps_star).clip(0.0, None) * (-1)  # 损耗为正

        return eps_prime, eps_dprime

    def water_cut_crim(self, eps_mix: float, eps_water: float = 78.5,
                       eps_oil: float = 2.2, alpha: float = 0.5) -> float:
        """CRIM模型计算含水率"""
        mix_a   = max(eps_mix,   1.0) ** alpha
        water_a = eps_water ** alpha
        oil_a   = eps_oil   ** alpha
        if abs(water_a - oil_a) < 1e-6:
            return 0.0
        wc = (mix_a - oil_a) / (water_a - oil_a)
        return float(np.clip(wc * 100, 0, 100))

    def water_cut_linear(self, eps_mix: float, eps_water: float = 78.5,
                         eps_oil: float = 2.2) -> float:
        """线性模型计算含水率"""
        if abs(eps_water - eps_oil) < 1e-6:
            return 0.0
        wc = (eps_mix - eps_oil) / (eps_water - eps_oil)
        return float(np.clip(wc * 100, 0, 100))

    def process_measurement(self, s11_data: list, freqs: np.ndarray,
                            eps_water: float = 78.5, eps_oil: float = 2.2,
                            model: str = 'CRIM') -> dict:
        """处理一次完整测量"""
        gamma = np.array([d['s11_real'] + 1j * d['s11_imag'] for d in s11_data])
        # 应用校准
        gamma_corr = self.apply_sol_correction(gamma)
        # 提取介电常数
        eps_r, eps_i = self.gamma_to_permittivity(gamma_corr, freqs)

        # 取中间频段（去除边缘）
        s = int(len(eps_r) * 0.15)
        e = int(len(eps_r) * 0.85)
        eps_r_mid = eps_r[s:e]

        # 计算每频点含水率，去离群值
        wcs = []
        for ep in eps_r_mid:
            if model == 'CRIM':
                wcs.append(self.water_cut_crim(ep, eps_water, eps_oil))
            else:
                wcs.append(self.water_cut_linear(ep, eps_water, eps_oil))

        wcs = np.array(wcs)
        q1, q3 = np.percentile(wcs, [25, 75])
        iqr = q3 - q1
        mask = (wcs >= q1 - 1.5 * iqr) & (wcs <= q3 + 1.5 * iqr)
        wcs_filtered = wcs[mask]
        water_cut = float(np.mean(wcs_filtered)) if len(wcs_filtered) > 0 else 0.0

        return {
            'water_cut':         round(water_cut, 2),
            'eps_real_mean':     round(float(np.mean(eps_r_mid)), 3),
            'eps_imag_mean':     round(float(np.mean(eps_i[s:e])), 4),
            'eps_real_spectrum': eps_r.tolist(),
            'eps_imag_spectrum': eps_i.tolist(),
            'flow_regime':       'water_continuous' if water_cut > 60
                                 else 'oil_continuous' if water_cut < 30
                                 else 'mixed',
        }

# ─── 测量系统主类 ─────────────────────────────────────────────────────────────
class WaterCutMeasurementSystem:
    """
    油水混合物含水率测量系统主控类
    """

    def __init__(self, config: dict):
        self.config = config
        self.vna = NanoVNAV2(config.get('port', '/dev/ttyACM0'))
        self.calc = DielectricCalculator(
            probe_c0=config.get('probe_c0', 0.5e-12),
            probe_cf=config.get('probe_cf', 0.1e-12),
        )
        self.measurements = []
        self.is_running = False
        self._thread = None

    def connect(self) -> bool:
        return self.vna.connect()

    def disconnect(self):
        self.vna.disconnect()

    @property
    def frequencies(self) -> np.ndarray:
        start = self.config.get('start_hz', 50e6)
        stop  = self.config.get('stop_hz',  3000e6)
        pts   = self.config.get('points',   101)
        return np.linspace(start, stop, pts)

    def calibrate(self, standard: str) -> dict:
        """执行单步校准 (standard: 'open'/'short'/'load')"""
        logger.info(f"开始{standard}校准...")
        cfg = self.config
        self.vna.configure_sweep(
            int(cfg.get('start_hz', 50e6)),
            int(cfg.get('stop_hz',  3000e6)),
            cfg.get('points',   101),
            averages=2,  # 校准时多平均
        )
        time.sleep(0.3)
        data = self.vna.read_sweep_data(cfg.get('points', 101))
        gamma = [d['s11_real'] + 1j * d['s11_imag'] for d in data]

        if standard == 'open':
            self.calc.cal_open = np.array(gamma)
        elif standard == 'short':
            self.calc.cal_short = np.array(gamma)
        elif standard == 'load':
            self.calc.cal_load = np.array(gamma)

        logger.info(f"{standard}校准完成")
        return {'status': 'ok', 'standard': standard, 'points': len(data)}

    def measure_once(self) -> dict:
        """执行一次测量"""
        cfg = self.config
        pts = cfg.get('points', 101)
        avg = cfg.get('averages', 3)

        self.vna.configure_sweep(
            int(cfg.get('start_hz', 50e6)),
            int(cfg.get('stop_hz',  3000e6)),
            pts, averages=avg,
        )
        time.sleep(0.1)

        # 多次采集平均
        all_gamma = []
        for i in range(avg):
            data = self.vna.read_sweep_data(pts)
            gamma = np.array([d['s11_real'] + 1j * d['s11_imag'] for d in data])
            all_gamma.append(gamma)
            time.sleep(0.05)

        gamma_avg = np.mean(all_gamma, axis=0)
        s11_data = [{'s11_real': g.real, 's11_imag': g.imag} for g in gamma_avg]

        result = self.calc.process_measurement(
            s11_data, self.frequencies,
            eps_water=cfg.get('eps_water', 78.5),
            eps_oil=cfg.get('eps_oil', 2.2),
            model=cfg.get('model', 'CRIM'),
        )
        result['timestamp'] = datetime.now().isoformat()
        result['s11_data'] = [{'real': g.real, 'imag': g.imag,
                               'mag_db': 20 * math.log10(abs(g) + 1e-10),
                               'phase': math.degrees(math.phase(g))}
                              for g in gamma_avg]
        self.measurements.append(result)
        logger.info(f"测量完成: 含水率={result['water_cut']:.2f}%, "
                    f"ε'={result['eps_real_mean']:.3f}")
        return result

    def start_continuous(self, interval_s: float = 5.0):
        """开始连续测量"""
        self.is_running = True
        def _run():
            while self.is_running:
                try:
                    self.measure_once()
                except Exception as e:
                    logger.error(f"测量错误: {e}")
                time.sleep(interval_s)
        self._thread = threading.Thread(target=_run, daemon=True)
        self._thread.start()
        logger.info(f"连续测量已启动，间隔{interval_s}s")

    def stop_continuous(self):
        self.is_running = False
        logger.info("测量已停止")

    def export_csv(self, path: str):
        """导出CSV"""
        import csv
        if not self.measurements:
            logger.warning("无数据可导出")
            return
        keys = ['timestamp', 'water_cut', 'eps_real_mean', 'eps_imag_mean', 'flow_regime']
        with open(path, 'w', newline='', encoding='utf-8-sig') as f:
            writer = csv.DictWriter(f, fieldnames=keys, extrasaction='ignore')
            writer.writeheader()
            writer.writerows(self.measurements)
        logger.info(f"数据已导出: {path} ({len(self.measurements)}条)")

# ─── Flask Web API ────────────────────────────────────────────────────────────
def create_flask_app(system: WaterCutMeasurementSystem):
    app = Flask(__name__)
    CORS(app)

    @app.route('/api/status')
    def status():
        return jsonify({
            'connected': system.vna.is_connected(),
            'is_running': system.is_running,
            'measurement_count': len(system.measurements),
        })

    @app.route('/api/connect', methods=['POST'])
    def connect():
        ok = system.connect()
        if ok:
            info = system.vna.get_device_info()
        else:
            info = {}
        return jsonify({'success': ok, 'device_info': info})

    @app.route('/api/disconnect', methods=['POST'])
    def disconnect():
        system.disconnect()
        return jsonify({'success': True})

    @app.route('/api/calibrate', methods=['POST'])
    def calibrate():
        data = request.get_json()
        standard = data.get('standard', 'open')
        try:
            result = system.calibrate(standard)
            return jsonify(result)
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @app.route('/api/measure', methods=['POST'])
    def measure():
        try:
            result = system.measure_once()
            return jsonify(result)
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @app.route('/api/start', methods=['POST'])
    def start():
        data = request.get_json() or {}
        interval = data.get('interval', 5.0)
        system.start_continuous(interval)
        return jsonify({'success': True})

    @app.route('/api/stop', methods=['POST'])
    def stop():
        system.stop_continuous()
        return jsonify({'success': True})

    @app.route('/api/results')
    def results():
        n = int(request.args.get('n', 50))
        return jsonify(system.measurements[-n:])

    @app.route('/api/latest')
    def latest():
        if system.measurements:
            return jsonify(system.measurements[-1])
        return jsonify(None)

    @app.route('/api/export', methods=['POST'])
    def export():
        path = f'/tmp/water_cut_{datetime.now().strftime("%Y%m%d_%H%M%S")}.csv'
        system.export_csv(path)
        return jsonify({'path': path})

    @app.route('/api/config', methods=['GET', 'POST'])
    def config():
        if request.method == 'POST':
            updates = request.get_json()
            system.config.update(updates)
            return jsonify({'success': True})
        return jsonify(system.config)

    return app

# ─── 命令行入口 ──────────────────────────────────────────────────────────────
def find_nanovna_port() -> str:
    """自动检测NanoVNA V2串口"""
    for port in serial.tools.list_ports.comports():
        desc = port.description.lower()
        hwid = port.hwid.lower()
        if any(kw in desc for kw in ['nanovna', 'stm32', 'cypress', 'usb serial']):
            logger.info(f"自动检测到设备: {port.device} ({port.description})")
            return port.device
        # NanoVNA V2: VID=04B4 PID=0008
        if 'vid:pid=04b4:0008' in hwid or '04b4' in hwid:
            return port.device
    return '/dev/ttyACM0'

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='油水混合物含水率测量系统')
    parser.add_argument('--port',       default=None,    help='NanoVNA串口 (默认自动检测)')
    parser.add_argument('--web-port',   type=int, default=5000, help='Web API端口')
    parser.add_argument('--start',      type=float, default=50e6,   help='起始频率(Hz)')
    parser.add_argument('--stop',       type=float, default=3000e6, help='终止频率(Hz)')
    parser.add_argument('--points',     type=int,   default=101,    help='扫描点数')
    parser.add_argument('--averages',   type=int,   default=3,      help='平均次数')
    parser.add_argument('--interval',   type=float, default=5.0,    help='连续测量间隔(s)')
    parser.add_argument('--eps-water',  type=float, default=78.5,   help='水的介电常数')
    parser.add_argument('--eps-oil',    type=float, default=2.2,    help='油的介电常数')
    parser.add_argument('--model',      default='CRIM', choices=['CRIM','LINEAR'], help='计算模型')
    parser.add_argument('--no-web',     action='store_true', help='禁用Web接口')
    args = parser.parse_args()

    port = args.port or find_nanovna_port()
    config = {
        'port':      port,
        'start_hz':  args.start,
        'stop_hz':   args.stop,
        'points':    args.points,
        'averages':  args.averages,
        'interval':  args.interval,
        'eps_water': args.eps_water,
        'eps_oil':   args.eps_oil,
        'model':     args.model,
        'probe_c0':  0.5e-12,
        'probe_cf':  0.1e-12,
    }

    system = WaterCutMeasurementSystem(config)

    # 连接设备
    if not system.connect():
        logger.error("无法连接NanoVNA V2，请检查USB连接和串口权限")
        sys.exit(1)

    info = system.vna.get_device_info()
    logger.info(f"设备信息: {info}")

    # 启动Web API
    if not args.no_web and HAS_FLASK:
        app = create_flask_app(system)
        flask_thread = threading.Thread(
            target=lambda: app.run(host='0.0.0.0', port=args.web_port, debug=False),
            daemon=True
        )
        flask_thread.start()
        logger.info(f"Web API已启动: http://0.0.0.0:{args.web_port}")

    # 开始连续测量（命令行模式）
    try:
        logger.info("提示: 按Ctrl+C停止测量")
        logger.info("提示: 连接前请先进行SOL三步校准（通过Web API或修改代码）")
        system.start_continuous(args.interval)
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        logger.info("用户中断测量")
    finally:
        system.stop_continuous()
        system.export_csv(f'/tmp/water_cut_final_{datetime.now().strftime("%Y%m%d_%H%M%S")}.csv')
        system.disconnect()
        logger.info("系统已关闭")
`;

const INSTALL_SCRIPT = `#!/bin/bash
# 树莓派5 安装脚本 (Ubuntu 24.04 / Raspberry Pi OS)
# 运行: chmod +x install.sh && sudo ./install.sh

set -e

echo "=== 油水混合物含水率测量系统 - 安装脚本 ==="

# 系统更新
apt-get update -y

# 安装Python3和pip
apt-get install -y python3 python3-pip python3-venv python3-dev git curl

# 串口权限
usermod -a -G dialout $SUDO_USER || true

# 创建虚拟环境
INSTALL_DIR="/opt/water_cut_system"
mkdir -p $INSTALL_DIR
cd $INSTALL_DIR

python3 -m venv venv
source venv/bin/activate

# 安装Python依赖
pip3 install pyserial numpy flask flask-cors scipy

# 复制主程序
cp water_cut_system.py $INSTALL_DIR/

# 创建systemd服务
cat > /etc/systemd/system/water-cut.service << EOF
[Unit]
Description=油水含水率测量系统
After=network.target

[Service]
Type=simple
User=$SUDO_USER
WorkingDirectory=$INSTALL_DIR
ExecStart=$INSTALL_DIR/venv/bin/python3 water_cut_system.py --port /dev/ttyACM0 --web-port 5000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable water-cut.service

echo "=== 安装完成 ==="
echo "启动服务: sudo systemctl start water-cut"
echo "查看日志: sudo journalctl -u water-cut -f"
echo "Web API: http://localhost:5000"
echo ""
echo "注意: 重新登录以激活串口权限"
`;

export function PythonBackend() {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'backend' | 'install'>('backend');
  const [copied, setCopied] = useState(false);

  const code = activeTab === 'backend' ? BACKEND_CODE : INSTALL_SCRIPT;

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
      <button
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-center gap-2 p-4 hover:bg-gray-750 transition-colors"
      >
        <Code className="w-4 h-4 text-orange-400" />
        <h2 className="text-sm font-semibold text-gray-200">树莓派后端源码</h2>
        <span className="text-xs text-gray-500 ml-2">（可直接部署到树莓派5）</span>
        <div className="ml-auto">
          {expanded ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-gray-700">
          <div className="flex items-center gap-1 px-4 pt-3 pb-0">
            <button
              onClick={() => setActiveTab('backend')}
              className={`text-xs px-3 py-1.5 rounded-t-lg font-medium transition-colors ${
                activeTab === 'backend' ? 'bg-gray-900 text-orange-400' : 'text-gray-500 hover:text-gray-300'
              }`}
            >water_cut_system.py</button>
            <button
              onClick={() => setActiveTab('install')}
              className={`text-xs px-3 py-1.5 rounded-t-lg font-medium transition-colors ${
                activeTab === 'install' ? 'bg-gray-900 text-orange-400' : 'text-gray-500 hover:text-gray-300'
              }`}
            >install.sh</button>
            <button
              onClick={handleCopy}
              className="ml-auto flex items-center gap-1 text-xs text-gray-500 hover:text-gray-300 transition-colors mb-1"
            >
              {copied ? <><Check className="w-3 h-3 text-green-400" /><span className="text-green-400">已复制</span></> : <><Copy className="w-3 h-3" />复制代码</>}
            </button>
          </div>
          <div className="bg-gray-950 p-4 overflow-auto max-h-96">
            <pre className="text-[10px] text-gray-300 font-mono leading-relaxed whitespace-pre">
              {code}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
