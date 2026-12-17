# 深渊幸存者 · 黑流树海

桌面端单人地牢生存游戏，键鼠操作。沿分支路线进入五层遗迹，在战前调整主控技能和协战配置，在战斗中走位、支援、活化藏品。

![以用户提供的赤刃明霄陈素材适配的标题画面](art/title.webp)

## Windows 版

**[下载 v0.2.0 单文件 EXE（Windows x64）](https://github.com/dzcsama/mrfzluck/releases/download/v0.2.0/AbyssalSurvivors-0.2.0-win-x64.exe)**　·　[更新记录与 SHA-256](https://github.com/dzcsama/mrfzluck/releases/tag/v0.2.0)

下载后双击运行，无需安装 Node.js 或另行下载素材。首次启动会临时解压。此为未签名的测试版本，Windows 可能会提示发布者未知。当前已核验 Windows 包内容，尚未在 Windows 真机上启动验证。

游戏离线运行。桌面版进度保存在当前 Windows 用户的 `%APPDATA%\abyssal-survivors` 中，和浏览器试玩存档分开。战斗中暂停退出，继续探索时回到战前整备。

## 树海物质编目

从标题页进入「树海物质编目」可预览 64 件藏品和 12 组共鸣。点选图标查看效果、活化说明及物件手记。探索地图的「藏品」按钮只显示本轮所得。

![树海物质编目与摆渡怀表的效果](docs/catalog.jpg)

## 第一次出发

1. 选择陈或弥弧，挑选分队和初始收藏品。想体验自动攻击，可先用陈的一技能。
2. 在地图选择本列节点，进入节点。在战前选择一项技能，点击主控立绘可查看天赋和支援。
3. 避开红色落点与紫色陷阱。左右两侧门洞通往有补给的房间。追猎要击倒三名精英，首领战要在时限内击败首领。
4. 胜利后用希望招募或晋升，在小队整备中绑定协战。精二解锁三技能、第三协战位和专精。第二、第三主战位分别在指挥等级 2、7 解锁。

| 操作 | 按键 |
| --- | --- |
| 移动、闪避 | WASD、Shift 或鼠标右键 |
| 指定近卫攻击方向、引导剑气 | 按住左键瞄准、移动鼠标 |
| 发动手动技能 | E |
| 切换与极限支援 | 1 / 2 / 3 指定槽位，空格顺序、C 逆序 |
| 部署精二医疗幻灯 | F |
| 暂停、查看随行藏品、撤回战前 | Esc 或 Tab |
| 切换全屏与窗口 | F11（桌面版） |

## 构建与测试

推荐 Node.js 24，最低 22.12。安装依赖与首次下载 Electron 运行时需要联网。运行游戏无需 GitHub 凭据。

```sh
npm ci
npm test
npm start
```

- `npm run dist` 生成当前系统的便携目录。
- `npm run dist:win` 生成单文件 `dist/AbyssalSurvivors-0.2.0-win-x64.exe`。
- `npm run dist:win:dir` 生成 Windows x64 便携目录。保留整个 `dist/AbyssalSurvivors-win32-x64/`，运行其中的 `AbyssalSurvivors.exe`。
- 构建产物和依赖不纳入版本控制。

[已开发内容、测试范围、临时方案与待讨论项](./DEVELOPMENT.md)
