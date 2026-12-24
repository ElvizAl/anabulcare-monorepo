import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "../src/app";
import { prisma } from "@anvia/db";

test(
  "registration, login, refresh rotation and logout",
  { skip: process.env.NODE_ENV !== "test" },
  async () => {
    const input = {
      name: "Auth Test",
      email: crypto.randomUUID() + "@example.com",
      password: "ExampleTest42!",
    };
    let cookie = "",
      access = "";
    async function request(path: string, status: number, body?: object, method?: string) {
      const res = await app.request("/v1/auth/" + path, {
        method: method ?? (body ? "POST" : "GET"),
        headers: {
          "X-Forwarded-For": "127.0.0.1",
          "Content-Type": "application/json",
          Cookie: cookie,
          Authorization: "Bearer " + access,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = await res.json();
      assert.equal(res.status, status, path + " " + (result.message ?? ""));
      assert.ok(!JSON.stringify(result).includes("passwordHash"));
      assert.equal(result.data?.refreshToken, undefined);
      const set = res.headers.get("Set-Cookie");
      if (set) {
        assert.match(set, /HttpOnly/i);
        cookie = set.split(";")[0];
      }
      return result.data;
    }
    try {
      await request("me", 401);
      await request("register", 400, { ...input, role: "ADMIN" });
      const user = await request("register", 201, input);
      assert.equal(user.role, "USER");
      await request("register", 409, input);
      await request("login", 401, { email: input.email, password: "incorrect" });
      const login = { email: input.email, password: input.password, platform: "web" };
      access = (await request("login", 200, login)).accessToken;
      assert.equal((await request("me", 200)).id, user.id);
      assert.equal((await request("sessions", 200))[0].current, true);
      assert.equal((await request("login-history", 200)).meta.total, 2);
      const old = cookie;
      access = (await request("refresh", 200, {})).accessToken;
      assert.notEqual(cookie, old);
      await request("me", 200);
      cookie = old;
      await request("refresh", 401, {});
      await request("me", 401);
      access = (await request("login", 200, login)).accessToken;
      await request("logout", 200, {});
      await request("me", 401);
      await request("refresh", 401, {});
      access = (await request("login", 200, login)).accessToken;
      const [session] = await request("sessions", 200);
      await request("sessions/" + session.id, 200, {}, "DELETE");
      await request("me", 401);
      access = (await request("login", 200, login)).accessToken;
      await request("logout-all", 200, {});
      await request("me", 401);
      await request("login", 429, login);
    } finally {
      await prisma.user.deleteMany({ where: { email: input.email } });
      await prisma.$disconnect();
    }
  },
);
