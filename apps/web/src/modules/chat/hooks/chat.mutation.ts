import { useMutation, useQueryClient } from "@tanstack/react-query";
import { chatApi } from "../api/chat.api";
import { chatKeys } from "./chat.query";
export function useChatMutations(userId: string) {
  const client = useQueryClient();
  const keys = chatKeys(userId);
  const refresh = () => client.invalidateQueries({ queryKey: keys.lists });
  function update({ id }: { id: string }) {
    void client.invalidateQueries({ queryKey: keys.detail(id) });
    return refresh();
  }
  const create = useMutation({
    mutationFn: chatApi.create,
    onSuccess: () => {
      void refresh();
    },
  });
  const rename = useMutation({ mutationFn: chatApi.rename, onSuccess: update });
  const pin = useMutation({ mutationFn: chatApi.pin, onSuccess: update });
  const archive = useMutation({ mutationFn: chatApi.archive, onSuccess: update });
  const remove = useMutation({ mutationFn: chatApi.remove });
  const removeAll = useMutation({ mutationFn: chatApi.removeAll });
  return { create, rename, pin, archive, remove, removeAll };
}
