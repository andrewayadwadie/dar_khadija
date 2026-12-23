import { type QueryKey, useQueryClient } from "@tanstack/react-query";

/** Shows on the page what the server answered to a change, in place of what was read before. */
export function useKeepAnswer<Answer>(queryKey: QueryKey) {
  const client = useQueryClient();
  return async (answer: Answer) => {
    // A read that started before the change must not bring the old answer back.
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, answer);
  };
}
