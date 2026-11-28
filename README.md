# SoulseekQt-Chinese

Windows 64 位官方 **SoulseekQt** 客户端的简体中文汉化补丁（GUI / CLI 单文件工具）。通过编译标准 Qt 二进制翻译包（`.qm`）并将其原地压缩写入客户端内置语言资源槽位，实现免外部语言文件、不改变原程序文件大小且可字节级还原的中文化方案。

- **适用平台**：Windows x64（依赖系统内置 .NET Framework 4.x，无需额外运行时）
- **翻译覆盖**：51 个 Qt 上下文模块、共 549 条官方 UI 词条（含 3 个 HTML 帮助/提示对话框）
- **发布产物**：`release/Soulseek_Chinese_Patcher.exe`（90,624 字节，约 88.5 KB）

---

## 使用方法

### 图形界面（推荐）

1. 从 [`release/`](release/) 下载 `Soulseek_Chinese_Patcher.exe`（或下载 `Soulseek_Chinese_Patcher_v1.0.zip` 解压后运行）。
2. 双击打开补丁器，程序会自动检测本机 `SoulseekQt.exe` 位置（也可点击 **浏览...** 或直接将文件/安装目录拖入窗口）。
3. 点击 **一键安装汉化**：
   - 若 SoulseekQt 正在运行，补丁器会提示关闭进程。
   - 若目标位于 `Program Files` 等受保护目录，补丁器会按需触发 UAC 提权。
   - 首次汉化前会自动在同目录生成 `SoulseekQt.exe.bak` 原版备份，写入完成后默认以标准用户权限自动启动中文版 SoulseekQt（无需在客户端内手动切换语言）。
4. 如需切回官方英文原版，再次打开补丁器点击 **一键恢复官方原版** 即可。

### 命令行模式

支持在终端或脚本中静默执行（目标路径支持带引号、相对路径或所在目录路径）：

```bat
:: 检查目标文件状态、备份情况与偏移定位结果
Soulseek_Chinese_Patcher.exe --status "C:\Program Files\SoulseekQt\SoulseekQt.exe"

:: 静默安装汉化（自动结束运行中的 SoulseekQt 进程并创建 .bak 备份）
Soulseek_Chinese_Patcher.exe --patch "C:\Program Files\SoulseekQt\SoulseekQt.exe" --silent

:: 静默恢复官方原版
Soulseek_Chinese_Patcher.exe --restore "C:\Program Files\SoulseekQt\SoulseekQt.exe" --silent
```

参数说明：

| 参数 | 说明 |
| --- | --- |
| `--status` / `/status` | 检查目标文件汉化状态、备份状态及偏移解析结果（不修改文件） |
| `--patch` / `/patch` | 以命令行模式直接执行汉化（不自动启动客户端） |
| `--restore` / `/restore` | 以命令行模式从同目录 `.bak` 文件恢复官方原版 |
| `--silent` / `-s` / `/s` | 强制以无界面命令行模式执行；未指定其他动作时默认执行汉化 |
| `--no-launch` / `-nl` | 仅用于图形界面启动时，取消勾选“汉化完成后自动启动 SoulseekQt” |

---

## 主要特性

- **自动路径发现**：按优先级依次检查运行中的 `SoulseekQt` 进程路径 -> 补丁器同级目录 -> 桌面与开始菜单 `.lnk` 快捷方式目标 -> 物理/可移动盘符常见安装子目录 -> `LocalAppData` / `AppData`，避免全盘递归扫描。
- **零注册表 API 调用**：补丁器源码与编译产物中不包含任何 Windows 注册表读写 API（如 `Microsoft.Win32.Registry`、`RegOpenKey`），路径探测与状态判定均基于进程与文件系统。
- **备份防污染与原子写入**：仅当目标确认为未修改的原版程序且不存在 `.bak` 时创建备份，重复汉化不会覆盖原版备份；写入与还原前自动清除只读属性，并通过临时文件（`.new.tmp` / `.restore.tmp`）原子替换目标文件。实测还原后文件 SHA-256 与官方原版逐字节一致。
- **权限隔离与高分屏适配**：程序清单声明 `asInvoker`（按需提权），管理员权限下完成汉化后通过 `explorer.exe` 降权拉起客户端；清单与入口均启用 `PerMonitorV2` DPI 感知。

---

## 实现原理

1. **词条提取与编译**：`src/soulseek_strings.json` 保存从官方客户端提取的 51 个模块共 549 条原始词条；`src/build_chinese_translations.js` 生成中文映射 `src/soulseek_zh.json`；`src/build_qm.js` 按 Qt QM 二进制规范构建消息段与 ELF Hash 查找表，输出 `src/soulseek_zh.qm`（未压缩 67,755 字节）。
2. **原地压缩注入**：将 `soulseek_zh.qm` 经 Deflate（level 9）压缩为 18,658 字节，附加 4 字节大端未压缩长度头后总计 **18,662 字节**，原地写入官方内置的西班牙语 RCC 资源槽位（容量 **22,312 字节**）并将剩余空隙清零，不改变 `SoulseekQt.exe` 总大小（3,297,792 字节）、PE 节区布局及导入导出表。
3. **动态特征码定位 + 静态基址回退**：
   - 解析目标 PE 节表（`.text` / `.rdata`），定位 `"Language\0"` 字符串及其 RIP 相对寻址引用，查找后续语言判断分支的 `test eax, eax` + `jz` / `jnz` 指令并替换为 6 字节 `NOP`（`0x90`），使客户端启动时直接加载该槽位翻译。
   - 扫描 `.rdata` 中按顺序排列的 Qt QM 资源链表（Russian -> Polish -> Spanish -> Estonian），动态计算西班牙语槽位起始偏移与可用容量；若动态匹配不完整，回退至官方 64 位默认偏移（`JumpZ: 0xC3E`、`JumpNz: 0xC8B`、`Slot: 0x273F24`）。
4. **写入前多重校验**：依次校验 MZ/PE 头、文件最小体积（`>= 0x279650`）、`SoulseekQt` 特征字符串、目标偏移处原始指令字节码（`85 C0 0F 84` / `85 C0 0F 85` 或已补丁的 `90` 序列）以及目标槽位内的有效 zlib 头与 Qt QM 魔数头（`3c b8 64 18 ca ef 9c 95 cd 21 1c bf 60 a1 bd dd`）。任意一项不匹配即中止写入。

---

## 适用范围与已知限制

- **已测试版本**：Windows 64 位官方 `SoulseekQt.exe`（3,297,792 字节，2024.x / 2025.x 版本）。不支持 32 位客户端、macOS 或 Linux 版本。
- **内置语言槽位与切换**：补丁原地替换了内置西班牙语（`spanish.qm`）资源并绕过了启动时的语言选择分支，因此汉化状态下在客户端“选项”中切换界面语言不会生效；恢复原版后即恢复官方多语言切换能力。
- **官方版本更新**：如未来官方新版客户端改写了语言加载逻辑或缩小了内置语言槽位，补丁器的指令/槽位校验会拒绝写入，防止损坏原程序。

---

## 仓库结构

```text
SoulseekQt-Chinese/
├── release/
│   ├── Soulseek_Chinese_Patcher.exe       # 独立 GUI/CLI 补丁器 (90,624 字节)
│   └── Soulseek_Chinese_Patcher_v1.0.zip  # 压缩发布包 (45,147 字节)
├── src/
│   ├── soulseek_strings.json              # 提取自官方客户端的 549 条原始词条
│   ├── build_chinese_translations.js      # 生成简体中文翻译字典的脚本
│   ├── soulseek_zh.json                   # 549 条中英对照翻译数据
│   ├── build_qm.js                        # Qt QM 二进制编译器
│   ├── soulseek_zh.qm                     # 编译生成的简体中文 QM 包 (67,755 字节)
│   ├── generate_patcher_cs.js             # 嵌入 QM 载荷并生成 Patcher.cs
│   ├── Patcher.cs                         # C# WinForms 补丁器完整源码
│   ├── app.ico                            # 应用程序图标 (32x32)
│   ├── app.manifest                       # UAC 与 PerMonitorV2 DPI 清单
│   ├── test_patcher_suite.js              # 主自动化测试套件 (49 项断言)
│   ├── test_bugfix_audit.js               # 路径/只读属性/UI布局/隐私审计测试 (22 项断言)
│   ├── test_cross_version_resilience.js   # 动态偏移与容量扫描测试
│   └── test_edge_cases.js                 # 引号/尾斜杠/回退机制等边界测试
├── parse_rcc.js                           # 辅助分析官方客户端 RCC 偏移的脚本
└── README.md
```

---

## 从源码构建与测试

### 环境要求

- Node.js（用于词条生成、`.qm` 编译、`Patcher.cs` 生成及自动化测试）
- Windows 内置 .NET Framework 4.x C# 编译器（`C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`）

### 构建步骤

```powershell
# 1. 生成翻译字典并编译 Qt QM 二进制包
node src\build_chinese_translations.js
node src\build_qm.js

# 2. 将压缩后的 QM 载荷写入并生成 Patcher.cs
node src\generate_patcher_cs.js

# 3. 编译为单文件 Windows 可执行程序
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe `
  /nologo `
  /target:winexe `
  /optimize+ `
  /win32icon:src\app.ico `
  /win32manifest:src\app.manifest `
  /out:release\Soulseek_Chinese_Patcher.exe `
  src\Patcher.cs
```

### 运行自动化测试

```powershell
# 以下三项会在临时沙盒目录中复制 C:\Program Files\SoulseekQt\ 下的样本执行，不修改已安装的客户端：
node src\test_patcher_suite.js
node src\test_bugfix_audit.js
node src\test_edge_cases.js

# 该项用于同时校验默认目录下已存在的原版备份 (.bak) 与已汉化主程序 (.exe) 的动态偏移识别：
node src\test_cross_version_resilience.js
```

实测结果：
- `test_patcher_suite.js`：49/49 通过（零注册表 API 审计、DPI 清单审计、549 词条完整性、备份 -> 汉化 -> 原地字节校验 -> 还原 SHA-256 一致性、防盲打与损坏备份保护）。
- `test_bugfix_audit.js`：22/22 通过（目录与相对路径解析、只读属性处理、CLI 路由、源码隐私与界面布局审计）。
- `test_edge_cases.js`、`test_cross_version_resilience.js`：全部通过。
