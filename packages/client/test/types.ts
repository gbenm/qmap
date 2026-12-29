// It's checked by tsc, it isn't executed
import { Argument, createClient, Item, QueryResult } from "../src/index.js"

interface Provider { id: number, name: string, address?: { city: string } }
interface Product {
  id: number
  name: string
  price_cents: number
  "a b": boolean
  provider: Provider | null
  tags: string[]
  related: { id: number, provider: Provider }[]
}
interface Functions { currency: string, take: Argument, first: Item, now: number }

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
type Result<Q extends string, T = Product> = QueryResult<Q, T, Functions>
const check = <T extends true>(value?: T) => value

check<Equal<Result<"{ id, name }">, { id: number, name: string }>>()
check<Equal<Result<"{ id; name, }">, { id: number, name: string }>>()
check<Equal<Result<"{}">, Product>>()
check<Equal<Result<"{ id }", Product[]>, { id: number }[]>>()
check<Equal<Result<`{
  provider { name },
  related { provider { id } }
}`>, { provider: { name: string } | null, related: { provider: { id: number } }[] }>>()
check<Equal<Result<"{ provider { address { city } } }">, { provider: { address: { city: string } | null } | null }>>()

// access
check<Equal<Result<"{ provider.name }">, { provider_name: string | null }>>()
check<Equal<Result<"{ related.provider.name }">, { related_provider_name: string[] }>>()
check<Equal<Result<"{ related.provider { id } }">, { related_provider: { id: number }[] }>>()

// names
check<Equal<Result<"{ title: name, 'a b', \"x y\": \"a b\" }">, { title: string, "a b": boolean, "x y": boolean }>>()
check<Equal<Result<"{ info: { title: name, provider { id } } }">, { info: { title: string, provider: { id: number } | null } }>>()
check<Equal<Result<"{ related { &.name } }">, { related: { name: string }[] }>>()

// all
check<Equal<Result<"{ provider { ..., !address, label: name } }">, { provider: { id: number, name: string, label: string } | null }>>()
check<Equal<Result<"{ provider { ..., name: id } }">, { provider: { id: number, name: number, address: { city: string } | null } | null }>>()

// functions
check<Equal<Result<"{ price: currency(price_cents) }">, { price: string }>>()
check<Equal<Result<"{ currency(price_cents), x: now(id) }">, { price_cents: string, x: number }>>()
check<Equal<Result<"{ prices: currency(related.id[]) }">, { prices: string[] }>>()
check<Equal<Result<"{ related: take(related { id }, 10) }">, { related: { id: number }[] }>>()
check<Equal<Result<"{ related: take(related, @count) { id } }">, { related: { id: number }[] }>>()
check<Equal<Result<"{ take(tags, 2.5), first(tags, @{\"x\"}) }">, { tags_number: string[], tags_string: string }>>()
check<Equal<Result<"{ p: first(take(related, 1)) { id } }">, { p: { id: number } }>>()
check<Equal<Result<"{ products: take(related #{ id }, 1) { id } }">, { products: { id: number }[] }>>()

// a long query, some versions of TypeScript have low limits
declare const long: Result<"{ f0: name, f1: name, f2: name, f3: name, f4: name, f5: name, f6: name, f7: name, f8: name, f9: name, f10: name, f11: name, f12: name, f13: name, f14: name, f15: name, f16: name, f17: name, f18: name, f19: name, f20: name, f21: name, f22: name, f23: name, f24: name, f25: name, f26: name, f27: name, f28: name, f29: name, f30: name, f31: name, f32: name, f33: name, f34: name, f35: name, f36: name, f37: name, f38: name, f39: name, f40: name, f41: name, f42: name, f43: name, f44: name, f45: name, f46: name, f47: name, f48: name, f49: name, f50: name, f51: name, f52: name, f53: name, f54: name, f55: name, f56: name, f57: name, f58: name, f59: name, f60: name, f61: name, f62: name, f63: name, f64: name, f65: name, f66: name, f67: name, f68: name, f69: name, f70: name, f71: name, f72: name, f73: name, f74: name, f75: name, f76: name, f77: name, f78: name, f79: name }">
check<Equal<typeof long.f79, string>>()

// it never invents a type
check<Equal<Result<"{ ~common { id }, provider { ...common } }">, unknown>>()
check<Equal<Result<"{ x: %{id} }">, unknown>>()
check<Equal<Result<"compact { id }">, unknown>>()
check<Equal<Result<"{ /* comment */ id }">, unknown>>()
check<Equal<Result<string>, unknown>>()
check<Equal<Result<"{ a, b { c } }", any>, any>>()

const api = createClient<{ "/products": Product[], "/products/:id": Product }, Functions>({ baseUrl: "" })

export async function calls() {
  const product = await api("/products/:id", "{ name, price: currency(price_cents) }", { params: { id: 1 } })
  check<Equal<typeof product, { name: string, price: string }>>()

  const products = await api("/products", "{ name }")
  check<Equal<typeof products, { name: string }[]>>()

  // @ts-expect-error the field doesn't exist
  await api("/products", "{ nam }")
  // @ts-expect-error the nested field doesn't exist
  await api("/products", "{ provider { nam } }")
  // @ts-expect-error the field of the argument doesn't exist
  await api("/products", "{ x: currency(prize) }")
  // @ts-expect-error the function doesn't exist
  await api("/products", "{ curency(price_cents) }")
  // @ts-expect-error unclosed
  await api("/products", "{ name")
  // @ts-expect-error the params are required
  await api("/products/:id", "{ name }")
  // @ts-expect-error the route doesn't exist
  await api("/product", "{ name }")
}
