const functions = {
  upperCase: (text) => text.toUpperCase(),
  concat: (...values) => values.join(""),
  add: (a, b) => a + b,
  take: (list, count) => list.slice(0, count),
  first: (list) => list[0],
  list: (...values) => values,
  isNull: (value) => value === null
}

/** Runs a case, the result has "output" or "error", the answers of "includes" and the "unknownFields" */
exports.run = (createQmap, { query, input, schemas, queries, schema, variables, limits, includes, unknownFields }) => {
  try {
    const executors = createQmap({ functions, schemas, queries, limits })(query, { schema, variables })

    if (executors.errors) {
      return { error: executors.errors.join("; ") }
    }

    const result = { output: JSON.parse(JSON.stringify(executors.apply(input))) }

    if (includes) {
      result.includes = Object.fromEntries(Object.keys(includes).map(path => [path, executors.includes(path.split("."))]))
    }

    if (unknownFields) {
      result.unknownFields = executors.unknownFields
    }

    return result
  } catch (error) {
    return { error: error.message }
  }
}
