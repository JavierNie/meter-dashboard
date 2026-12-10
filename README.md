[Uploading README.md…]()
# 基于光电脉冲检测的非侵入式电表实时监测与节能分析装置

> **使用说明（面向使用者与新接手成员）**：本装置不用拆接强电线路，直接贴在老式电表脉冲红灯表面即可采集用电数据。支持**板载彩屏实时查看**、**手机 4G/5G 网页直连监测与遥控**，以及**电脑端 Node-RED 24 小时记录**。

---

## 一、代码模块组成与功能（需要用到哪些文件夹）

项目根目录下文件较多，**实际部署、烧录和运行只需要以下 3 个核心文件夹 + 1 个证书文件**：

### 1.1 实际需要用到的文件夹与文件

| 文件夹 / 文件 | 用途定位 | 内部模块与功能说明 |
|---|---|---|
| **`project-name/`** | **ESP32 主控板固件工程**（必须） | · `main/main.c`：Wi-Fi 联网、SNTP 校时、EMQX 双向通信、板载 `BOOT` 按键、本地 AP 兜底网页<br>· `main/meter.c` / `meter.h`：2 kHz ADC 采样、抗纹波滤波、门控计数、功率换算、`GPIO26` 测试灯驱动<br>· `main/display.c` / `display.h`：1.5 寸 ST7789 SPI 彩屏驱动与 500 ms 界面刷新<br>· `main/meter_config.h`：传感器模式、引脚、脉冲常数、门限与测试灯频率设置<br>· `main/net_config.h`（模板 `net_config.example.h`）：Wi-Fi 热点、EMQX 服务器及账号配置<br>· `main/certs/emqxsl-ca.crt`：内置 TLS 根证书<br>· `build-local/`：已编译好的烧录文件（`bootloader.bin`、`partition-table.bin`、`hello_ap.bin`） |
| **`web_dashboard/`** | **手机/电脑免后端直连网页**（推荐用于远程查看） | · `index.html`：单文件响应式网页，通过 `wss://...:8084/mqtt` 直连 EMQX，可托管到 GitHub Pages<br>· `vendor/mqtt.min.js`：本地打包的 MQTT WebSocket 客户端库（国内手机打开不依赖外网 CDN）<br>· `.nojekyll`：GitHub Pages 静态托管标识<br>· `test-web.mjs`：网页语法与核心计算自检脚本 |
| **`local_dashboard/`** | **电脑端 Node-RED 看板**（可选，需 24h 本地存库时用） | · `flows.mqtt.json` / `dashboard-cloud.vue` / `receive-mqtt.js`：云端 MQTT 看板与控制流程（`/dashboard/meter-cloud`）<br>· `flows.local.json` / `dashboard.vue` / `receive.js`：纯局域网 AP 兜底看板（`/dashboard/meter`）<br>· `deploy-mqtt.mjs` / `deploy.mjs`：一键部署脚本<br>· `test-mqtt-telemetry.mjs` / `test-telemetry.mjs`：单元测试脚本 |
| **`emqxsl-ca.crt`** | **EMQX TLS 根证书** | 与 `project-name/main/certs/emqxsl-ca.crt` 相同，使用 MQTTX 等桌面调试工具时导入 |

### 1.2 历史遗留 / 课程归档文件夹（实际使用不需要）

以下文件夹和文件仅作课程文档或早期实验留档，**部署、烧录或上传 GitHub 时均不需要包含**：
- `led/`（早期单机 LED 实验参考源码 `led_ctrl3`）
- `工导代码2/`、`光电电表_硬件测试代码包/`（历史迭代快照）
- `2 软件工具/`、`project-name/build/`（旧电脑构建缓存，含旧绝对路径）
- 根目录 `*.pptx`、`*.doc`、`*.pdf`、`*.png`、`*.zip`、`*.rar`、`遥测接口与联调说明.md`（课程汇报与历史文档）

---

## 二、硬件设置

### 2.1 硬件清单

1. **主控开发板**：ESP32（NodeMCU-32S，4 MB Flash，带板载 `BOOT` 物理按键）。
2. **光脉冲传感器**：**3 颗 `PT940-3C` 光敏三极管并联 + `10 kΩ` 上拉电阻**（接 `GPIO33`）。
3. **测试光源 LED（自检用）**：1 颗普通发光二极管 + `220 Ω` 限流电阻（接 `GPIO26`，100 Ω~1 kΩ 均可）。
4. **本地彩屏**：1.5 寸 **ST7789 SPI 彩屏**（240×240 分辨率，8 针模块 `WLK1501SP1`）。
5. **黑色遮光罩**：套在电表红灯与光敏管之间，物理隔绝环境杂散光。

### 2.2 完整引脚接线表（各模块互不冲突）

| 功能模块 | ESP32 引脚 | 接线方法与注意要点 |
|---|---|---|
| **感光输入（默认 ADC）** | `GPIO33` (`ADC1_CH5`) | `3V3 ──[ 10 kΩ ]──┬── GPIO33`，3 颗 `PT940-3C` 集电极并入 `GPIO33`，发射极全部接 `GND`。<br>⚠️ **切勿改接到 ADC2 引脚（GPIO25/26/27）**：ESP32 开启 Wi-Fi 后 ADC2 不可用 |
| **测试光源 LED** | `GPIO26` | `GPIO26 ──[ 220 Ω ]──►|── GND`（长脚正极朝电阻，短脚/壳上平边朝 GND） |
| **手动门控按键** | `GPIO0`（板载 `BOOT` 键） | 无需外部接线（内部已开启上拉），短按控制开始/暂停/清零 |
| **ST7789 电源与背光** | `3V3` / `GND` | `VCC → 3V3`，`GND → GND`，`BLK → 3V3`（若有背光脚） |
| **ST7789 SPI 通信** | `18 / 23 / 4 / 2 / 5` | `SCL → GPIO18`，`SDA → GPIO23`，`RES → GPIO4`，`DC → GPIO2`，`CS → GPIO5` |

### 2.3 硬件选型与避坑提示

- **为什么并联 3 颗 `PT940-3C` + `10 kΩ` 上拉**：3 颗并联可让光电流摆幅放大 **3 倍**，随机噪声仅增 $\sqrt{3}$ 倍，信噪比提升约 1.7 倍；上拉选 `10 kΩ` 是为了避免静态电流太大把节点压死到 `0 V` 削底（不可盲目换成 `100 kΩ`）。
- **必须做好遮光**：未遮光时室内强灯会把静态电压打到 `< 150 mV` 的饱和区，遮光罩紧贴电表红灯才能获得清晰的亮暗压摆。
- **备用数字光敏模块（`DO` 引脚）**：如果更换为自带 LM393 比较器、直接输出 `0 V / 3.3 V` 方波的模块，只需在 `project-name/main/meter_config.h` 将 `METER_SENSOR_MODE` 改为 `METER_SENSOR_MODE_GPIO_DO`，并把 `METER_GPIO` 改为对应引脚即可。

---

## 三、算法功能

核心算法实现于 `project-name/main/meter.c`（板端采集与计数）以及 `web_dashboard/index.html`、`local_dashboard/receive-mqtt.js`（上位机在线分析）：

1. **高速预充采样与抗工频干扰**
   - `esp_timer` 以 **2000 Hz** 采样 `GPIO33`（每次先预充采样电容再读值，经校准曲线转为毫伏）。
   - **双时间常数 EMA 滤波**：`128 ms` 慢速基线 `adc_base_mv` 跟踪静态光强；`64 ms` 亮度均值 `adc_mv` 将室内日光灯 **100 Hz 交流纹波压低约 40 倍**，防止室灯频闪误触发。
2. **11 dB / 2.5 dB 自动切换量程**
   - 每 1 秒检查最大节点电压：低于 `1300 mV`（且 `> 60 mV`）自动切至 **2.5 dB 小量程**（满量程约 `1450 mV`，底噪减半），高于 `1400 mV` 退回 **11 dB 大量程**（`3150 mV`），切换瞬间自动重定位滤波器防止产生假脉冲。
3. **亮灭配对拐点计数 + 防抖**
   - 每 `1 ms` 监测滤波亮度 `adc_mv`：从最高点下降 `≥ 60 mV`（亮到位）且随后从最低点上升 `≥ 60 mV`（灭到位）**成对发生**，并且距上次有效脉冲 `≥ 50 ms`（`METER_ADC_MIN_INTERVAL_US`），才记为 1 个脉冲；单向光强缓慢漂移不会计数。
4. **手动三态门控（防上电误计数）与跨会话防回退**
   - 固件上电默认处于 **`IDLE`（未开始）**，此时彩屏和云端照常刷新电压诊断值，但 **`pulse_total` 锁定不累加**；切换至 **`RUN`** 后清零并开始计数，切换至 **`HOLD`** 后定格读数。
   - 每次从非零计数状态清零重计时，固件自动更换 `boot_id` 并重置 `seq`，上位机自动识别为新测试段，**累加总电量而不当作异常回退丢弃**。
5. **电量、功率与峰谷电费分析**
   - **累计电量**：`energy_kwh = pulse_total / imp_per_kwh`（网页端支持跨重启累计）。
   - **实时功率**：依据最近两次有效脉冲时间间隔计算（`power_w = 3600000000000 / (imp_per_kwh × interval_us)`）；超过 **120 秒** 无新脉冲自动转为 `null`（屏幕显示 `---W`）。
   - **上海居民峰谷电价与高功率告警**：按北京时间 `06:00–22:00` 峰段 **0.617 元/度**、`22:00–06:00` 谷段 **0.307 元/度** 实时估算电费；当有效功率 `≥ 2000 W` 时网页弹出高功率提醒，并支持 **24 小时分段功率曲线** 与 **CSV 导出**。

---

## 四、传输连接设置

### 4.1 网络拓扑（解决“连板子就不能上网”问题）

```text
  [手机开 2.4GHz 热点 / 路由器]  ◄─── 只有 ESP32 板子需要连这个热点上外网
               │
               ▼ (MQTTS 8883 TLS)
      [EMQX Cloud 云服务器]
        ▲               ▲
        │ (8084 WSS)    │ (8883 TLS)
  [手机/电脑浏览器]   [电脑 Node-RED]
  (正常用 4G/5G/校园网，完全不用切换热点)
```

### 4.2 EMQX 服务器与主题配置

- **EMQX Broker 域名**：`k15b8cbe.ala.cn-hangzhou.emqxsl.cn`
  - **ESP32 固件端（MQTTS TLS）**：端口 **`8883`**，内嵌 `emqxsl-ca.crt` 校验服务器，连网后自动通过 `ntp.aliyun.com` SNTP 对时。
  - **网页看板端（WSS WebSocket TLS）**：地址 **`wss://k15b8cbe.ala.cn-hangzhou.emqxsl.cn:8084/mqtt`**（⚠️ 注意网页端口是 **`8084`**，不是 `8884`）。
- **MQTT 主题（Topic）与权限要求**：

| 主题 | 方向 | 用途 |
|---|---|---|
| `group1/meter01/telemetry` | 板子 → 网页/电脑 | 每 3 秒上报一次计量与 ADC 诊断 JSON |
| `group1/meter01/status` | 板子 → 网页/电脑 | 设备上下线状态与遗嘱（LWT：`online` / `offline`） |
| `group1/meter01/cmd` | 网页/电脑 → 板子 | 远程下发指令：`{"cmd":"start"}`、`{"cmd":"stop"}`、`{"led_hz":0..20}` |

> **EMQX 控制台授权提示**：确保 `meter01` 和 `dashboard01` 两个客户端在 EMQX 中均已授权 **`group1/meter01/#` 的 Publish + Subscribe（发布与订阅）权限**，否则远程控制按钮无法生效。

### 4.3 修改固件联网或电表参数

1. **网络参数**（`project-name/main/net_config.h`，可参考 `net_config.example.h`，切勿将真实密码提交到公开仓库）：
   - `WIFI_STA_SSID` / `WIFI_STA_PASS`：填写 ESP32 要连接的 **2.4 GHz 热点/路由器**名称和密码（ESP32 不支持 5 GHz，也不支持浏览器弹窗认证校园网）。
   - `MQTT_USERNAME` / `MQTT_PASSWORD`：填写 EMQX 中设备端客户端 `meter01` 的账号密码。
   - **本地离线兜底切换**：如现场完全无外网，把 `METER_NET_MODE` 改为 `METER_NET_MODE_AP` 重编烧录，板子会开启热点 `LDR-1`（密码 `12345678`），连上后浏览器打开 `http://192.168.4.1/` 即可离线调试。
2. **电表与测试灯参数**（`project-name/main/meter_config.h`）：
   - `METER_IMP_PER_KWH`：按目标电表铭牌修改脉冲常数（默认 `1600`）。
   - `METER_ADC_STEP_MV`：台阶灵敏度门限（默认 `60` mV；光线弱可改 `25`，环境杂光大改 `150`）。
   - `METER_TEST_LED_HZ`：`GPIO26` 测试灯上电默认闪烁频率（默认 `1` Hz，支持 `0..20`，`0` 为关闭）。

---

## 五、设备使用指南

### 5.1 开机上电与联网状态确认

1. **先开启 2.4 GHz 热点**：打开在 `net_config.h` 中配置好的手机个人热点（**iPhone 必须打开“最大兼容性”**，安卓热点频段选 **2.4 GHz**）或独立路由器。
2. **给 ESP32 上电**：插上 USB 电源（充电宝、手机充电头或电脑 USB 均可）。
3. **观察上电自检**：
   - 彩屏先**整屏亮白 0.8 秒**，随后进入黑底白字监测界面；
   - `GPIO26` 测试灯自动开始按 **1 Hz**（每秒 1 次）闪烁；
   - 等待数秒，彩屏右上角从 `NO TIME` 变为**当前北京时间**（如 `13:20:05`），即表明板子已成功连上热点、完成对时并连通 EMQX 云端。

### 5.2 彩屏界面读数说明（每 500 ms 刷新）

```text
┌──────────────────────────────┐
│ METER01             13:20:05 │  ← 设备名 + 北京时间 (未联网显示 NO TIME)
│            2250W             │  ← 当前估算功率 (未满2脉冲或超时显示 ---W)
│ E 0.0063KWH                  │  ← 本次计数段累计电量
│ PULSES 10                    │  ← 本次计数段累计脉冲数
│ ADC 820/850 180PP            │  ← 实时滤波电压 / 基准电压 / 1秒峰峰值(mV)
│ ATT2.5 STEP060               │  ← 当前 ADC 量程(11或2.5dB) + 台阶门限(mV)
│ RUN LED 1HZ                  │  ← 当前门控状态(IDLE/RUN/HOLD) + 测试灯频率
│ BOOT:HOLD                    │  ← 板载 BOOT 键短按将执行的动作提示
└──────────────────────────────┘
```

### 5.3 按键操作与闭环自检（验证设备好坏）

1. **门控按键操作（板载 `BOOT` 键 / `GPIO0`）**：
   - 上电默认 **`IDLE`**，无论怎么照灯 `PULSES` 都保持 `0`；
   - **短按 1 次 `BOOT` 键** → 进入 **`RUN`**（清零并开始计数）；
   - **再短按 1 次 `BOOT` 键** → 进入 **`HOLD`**（暂停并定格当前脉冲与电量）；
   - **再短按 1 次 `BOOT` 键** → 重新清零进入新一轮 **`RUN`**。
2. **10 秒闭环自检**：用黑罩子把 **`GPIO26` 测试 LED** 对准 **3 颗光敏管**（隔绝室内灯光），短按 `BOOT` 开始，计时 **10 秒** 后按 `BOOT` 暂停，屏幕 `PULSES` 应约为 **`10`**，功率接近 **`2250 W`**（1600 imp/kWh 下 1 Hz 脉冲的理论值），说明光路与算法完全正常。
3. **正式贴表监测**：将采集盒紧贴电表脉冲红灯固定好，按 `BOOT` 键（或在手机网页点「开始 / 清零计数」）即可开始正式计量。

### 5.4 如需重新编译烧录固件（开发者操作）

> ⚠️ Windows 下请将工程放在**纯英文路径**（如 `D:\esp\meter`），否则 Ninja 会报 `Failed to determine sizeof(time_t)`。

在 **ESP-IDF 5.1.x 命令行** 执行（串口号在设备管理器查 `Silicon Labs CP210x` 对应的 `COMx`）：
```bat
cd /d D:\esp\meter\project-name
idf.py build
idf.py -p COM实际编号 flash monitor
```
*(若未改任何源码直接烧录 `build-local/` 预编译固件：)*
```bat
esptool.py -p COM实际编号 -b 460800 --before default_reset --after hard_reset --chip esp32 write_flash --flash_mode dio --flash_size 4MB --flash_freq 40m 0x1000 build-local\bootloader\bootloader.bin 0x8000 build-local\partition_table\partition-table.bin 0x10000 build-local\hello_ap.bin
```

---

## 六、用户连接指南

### 6.1 方式一：手机/电脑网页直连看板（推荐，无需开电脑或安装软件）

1. **打开线上网页**：任何联网的手机（4G/5G）或电脑浏览器直接打开：  
   **https://javiernie.github.io/meter-dashboard/**
   *(若需自己重新托管：将 `web_dashboard/` 内的 `index.html`、`.nojekyll` 和 `vendor/mqtt.min.js` 上传到公开 GitHub 仓库根目录，并在仓库 `Settings → Pages` 选择 `main / (root)` 即可。)*
2. **首次连接设置（只需操作一次）**：
   - 页面顶部展开 **「连接设置」**，核对默认字段：
     - **Broker WSS 地址**：`wss://k15b8cbe.ala.cn-hangzhou.emqxsl.cn:8084/mqtt`
     - **Topic 前缀**：`group1/meter01`
     - **EMQX 客户端用户名**：`dashboard01`
   - 在 **EMQX 客户端密码** 输入框填入你在 EMQX 为 `dashboard01` 设置的密码（源码不含密码，只保存在当前设备的浏览器 `localStorage` 中）；
   - 保持勾选 **「记住在本机浏览器」**，点击 **「保存并连接」**。
3. **查看与远程控制**：
   - 顶部变为绿色 **`EMQX 已连接`** 与 **`设备在线(LWT)`** 后，即可实时查看电量、功率、峰谷电费和最近 24 小时曲线；
   - 可随时点击 **「开始 / 清零计数」「暂停定格」** 或切换测试灯频率（**关 / 1Hz / 2Hz / 5Hz**），并支持 **导出历史 CSV**。
   - *(注：纯静态网页仅缓存在浏览器打开期间收到的曲线；浏览器完全关闭期间漏掉的点不会自动补传。)*

### 6.2 方式二：电脑端 Node-RED 看板（适合需要本地硬盘存 24 小时曲线时使用）

1. 确保电脑正常联网（不需要连手机热点），若首次使用云端控制按钮，先在项目根目录执行一次部署：
   ```powershell
   node local_dashboard/deploy-mqtt.mjs
   ```
2. 启动 Node-RED：
   ```powershell
   node-red.cmd
   ```
3. 浏览器打开 **`http://localhost:1880/dashboard/meter-cloud`**（原纯局域网版保留在 `/dashboard/meter`）。

### 6.3 常见使用问题速查

| 现象 | 原因与处理办法 |
|---|---|
| 网页提示 `MQTT 连接错误: connack timeout` | 检查 **Broker WSS 地址**端口是否为 **`8084`**（非 `8884`），或检查当前网络是否拦截了 8084 端口 |
| 网页能连 EMQX，但一直显示 `LWT 未知` / 无数据 | 检查 ESP32 是否插电、手机 2.4 GHz 热点是否已打开（彩屏右上角出现时间才算板子已联网） |
| 网页点「开始/暂停」或「测试灯」板子没反应 | 检查 EMQX 控制台是否给 `meter01` 和 `dashboard01` 均授权了 `group1/meter01/#` 的发布与订阅权限；本地可先按板载 `BOOT` 键应急 |
| 彩屏一直全黑 | 检查 `VCC=3V3`、`BLK=3V3` 与 SPI 引脚 `18/23/4/2/5` 接线 |
| 遮光后按 `BOOT` 对着灯闪烁仍不计数 | 查看彩屏 `ADC 当前/基准`：若未遮光时 `< 150 mV` 说明环境光饱和；若摆幅小可调近光源或将 `METER_ADC_STEP_MV` 调小为 `25` |
| 单元测试脚本校验（可选） | 在项目根目录运行 `node web_dashboard/test-web.mjs`、`node local_dashboard/test-mqtt-telemetry.mjs` |
