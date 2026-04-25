import { useState } from 'react';
import { AppProvider } from './store/AppContext';
import { DevicePanel } from './components/DevicePanel';
import { CalibrationPanel } from './components/CalibrationPanel';
import { MeasurementControl } from './components/MeasurementControl';
import { S11Chart } from './components/S11Chart';
import { WaterCutGauge } from './components/WaterCutGauge';
import { HistoryChart } from './components/HistoryChart';
import { DataTable } from './components/DataTable';
import { LogPanel } from './components/LogPanel';
import { PythonBackend } from './components/PythonBackend';
import { Droplets, MonitorSpeaker, BookOpen, HelpCircle } from 'lucide-react';

type Tab = 'dashboard' | 'analysis' | 'records' | 'deploy';

function Header() {
  return (
    <header className="bg-gray-900 border-b border-gray-700 px-4 py-3 flex items-center gap-3">
      <div className="flex items-center gap-2">
        <div className="p-1.5 bg-cyan-600 rounded-lg">
          <Droplets className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-sm font-bold text-gray-100 leading-none">油水混合物含水率测量系统</h1>
          <p className="text-[10px] text-gray-500 mt-0.5">Raspberry Pi 5 + NanoVNA V2 + 同轴开路探头</p>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-3">
        <div className="hidden sm:flex items-center gap-1.5 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5">
          <span className="text-[10px] text-gray-500">测量模型:</span>
          <span className="text-[10px] text-cyan-400 font-medium">CRIM · SOL校准 · 同轴探头</span>
        </div>
        <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" title="系统运行中" />
      </div>
    </header>
  );
}

function TabBar({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: '测量仪表盘', icon: <MonitorSpeaker className="w-3.5 h-3.5" /> },
    { key: 'analysis',  label: '频谱分析',   icon: <Droplets className="w-3.5 h-3.5" /> },
    { key: 'records',   label: '数据记录',   icon: <BookOpen className="w-3.5 h-3.5" /> },
    { key: 'deploy',    label: '部署指南',   icon: <HelpCircle className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="bg-gray-900 border-b border-gray-700 px-4 flex gap-1">
      {tabs.map(tab => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors ${
            active === tab.key
              ? 'border-cyan-500 text-cyan-400'
              : 'border-transparent text-gray-500 hover:text-gray-300'
          }`}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function DeployGuide() {
  return (
    <div className="p-4 space-y-4 max-w-4xl mx-auto">
      <div className="bg-gray-800 rounded-xl p-5 border border-gray-700">
        <h3 className="text-base font-bold text-gray-100 mb-4 flex items-center gap-2">
          <span className="text-2xl">🍓</span> 树莓派5快速部署指南
        </h3>
        <div className="space-y-4">
          {[
            {
              step: '1',
              title: '硬件连接',
              color: 'blue',
              items: [
                '将NanoVNA V2通过USB-C数据线连接到树莓派5',
                '将同轴开路SMA探头连接到NanoVNA V2的Port 1',
                '确认树莓派5运行 Raspberry Pi OS (64位) 或 Ubuntu 24.04',
              ]
            },
            {
              step: '2',
              title: '串口权限配置',
              color: 'purple',
              code: 'sudo usermod -a -G dialout $USER\n# 重新登录后查看可用串口:\nls /dev/ttyACM*  # 或 ls /dev/ttyUSB*',
            },
            {
              step: '3',
              title: '安装Python依赖',
              color: 'green',
              code: 'sudo apt-get install python3-pip python3-venv -y\npip3 install pyserial numpy flask flask-cors scipy',
            },
            {
              step: '4',
              title: '运行测量程序',
              color: 'cyan',
              code: '# 保存 water_cut_system.py 到树莓派后运行:\npython3 water_cut_system.py --port /dev/ttyACM0 --web-port 5000\n\n# 查看可用参数:\npython3 water_cut_system.py --help',
            },
            {
              step: '5',
              title: '执行SOL三步校准',
              color: 'yellow',
              items: [
                '开路(OPEN)：探头悬空，不接触任何介质',
                '短路(SHORT)：探头端面紧贴金属板',
                '负载(LOAD)：探头浸入已知介质（纯水或标准液）',
                '校准后执行POST /api/calibrate {"standard":"open"} 等接口',
              ]
            },
            {
              step: '6',
              title: 'Web API使用',
              color: 'orange',
              code: '# 浏览器访问 http://树莓派IP:5000\n\n# 或curl命令:\ncurl -X POST http://localhost:5000/api/connect\ncurl -X POST http://localhost:5000/api/calibrate -H "Content-Type: application/json" -d \'{"standard":"open"}\'\ncurl -X POST http://localhost:5000/api/measure\ncurl http://localhost:5000/api/latest',
            },
          ].map(({ step, title, color, items, code }) => (
            <div key={step} className={`border border-${color}-700/40 bg-${color}-900/10 rounded-lg p-4`}>
              <div className="flex items-center gap-2 mb-2">
                <span className={`w-6 h-6 rounded-full bg-${color}-600 text-white text-xs font-bold flex items-center justify-center`}>{step}</span>
                <h4 className="text-sm font-semibold text-gray-200">{title}</h4>
              </div>
              {items && (
                <ul className="space-y-1">
                  {items.map((item, i) => (
                    <li key={i} className="text-xs text-gray-400 flex items-start gap-2">
                      <span className="mt-1 w-1.5 h-1.5 rounded-full bg-gray-500 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
              {code && (
                <pre className="bg-gray-950 rounded-lg p-3 text-[10px] text-green-300 font-mono mt-2 overflow-x-auto whitespace-pre">
                  {code}
                </pre>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 系统原理说明 */}
      <div className="bg-gray-800 rounded-xl p-5 border border-gray-700">
        <h3 className="text-base font-bold text-gray-100 mb-4">📐 测量原理</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              icon: '🔌', title: 'S11反射测量',
              desc: 'NanoVNA V2通过USB将高频信号注入同轴探头，测量端面处的反射系数S11（幅度+相位），频率范围50MHz~3GHz。'
            },
            {
              icon: '📊', title: '介电常数提取',
              desc: '利用开路同轴探头导纳模型，由S11反射系数计算油水混合物的复介电常数ε*=ε\'-jε\'\'，经SOL三步校准消除系统误差。'
            },
            {
              icon: '💧', title: 'CRIM含水率计算',
              desc: '应用复折射率混合模型(CRIM)：ε_mix^0.5=Φ_w·ε_w^0.5+(1-Φ_w)·ε_o^0.5，求解含水体积分数Φ_w，精度±2%~5%。'
            },
          ].map(({ icon, title, desc }) => (
            <div key={title} className="bg-gray-900/50 border border-gray-700 rounded-lg p-4">
              <div className="text-2xl mb-2">{icon}</div>
              <h4 className="text-sm font-semibold text-gray-200 mb-1">{title}</h4>
              <p className="text-xs text-gray-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 bg-blue-900/20 border border-blue-700/30 rounded-lg p-4">
          <h4 className="text-xs font-semibold text-blue-300 mb-2">主要技术参数</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['频率范围', '50MHz ~ 3GHz'],
              ['扫描点数', '11 ~ 1024 点'],
              ['含水率量程', '0% ~ 100%'],
              ['测量精度', '±2% ~ ±5%'],
              ['校准方法', 'SOL三步法'],
              ['计算模型', 'CRIM / 线性'],
              ['接口', 'USB-CDC虚拟串口'],
              ['平台', '树莓派5 + Python3'],
            ].map(([k, v]) => (
              <div key={k} className="text-xs">
                <span className="text-gray-500">{k}：</span>
                <span className="text-gray-300">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <PythonBackend />
    </div>
  );
}

function DashboardTab() {
  return (
    <div className="flex flex-col lg:flex-row gap-4 p-4 h-full">
      {/* 左侧控制面板 */}
      <div className="w-full lg:w-72 shrink-0 space-y-4">
        <DevicePanel />
        <CalibrationPanel />
        <MeasurementControl />
      </div>
      {/* 右侧主显示区 */}
      <div className="flex-1 space-y-4 min-w-0">
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="xl:col-span-2">
            <S11Chart />
          </div>
          <WaterCutGauge />
        </div>
        <HistoryChart />
        <LogPanel />
      </div>
    </div>
  );
}

function AnalysisTab() {
  return (
    <div className="p-4 space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2">
          <S11Chart />
        </div>
        <WaterCutGauge />
      </div>
      <HistoryChart />
    </div>
  );
}

function RecordsTab() {
  return (
    <div className="p-4 space-y-4">
      <DataTable />
      <LogPanel />
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');

  return (
    <AppProvider>
      <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
        <Header />
        <TabBar active={tab} onChange={setTab} />
        <main className="flex-1 overflow-auto">
          {tab === 'dashboard' && <DashboardTab />}
          {tab === 'analysis'  && <AnalysisTab />}
          {tab === 'records'   && <RecordsTab />}
          {tab === 'deploy'    && <DeployGuide />}
        </main>
        {/* 底部状态栏 */}
        <footer className="bg-gray-900 border-t border-gray-800 px-4 py-1.5 flex items-center gap-4 text-[10px] text-gray-600">
          <span>树莓派5 油水含水率系统 v1.0</span>
          <span>·</span>
          <span>NanoVNA V2 USB驱动</span>
          <span>·</span>
          <span>CRIM介电模型</span>
          <span>·</span>
          <span>同轴开路探头</span>
          <span className="ml-auto">{new Date().toLocaleDateString('zh-CN')}</span>
        </footer>
      </div>
    </AppProvider>
  );
}
