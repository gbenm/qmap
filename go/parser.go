package qmap

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
)

type nodeKind uint8

const (
	nodeSelect nodeKind = iota
	nodeAccess
	nodeGlobal
	nodeNewObject
	nodeFunction
	nodeOnResult
	nodeLiteral
	nodeVariable
	nodeAll
	nodeExclude
	nodeHide
	nodeSpread
)

// node is a query node. The spreads are replaced by the definitions they copy, which are shared
type node struct {
	kind  nodeKind
	name  string // field, function, variable or excluded name
	alias string // key in the result
	keys  []string
	value any
	// the selection, or the return of a function
	definitions []*node
	// #{}: affects the index, but not the result
	indexDefinitions []*node
	args             []*node
	// argument with "[]", or -1
	items int
	// node of %{}
	child *node
}

func (n *node) hasDefinitions() bool {
	switch n.kind {
	case nodeSelect, nodeAccess, nodeGlobal, nodeNewObject, nodeFunction, nodeHide:
		return true
	}
	return false
}

func (n *node) isNamed(name string) bool {
	hasName := n.kind == nodeSelect || n.kind == nodeFunction || n.kind == nodeHide
	return hasName && n.name == name || n.kind != nodeHide && n.alias == name
}

// scope has the names that a spread can use
type scope struct {
	parent *scope
	names  map[string]*node
}

func (s *scope) child() *scope { return &scope{parent: s} }

func (s *scope) add(name string, n *node) {
	if s.names == nil {
		s.names = map[string]*node{}
	}
	s.names[name] = n
}

func (s *scope) root() *scope {
	for s.parent != nil {
		s = s.parent
	}
	return s
}

func (s *scope) lookup(name string) *node {
	for ; s != nil; s = s.parent {
		if n := s.names[name]; n != nil {
			return n
		}
	}
	return nil
}

func search(n *node, path []string) *node {
	if len(path) == 0 {
		return n
	}
	for _, child := range n.definitions {
		if child.hasDefinitions() && child.isNamed(path[0]) {
			if result := search(child, path[1:]); result != nil {
				return result
			}
		}
	}
	return nil
}

type root struct {
	query       string
	definitions []*node
}

const nodesMessage = "the query exceeds the maximum number of nodes (%d)"

const itemsHint = `. "[]" goes at the end of a function argument, e.g. upperCase(products.name[])`

// parser is a recursive descent parser, the grammar is in packages/engine/src/compiler/parser.ts
type parser struct {
	source string
	tokens []token
	index  int
	depth  int
	limits Limits
	// the TypeScript engine resolves the names after parsing, so a syntax error goes first
	nameError error
}

func parse(source string, limits Limits) (result root, err error) {
	if exceeds(length(source), limits.MaxLength) {
		return result, &QueryError{[]string{fmt.Sprintf("the query exceeds the maximum length (%d)", limits.MaxLength)}}
	}

	tokens, err := tokenize(source)
	if err != nil {
		return result, err
	}

	defer func() {
		if failure := recover(); failure != nil {
			queryError, ok := failure.(*QueryError)
			if !ok {
				panic(failure)
			}
			err = queryError
		}
	}()

	p := &parser{source: source, tokens: tokens, limits: limits}
	if p.isID() {
		result.query = p.id()
	}
	if p.accept("{") && !p.accept("}") {
		result.definitions = p.queryList(&scope{})
	}
	if p.current().kind != tokenEnd {
		p.fail("end of query")
	}
	if p.nameError != nil {
		return result, p.nameError
	}
	if err := checkLimits(result, limits); err != nil {
		return result, err
	}
	result.definitions = removeHidden(result.definitions, map[*node]bool{})
	return result, nil
}

// removeHidden is done at the end because a spread can use a hidden node inside of other nodes
func removeHidden(nodes []*node, visited map[*node]bool) []*node {
	nodes = slices.DeleteFunc(nodes, func(n *node) bool { return n.kind == nodeHide })
	for _, n := range nodes {
		if visited[n] {
			continue
		}
		visited[n] = true
		n.definitions = removeHidden(n.definitions, visited)
		n.indexDefinitions = removeHidden(n.indexDefinitions, visited)
		n.args = removeHidden(n.args, visited)
		if n.child != nil {
			removeHidden([]*node{n.child}, visited)
		}
	}
	return nodes
}

func (p *parser) current() token { return p.tokens[p.index] }

func (p *parser) next() token {
	token := p.current()
	p.index++
	return token
}

func (p *parser) isSymbol(text string, offset int) bool {
	i := p.index + offset
	return i >= 0 && i < len(p.tokens) && p.tokens[i].kind == tokenSymbol && p.tokens[i].text == text
}

func (p *parser) isID() bool {
	kind := p.current().kind
	return kind == tokenID || kind == tokenString
}

func (p *parser) accept(symbol string) bool {
	if p.isSymbol(symbol, 0) {
		p.index++
		return true
	}
	return false
}

func (p *parser) expect(symbol string) {
	if !p.accept(symbol) {
		p.fail(`"` + symbol + `"`)
	}
}

func (p *parser) fail(expected string) {
	if p.isSymbol("[", 0) || p.isSymbol(".", 0) && p.isSymbol("]", -1) {
		expected += itemsHint
	}
	if p.isSymbol("!", 0) && p.isSymbol("(", 1) {
		expected += `. The functions are called without "!"`
	}

	token := p.current()
	text := token.text
	if token.kind != tokenEnd {
		text = quote(text)
	}
	panic(errorAt(p.source, token.position, fmt.Sprintf("unexpected %s, expected %s", text, expected)))
}

func (p *parser) failName(format string, args ...any) {
	if p.nameError == nil {
		p.nameError = &QueryError{[]string{fmt.Sprintf(format, args...)}}
	}
}

func (p *parser) enter() {
	p.depth++
	if exceeds(p.depth, p.limits.MaxDepth) {
		panic(errorAt(p.source, p.current().position, fmt.Sprintf("the query exceeds the maximum depth (%d)", p.limits.MaxDepth)))
	}
}

func (p *parser) leave() { p.depth-- }

func (p *parser) name() string {
	if p.current().kind != tokenID {
		p.fail("an unquoted name")
	}
	return p.next().text
}

func (p *parser) id() string {
	if !p.isID() {
		p.fail("a name")
	}
	id := p.current().text
	if p.current().kind == tokenString {
		id = parseString(id)
	}
	// it would be the prototype of the result in JavaScript, not a field
	if id == "__proto__" {
		p.fail("another name, this one is reserved")
	}
	p.index++
	return id
}

func (p *parser) path() []string {
	ids := []string{p.id()}
	for p.accept(".") {
		ids = append(ids, p.id())
	}
	return ids
}

// queryList goes after "{" and consumes the "}"
func (p *parser) queryList(s *scope) []*node {
	p.enter()
	defer p.leave()

	nodes := p.checkNodes(p.query(nil, s))
	for !p.accept("}") {
		if !p.accept(",") && !p.accept(";") {
			p.fail(`"," or "}"`)
		}
		if p.accept("}") {
			break
		}
		nodes = p.checkNodes(p.query(nodes, s))
	}
	return nodes
}

// checkNodes is done before the final count, because a list of spreads can grow exponentially
func (p *parser) checkNodes(nodes []*node) []*node {
	if exceeds(len(nodes), p.limits.MaxNodes) {
		p.failName(nodesMessage, p.limits.MaxNodes)
		return nodes[:0]
	}
	return nodes
}

func (p *parser) block(s *scope) []*node {
	p.expect("{")
	return p.queryList(s)
}

func (p *parser) query(nodes []*node, s *scope) []*node {
	switch {
	case p.accept("!"):
		return append(nodes, &node{kind: nodeExclude, name: p.id()})
	case p.accept("..."):
		return p.spread(nodes, s)
	case p.accept("~"):
		n := &node{kind: nodeHide, name: p.name()}
		n.definitions = p.block(s.child())
		s.add(n.name, n)
		return append(nodes, n)
	case p.isID() && p.isSymbol(":", 1):
		alias := p.id()
		p.expect(":")
		if p.isSymbol("{", 0) {
			return append(nodes, &node{kind: nodeNewObject, alias: alias, definitions: p.block(s.child())})
		}
		n := p.statement(s.child())
		n.alias = alias
		if n.kind == nodeSelect {
			s.add(alias, n)
		}
		return append(nodes, n)
	}
	return append(nodes, p.statement(s))
}

func (p *parser) spread(nodes []*node, s *scope) []*node {
	place := "scope"
	if p.accept("&") {
		p.accept(".")
		place = "root scope"
		s = s.root()
	} else if !p.isID() {
		return append(nodes, &node{kind: nodeAll})
	}

	path := p.path()
	source := s.lookup(path[0])
	if source == nil {
		p.failName("Cannot find %s in %s", path[0], place)
		return nodes
	}
	if source = search(source, path[1:]); source == nil {
		p.failName("Cannot find %s in %s", strings.Join(path, "."), place)
		return nodes
	}
	return append(nodes, source.definitions...)
}

func (p *parser) statement(s *scope) *node {
	switch {
	case p.accept("%"):
		p.expect("{")
		p.enter()
		child := p.statement(s.child())
		p.leave()
		p.expect("}")
		if child.alias == "" {
			p.failName("OnResultQuery: The child node must have an alias or a name")
		}
		return &node{kind: nodeOnResult, alias: child.alias, child: child}
	case p.accept("&"):
		p.expect(".")
		return p.field(s, true)
	case p.current().kind == tokenID && p.isSymbol("(", 1):
		return p.function(s)
	}
	return p.field(s, false)
}

func (p *parser) field(s *scope, isGlobal bool) *node {
	n := &node{kind: nodeAccess, keys: p.path()}
	n.alias = strings.Join(n.keys, "_")

	if p.accept("#") {
		n.indexDefinitions = p.block(s.child())
	} else if p.isSymbol("{", 0) {
		n.definitions = p.block(s.child())
	}

	if isGlobal {
		n.kind = nodeGlobal
	} else if len(n.keys) == 1 {
		n.kind = nodeSelect
		n.name = n.keys[0]
		s.add(n.name, n)
	}
	return n
}

func (p *parser) function(s *scope) *node {
	n := &node{kind: nodeFunction, name: p.name(), items: -1}
	argsScope := s.child()

	p.expect("(")
	p.enter()
	for {
		isLiteral := p.isLiteral() || p.isSymbol("@", 0) && p.isSymbol("{", 1)
		n.args = append(n.args, p.param(argsScope))

		if !isLiteral && p.isSymbol("[", 0) {
			if n.items >= 0 {
				p.fail("only one array argument")
			}
			p.expect("[")
			p.expect("]")
			n.items = len(n.args) - 1
		}
		if !p.accept(",") {
			break
		}
	}
	p.leave()
	p.expect(")")

	if p.isSymbol("{", 0) {
		n.definitions = p.block(s.child())
	}

	aliases := make([]string, len(n.args))
	for i, arg := range n.args {
		aliases[i] = arg.alias
		if arg.alias == "" {
			p.failName("invalid parameter")
		}
	}
	n.alias = strings.Join(aliases, "_")
	return n
}

func (p *parser) param(s *scope) *node {
	if p.isLiteral() {
		return p.literal()
	}
	if !p.accept("@") {
		return p.statement(s)
	}
	if !p.accept("{") {
		name := p.name()
		return &node{kind: nodeVariable, name: name, alias: name}
	}
	n := p.literal()
	p.expect("}")
	return n
}

func (p *parser) isLiteral() bool {
	kind := p.current().kind
	return kind == tokenNumber || kind == tokenBool
}

func (p *parser) literal() *node {
	n := &node{kind: nodeLiteral}

	switch token := p.current(); token.kind {
	case tokenString:
		n.alias, n.value = "string", parseString(token.text)
	case tokenNumber:
		value, _ := strconv.ParseFloat(token.text, 64)
		n.alias, n.value = "number", value
	case tokenBool:
		n.alias, n.value = "boolean", token.text == "true"
	default:
		p.fail("a string, number or boolean")
	}

	p.index++
	return n
}

// checkLimits counts the expanded nodes: a short query can have millions by nesting spreads
func checkLimits(r root, limits Limits) error {
	count := 0

	var visit func(nodes []*node, depth int) error
	visit = func(nodes []*node, depth int) error {
		for _, n := range nodes {
			if n.kind == nodeHide {
				continue
			}
			if count++; exceeds(count, limits.MaxNodes) {
				return &QueryError{[]string{fmt.Sprintf(nodesMessage, limits.MaxNodes)}}
			}
			if exceeds(depth, limits.MaxDepth) {
				return &QueryError{[]string{fmt.Sprintf("the query exceeds the maximum depth (%d)", limits.MaxDepth)}}
			}
			children := [][]*node{n.definitions, n.indexDefinitions, n.args}
			if n.child != nil {
				children = append(children, []*node{n.child})
			}
			for _, nodes := range children {
				if err := visit(nodes, depth+1); err != nil {
					return err
				}
			}
		}
		return nil
	}
	return visit(r.definitions, 1)
}
