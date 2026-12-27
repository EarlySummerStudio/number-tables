# 数字表格

一个用来展示数论与数字规律的网页工具。输入一个计算表达式，就能把 1 到 N 中符合条件的数字高亮显示，并以表格形式呈现。

适合用于数学教学、数论探索、趣味数字图案制作等场景。

## 功能特点

- **自定义表达式**：支持类 Python 的写法，例如 `isPrime(x)`（素数）、`x**0.5 == int(x**0.5)`（平方数）。
- **多种高亮规则**：布尔结果高亮 x 本身，数值结果高亮对应格子，适应不同题型。
- **像素图案**：可以设置每行个数，把数字格子排成字母或图形。
- **浏览体验**：首页每页 12 个表格，支持点击查看简介和表达式，支持修改和删除。
- **密码保护**：新增、修改、删除都需要管理员密码，并有失败次数限制。
- **数据共享**：所有访问者看到的是同一套数据，保存在服务器上。

## 技术栈

- 后端：Node.js 原生模块（`http`、`fs`、`crypto`），无第三方依赖
- 前端：原生 HTML、CSS、JavaScript，表达式在浏览器中安全解析执行，不使用 `eval`
- 数据存储：JSON 文件

## 快速开始

需要 Node.js 18 或更高版本。

```bash
ADMIN_PASSWORD=你的密码 PORT=3000 node server.js
```

启动后在浏览器打开 `http://localhost:3000`。

`ADMIN_PASSWORD` 为必填项，长度至少 8 位，未设置时服务会拒绝启动。

## 部署

Linux 服务器部署可参考 `number-tables.service`（systemd）和 `nginx.conf.example`（Nginx 反向代理）。使用宝塔面板的，在 Node 项目中设置启动文件为 `server.js`，端口与反向代理保持一致即可。

## 表达式说明

- 变量 `x`（也可写 `n`）依次取 1 到 N 的每个数。
- 支持运算符：`+ - * / // % **`，比较 `== != < <= > >=`，逻辑 `and or not`，三元 `值1 if 条件 else 值2`。
- 支持函数：`range sum prod min max len all any sqrt isqrt floor ceil abs int round pow log gcd isPrime` 等。
- 支持生成式：`prod(1 - floor(1 / (1 + x % k)) for k in range(2, isqrt(x) + 1))`。

## 目录结构

```
number-tables/
├── server.js              后端服务
├── number-tables.html     前端页面
├── number-tables.service  systemd 服务配置示例
├── nginx.conf.example     Nginx 配置示例
├── .env.example           环境变量示例
├── package.json           项目信息
└── LICENSE                许可证
```

## 许可证

本项目采用 [GNU General Public License v3.0](./LICENSE) 许可证发布。

你可以自由使用、学习、修改和分发本项目。分发修改后的版本时，必须同样以 GPL-3.0 开源，并保留原作者的版权声明。

## 作者

Lucaschen2025 · [GitHub 主页](https://github.com/Lucaschen2025)
[测试页面](https://math.lsblog.work)
