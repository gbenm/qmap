# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## [2.1.0](https://github.com/gbenm/qmap/compare/v2.0.1...v2.1.0) (2026-12-29)

### Features

* `unknownFields` has a message for each field of the query that the schema doesn't have, with the available ones. It doesn't need the data. The results don't change

### [2.0.1](https://github.com/gbenm/qmap/compare/v2.0.0...v2.0.1) (2026-12-29)

Complete README in npm, the code is the same as in 2.0.0.

## [2.0.0](https://github.com/gbenm/qmap/compare/v1.1.3...v2.0.0) (2026-12-29)

How to update: [migrate to version 2](https://gbenm.github.io/qmap/docs/migration-v2).

### ⚠ BREAKING CHANGES

* `fn(items[])` is the only way to call a function with each item, instead of `fn(@[items])` and `[fn(items)]`. `fn!()` was removed
* `createQmap` instead of `qmapCreator`, which still works
* `schema` and `variables` are options of `qmap()`, not of `apply` and `includes`
* the mode `"compiler"` is `"always-compile"`, and `ignoreIndex` was removed
* an unknown schema, and invalid schemas or queries, throw an error
* `errors` is a list of strings, and `apply` throws an error if there are any
* there are limits of length, depth, nodes and operations by default

### Features

* literals without `@{}`: `take(items, 10)`
* engine for Go with the same results
* typed client, `@qmap/client`
* the types of the package are exported

### Performance

* a new parser without dependencies: the package is about 6 times smaller
* the functions of a schema only run if the query uses their result

### Bug Fixes

* `includes` follows the renamed fields and never omits a field that the result needs

### Security

* the data is never returned without a filter because of a wrong schema
* a query can't modify `Object.prototype` or read the class of the target

### [1.1.4](https://github.com/gbenm/qmap/compare/v1.1.3...v1.1.4) (2026-12-29)

Security fixes for version 1, see its [changelog](https://github.com/gbenm/qmap/blob/1.x/CHANGELOG.md).

### [1.1.3](https://github.com/gbenm/qmap/compare/v1.1.2...v1.1.3) (2022-08-29)

### [1.1.2](https://github.com/gbenm/qmap/compare/v1.1.0...v1.1.2) (2022-08-29)


### Bug Fixes

* 🐛 don't change the order of "all query" ([bc02624](https://github.com/gbenm/qmap/commit/bc02624b9b3f1ed94371ad9e0841f939f892e68e))

### [1.1.1](https://github.com/gbenm/qmap/compare/v1.1.0...v1.1.1) (2022-08-08)

## [1.1.0](https://github.com/gbenm/qmap/compare/v1.0.0...v1.1.0) (2022-08-08)


### Features

* 🎸 allow ; as separators
* 🎸 allow change function return
* 🎸 can set default schema
* 🎸 global access query
* 🎸 can create new object in json
* 🎸 can use primitives
* 🎸 on result queries
* 🎸 optional dot for root spread (&node or &.node)
* 🎸 select what arg is the array in by item function
* 🎸 select where apply the query
* 🎸 compiler cache
* 🎸 hide nodes


### Bug Fixes

* 🐛 doesn't exclude if it was included explicitly in the index


## 1.0.0 (2022-08-08)


### Features

* 🎸 access query
* 🎸 include all query
* 🎸 can ignore index generation
* 🎸 comments
* 🎸 compile options
* 🎸 error list
* 🎸 functions
* 🎸 functions by item and variables
* 🎸 server queries
* 🎸 rename, function, client function
* 🎸 schemas and context queries
* 🎸 select query
* 🎸 Spread node and build definitions function
