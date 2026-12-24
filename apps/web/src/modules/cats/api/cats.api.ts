import { demoOwner, onDemoReset } from "@/shared/lib/demo-account";
import type { CatProfile, CreateCatInput, UpdateCatInput } from "../schemas/cat-profile";

let cats: CatProfile[] = [];

onDemoReset(() => {
  cats = [];
});

export const catsApi = {
  async list(page: number, signal: AbortSignal) {
    signal.throwIfAborted();
    const limit = 10;
    return {
      items: cats.slice((page - 1) * limit, page * limit),
      meta: { page, limit, total: cats.length, totalPages: Math.ceil(cats.length / limit) },
    };
  },
  async listAll(signal: AbortSignal) {
    signal.throwIfAborted();
    return cats;
  },
  async create(input: CreateCatInput) {
    const now = new Date().toISOString();
    const cat: CatProfile = {
      breed: null,
      gender: "UNKNOWN",
      birthDate: null,
      weight: null,
      isNeutered: null,
      vaccinationStatus: "UNKNOWN",
      medicalHistory: null,
      ...input,
      id: crypto.randomUUID(),
      userId: demoOwner,
      createdAt: now,
      updatedAt: now,
    };
    cats = [cat, ...cats];
    return cat;
  },
  async update(id: string, input: UpdateCatInput) {
    const current = cats.find((cat) => cat.id === id);
    if (!current) throw new Error("Profil tidak ditemukan");
    const updated = { ...current, ...input, updatedAt: new Date().toISOString() };
    cats = cats.map((cat) => (cat.id === id ? updated : cat));
    return updated;
  },
  async delete(id: string) {
    cats = cats.filter((cat) => cat.id !== id);
  },
};
