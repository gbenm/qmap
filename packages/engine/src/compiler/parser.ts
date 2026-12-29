import { ASTNode, Exclude, Field, Function as FunctionNode, Hide, NewObject, OnResult, Primitive, Rename, Root, Spread, Var } from "."
import { rootScope } from "./SymbolTable"
import { SpreadIds } from "./query.types"

type TokenType = "string" | "number" | "bool" | "id" | "symbol" | "end"

interface Token {
  type: TokenType
  text: string
  position: number
}

const groups: TokenType[] = ["string", "number", "id", "symbol"]
const skipped = /(?:[ \t\r\n]+|\/\*[^]*?\*\/|\/\/[^\r\n]*)*/y
const token = /("(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*')|([+-]?\d+(?:\.\d+)?)|([a-zA-Z_$][\w$]*)|(\.\.\.|[~%@#[\]{}!:,;.()&])/y

const escapes = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", 0: "\0", "\n": "", "\r\n": "" }

function parseString(literal: string): string {
  return literal.slice(1, -1).replace(
    /\\(?:u([\da-fA-F]{4})|x([\da-fA-F]{2})|(\r\n|[^]))/g,
    (_, unicode, hex, char) => char === undefined
      ? String.fromCharCode(parseInt(unicode ?? hex, 16))
      : escapes[char] ?? char
  )
}

/**
 * Recursive descent parser
 *
 * start     = [id] ["{" [list] "}"]
 * list      = query {("," | ";") query} ["," | ";"]
 * block     = "{" list "}"
 * query     = "!" id | "..." [["&" ["."]] path] | "~" NAME block | id ":" (block | statement) | statement
 * statement = "%" "{" statement "}" | ["&" "."] field | function
 * field     = path [["#"] block]
 * function  = NAME "(" arg {"," arg} ")" [block]
 * arg       = NUMBER | BOOL | "@" "{" (STRING | NUMBER | BOOL) "}" | ("@" NAME | statement) ["[" "]"]
 *             "[]" calls the function with each item, only one argument can have it
 * path      = id {"." id}
 * id        = NAME | STRING
 */
export class Parser {
  private tokens: Token[]
  private index = 0
  private depth = 0

  constructor(private source: string, private maxDepth = Infinity) {
    this.tokens = this.tokenize()
  }

  parse(): Root {
    const id = this.isId() ? this.id() : undefined
    let nodes: ASTNode[] | undefined

    if (this.accept("{") && !this.accept("}")) {
      nodes = this.queryList()
    }

    if (this.current.type !== "end") {
      this.fail("end of query")
    }

    return new Root(id, nodes)
  }

  private tokenize(): Token[] {
    const tokens: Token[] = []
    let position = 0

    for (;;) {
      skipped.lastIndex = position
      skipped.exec(this.source)
      position = skipped.lastIndex

      if (position >= this.source.length) {
        tokens.push({ type: "end", text: "end of query", position })
        return tokens
      }

      token.lastIndex = position
      const match = token.exec(this.source)

      if (!match) {
        throw this.error(position, `unexpected ${JSON.stringify(String.fromCodePoint(this.source.codePointAt(position) as number))}`)
      }

      const text = match[0]
      const type = text === "true" || text === "false" ? "bool" : groups[match.slice(1).findIndex(group => group !== undefined)]
      tokens.push({ type, text, position })
      position = token.lastIndex
    }
  }

  private get current(): Token {
    return this.tokens[this.index]
  }

  private isSymbol(text: string, offset = 0): boolean {
    const token = this.tokens[this.index + offset]
    return token?.type === "symbol" && token.text === text
  }

  private isId(): boolean {
    return this.current.type === "id" || this.current.type === "string"
  }

  private accept(symbol: string): boolean {
    const matches = this.isSymbol(symbol)
    if (matches) {
      this.index++
    }
    return matches
  }

  private expect(symbol: string): void {
    if (!this.accept(symbol)) {
      this.fail(`"${symbol}"`)
    }
  }

  private error(position: number, message: string): Error {
    const lines = this.source.slice(0, position).split("\n")
    return new Error(`line ${lines.length}, col ${lines[lines.length - 1].length}: ${message}`)
  }

  private fail(expected: string): never {
    if (this.isSymbol("[") || this.isSymbol(".") && this.isSymbol("]", -1)) {
      expected += ". \"[]\" goes at the end of a function argument, e.g. upperCase(products.name[])"
    }

    if (this.isSymbol("!") && this.isSymbol("(", 1)) {
      expected += ". The functions are called without \"!\""
    }

    const { type, text, position } = this.current
    throw this.error(position, `unexpected ${type === "end" ? text : JSON.stringify(text)}, expected ${expected}`)
  }

  private nested<T>(parse: () => T): T {
    if (++this.depth > this.maxDepth) {
      throw this.error(this.current.position, `the query exceeds the maximum depth (${this.maxDepth})`)
    }
    const result = parse()
    this.depth--
    return result
  }

  private name(): string {
    if (this.current.type !== "id") {
      this.fail("an unquoted name")
    }
    return this.tokens[this.index++].text
  }

  private id(): string {
    if (!this.isId()) {
      this.fail("a name")
    }
    const { type, text } = this.current
    const id = type === "string" ? parseString(text) : text

    // in the result it would be the prototype, not a field
    if (id === "__proto__") {
      this.fail("another name, this one is reserved")
    }

    this.index++
    return id
  }

  private path(): string[] {
    const ids = [this.id()]
    while (this.accept(".")) {
      ids.push(this.id())
    }
    return ids
  }

  /** after "{", consumes the "}" */
  private queryList(): ASTNode[] {
    return this.nested(() => {
      const nodes = [this.query()]

      while (!this.accept("}")) {
        if (!this.accept(",") && !this.accept(";")) {
          this.fail("\",\" or \"}\"")
        }
        if (this.accept("}")) {
          break
        }
        nodes.push(this.query())
      }

      return nodes
    })
  }

  private block(): ASTNode[] {
    this.expect("{")
    return this.queryList()
  }

  private query(): ASTNode {
    if (this.accept("!")) {
      return new Exclude(this.id())
    }

    if (this.accept("...")) {
      return this.spread()
    }

    if (this.accept("~")) {
      return new Hide(this.name(), this.block())
    }

    if (this.isId() && this.isSymbol(":", 1)) {
      const alias = this.id()
      this.expect(":")

      return this.isSymbol("{")
        ? new NewObject(alias, this.block())
        : new Rename(alias, this.statement())
    }

    return this.statement()
  }

  private spread(): ASTNode {
    if (this.accept("&")) {
      this.accept(".")
      return new Spread([rootScope, ...this.path()])
    }

    return new Spread((this.isId() ? this.path() : []) as SpreadIds)
  }

  private statement(): ASTNode {
    if (this.accept("%")) {
      this.expect("{")
      const node = this.nested(() => this.statement())
      this.expect("}")
      return new OnResult(node)
    }

    if (this.accept("&")) {
      this.expect(".")
      const field = this.field()
      field.globalAccess = true
      return field
    }

    const isFunction = this.current.type === "id"
      && this.isSymbol("(", 1)

    return isFunction ? this.function() : this.field()
  }

  private field(): Field {
    const path = this.path()

    if (this.accept("#")) {
      return new Field(path, this.block(), true)
    }

    return new Field(path, this.isSymbol("{") ? this.block() : undefined)
  }

  private function(): FunctionNode {
    const name = this.name()
    const args: ASTNode[] = []
    let arrayPosition: number | undefined

    this.expect("(")
    this.nested(() => {
      do {
        const isLiteral = this.isLiteral() || this.isSymbol("@") && this.isSymbol("{", 1)
        args.push(this.param())

        if (!isLiteral && this.isSymbol("[")) {
          if (arrayPosition !== undefined) {
            this.fail("only one array argument")
          }
          this.expect("[")
          this.expect("]")
          arrayPosition = args.length - 1
        }
      } while (this.accept(","))
    })
    this.expect(")")

    const definitions = this.isSymbol("{") ? this.block() : []
    return new FunctionNode(name, args, definitions, arrayPosition)
  }

  private param(): ASTNode {
    if (this.isLiteral()) {
      return this.literal()
    }

    if (!this.accept("@")) {
      return this.statement()
    }

    if (!this.accept("{")) {
      return new Var(this.name())
    }

    const node = this.literal()
    this.expect("}")
    return node
  }

  private isLiteral(): boolean {
    return this.current.type === "number" || this.current.type === "bool"
  }

  private literal(): ASTNode {
    if (!this.isLiteral() && this.current.type !== "string") {
      this.fail("a string, number or boolean")
    }

    const { type, text } = this.tokens[this.index++]

    if (type === "string") {
      return new Primitive(parseString(text))
    }

    return new Primitive(type === "number" ? Number(text) : text === "true")
  }
}
