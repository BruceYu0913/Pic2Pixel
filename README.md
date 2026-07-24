# 🎨 Pic2Pixel — 图片转拼豆像素画工具

将任意图片一键转换为拼豆图纸，支持颜色匹配、数量统计、画布编辑与导出。纯前端运行，无需登录，打开即用。

![Tech Stack](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white) ![Tailwind](https://img.shields.io/badge/Tailwind-3-06B6D4?logo=tailwindcss&logoColor=white)

---

## ✨ 功能特性

### 颜色匹配引擎
- **CIEDE2000 色差算法** — 基于 CIE Lab 色彩空间，对色相和饱和度最敏感，有效避免低饱和绿色被误判为灰色
- **灰度/彩色通道分离** — 彩色像素只在彩色色池匹配，中性像素只在灰阶色池匹配，互不干扰
- **K-Means++ 智能选色** — 限制颜色数量时自动提取主导色调
- **Floyd-Steinberg / Bayer 抖动** — 色数较少时改善色彩过渡

### 画布编辑
- 🖌️ **画笔** — 逐格修改颜色
- 🪣 **填充桶** — 区域泛洪填充
- 🧹 **橡皮擦** — 清除格子
- 💧 **取色器** — 从画布拾取颜色
- ↩️ **撤销 / 重做** — 完整编辑历史
- 🔍 **缩放平移** — 放大至 12 倍查看色号细节

### 视图模式
- **像素图** — 纯净色板色块，无色号干扰
- **拼豆图** — 放大至足够清晰时自动显示每格色号

### 导出
- 📋 颜色清单表格（色号 + 名称 + 数量 + 相似度评级）
- 📄 CSV 导出（可直接导入 Excel）
- 🖼️ PNG 导出（像素图 / 拼豆图）

### 移动端
- Mobile-first 响应式设计
- 触控手势支持（画布拖拽 / 工具操作）
- 扫码进入（局域网二维码）

---

## 🛠️ 技术栈

| 分类 | 技术 |
|------|------|
| 框架 | React 19 + TypeScript 5.9 |
| 构建 | Vite 7 |
| 样式 | Tailwind CSS 3 + shadcn/ui |
| 图标 | Lucide React |
| 画布 | Canvas API（纯前端，无后端） |
| 色彩 | CIEDE2000 + OKLab + K-Means++ |

---

## 🚀 快速开始

```bash
# 安装依赖
cd app
npm install

# 开发模式
npm run dev

# 构建
npm run build

# 预览构建结果
npm run preview -- --host 0.0.0.0 --port 4173
```

---

## 📁 项目结构

```
app/src/
├── App.tsx                  # 主应用（三栏布局）
├── main.tsx                 # 入口
├── components/
│   ├── PixelCanvas.tsx      # 画布组件（渲染 + 编辑工具）
│   ├── ControlPanel.tsx     # 参数控制面板
│   ├── ColorList.tsx        # 颜色清单 + 导出
│   ├── UploadZone.tsx       # 图片上传区
│   └── QrDialog.tsx         # 局域网二维码
├── hooks/
│   ├── usePixelArt.ts       # 核心状态管理
│   └── use-mobile.ts        # 移动端检测
├── lib/
│   ├── color.ts             # 色彩引擎（CIEDE2000 / OKLab / 通道分离）
│   ├── image.ts             # 图像处理（量化 / 抖动 / 匹配）
│   ├── beads.ts             # 拼豆色板数据（Hama 70色）
│   └── export.ts            # CSV / PNG 导出
└── types/
    └── index.ts             # 类型定义
```

---

## 🎯 核心算法

### 颜色匹配流程

```
原图 → NEAREST降采样 → 像素网格 → K-Means选色 → 色彩吸附 → CIEDE2000匹配 → 拼豆网格
                                                              ↓
                                                    Floyd-Steinberg抖动（可选）
```

1. **降采样**：根据 `pixelSize` 将原图合并为像素网格
2. **采样模式**：块平均（照片）/ 中心采样（已有像素图）/ 主导色提取
3. **K-Means++**：限制颜色数量时智能选取代表性色
4. **通道分离匹配**：
   - 判定每个像素是中性色还是彩色（基于 OKLab 饱和度阈值）
   - 中性色 → 只在灰阶色池中找最近匹配
   - 彩色 → 只在彩色色池中找最近匹配
5. **CIEDE2000**：计算感知色差，比简单欧氏距离更符合人眼感受

---

## 🧩 色板架构

色板采用可插拔设计，新增品牌只需添加一个 JSON 色表：

```typescript
// 新增品牌示例
const NEW_PALETTE: BeadPalette = {
  id: 'perler',
  name: 'Perler Beads (88色)',
  colors: [
    { id: 'p1', code: 'P1', name: '白色', rgb: [255,255,255], hex: '#FFFFFF' },
    // ...
  ]
};
```

当前内置：**Hama Midi（70 色）**

---

## 📱 使用方式

1. 打开网页，上传图片（或手机扫码进入后从相册选择）
2. 调节像素大小滑块控制拼豆粒度
3. 调整颜色数量、抖动模式、色彩匹配算法等参数
4. 在画布上用画笔/填充桶/橡皮擦微调
5. 查看颜色清单，导出 CSV 或 PNG

---

## 📄 License

MIT
