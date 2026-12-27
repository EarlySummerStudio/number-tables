const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const DATA_FILE = path.join(__dirname, "data.json");
const HTML_FILE = path.join(__dirname, "number-tables.html");

if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
  console.error("请先设置环境变量 ADMIN_PASSWORD（至少 8 位）");
  process.exit(1);
}

/* ===== 数据读写 ===== */
function readTables() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}
function writeTables(list) {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

/* ===== 密码校验（先哈希再比较，防止时序攻击） ===== */
function checkPassword(given) {
  const a = crypto.createHash("sha256").update(String(given || "")).digest();
  const b = crypto.createHash("sha256").update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

/* ===== 登录失败限制：同一 IP 连续失败 5 次后锁定 1 分钟 ===== */
const failures = new Map();
function isLocked(ip) {
  const f = failures.get(ip);
  return f && f.until && f.until > Date.now();
}
function recordFailure(ip) {
  const f = failures.get(ip) || { count: 0, until: 0 };
  f.count += 1;
  if (f.count >= 5) {
    f.until = Date.now() + 60 * 1000;
    f.count = 0;
  }
  failures.set(ip, f);
}
function clearFailures(ip) {
  failures.delete(ip);
}

/* ===== 工具 ===== */
function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", c => {
      size += c.length;
      if (size > limit) {
        reject(new Error("请求体过大"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/* 服务端再检查一次字段，不信任前端 */
function sanitizeTable(input) {
  const name = String(input.name || "").trim();
  const expr = String(input.expr || "").trim();
  const intro = String(input.intro || "").trim();
  const count = Number(input.count);
  const color = String(input.color || "#ffeb3b");
  const mode = ["auto", "bool", "value"].includes(input.mode) ? input.mode : "auto";
  const cols = input.cols === undefined ? 10 : Number(input.cols);

  if (!name || name.length > 60) return { error: "表格名字为必填，且不超过 60 字" };
  if (!expr || expr.length > 5000) return { error: "计算表达式为必填，且不超过 5000 字符" };
  if (!intro || intro.length > 2000) return { error: "简介为必填，且不超过 2000 字" };
  if (!Number.isInteger(count) || count < 1 || count > 10000) return { error: "数字个数需为 1～10000 的整数" };
  if (!Number.isInteger(cols) || cols < 1 || cols > 100) return { error: "每行个数需为 1～100 的整数" };
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return { error: "颜色格式不正确" };

  return { value: { id: crypto.randomUUID(), name, expr, intro, count, color, mode, cols } };
}

/* ===== 路由 ===== */
const server = http.createServer(async (req, res) => {
  const ip = req.socket.remoteAddress;
  const url = new URL(req.url, "http://localhost");

  try {
    if (req.method === "GET" && url.pathname === "/") {
      return send(res, 200, fs.readFileSync(HTML_FILE), "text/html; charset=utf-8");
    }

    if (req.method === "GET" && url.pathname === "/api/tables") {
      return send(res, 200, readTables());
    }

    if (req.method === "POST" && url.pathname === "/api/verify") {
      if (isLocked(ip)) return send(res, 429, { error: "失败次数过多，请 1 分钟后再试" });
      if (!checkPassword(req.headers["x-admin-password"])) {
        recordFailure(ip);
        return send(res, 401, { error: "密码错误" });
      }
      clearFailures(ip);
      return send(res, 200, { ok: true });
    }

    if (req.method === "POST" && url.pathname === "/api/tables") {
      if (isLocked(ip)) return send(res, 429, { error: "失败次数过多，请 1 分钟后再试" });
      if (!checkPassword(req.headers["x-admin-password"])) {
        recordFailure(ip);
        return send(res, 401, { error: "密码错误或已失效" });
      }
      clearFailures(ip);

      let input;
      try {
        input = JSON.parse(await readBody(req));
      } catch (e) {
        return send(res, 400, { error: e.message || "请求格式错误" });
      }

      const result = sanitizeTable(input);
      if (result.error) return send(res, 400, { error: result.error });

      const list = readTables();
      list.push(result.value);
      writeTables(list);
      return send(res, 201, result.value);
    }

    // 修改或删除表格（需要密码）
    const idMatch = url.pathname.match(/^\/api\/tables\/([^/]+)$/);
    if (idMatch && (req.method === "PUT" || req.method === "DELETE")) {
      if (isLocked(ip)) return send(res, 429, { error: "失败次数过多，请 1 分钟后再试" });
      if (!checkPassword(req.headers["x-admin-password"])) {
        recordFailure(ip);
        return send(res, 401, { error: "密码错误或已失效" });
      }
      clearFailures(ip);

      const id = decodeURIComponent(idMatch[1]);
      const list = readTables();
      const idx = list.findIndex(t => t.id === id);
      if (idx === -1) return send(res, 404, { error: "表格不存在" });

      if (req.method === "DELETE") {
        list.splice(idx, 1);
        writeTables(list);
        return send(res, 200, { ok: true });
      }

      let input;
      try {
        input = JSON.parse(await readBody(req));
      } catch (e) {
        return send(res, 400, { error: e.message || "请求格式错误" });
      }
      const result = sanitizeTable(input);
      if (result.error) return send(res, 400, { error: result.error });

      list[idx] = { ...result.value, id };
      writeTables(list);
      return send(res, 200, list[idx]);
    }

    send(res, 404, { error: "Not found" });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "服务器错误" });
  }
});

server.listen(PORT, () => {
  console.log(`服务已启动：http://localhost:${PORT}`);
});
