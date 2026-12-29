/* eslint-disable */
const functions = {
  upperCase: (text) => text.toUpperCase(),
  concat: (...values) => values.join(""),
  add: (a, b) => a + b,
  take: (list, count) => list.slice(0, count),
  first: (list) => list[0],
  list: (...values) => values,
  isNull: (value) => value === null
}

/** Runs a case, the result has "output" or "error" and the answers of "includes" */
exports.run = (qmapCreator, { query, input, schemas, queries, schema, variables, limits, includes }) => {
  try {
    const executors = qmapCreator({ functions, schemas, queries, limits })(query, { schema, variables })

    if (executors.errors) {
      return { error: executors.errors.join("; ") }
    }

    const result = { output: JSON.parse(JSON.stringify(executors.apply(input))) }

    if (includes) {
      result.includes = Object.fromEntries(Object.keys(includes).map(path => [path, executors.includes(path.split("."))]))
    }

    return result
  } catch (error) {
    return { error: error.message }
  }
}
