import { queryClient } from "@/app/query-client";

const listeners = new Set<() => void>();
export let demoOwner = "";
export function onDemoReset(fn: () => void) {
  listeners.add(fn);
}
function resetDemo(userId?: string) {
  demoOwner = userId ?? "";
  for (const clear of listeners) clear();
}

queryClient.getQueryCache().subscribe(({ query }) => {
  if (query.queryKey[0] !== "auth" || query.queryKey[1] !== "me") return;
  const user = query.state.data as { id: string } | null | undefined;
  if ((user?.id ?? "") !== demoOwner) resetDemo(user?.id);
});
