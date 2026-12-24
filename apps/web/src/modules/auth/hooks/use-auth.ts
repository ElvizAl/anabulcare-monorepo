import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LoginInput, RegisterInput } from "../schemas/auth";

export type AuthUser = { id: string; name: string; email: string };
export const authKeys = { all: ["auth"], me: ["auth", "me"] } as const;
const demo: AuthUser = { id: "demo", name: "Pengguna Demo", email: "demo@example.com" };

export function useCurrentUser() {
  return useQuery<AuthUser | null>({
    queryKey: authKeys.me,
    queryFn: () => (sessionStorage.getItem("anabul.demo") ? demo : null),
  });
}

export function useLoginMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (_input: LoginInput) => {
      sessionStorage.setItem("anabul.demo", "1");
      client.setQueryData(authKeys.me, demo);
    },
  });
}

export function useRegisterMutation() {
  return useMutation({ mutationFn: async (_input: RegisterInput) => undefined });
}

export function useLogoutMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      sessionStorage.removeItem("anabul.demo");
      client.setQueryData(authKeys.me, null);
      client.removeQueries({ queryKey: ["cats"] });
      client.removeQueries({ queryKey: ["chat"] });
    },
  });
}
