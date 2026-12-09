export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Route Handler 外壳：统一错误处理 */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      let message = e instanceof Error ? e.message : "服务器出错了";
      // 新功能用到的表或函数还没建：提示去 Supabase 运行 schema.sql
      if (/schema cache|does not exist|Could not find the (table|function)/i.test(message))
        message = "数据库还没更新：请在 Supabase 的 SQL Editor 运行一次最新的 supabase/schema.sql";
      if (status === 500) console.error(e);
      return Response.json({ error: message }, { status });
    }
  };
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "请求格式不正确");
  }
}
