import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "../src/app";
import { prisma } from "@anvia/db";

test(
  "cat profiles, validation, pagination and owner isolation",
  { skip: process.env.NODE_ENV !== "test" },
  async () => {
    const emails = [crypto.randomUUID() + "@example.com", crypto.randomUUID() + "@example.com"];
    async function request(
      method: string,
      path: string,
      status: number,
      token = "",
      body?: object,
    ) {
      const res = await app.request("/v1/" + path, {
        method,
        headers: {
          "X-Forwarded-For": "127.0.0.2",
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = await res.json();
      assert.equal(res.status, status, method + " " + path + " " + (result.message ?? ""));
      return result.data;
    }
    async function login(email: string) {
      const creds = { email, password: "ExampleTest42!" };
      const user = await request("POST", "auth/register", 201, "", { ...creds, name: "Cat Test" });
      const session = await request("POST", "auth/login", 200, "", { ...creds, platform: "web" });
      return { id: user.id, token: session.accessToken };
    }
    try {
      await request("GET", "cats", 401);
      const owner = await login(emails[0]);
      const other = await login(emails[1]);
      const token = owner.token;
      for (const invalid of [
        { name: " " },
        { name: "Milo", weight: 0 },
        { name: "Milo", birthDate: "2999-01-01" },
        { name: "Milo", userId: other.id },
      ]) {
        await request("POST", "cats", 400, token, invalid);
      }
      const cat = await request("POST", "cats", 201, token, {
        name: "Milo",
        birthDate: "2024-05-12",
        weight: 4.2,
      });
      assert.equal(cat.userId, owner.id);
      assert.equal(cat.gender, "UNKNOWN");
      assert.equal(cat.birthDate.slice(0, 10), "2024-05-12");
      const path = "cats/" + cat.id;
      assert.equal((await request("GET", path, 200, token)).name, "Milo");
      await request("PATCH", path, 400, token, {});
      await request("GET", path, 404, other.token);
      await request("PATCH", path, 404, other.token, { name: "Other" });
      await request("DELETE", path, 404, other.token);
      assert.equal((await request("GET", "cats", 200, other.token)).meta.total, 0);
      await request("PATCH", path, 200, token, { weight: 4.5, isNeutered: false, birthDate: null });
      const saved = await request("GET", path, 200, token);
      assert.equal(saved.weight, 4.5);
      assert.equal(saved.name, "Milo");
      assert.equal(saved.isNeutered, false);
      assert.equal(saved.birthDate, null);
      await request("POST", "cats", 201, token, { name: "Mochi" });
      const page = await request("GET", "cats?page=2&limit=1", 200, token);
      assert.equal(page.meta.totalPages, 2);
      assert.equal(page.items.length, 1);
      await request("DELETE", path, 200, token);
      await request("GET", path, 404, token);
    } finally {
      await prisma.user.deleteMany({ where: { email: { in: emails } } });
      await prisma.$disconnect();
    }
  },
);
