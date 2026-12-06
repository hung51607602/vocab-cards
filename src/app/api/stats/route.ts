import { getStore, handle } from "@/lib/store";

export const GET = handle(async (req: Request) => {
  const store = await getStore();
  const tz = new URL(req.url).searchParams.get("tz") || "Asia/Hong_Kong";
  let safeTz = "Asia/Hong_Kong";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    safeTz = tz;
  } catch {}
  return Response.json(await store.getStats(safeTz));
});
