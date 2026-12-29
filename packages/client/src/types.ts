/**
 * Reads the text of a query with the types of TypeScript to know its result:
 *
 *   text -> Tokenize -> Block -> Value -> result
 *
 * Each step returns a tuple with what it read and the remaining tokens, or an Invalid with the reason. If the
 * query uses something that isn't here, the result is unknown: it's better than a wrong type.
 */

/** the function returns the same type of its first argument, e.g. take */
export interface Argument { readonly __qmap: "argument" }
/** the function returns an item of its first argument, e.g. first */
export interface Item { readonly __qmap: "item" }

export interface Invalid<Message extends string> { readonly __invalid: Message }
type Unsupported = Invalid<"">

/** the input of "&." and the functions of the server */
interface Context { root: unknown, functions: unknown }

// ---------------------------------------------------------------- tokens

interface Word<Text extends string = string> { word: Text }
type Token = string | Word

type Space = " " | "\n" | "\t" | "\r"
type Punctuation = "{" | "}" | "(" | ")" | "[" | "]" | ":" | "," | ";" | "." | "!" | "&" | "%" | "#" | "~" | "@"

type AddWord<Tokens extends Token[], Text extends string> = Text extends "" ? Tokens : [...Tokens, Word<Text>]

type Tokenize<Text extends string, Current extends string = "", Tokens extends Token[] = []> =
  Text extends `${infer Char}${infer Rest}`
    ? Char extends Space ? Tokenize<Rest, "", AddWord<Tokens, Current>>
    : Char extends Punctuation ? Tokenize<Rest, "", [...AddWord<Tokens, Current>, Char]>
    : Char extends "\"" ? Rest extends `${infer Name}"${infer Next}` ? Tokenize<Next, "", [...Tokens, Word<Name>]> : Invalid<"unclosed string">
    : Char extends "'" ? Rest extends `${infer Name}'${infer Next}` ? Tokenize<Next, "", [...Tokens, Word<Name>]> : Invalid<"unclosed string">
    : Char extends "/" | "\\" ? Unsupported
    : Tokenize<Rest, `${Current}${Char}`, Tokens>
    : AddWord<Tokens, Current>

// ---------------------------------------------------------------- data

type IsAny<T> = 0 extends 1 & T ? true : false
/** the engine returns null for the missing fields */
type NoUndefined<T> = undefined extends T ? Exclude<T, undefined> | null : T

/** the objects inside of a list or a nullable value */
type ObjectOf<T> = T extends null | undefined ? never : T extends readonly (infer I)[] ? ObjectOf<I> : T
type KeyOf<T> = T extends unknown ? keyof T : never

/** changes the objects of T, but keeps the lists and the nulls */
type Replace<T, Result> =
  IsAny<T> extends true ? any
    : T extends null | undefined ? null
    : T extends readonly (infer I)[] ? Replace<I, Result>[]
    : T extends object ? Result : null

type Field<T, Key extends string> =
  IsAny<T> extends true ? any
    : T extends null | undefined ? null
    : T extends readonly (infer I)[] ? Field<I, Key>[]
    : Key extends keyof T ? NoUndefined<T[Key]> : null

type HasField<T, Key extends string> = IsAny<T> extends true ? true : Key extends KeyOf<ObjectOf<T>> ? true : false

/**
 * The fields of a result are a union of [name, type] until the end of the block. With objects, each new field
 * depends on the previous object and TypeScript reaches its limits with few fields.
 */
type Entry = [name: string, type: unknown]
type AllEntries<T> = { [K in keyof T]-?: [K, NoUndefined<T[K]>] }[keyof T]
type Without<Entries, Name> = Entries extends [Name, unknown] ? never : Entries
/** with "infer" the editor shows the fields, not the name of this type */
type ToObject<Entries> = [Entries] extends [infer E] ? { [Field in E & Entry as Field[0]]: Field[1] } : never

// ---------------------------------------------------------------- definitions

/** after "{": [result, remaining tokens] */
type Block<Tokens, T, C extends Context, Entries = never> =
  Tokens extends ["}", ...infer Rest] ? [ToObject<Entries>, Rest]
    : Tokens extends ["," | ";", ...infer Rest] ? Block<Rest, T, C, Entries>
    : Definition<Tokens, T, C, Entries> extends [infer Next, infer Rest] ? Block<Rest, T, C, Next>
    : Definition<Tokens, T, C, Entries>

/** adds one definition: [entries, remaining tokens] */
type Definition<Tokens, T, C extends Context, Entries> =
  Tokens extends [".", ".", ".", ...infer Rest]
    ? Rest extends ["," | ";" | "}", ...unknown[]] ? [Without<Entries, keyof T> | AllEntries<T>, Rest] : Unsupported
    : Tokens extends ["!", Word<infer Name>, ...infer Rest] ? [Without<Entries, Name>, Rest]
    : Tokens extends ["~", ...unknown[]] ? Unsupported
    : Tokens extends [Word<infer Name>, ":", "{", ...infer Rest] ? AddTo<Entries, Block<Rest, T, C>, Name>
    : Tokens extends [Word<infer Name>, ":", ...infer Rest] ? AddTo<Entries, Value<Rest, T, C>, Name>
    : AddTo<Entries, Value<Tokens, T, C>>

type AddTo<Entries, Read, Name extends string = ""> =
  Read extends [infer Default, infer Type, infer Rest] ? [Add<Entries, Name extends "" ? Default : Name, Type>, Rest]
    : Read extends [infer Type, infer Rest] ? [Add<Entries, Name, Type>, Rest]
    : Read

type Add<Entries, Name, T> = Without<Entries, Name> | [Name, T]

/** [default name, type, remaining tokens] */
type Value<Tokens, T, C extends Context> =
  Tokens extends ["&", ".", ...infer Rest] ? Path<Rest, C["root"], C>
    : Tokens extends ["%", ...unknown[]] ? Unsupported
    : Tokens extends [Word<infer Name>, "(", ...infer Rest] ? Call<Name, Rest, T, C>
    : Path<Tokens, T, C>

type Path<Tokens, T, C extends Context, Name extends string = ""> =
  Tokens extends [Word<infer Key>, ...infer Rest]
    ? HasField<T, Key> extends true
      ? Rest extends [".", ...infer Next]
        ? Path<Next, Field<T, Key>, C, `${Name}${Key}_`>
        : Selection<`${Name}${Key}`, Rest, Field<T, Key>, C>
      : Invalid<`The field "${Key}" doesn't exist`>
    : Invalid<"Expected a name">

type Selection<Name extends string, Tokens, T, C extends Context> =
  Tokens extends ["{", ...infer Rest]
    ? Block<Rest, ObjectOf<T>, C> extends infer Read
      ? Read extends [infer Result, infer Next] ? [Name, Replace<T, Result>, Next] : Read
      : never
    // "#{}" only changes the index
    : Tokens extends ["#", "{", ...infer Rest]
      ? Block<Rest, ObjectOf<T>, C> extends infer Read
        ? Read extends [unknown, infer Next] ? [Name, T, Next] : Read
        : never
    : [Name, T, Tokens]

// ---------------------------------------------------------------- functions

type Call<Name extends string, Tokens, T, C extends Context> =
  Name extends keyof C["functions"]
    ? Args<Tokens, T, C> extends infer Read
      ? Read extends [infer Alias, infer First, infer IsMap, infer Next]
        ? Selection<Alias & string, Next, Returned<C["functions"][Name], First, IsMap>, C>
        : Read
      : never
    : Invalid<`The function "${Name}" doesn't exist`>

type Returned<Type, First, IsMap> =
  [Type] extends [Argument] ? IsAny<Type> extends true ? any : First
    : [Type] extends [Item] ? First extends readonly (infer I)[] ? I : unknown
    : IsMap extends true ? Type[] : Type

/** after "(": [name, type of the first argument, if it has "[]", remaining tokens] */
type Args<Tokens, T, C extends Context, Name extends string = "", First = undefined, IsMap = false> =
  Arg<Tokens, T, C> extends infer Read
    ? Read extends [infer Alias, infer Type, infer Rest]
      ? Rest extends ["[", "]", ...infer Next]
        ? NextArg<Next, T, C, `${Name}${Alias & string}`, Name extends "" ? Type : First, true>
        : NextArg<Rest, T, C, `${Name}${Alias & string}`, Name extends "" ? Type : First, IsMap>
      : Read
    : never

type NextArg<Tokens, T, C extends Context, Name extends string, First, IsMap> =
  Tokens extends [",", ...infer Rest] ? Args<Rest, T, C, `${Name}_`, First, IsMap>
    : Tokens extends [")", ...infer Rest] ? [Name, First, IsMap, Rest]
    : Invalid<"Expected \",\" or \")\"">

type Arg<Tokens, T, C extends Context> =
  Tokens extends ["@", "{", Word<infer Text>, ".", Word, "}", ...infer Rest] ? Literal<Text, Rest>
    : Tokens extends ["@", "{", Word<infer Text>, "}", ...infer Rest] ? Literal<Text, Rest>
    : Tokens extends ["@", Word<infer Name>, ...infer Rest] ? [Name, unknown, Rest]
    : Tokens extends [Word<`${number}`>, ".", Word<`${number}`>, ...infer Rest] ? ["number", number, Rest]
    : Tokens extends [Word<`${number}` | "true" | "false">, ...infer Rest]
      ? Tokens extends [Word<infer Text>, ...unknown[]] ? Literal<Text, Rest> : never
    : Value<Tokens, T, C>

type Literal<Text extends string, Rest> =
  Text extends `${number}` ? ["number", number, Rest]
    : Text extends "true" | "false" ? ["boolean", boolean, Rest]
    : ["string", string, Rest]

// ---------------------------------------------------------------- result

type Read<Query extends string, T, C extends Context> =
  string extends Query ? Unsupported
    : Tokenize<Query> extends infer Tokens
      ? Tokens extends ["{", "}"] | [] ? [T]
      : Tokens extends ["{", ...infer Rest]
        ? Block<Rest, ObjectOf<T>, C> extends infer Result
          ? Result extends [infer Fields, []] ? [Replace<T, Fields>]
            : Result extends Invalid<string> ? Result : Invalid<"Unexpected text after the query">
          : never
      : Tokens extends Invalid<string> ? Tokens
      // it starts with a predefined query
      : Unsupported
      : never

type ReadQuery<Query extends string, T, Functions> = Read<Query, T, { root: ObjectOf<T>, functions: Functions }>

/** the response of a query over T, or unknown if it uses something that the types don't read */
export type QueryResult<Query extends string, T, Functions = Record<never, never>> =
  ReadQuery<Query, T, Functions> extends [infer Result] ? Result : unknown

/** the same query if it's valid, otherwise the reason, which TypeScript shows in the error */
export type ValidQuery<Query extends string, T, Functions = Record<never, never>> =
  ReadQuery<Query, T, Functions> extends Invalid<infer Message> ? Message extends "" ? Query : Message : Query

export type PathParams<Path extends string> =
  Path extends `${string}/:${infer Param}/${infer Rest}` ? Param | PathParams<`/${Rest}`>
    : Path extends `${string}/:${infer Param}` ? Param : never
