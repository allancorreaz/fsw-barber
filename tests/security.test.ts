/**
 * Testes de segurança e de entrada de dados contra um servidor LOCAL em execução.
 * Uso: npm run dev (em outro terminal) e depois npm run test:security
 * O teste de cadastro em massa bloqueia o seu IP por 1 hora; para repetir antes,
 * apague a tabela LoginThrottle do banco local.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
// Os testes criam contas e dados: nunca rodar contra produção.
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE))
  throw new Error("BASE_URL precisa ser um servidor local.");

const run = Date.now();
const PASSWORD = "Senha12345abc";

async function call(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    raw?: string;
    cookie?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const response = await fetch(BASE + path, {
    method: options.method ?? "GET",
    redirect: "manual",
    headers: {
      "content-type": "application/json",
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...options.headers,
    },
    body:
      options.raw ??
      (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });
  const text = await response.text();
  let json: { barbershop?: { id: string }; service?: { id: string } } = {};
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: response.status, json, text, headers: response.headers };
}

async function account(label: string) {
  const email = `${label}-${run}@teste.local`;
  const r = await call("/api/auth/register", {
    method: "POST",
    body: { name: label, email, password: PASSWORD, accept: "on" },
  });
  assert.equal(r.status, 201, r.text);
  return {
    email,
    cookie: r.headers.get("set-cookie")!.split(";")[0],
    setCookie: r.headers.get("set-cookie")!,
  };
}

async function shop(cookie: string) {
  const r = await call("/api/barbershops", {
    method: "POST",
    cookie,
    body: {
      name: "Barbearia Teste",
      address: "Rua de Teste, 1",
      latitude: "-22.9",
      longitude: "-43.2",
    },
  });
  assert.equal(r.status, 201, r.text);
  return r.json.barbershop!.id as string;
}

let owner: Awaited<ReturnType<typeof account>>;
let intruder: typeof owner;
let shopId: string;
let otherShopId: string;
let serviceId: string;

before(async () => {
  owner = await account("dono");
  intruder = await account("invasor");
  shopId = await shop(owner.cookie);
  otherShopId = await shop(intruder.cookie);
  const r = await call(`/api/barbershops/${shopId}/services`, {
    method: "POST",
    cookie: owner.cookie,
    body: { name: "Corte", price: 40, durationMinutes: 30 },
  });
  assert.equal(r.status, 201, r.text);
  serviceId = r.json.service!.id;
});

test("cookie de sessão é HttpOnly e SameSite", () => {
  assert.match(owner.setCookie, /HttpOnly/i);
  assert.match(owner.setCookie, /SameSite=lax/i);
});

test("rotas protegidas recusam quem não entrou", async () => {
  for (const [method, path] of [
    ["GET", `/api/barbershops/${shopId}/services`],
    ["POST", `/api/barbershops/${shopId}/services`],
    ["POST", "/api/barbershops"],
    ["POST", "/api/bookings"],
  ])
    assert.equal(
      (await call(path, { method, body: method === "POST" ? {} : undefined }))
        .status,
      401,
      `${method} ${path}`,
    );
});

test("cookie forjado não autentica", async () => {
  const r = await call("/api/barbershops", {
    method: "POST",
    cookie: "fsw_barber_session=abc123",
    body: {},
  });
  assert.equal(r.status, 401);
});

test("dono de outra barbearia não lê nem altera (IDOR)", async () => {
  const c = intruder.cookie;
  const paths = [
    ["GET", `/api/barbershops/${shopId}/services`],
    ["GET", `/api/barbershops/${shopId}/professionals`],
    ["POST", `/api/barbershops/${shopId}/services`],
    ["PATCH", `/api/barbershops/${shopId}/services/${serviceId}`],
    ["DELETE", `/api/barbershops/${shopId}/services/${serviceId}`],
    // id de serviço alheio dentro da própria barbearia
    ["PATCH", `/api/barbershops/${otherShopId}/services/${serviceId}`],
    ["DELETE", `/api/barbershops/${otherShopId}/services/${serviceId}`],
  ];
  for (const [method, path] of paths) {
    const r = await call(path, {
      method,
      cookie: c,
      body:
        method === "GET"
          ? undefined
          : { name: "x", price: 1, durationMinutes: 30 },
    });
    assert.equal(r.status, 404, `${method} ${path} -> ${r.status}`);
  }
});

test("painel alheio devolve 404 e /admin é fechado", async () => {
  for (const path of [
    `/dashboard/${shopId}`,
    `/dashboard/${shopId}/finance`,
    "/admin",
  ]) {
    const r = await call(path, { cookie: intruder.cookie });
    assert.doesNotMatch(
      r.text,
      /Receita recebida|Barbearias cadastradas/,
      path,
    );
  }
});

test("cadastro recusa dados inválidos", async () => {
  const good = {
    name: "Fulano",
    email: `v-${run}@teste.local`,
    password: PASSWORD,
    accept: "on",
  };
  const bad = [
    { ...good, accept: undefined },
    { ...good, name: "a" },
    { ...good, name: "a".repeat(101) },
    { ...good, email: "sem-arroba" },
    { ...good, email: `${"a".repeat(250)}@x.com` },
    { ...good, password: "123" },
    { ...good, name: 123 },
    { ...good, email: { $ne: null } },
  ];
  for (const body of bad)
    assert.equal(
      (await call("/api/auth/register", { method: "POST", body })).status,
      400,
      JSON.stringify(body).slice(0, 80),
    );
});

test("corpo quebrado ou de tipo errado não derruba o servidor", async () => {
  for (const raw of ["{", "null", "[]", '"texto"', ""]) {
    for (const path of [
      "/api/auth/register",
      "/api/auth/login",
      "/api/barbershops",
      "/api/bookings",
    ]) {
      const r = await call(path, { method: "POST", raw, cookie: owner.cookie });
      assert.ok(
        r.status < 500,
        `${path} com ${JSON.stringify(raw)} -> ${r.status}`,
      );
    }
  }
});

test("injeção de SQL é tratada como texto", async () => {
  const payload = `'; DROP TABLE "User"; --`;
  assert.equal(
    (
      await call("/api/auth/login", {
        method: "POST",
        body: { email: payload, password: payload },
      })
    ).status,
    401,
  );
  const r = await call(
    `/api/bookings?serviceId=${encodeURIComponent(payload)}&date=2027-01-10`,
    { cookie: owner.cookie },
  );
  assert.equal(r.status, 404);
  await account("depois-da-injecao");
});

test("script em nome de barbearia aparece como texto, não executa", async () => {
  const name = `<script>alert(1)</script>${run}`;
  const r = await call("/api/barbershops", {
    method: "POST",
    cookie: owner.cookie,
    body: { name, address: "Rua X, 123" },
  });
  assert.equal(r.status, 201);
  const page = await call(`/barbershops/${r.json.barbershop!.id}`);
  assert.ok(
    !page.text.includes(`<script>alert(1)</script>`),
    "script sem escape no HTML",
  );
});

test("serviço recusa valores fora do limite", async () => {
  const base = { name: "S", price: 10, durationMinutes: 30 };
  const bad = [
    { ...base, price: -1 },
    { ...base, price: "abc" },
    { ...base, price: 1e12 },
    { ...base, durationMinutes: 0 },
    { ...base, durationMinutes: 30.5 },
    { ...base, name: "" },
    { ...base, imageUrl: "javascript:alert(1)" },
  ];
  for (const body of bad) {
    const r = await call(`/api/barbershops/${shopId}/services`, {
      method: "POST",
      cookie: owner.cookie,
      body,
    });
    assert.equal(r.status, 400, `${JSON.stringify(body)} -> ${r.status}`);
  }
});

test("valor gigante de preço que o banco não comporta não vira erro 500", async () => {
  const r = await call(`/api/barbershops/${shopId}/services`, {
    method: "POST",
    cookie: owner.cookie,
    body: { name: "Caro", price: 99999999, durationMinutes: 30 },
  });
  assert.ok(r.status < 500, String(r.status));
});

test("caractere nulo no texto não vira erro 500", async () => {
  const r = await call("/api/barbershops", {
    method: "POST",
    cookie: owner.cookie,
    body: { name: "ab\u0000cd", address: "Rua X, 123" },
  });
  assert.ok(r.status < 500, String(r.status));
});

test("webhook e cron recusam chamadas sem segredo", async () => {
  const hook = await call("/api/webhooks/payments", {
    method: "POST",
    body: { event: "PAYMENT_CONFIRMED", payment: { id: "pay_falso" } },
  });
  assert.ok([400, 401, 403].includes(hook.status), `webhook -> ${hook.status}`);
  assert.equal((await call("/api/cron/billing")).status, 401);
  assert.equal(
    (
      await call("/api/cron/billing", {
        headers: { authorization: "Bearer errado" },
      })
    ).status,
    401,
  );
});

test("login bloqueia depois de 5 erros", async () => {
  const body = { email: owner.email, password: "errada-123456" };
  const seen: number[] = [];
  for (let i = 0; i < 6; i++)
    seen.push((await call("/api/auth/login", { method: "POST", body })).status);
  assert.deepEqual(seen, [401, 401, 401, 401, 401, 429]);
});

test("cabeçalhos de proteção presentes", async () => {
  const r = await call("/login");
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.ok(r.headers.get("referrer-policy"));
});

test("redirecionamento depois do login não aceita site externo", async () => {
  const { safeRedirect } = await import("../app/_lib/safe-redirect");
  for (const target of [
    "//evil.com",
    "https://evil.com",
    "/\\evil.com",
    "javascript:alert(1)",
  ])
    assert.equal(safeRedirect(target), "/account", target);
});

test("mensagem forjada na URL não aparece no painel", async () => {
  const r = await call(`/dashboard/${shopId}/plans?error=AvisoFalso`, {
    cookie: owner.cookie,
  });
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.text, /role="alert"[^>]*>AvisoFalso/);
});

test("central de ajuda tem um bloco para cada tela do painel", async () => {
  const r = await call("/ajuda");
  assert.equal(r.status, 200);
  const ids =
    "overview agenda subscribers plans services professionals sales products team finance settings billing";
  for (const id of ids.split(" "))
    assert.match(r.text, new RegExp(`id="${id}"`), id);
});

// Por último: esgota o limite de cadastros deste IP por 1 hora.
test("cadastro em massa é limitado", async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 30; i++)
    statuses.push(
      (
        await call("/api/auth/register", {
          method: "POST",
          body: {
            name: "Robo",
            email: `robo${i}-${run}@teste.local`,
            password: PASSWORD,
            accept: "on",
          },
        })
      ).status,
    );
  assert.ok(
    statuses.includes(429),
    "30 contas criadas em sequência sem bloqueio",
  );
});
