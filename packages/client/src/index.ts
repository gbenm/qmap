import type { PathParams, QueryResult, ValidQuery } from "./types.js"

export type { Argument, Item, QueryResult, ValidQuery } from "./types.js"

export interface ClientOptions {
  baseUrl: string
  /** "QUERY" by default (RFC 10008). Use "GET" if a proxy, CDN or server doesn't support it */
  method?: "QUERY" | "GET" | "POST"
  headers?: Record<string, string>
  /** name in the URL for "GET", "query" by default */
  queryParam?: string
  fetch?: typeof fetch
}

export interface RequestOptions {
  headers?: Record<string, string>
  signal?: AbortSignal
}

type Params<Path extends string> = [PathParams<Path>] extends [never]
  ? [options?: RequestOptions]
  : [options: RequestOptions & { params: Record<PathParams<Path>, string | number> }]

export type Client<Routes, Functions> = <Path extends keyof Routes & string, Query extends string>(
  path: Path,
  query: ValidQuery<Query, Routes[Path], Functions>,
  ...options: Params<Path>
) => Promise<QueryResult<Query, Routes[Path], Functions>>

export class RequestError extends Error {
  constructor(readonly status: number, /** what qmap found in the query */ readonly errors: string[]) {
    super(`The server responded ${status}${errors.length > 0 ? `: ${errors.join("; ")}` : ""}`)
    this.name = "RequestError"
  }
}

/**
 * @typeParam Routes complete response of each path, e.g. `{ "/products/:id": Product }`
 * @typeParam Functions what the functions of the server return, e.g. `{ currency: string, take: Argument, first: Item }`
 */
export function createClient<Routes = Record<string, any>, Functions = Record<string, any>>({
  baseUrl, method = "QUERY", headers, queryParam = "query", fetch: send = fetch
}: ClientOptions): Client<Routes, Functions> {
  return (async (path: string, query: string, options: RequestOptions & { params?: Record<string, string | number> } = {}) => {
    let url = baseUrl + path.replace(/\/:(\w+)/g, (_, name) => {
      const value = options.params?.[name]
      if (value === undefined) {
        throw new Error(`Missing param "${name}" of ${path}`)
      }
      return "/" + encodeURIComponent(value)
    })

    const init: RequestInit = { method, signal: options.signal, headers: { ...headers, ...options.headers } }

    if (method === "GET") {
      url += `${url.includes("?") ? "&" : "?"}${queryParam}=${encodeURIComponent(query)}`
    } else {
      init.body = query
      init.headers = { "content-type": "text/plain", ...init.headers }
    }

    const response = await send(url, init)

    if (!response.ok) {
      const body = await response.json().catch(() => undefined)
      throw new RequestError(response.status, Array.isArray(body?.errors) ? body.errors : [])
    }

    return response.json()
  }) as unknown as Client<Routes, Functions>
}
