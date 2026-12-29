package qmap

import (
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

type tokenType uint8

const (
	tokenEnd tokenType = iota
	tokenString
	tokenNumber
	tokenBool
	tokenID
	tokenSymbol
)

type token struct {
	kind     tokenType
	text     string
	position int
}

func isDigit(c byte) bool { return c >= '0' && c <= '9' }

func isIDStart(c byte) bool {
	return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c == '_' || c == '$'
}

func tokenize(source string) ([]token, error) {
	tokens := make([]token, 0, len(source)/3+1)

	for position := 0; ; {
		position = skip(source, position)
		if position >= len(source) {
			return append(tokens, token{tokenEnd, "end of query", position}), nil
		}

		kind, end := scan(source, position)
		if end < 0 {
			char, _ := utf8.DecodeRuneInString(source[position:])
			return nil, errorAt(source, position, "unexpected "+quote(string(char)))
		}

		text := source[position:end]
		if text == "true" || text == "false" {
			kind = tokenBool
		}

		tokens = append(tokens, token{kind, text, position})
		position = end
	}
}

// skip returns the position after the spaces and comments
func skip(source string, position int) int {
	for position < len(source) {
		rest := source[position:]
		switch {
		case strings.IndexByte(" \t\r\n", rest[0]) >= 0:
			position++
		case strings.HasPrefix(rest, "/*"):
			end := strings.Index(rest[2:], "*/")
			if end < 0 {
				return position
			}
			position += end + 4
		case strings.HasPrefix(rest, "//"):
			end := strings.IndexAny(rest, "\r\n")
			if end < 0 {
				return len(source)
			}
			position += end
		default:
			return position
		}
	}
	return position
}

// scan returns the end of the token, or -1 if there isn't one
func scan(source string, position int) (tokenType, int) {
	first := source[position]
	end := position + 1

	switch {
	case first == '"' || first == '\'':
		for ; end < len(source); end++ {
			switch source[end] {
			case '\\':
				end++
			case first:
				return tokenString, end + 1
			}
		}
		return 0, -1
	case isIDStart(first):
		for end < len(source) && (isIDStart(source[end]) || isDigit(source[end])) {
			end++
		}
		return tokenID, end
	case isDigit(first) || (first == '+' || first == '-') && end < len(source) && isDigit(source[end]):
		for end < len(source) && isDigit(source[end]) {
			end++
		}
		if end+1 < len(source) && source[end] == '.' && isDigit(source[end+1]) {
			for end++; end < len(source) && isDigit(source[end]); end++ {
			}
		}
		return tokenNumber, end
	case strings.HasPrefix(source[position:], "..."):
		return tokenSymbol, position + 3
	case strings.IndexByte("~%@#[]{}!:,;.()&", first) >= 0:
		return tokenSymbol, end
	}
	return 0, -1
}

func parseString(literal string) string {
	text := literal[1 : len(literal)-1]
	if strings.IndexByte(text, '\\') < 0 {
		return text
	}

	var result strings.Builder
	for i := 0; i < len(text); i++ {
		if text[i] != '\\' {
			result.WriteByte(text[i])
			continue
		}

		i++
		switch text[i] {
		case 'b':
			result.WriteByte('\b')
		case 'f':
			result.WriteByte('\f')
		case 'n':
			result.WriteByte('\n')
		case 'r':
			result.WriteByte('\r')
		case 't':
			result.WriteByte('\t')
		case 'v':
			result.WriteByte('\v')
		case '0':
			result.WriteByte(0)
		case '\n':
		case '\r':
			if i+1 < len(text) && text[i+1] == '\n' {
				i++
			} else {
				result.WriteByte('\r')
			}
		case 'x':
			if char, ok := hex(text, i+1, 2); ok {
				result.WriteRune(char)
				i += 2
			} else {
				result.WriteByte('x')
			}
		case 'u':
			char, ok := hex(text, i+1, 4)
			if !ok {
				result.WriteByte('u')
				continue
			}
			i += 4
			if utf16.IsSurrogate(char) && strings.HasPrefix(text[i+1:], `\u`) {
				if low, ok := hex(text, i+3, 4); ok && utf16.DecodeRune(char, low) != utf8.RuneError {
					char = utf16.DecodeRune(char, low)
					i += 6
				}
			}
			result.WriteRune(char)
		default:
			result.WriteByte(text[i])
		}
	}
	return result.String()
}

func hex(text string, start, length int) (rune, bool) {
	if start+length > len(text) {
		return 0, false
	}
	value, err := strconv.ParseUint(text[start:start+length], 16, 32)
	return rune(value), err == nil
}

// length counts like JavaScript, so both engines report the same limits and columns
func length(text string) (count int) {
	for _, char := range text {
		count++
		if char > 0xFFFF {
			count++
		}
	}
	return count
}

func errorAt(source string, position int, message string) error {
	before := source[:position]
	line := strings.Count(before, "\n") + 1
	column := length(before[strings.LastIndexByte(before, '\n')+1:])
	return &QueryError{[]string{fmt.Sprintf("line %d, col %d: %s", line, column, message)}}
}

func quote(text string) string {
	var result strings.Builder
	encoder := json.NewEncoder(&result)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(text)
	return strings.TrimSuffix(result.String(), "\n")
}
